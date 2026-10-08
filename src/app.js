// 新的 Express 入口. 把 index.js 里的所有路由 + 中间件 + 启动逻辑搬过来.
// 对外接口路径/参数/返回跟原 index.js 完全一致, 只是实现分到 src/ 各层.
require("dotenv").config();
const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const path = require("path");
const { pool } = require("./config/db");
const { loginLimiter } = require("./middlewares/rate-limit");
const { authenticate } = require("./middlewares/auth");
const asyncHandler = require("./utils/async-handler");
const authSvc = require("./services/auth-service");
const empSvc = require("./services/employee-service");
// empDao 由 empSvc 内部调用, 不在此处直接引用
const deptDao = require("./daos/department-dao");
const menuDao = require("./daos/menu-dao");
const { hashPassword } = require("./utils/crypto");
const {
  EMPLOYEE_COLUMNS_E,
  buildEmployeeFilters, buildEmployeeOrder,
  validateEmployeePayload, validateDepartmentPayload,
  getStrokeCount,
} = require("./utils/query-helpers");

const app = express();
app.use(helmet());
app.use(cors({ origin: true, credentials: false }));
app.use(express.json({ limit: "5mb" })); // 与前端 importFile 5MB 上限保持一致

// 操作日志中间件——所有请求写到 operation_logs (res.on('finish') 异步写, 不阻塞响应)
app.use((req, res, next) => {
  const t0 = Date.now();
  res.on("finish", () => {
    pool.query(
      "INSERT INTO operation_logs (user_type, user_id, method, path, status_code, duration_ms, ip) VALUES (?,?,?,?,?,?,?)",
      [req.userType || "anonymous", req.userId || "-", req.method, req.originalUrl, res.statusCode, Date.now() - t0, req.ip]
    ).catch(() => {});  // 吞掉错误, 不影响主流程
  });
  next();
});

app.use(express.static(path.join(__dirname, "..", "web")));

// 保留跟原 index.js 一样的路由 + 行为. 鉴权后挂 RBAC context (Task 2.5 暂时不应用 dataScope)

// 登录
app.post(
  "/api/login",
  loginLimiter,
  asyncHandler(async (req, res) => {
    const { account, password } = req.body || {};
    if (!account || !password) {
      return res.status(400).json({ message: "Missing credentials" });
    }
    const result = await authSvc.login(account, password);
    if (!result) {
      return res.status(401).json({ message: "Invalid account or password" });
    }
    res.json(result);
  })
);

// 重置员工登录密码 (admin only)
app.post(
  "/api/employees/:id/account",
  authenticate,
  asyncHandler(async (req, res) => {
    if (req.userType !== "admin") {
      return res.status(403).json({ message: "Forbidden" });
    }
    const employeeId = (req.params.id || "").trim();
    const { password } = req.body || {};
    if (!employeeId) return res.status(400).json({ message: "Invalid employee id" });
    if (!password || typeof password !== "string" || password.length < 4) {
      return res.status(400).json({ message: "password 至少 4 位" });
    }
    const [empRows] = await pool.query("SELECT id FROM employees WHERE id=?", [employeeId]);
    if (!empRows.length) return res.status(404).json({ message: "Employee not found" });
    const hashed = hashPassword(password);
    await pool.query("UPDATE employees SET password=? WHERE id=?", [hashed, employeeId]);
    res.json({ success: true });
  })
);

// 员工列表 (原 /api/employees 行为完整保留, RBAC dataScope 渐进式后续接入)
app.get(
  "/api/employees",
  authenticate,
  asyncHandler(async (req, res) => {
    // 数据权限: staff 只看自己, dept_lead 只看本部门
    if (req.userRole === "staff" && req.employeeId) {
      const e = await empSvc.findById(req.employeeId);
      return res.json({ items: e ? [e] : [], total: e ? 1 : 0, page: 1, pageSize: 1 });
    }
    const query = { ...req.query };
    if (req.userRole === "dept_lead") {
      const [emp] = await pool.query("SELECT department FROM employees WHERE id=?", [req.userId]);
      if (emp[0]?.department) query.department = emp[0].department;
    }
    const r = await empSvc.listPaged(query);
    res.json(r);
  })
);

// 重要: /all 必须放在 /:id 之前, 否则会被 :id 抢先匹配 ("all" 被当成 id)
app.get(
  "/api/employees/all",
  authenticate,
  asyncHandler(async (req, res) => {
    // 全部员工 (部门管理"查看员工"/"添加员工" 用, 突破 pageSize=100 上限)
    // 不限角色: HR/部门主管/普通员工 都要能查 (他们进 departments.html 看部门成员),
    // 字段精简 (id/name/department/title) 无敏感信息
    const [rows] = await pool.query(
      `SELECT id, name, department, title
       FROM employees
       ORDER BY department, id`
    );
    res.json({ items: rows });
  })
);

// 重要: /export 必须放在 /:id 之前, 否则会被 :id 抢先匹配
app.get(
  "/api/employees/export",
  authenticate,
  asyncHandler(async (req, res) => {
    if (req.userType !== "admin") return res.status(403).json({ message: "Forbidden" });
    const { whereSql, params } = buildEmployeeFilters(req.query);
    const { orderSql } = buildEmployeeOrder(req.query);
    const finalOrder = orderSql || "ORDER BY e.id ASC";
    const [rows] = await pool.query(
      `SELECT ${EMPLOYEE_COLUMNS_E} FROM employees e ${whereSql} ${finalOrder}`,
      params
    );
    const headers = ["id", "name", "gender", "age", "phone", "department", "title", "salary", "hire_date", "birth_date"];
    const escapeCsv = (value) => {
      if (value === null || value === undefined) return "";
      const text = String(value);
      if (/[",\n]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
      return text;
    };
    const lines = [headers.join(",")];
    rows.forEach((row) => {
      lines.push(headers.map((key) => escapeCsv(row[key])).join(","));
    });
    // 加 BOM 让 Excel 正确识别 UTF-8
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", "attachment; filename=employees.csv");
    res.send("﻿" + lines.join("\n"));
  })
);

app.get(
  "/api/employees/:id",
  authenticate,
  asyncHandler(async (req, res) => {
    const e = await empSvc.findById(req.params.id);
    if (!e) return res.status(404).json({ message: "Employee not found" });
    res.json(e);
  })
);
app.post(
  "/api/employees",
  authenticate,
  asyncHandler(async (req, res) => {
    if (req.userType !== "admin") return res.status(403).json({ message: "Forbidden" });
    const created = await empSvc.create(req.body);
    res.status(201).json(created);
  })
);
app.put(
  "/api/employees/:id",
  authenticate,
  asyncHandler(async (req, res) => {
    if (req.userType !== "admin") return res.status(403).json({ message: "Forbidden" });
    const updated = await empSvc.update(req.params.id, req.body);
    if (!updated) return res.status(404).json({ message: "Employee not found" });
    res.json(updated);
  })
);
app.delete(
  "/api/employees/:id",
  authenticate,
  asyncHandler(async (req, res) => {
    if (req.userType !== "admin") return res.status(403).json({ message: "Forbidden" });
    await empSvc.remove(req.params.id);
    res.json({ success: true });
  })
);

// /api/employees/import 路由 (export 已在 /:id 之前定义)
app.post(
  "/api/employees/import",
  authenticate,
  asyncHandler(async (req, res) => {
    if (req.userType !== "admin") return res.status(403).json({ message: "Forbidden" });
    const items = Array.isArray(req.body) ? req.body : (req.body || {}).items;
    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ message: "No data to import" });
    }
    const hashedDefault = hashPassword("123456");
    const rows = [];
    for (const item of items) {
      if (!item || !item.name) continue; // 跳过无名行
      const result = validateEmployeePayload(item, { partial: true });
      if (result.errors.length) continue; // 跳过非法行
      const c = result.cleaned;
      rows.push([
        c.name, hashedDefault,
        c.gender ?? null, c.age ?? null, c.phone ?? null,
        c.department ?? null, c.title ?? null, c.salary ?? null,
        c.hireDate ?? null, c.birthDate ?? null,
      ]);
    }
    if (!rows.length) {
      return res.status(400).json({ message: "No valid records" });
    }
    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();
      // 每行单独发 INSERT 以便分配不同的 id; bulk insert 没法做"每行独立的逻辑"
      let insertedCount = 0;
      for (const row of rows) {
        const newId = await empSvc.allocateNextId(connection);
        await connection.query(
          "INSERT INTO employees (id, name, password, gender, age, phone, department, title, salary, hire_date, birth_date) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
          [newId, ...row]
        );
        insertedCount += 1;
      }
      await connection.commit();
      res.json({ success: true, count: insertedCount });
    } catch (err) {
      await connection.rollback();
      throw err;
    } finally {
      connection.release();
    }
  })
);

// 部门 CRUD (跟原 index.js 一致)
app.get(
  "/api/departments",
  authenticate,
  asyncHandler(async (req, res) => {
    const items = await deptDao.findAll({ order: req.query.order, sort: req.query.sort });
    res.json({ items });
  })
);
app.post(
  "/api/departments",
  authenticate,
  asyncHandler(async (req, res) => {
    if (req.userType !== "admin") return res.status(403).json({ message: "Forbidden" });
    const { deptName } = req.body || {};
    if (typeof deptName !== "string" || !deptName.trim()) {
      return res.status(400).json({ message: "deptName 不能为空" });
    }
    const name = deptName.trim().slice(0, 50);
    const strokes = getStrokeCount(name);
    const [r] = await pool.query(
      "INSERT INTO departments (dept_name, stroke_count) VALUES (?, ?)",
      [name, strokes]
    );
    res.status(201).json({ dept_id: r.insertId, dept_name: name, stroke_count: strokes });
  })
);
// PUT / DELETE 部门 (跟原 index.js 一致, admin only)
app.put(
  "/api/departments/:id",
  authenticate,
  asyncHandler(async (req, res) => {
    if (req.userType !== "admin") return res.status(403).json({ message: "Forbidden" });
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ message: "Invalid dept id" });
    }
    const { errors, cleaned } = validateDepartmentPayload(req.body);
    if (errors.length) return res.status(400).json({ message: errors.join("; ") });
    const strokes = getStrokeCount(cleaned.deptName);
    const [result] = await pool.query(
      "UPDATE departments SET dept_name=?, stroke_count=? WHERE dept_id=?",
      [cleaned.deptName, strokes, id]
    );
    if (result.affectedRows === 0) {
      return res.status(404).json({ message: "Department not found" });
    }
    res.json({ dept_id: id, dept_name: cleaned.deptName, stroke_count: strokes });
  })
);

app.delete(
  "/api/departments/:id",
  authenticate,
  asyncHandler(async (req, res) => {
    if (req.userType !== "admin") return res.status(403).json({ message: "Forbidden" });
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ message: "Invalid dept id" });
    }
    const [deptRows] = await pool.query(
      "SELECT dept_name FROM departments WHERE dept_id=?",
      [id]
    );
    if (!deptRows.length) {
      return res.status(404).json({ message: "Department not found" });
    }
    const deptName = deptRows[0].dept_name;
    // 级联删: 部门 + 该部门所有员工. 包在事务里, 失败时回滚
    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();
      const [empResult] = await connection.query(
        "DELETE FROM employees WHERE department=?",
        [deptName]
      );
      const empDeleted = empResult.affectedRows;
      const [deptResult] = await connection.query(
        "DELETE FROM departments WHERE dept_id=?",
        [id]
      );
      if (deptResult.affectedRows === 0) {
        await connection.rollback();
        return res.status(404).json({ message: "Department not found" });
      }
      await connection.commit();
      res.json({
        success: true,
        deleted_employees: empDeleted,
        message: empDeleted > 0
          ? `已删除「${deptName}」及其下 ${empDeleted} 名员工`
          : `已删除「${deptName}」`,
      });
    } catch (err) {
      await connection.rollback();
      throw err;
    } finally {
      connection.release();
    }
  })
);

// 统计 (dept_lead 只看自己部门的)
app.get(
  "/api/stats",
  authenticate,
  asyncHandler(async (req, res) => {
    let deptFilter = "";
    const params = [];
    if (req.userRole === "dept_lead") {
      const [emp] = await pool.query("SELECT department FROM employees WHERE id=?", [req.userId]);
      if (emp[0]?.department) { deptFilter = "WHERE department = ?"; params.push(emp[0].department); }
    }
    const [[totalRow]] = await pool.query(`SELECT COUNT(*) AS total FROM employees ${deptFilter}`, params);
    const [[salaryRow]] = await pool.query(`SELECT AVG(salary) AS avgSalary FROM employees ${deptFilter}`, params);
    const [deptRows] = await pool.query(
      `SELECT department AS label, COUNT(*) AS value FROM employees ${deptFilter} GROUP BY department`, params
    );
    const [genderRows] = await pool.query(
      `SELECT gender AS label, COUNT(*) AS value FROM employees ${deptFilter} GROUP BY gender`, params
    );
    res.json({
      total: totalRow.total,
      avgSalary: salaryRow.avgSalary || 0,
      departments: deptRows,
      genders: genderRows,
    });
  })
);

// 当前用户菜单 (RBAC)
app.get(
  "/api/menu",
  authenticate,
  asyncHandler(async (req, res) => {
    const items = await menuDao.findByUser(req.userType, req.userId);
    res.json({ items });
  })
);

// 角色路由 (Task 4.1)
app.use("/api/roles", require("./routes/role-routes"));

// 全量菜单 (分配菜单 UI 用, 跟 /api/roles/:id 不冲突)
const roleDaoForMenus = require("./daos/role-dao");
app.get("/api/admin/menus", authenticate, asyncHandler(async (req, res) => {
  if (req.userRole !== "super_admin" && req.userRole !== "admin") {
    return res.status(403).json({ message: "Forbidden" });
  }
  res.json({ items: await roleDaoForMenus.findAllMenus() });
}));

// 审批路由 (Task 5.1)
app.use("/api/approvals", require("./routes/approval-routes"));
app.use("/api/notifications", require("./routes/notification-routes"));

// 用户角色列表 (供 users.html 用)
app.get(
  "/api/admin/users",
  authenticate,
  asyncHandler(async (req, res) => {
    if (req.userType !== "admin" && req.role !== "super_admin" && req.role !== "admin") {
      return res.status(403).json({ message: "Forbidden" });
    }
    const [rows] = await pool.query(
      `SELECT e.id, e.name, e.department, e.title,
              GROUP_CONCAT(DISTINCT r.code ORDER BY r.id SEPARATOR ',') AS roles,
              GROUP_CONCAT(DISTINCT r.name ORDER BY r.id SEPARATOR ',') AS role_names
       FROM employees e
       LEFT JOIN user_roles ur ON ur.user_type='employee' AND ur.user_id=e.id
       LEFT JOIN roles r ON r.id=ur.role_id
       GROUP BY e.id
       ORDER BY e.id`
    );
    // 也加 admin
    const [adminRows] = await pool.query(
      `SELECT a.id, a.name, '' AS department, '' AS title,
              GROUP_CONCAT(DISTINCT r.code ORDER BY r.id SEPARATOR ',') AS roles,
              GROUP_CONCAT(DISTINCT r.name ORDER BY r.id SEPARATOR ',') AS role_names
       FROM admins a
       LEFT JOIN user_roles ur ON ur.user_type='admin' AND ur.user_id=a.id
       LEFT JOIN roles r ON r.id=ur.role_id
       GROUP BY a.id`
    );
    res.json({ items: [...adminRows, ...rows] });
  })
);

// Bug 6: 给单个用户分配角色 (替代该用户所有现有角色).
// 串联联动: 撤销 hr/dept_lead 角色时, 自动把员工的 title 清空, 让员工列表里看到"未分配".
app.put(
  "/api/admin/users/:type/:id/roles",
  authenticate,
  asyncHandler(async (req, res) => {
    if (req.userType !== "admin" && req.role !== "super_admin" && req.role !== "admin") {
      return res.status(403).json({ message: "Forbidden" });
    }
    const { type, id } = req.params;
    if (!["admin", "employee"].includes(type)) {
      return res.status(400).json({ message: "type 必须是 admin 或 employee" });
    }
    const codes = Array.isArray(req.body?.role_codes) ? req.body.role_codes : null;
    if (!codes) return res.status(400).json({ message: "role_codes 必须是数组" });
    if (!codes.length) return res.status(400).json({ message: "至少要保留一个角色" });

    // 校验 role_code 全部存在
    const [roleRows] = await pool.query(
      `SELECT id, code FROM roles WHERE code IN (${codes.map(() => "?").join(",")})`,
      codes
    );
    if (roleRows.length !== codes.length) {
      return res.status(400).json({ message: "包含不存在的角色代码" });
    }
    const roleIdByCode = Object.fromEntries(roleRows.map((r) => [r.code, r.id]));

    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();
      // 看旧的 role 集合, 用来判断 title 是否要清空 (员工才需要)
      const [oldRows] = await conn.query(
        `SELECT r.code FROM user_roles ur JOIN roles r ON r.id=ur.role_id
         WHERE ur.user_type=? AND ur.user_id=?`,
        [type, id]
      );
      const oldCodes = new Set(oldRows.map((r) => r.code));
      const newCodes = new Set(codes);

      await conn.query(`DELETE FROM user_roles WHERE user_type=? AND user_id=?`, [type, id]);
      for (const code of codes) {
        await conn.query(
          `INSERT INTO user_roles (user_type, user_id, role_id) VALUES (?, ?, ?)`,
          [type, id, roleIdByCode[code]]
        );
      }

      // title ↔ roles 联动 (Fix A.1): 角色集合变化时, title 按 hr > dept_lead > null 优先级自动同步
      //   - 撤销 hr/dept_lead -> 清空 title (原行为)
      //   - 授予 hr -> title="HR 主管"; 授予 dept_lead (无 hr) -> title="部门主管"
      //   - 只有 title 实际变化时才 UPDATE + 设置 titleCleared/titleSet (避免无意义写和错误 toast)
      //   - admin 没有 title 字段, 跳过
      if (type === "employee") {
        const hasHr = newCodes.has("hr");
        const hasDept = newCodes.has("dept_lead");
        const desiredTitle = hasHr ? "HR 主管" : hasDept ? "部门主管" : null;
        const [curRows] = await conn.query(`SELECT title FROM employees WHERE id=?`, [id]);
        const cur = curRows[0];
        const currentTitle = cur?.title ?? null;
        if (currentTitle !== desiredTitle) {
          await conn.query(`UPDATE employees SET title=? WHERE id=?`, [desiredTitle, id]);
        }
        await conn.commit();
        const titleChanged = currentTitle !== desiredTitle;
        res.json({
          success: true,
          titleCleared: titleChanged && desiredTitle === null,
          titleSet: titleChanged && desiredTitle !== null ? desiredTitle : null
        });
      } else {
        await conn.commit();
        res.json({ success: true });
      }
    } catch (e) {
      await conn.rollback();
      throw e;
    } finally {
      conn.release();
    }
  })
);

// 角色下拉列表 (分配角色 UI 用)
app.get(
  "/api/admin/roles",
  authenticate,
  asyncHandler(async (req, res) => {
    if (req.userType !== "admin" && req.role !== "super_admin" && req.role !== "admin") {
      return res.status(403).json({ message: "Forbidden" });
    }
    const [rows] = await pool.query(`SELECT id, code, name FROM roles ORDER BY id`);
    res.json({ items: rows });
  })
);

// 兜底错误处理
app.use((err, req, res, _next) => {
  if (err && err.code === "ER_DUP_ENTRY") {
    const sqlMsg = String(err.sqlMessage || err.message || "");
    if (sqlMsg.includes("uniq_phone")) return res.status(400).json({ message: "该手机号已被占用" });
    if (sqlMsg.includes("uniq_dept_name")) return res.status(400).json({ message: "该部门已存在" });
    if (sqlMsg.includes("PRIMARY")) return res.status(400).json({ message: "该账号已存在" });
    return res.status(400).json({ message: "数据冲突" });
  }
  if (err && (err.type === "entity.too.large" || err.status === 413)) {
    return res.status(413).json({ message: "文件过大, 请控制在 5MB 以内" });
  }
  console.error("[error]", req.method, req.path, err);
  res.status(500).json({ message: err.message || "Internal server error" });
});

app.get("/", (req, res) => {
  res.redirect("/login.html");
});

const PORT = Number(process.env.PORT) || 3000;

// 启动时: 把仍是明文的密码升级为 scrypt 哈希
async function upgradeLegacyPasswords() {
  for (const table of ["admins", "employees"]) {
    const [rows] = await pool.query(`SELECT id, password FROM ${table}`);
    for (const row of rows) {
      if (row.password && typeof row.password === "string" && !row.password.includes(":")) {
        const hashed = hashPassword(row.password);
        await pool.query(`UPDATE ${table} SET password=? WHERE id=?`, [hashed, row.id]);
        console.log(`[init] upgraded ${table}.${row.id} password`);
      }
    }
  }
}

(async () => {
  try {
    await upgradeLegacyPasswords();
  } catch (err) {
    console.error("[init] failed to upgrade passwords:", err.message);
  }
  app.listen(PORT, () => {
    console.log(`Server running at http://localhost:${PORT}`);
  });
})();
