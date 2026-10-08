// 员工/部门查询 + 校验 helper. 跟原 index.js 行为一致, 1:1 搬过来.
// 之所以放 utils/ 而不是 dao/: 这些函数拼 SQL 字符串但不做 IO, 是纯函数.

const EMPLOYEE_COLUMNS_E = "e.id, e.name, e.gender, e.age, e.phone, e.department, e.title, e.salary, e.hire_date, e.birth_date";

// 把前端的 order 字段映射到真实列名, 同时做白名单防 SQL 注入
const ORDER_FIELD_MAP = {
  id: "id",
  name: "name",
  gender: "gender",
  age: "age",
  phone: "phone",
  department: "__DEPARTMENT_STROKE__", // 占位, 在 buildEmployeeOrder 里特判
  title: "title",
  salary: "salary",
  hireDate: "hire_date",
  hire_date: "hire_date",
  birthDate: "birth_date",
  birth_date: "birth_date"
};

// 只存当前 7 个部门用到的首字. 新加部门如果首字不在这里, 自动落到 9999
const STROKE_COUNT_MAP = {
  人: 2,  市: 5,  产: 6,  设: 6,  运: 6,  技: 7,  财: 9
};

function getStrokeCount(name) {
  if (!name) return 9999;
  const ch = String(name).charAt(0);
  return STROKE_COUNT_MAP[ch] ?? 9999;
}

function buildEmployeeFilters(query) {
  const search = (query.search || "").trim();
  const department = (query.department || "").trim();
  const where = [];
  const params = [];
  if (search) {
    // 转义 % 和 _, 避免被当作通配符
    const escaped = search.replace(/[\\%_]/g, (m) => "\\" + m);
    const like = `%${escaped}%`;
    where.push("(name LIKE ? OR phone LIKE ? OR title LIKE ?)");
    params.push(like, like, like);
  }
  if (department) {
    where.push("department = ?");
    params.push(department);
  }
  const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";
  return { whereSql, params };
}

function buildEmployeeOrder(query) {
  const raw = (query.order || "").trim();
  const sort = (query.sort || "").toLowerCase() === "desc" ? "DESC" : "ASC";
  const column = ORDER_FIELD_MAP[raw];
  if (!column) return { orderSql: "", column: null, sort: null };
  // "所属部门"特殊: 按 departments.stroke_count 升序排, 笔画数相同的再按部门名 utf-8 二级排
  if (raw === "department") {
    const orderSql =
      `ORDER BY (SELECT d.stroke_count FROM departments d WHERE d.dept_name = e.department LIMIT 1) ${sort}, ` +
      `e.department ${sort}`;
    return { orderSql, column: raw, sort };
  }
  // "登录账号" 按整体 id 字符串升序/降序排 (HR472001 → HR472002 → ... → HR472019)
  // 用户明确要求整体排, 不再按末位数字
  return { orderSql: `ORDER BY ${column} ${sort}`, column: raw, sort };
}

function validateEmployeePayload(data, { partial = false } = {}) {
  const errors = [];
  const cleaned = {};
  if (!partial || "name" in data) {
    if (typeof data.name !== "string" || !data.name.trim()) {
      errors.push("name 不能为空");
    } else {
      cleaned.name = data.name.trim().slice(0, 50);
    }
  }
  if ("gender" in data) {
    const g = (data.gender || "").toString().trim();
    if (g && !["男", "女", "其他"].includes(g)) {
      errors.push("gender 取值必须为 男 / 女 / 其他");
    } else {
      cleaned.gender = g || null;
    }
  }
  if ("age" in data) {
    if (data.age === null || data.age === "" || data.age === undefined) {
      cleaned.age = null;
    } else {
      const age = Number(data.age);
      if (!Number.isInteger(age) || age < 18 || age > 65) {
        errors.push("age 必须为 18-65 的整数");
      } else {
        cleaned.age = age;
      }
    }
  } else if (!partial) {
    cleaned.age = null;
  }
  if ("phone" in data) {
    const phone = (data.phone || "").toString().trim();
    if (phone && !/^1[3-9]\d{9}$/.test(phone)) {
      errors.push("phone 必须为合法的 11 位手机号");
    } else {
      cleaned.phone = phone || null;
    }
  }
  if ("department" in data) {
    cleaned.department = (data.department || "").toString().trim().slice(0, 50) || null;
  }
  if ("title" in data) {
    cleaned.title = (data.title || "").toString().trim().slice(0, 50) || null;
  }
  if ("salary" in data) {
    if (data.salary === null || data.salary === "" || data.salary === undefined) {
      cleaned.salary = null;
    } else {
      const salary = Number(data.salary);
      if (!Number.isFinite(salary) || salary < 0) {
        errors.push("salary 必须为非负数");
      } else {
        cleaned.salary = salary;
      }
    }
  } else if (!partial) {
    cleaned.salary = null;
  }
  if ("hireDate" in data) {
    const d = data.hireDate;
    if (d && !/^\d{4}-\d{2}-\d{2}$/.test(d)) {
      errors.push("hireDate 必须为 YYYY-MM-DD");
    } else {
      cleaned.hireDate = d || null;
    }
  }
  if ("birthDate" in data) {
    const d = data.birthDate;
    if (d && !/^\d{4}-\d{2}-\d{2}$/.test(d)) {
      errors.push("birthDate 必须为 YYYY-MM-DD");
    } else {
      cleaned.birthDate = d || null;
    }
  }
  return { errors, cleaned };
}

function validateDepartmentPayload(data) {
  const errors = [];
  const cleaned = {};
  if (typeof data.deptName !== "string" || !data.deptName.trim()) {
    errors.push("deptName 不能为空");
  } else {
    cleaned.deptName = data.deptName.trim().slice(0, 50);
  }
  return { errors, cleaned };
}

module.exports = {
  EMPLOYEE_COLUMNS_E,
  ORDER_FIELD_MAP, STROKE_COUNT_MAP, getStrokeCount,
  buildEmployeeFilters, buildEmployeeOrder,
  validateEmployeePayload, validateDepartmentPayload,
};
