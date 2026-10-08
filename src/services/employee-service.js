// 员工业务层. 跟原 index.js 行为一致: 列表/创建/更新/删除, 不引入 RBAC dataScope 过滤
// (渐进式接入: RBAC 中间件已经存在, 但 dataScope 行为留到后续 task 完整验证)
const crypto = require("crypto");
const { pool } = require("../config/db");
const empDao = require("../daos/employee-dao");
const { buildEmployeeOrder } = require("../utils/query-helpers");

const EMPLOYEE_FIELDS = ["name", "gender", "age", "phone", "department", "title", "salary", "hireDate", "birthDate"];
// HR 主管是唯一职位, 当这个职位被改掉且无人替补时, 提醒超管指派新 HR 主管
const HR_SUPERVISOR_TITLE = "HR 主管";

function pick(body) {
  const out = {};
  for (const k of EMPLOYEE_FIELDS) if (k in body) out[k] = body[k];
  return out;
}

// 分配下一个 HR47xxxx id, 用 SELECT MAX + 探测避免主键冲突
async function allocateNextId(conn) {
  const c = conn || pool;
  const [[{ maxNum }]] = await c.query(
    "SELECT COALESCE(MAX(CAST(SUBSTRING(id, 5) AS UNSIGNED)), 2000) AS maxNum FROM employees WHERE id LIKE 'HR47%'"
  );
  const base = Number(maxNum) + 1;
  for (let i = 0; i < 5; i++) {
    const cand = `HR47${String(base + i).padStart(4, "0")}`;
    const [[row]] = await c.query("SELECT 1 AS hit FROM employees WHERE id=? LIMIT 1", [cand]);
    if (!row) return cand;
  }
  return `HR47${String(base + 5).padStart(4, "0")}`;
}

async function listPaged(query) {
  const limit = Math.min(parseInt(query.pageSize) || 10, 100);
  const offset = ((parseInt(query.page) || 1) - 1) * limit;
  // 兼容前端 URLSearchParams 把空字段也编码的情况:
  //   query.department = "技术部"        -> 筛该部门
  //   query.department = "__unassigned__" -> 筛空部门 (前端"未分配"哨兵)
  //   query.department = "" / undefined   -> 不过滤
  let department;
  if (query.department === "__unassigned__") department = "";
  else if (query.department) department = query.department;
  else department = undefined;
  // 排序: 前端传 order + sort (order=id/name/department/title/salary..., sort=asc/desc).
  // 旧代码把 orderSql 写死成 "", 导致点击列头排序一直没生效. 现在用 buildEmployeeOrder 真正拼出来.
  const { orderSql } = buildEmployeeOrder(query);
  const finalOrder = orderSql || "ORDER BY id ASC";
  const filters = { search: query.search, department };
  const items = await empDao.findPaged({ ...filters, orderSql: finalOrder, limit, offset });
  const total = await empDao.count(filters);
  return { items, total, page: Number(query.page) || 1, pageSize: limit };
}

async function findById(id) {
  return await empDao.findById(id);
}

async function create(body) {
  const data = pick(body);
  if (!data.name) {
    const e = new Error("name 不能为空");
    e.status = 400;
    throw e;
  }
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const newId = await allocateNextId(conn);
    const salt = crypto.randomBytes(16).toString("hex");
    const hash = crypto.scryptSync("123456", salt, 64).toString("hex");
    const password = `${salt}:${hash}`;
    await empDao.insert(conn, { id: newId, password, ...data });
    // 同步绑定 staff 角色 (RBAC 接入)
    await conn.query(
      `INSERT IGNORE INTO user_roles (user_type, user_id, role_id)
       SELECT 'employee', ?, id FROM roles WHERE code='staff'`,
      [newId]
    );
    await conn.commit();
    return await empDao.findById(newId);
  } catch (e) {
    await conn.rollback();
    throw e;
  } finally {
    conn.release();
  }
}

async function update(id, body) {
  const data = pick(body);
  // 只把"实际提供"的字段塞进 SET, 避免 PUT 部分字段时把其他列写成 NULL
  // (前端编辑时多数情况下只改一两个字段)
  const fields = {};
  if (data.name !== undefined) fields.name = data.name;
  if (data.gender !== undefined) fields.gender = data.gender;
  if (data.age !== undefined) fields.age = data.age;
  if (data.phone !== undefined) fields.phone = data.phone;
  if (data.department !== undefined) fields.department = data.department;
  if (data.title !== undefined) fields.title = data.title;
  if (data.salary !== undefined) fields.salary = data.salary;
  if (data.hireDate !== undefined) fields.hire_date = data.hireDate;
  if (data.birthDate !== undefined) fields.birth_date = data.birthDate;
  if (Object.keys(fields).length === 0) {
    return await empDao.findById(id);
  }
  const conn = await pool.getConnection();
  let old = null;
  let titleRolesSynced = { added: [], removed: [] };
  try {
    await conn.beginTransaction();
    // 改 title 之前先看一眼原值, 用来判断 HR 主管职位是否空缺
    old = await empDao.findById(id);
    await empDao.update(conn, id, fields);
    // title ↔ roles 联动 (Fix A.2): title 字段变化时, 按 TITLE_ROLE_MAP 同步 user_roles
    //   - "HR 主管"   → add hr,         remove dept_lead
    //   - "部门主管"  → add dept_lead,  remove hr
    //   - 其他 / 空   → remove hr + dept_lead (staff 始终保留)
    // 不动 super_admin (employee.user_type 不会持有, 在 admins 表)
    // 不补 staff (create 时已绑, remove 时连 user_roles 一起删, 当前 update 路径不会让 count=0)
    const TITLE_ROLE_MAP = {
      "HR 主管":  { add: "hr",        remove: ["dept_lead"] },
      "部门主管": { add: "dept_lead", remove: ["hr"] }
    };
    const added = [];
    const removed = [];
    if (fields.title !== undefined) {
      const sync = TITLE_ROLE_MAP[fields.title] || { add: null, remove: ["hr", "dept_lead"] };
      if (sync.add) {
        const [roleRows] = await conn.query("SELECT id FROM roles WHERE code=?", [sync.add]);
        if (roleRows[0]) {
          const [exists] = await conn.query(
            `SELECT 1 FROM user_roles WHERE user_type='employee' AND user_id=? AND role_id=?`,
            [id, roleRows[0].id]
          );
          if (!exists.length) {
            await conn.query(
              `INSERT INTO user_roles (user_type,user_id,role_id) VALUES ('employee',?,?)`,
              [id, roleRows[0].id]
            );
            added.push(sync.add);
          }
        }
      }
      if (sync.remove.length) {
        const placeholders = sync.remove.map(() => "?").join(",");
        const [currentRoleRows] = await conn.query(
          `SELECT r.code FROM user_roles ur
           JOIN roles r ON r.id = ur.role_id
           WHERE ur.user_type='employee' AND ur.user_id=? AND r.code IN (${placeholders})`,
          [id, ...sync.remove]
        );
        const currentRemoveCodes = currentRoleRows.map(r => r.code);
        if (currentRemoveCodes.length) {
          const delPlaceholders = currentRemoveCodes.map(() => "?").join(",");
          await conn.query(
            `DELETE ur FROM user_roles ur
             JOIN roles r ON r.id = ur.role_id
             WHERE ur.user_type='employee' AND ur.user_id=? AND r.code IN (${delPlaceholders})`,
            [id, ...currentRemoveCodes]
          );
          removed.push(...currentRemoveCodes);
        }
      }
    }
    titleRolesSynced = { added, removed };
    await conn.commit();
  } catch (e) {
    await conn.rollback();
    throw e;
  } finally {
    conn.release();
  }
  const updated = await empDao.findById(id);

  // Bug 2: HR 主管唯一性提醒. 改掉了原 HR 主管的职位 + 现在无人占位 -> 返回 hrSupervisorVacant 让前端弹窗
  let hrSupervisorVacant = false;
  const wasHrSupervisor = old && old.title === HR_SUPERVISOR_TITLE;
  const becomesNotHrSupervisor =
    fields.title !== undefined && fields.title !== HR_SUPERVISOR_TITLE;
  if (wasHrSupervisor && becomesNotHrSupervisor) {
    const [rows] = await pool.query(
      "SELECT COUNT(*) AS n FROM employees WHERE title = ? AND id != ?",
      [HR_SUPERVISOR_TITLE, id]
    );
    if (rows[0].n === 0) hrSupervisorVacant = true;
  }
  return hrSupervisorVacant
    ? { ...updated, hrSupervisorVacant: true, titleRolesSynced }
    : { ...updated, titleRolesSynced };
}

async function remove(id) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    await conn.query("DELETE FROM user_roles WHERE user_type='employee' AND user_id=?", [id]);
    await empDao.remove(id);
    await conn.commit();
  } catch (e) {
    await conn.rollback();
    throw e;
  } finally {
    conn.release();
  }
}

module.exports = { listPaged, findById, create, update, remove, allocateNextId };
