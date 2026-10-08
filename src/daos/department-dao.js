const { pool } = require("../config/db");

// 把前端传过来的 order 字段映射到真实列名, 同时做白名单防 SQL 注入
const ORDER_FIELD_MAP = {
  dept_id: "d.dept_id",
  dept_name: "d.dept_name",
  member_count: "member_count",
};
// 部门名称特殊: 按 stroke_count (笔画) 排序, 笔画相同的再按 utf-8 二级排
const DEPARTMENT_NAME_ORDER_SQL = {
  ASC: "ORDER BY d.stroke_count ASC, d.dept_name ASC",
  DESC: "ORDER BY d.stroke_count DESC, d.dept_name DESC",
};

async function findAll({ order, sort } = {}) {
  // 默认按 dept_id 升序, 与修改前行为一致
  let orderSql = "ORDER BY d.dept_id ASC";
  const field = ORDER_FIELD_MAP[order];
  if (field) {
    const direction = String(sort).toLowerCase() === "desc" ? "DESC" : "ASC";
    if (order === "dept_name") {
      orderSql = DEPARTMENT_NAME_ORDER_SQL[direction];
    } else {
      orderSql = `ORDER BY ${field} ${direction}`;
    }
  }
  const [rows] = await pool.query(
    `SELECT d.dept_id, d.dept_name, d.stroke_count,
            COUNT(e.id) AS member_count
     FROM departments d
     LEFT JOIN employees e ON e.department = d.dept_name
     GROUP BY d.dept_id, d.dept_name, d.stroke_count
     ${orderSql}`
  );
  return rows;
}

async function findById(id) {
  const [rows] = await pool.query("SELECT * FROM departments WHERE dept_id=?", [id]);
  return rows[0] || null;
}

async function insert(name) {
  const [r] = await pool.query("INSERT INTO departments (dept_name) VALUES (?)", [name]);
  return r.insertId;
}

async function update(id, name) {
  const [r] = await pool.query("UPDATE departments SET dept_name=? WHERE dept_id=?", [name, id]);
  return r.affectedRows;
}

async function remove(id) {
  const [r] = await pool.query("DELETE FROM departments WHERE dept_id=?", [id]);
  return r.affectedRows;
}

module.exports = { findAll, findById, insert, update, remove };
