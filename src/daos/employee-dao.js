// 员工档案 DAO. 所有 SQL 一处定义, 拼 WHERE 时根据 dataScope 自动加过滤
const { pool } = require("../config/db");

const COLUMNS = "id, name, gender, age, phone, department, title, salary, hire_date, birth_date";

function addDeptFilter(where, params, department) {
  // department="" 表示筛选"未分配"部门的员工 (IS NULL OR department='')
  // 用 e. 别名匹配 findPaged 里 FROM employees e
  if (department === "") {
    where.push("(e.department IS NULL OR e.department = '')");
  } else if (department) {
    where.push("e.department = ?");
    params.push(department);
  }
}

async function findById(id) {
  const [rows] = await pool.query(`SELECT ${COLUMNS} FROM employees WHERE id=?`, [id]);
  return rows[0] || null;
}

async function findPaged({ search = "", department = undefined, orderSql = "", limit, offset }) {
  const where = [];
  const params = [];
  if (search) {
    const like = `%${search.replace(/[\\%_]/g, (m) => "\\" + m)}%`;
    where.push("(name LIKE ? OR phone LIKE ? OR title LIKE ?)");
    params.push(like, like, like);
  }
  addDeptFilter(where, params, department);
  const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";
  // 加 e. alias 让 orderSql (buildEmployeeOrder 里写的 "e.department") 能解析
  const [rows] = await pool.query(
    `SELECT ${COLUMNS} FROM employees e ${whereSql} ${orderSql} LIMIT ? OFFSET ?`,
    [...params, limit, offset]
  );
  return rows;
}

async function count({ search = "", department = undefined }) {
  const where = []; const params = [];
  if (search) {
    const like = `%${search.replace(/[\\%_]/g, (m) => "\\" + m)}%`;
    where.push("(name LIKE ? OR phone LIKE ? OR title LIKE ?)");
    params.push(like, like, like);
  }
  addDeptFilter(where, params, department);
  const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";
  // FROM employees e 与 findPaged / addDeptFilter 保持一致
  const [rows] = await pool.query(`SELECT COUNT(*) AS n FROM employees e ${whereSql}`, params);
  return rows[0].n;
}

async function insert(conn, data) {
  const [r] = await conn.query(
    `INSERT INTO employees (id, name, password, gender, age, phone, department, title, salary, hire_date, birth_date)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [data.id, data.name, data.password, data.gender ?? null, data.age ?? null,
     data.phone ?? null, data.department ?? null, data.title ?? null,
     data.salary ?? null, data.hireDate ?? null, data.birthDate ?? null]
  );
  return r.insertId;
}

async function update(conn, id, fields) {
  const set = Object.keys(fields).map((k) => `${k} = ?`).join(", ");
  const vals = Object.values(fields);
  const [r] = await conn.query(`UPDATE employees SET ${set} WHERE id=?`, [...vals, id]);
  return r.affectedRows;
}

async function remove(id) {
  const [r] = await pool.query("DELETE FROM employees WHERE id=?", [id]);
  return r.affectedRows;
}

module.exports = { COLUMNS, findById, findPaged, count, insert, update, remove };
