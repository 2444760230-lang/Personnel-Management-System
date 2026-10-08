// 角色 DAO + 角色-菜单 关联
const { pool } = require("../config/db");

async function findAll() {
  const [rows] = await pool.query("SELECT * FROM roles ORDER BY id");
  return rows;
}

async function findAllMenus() {
  const [rows] = await pool.query("SELECT * FROM menus ORDER BY parent_id, sort_order");
  return rows;
}

async function findById(id) {
  const [rows] = await pool.query("SELECT * FROM roles WHERE id=?", [id]);
  return rows[0] || null;
}

async function findByCode(code) {
  const [rows] = await pool.query("SELECT * FROM roles WHERE code=?", [code]);
  return rows[0] || null;
}

async function findMenusByRoleId(roleId) {
  const [rows] = await pool.query(
    `SELECT m.* FROM role_menus rm
     JOIN menus m ON m.id=rm.menu_id
     WHERE rm.role_id=? ORDER BY m.sort_order`,
    [roleId]
  );
  return rows;
}

async function insert({ code, name, data_scope, remark }) {
  const [r] = await pool.query(
    "INSERT INTO roles (code, name, data_scope, remark) VALUES (?, ?, ?, ?)",
    [code, name, data_scope, remark]
  );
  return r.insertId;
}

async function remove(id) {
  const [r] = await pool.query("DELETE FROM roles WHERE id=?", [id]);
  return r.affectedRows;
}

async function setMenus(roleId, menuIds) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    await conn.query("DELETE FROM role_menus WHERE role_id=?", [roleId]);
    if (menuIds.length) {
      const values = menuIds.map((mid) => [roleId, mid]);
      await conn.query("INSERT INTO role_menus (role_id, menu_id) VALUES ?", [values]);
    }
    await conn.commit();
  } catch (e) { await conn.rollback(); throw e; }
  finally { conn.release(); }
}

module.exports = { findAll, findById, findByCode, findMenusByRoleId, findAllMenus, insert, remove, setMenus };
