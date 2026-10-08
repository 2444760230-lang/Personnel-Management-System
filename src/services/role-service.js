// 角色 service. 业务校验 (role 存在性) 在这里, DB 操作走 roleDao
const roleDao = require("../daos/role-dao");

const VALID_SCOPES = ["all", "dept", "self"];

async function list() {
  return roleDao.findAll();
}

async function get(id) {
  const r = await roleDao.findById(id);
  if (!r) {
    const e = new Error("Role not found");
    e.status = 404;
    throw e;
  }
  // 角色详情顺便带回已绑定的菜单 id 列表, 前端分配菜单 UI 一次拉够
  const menus = await roleDao.findMenusByRoleId(id);
  return { ...r, menus };
}

async function create({ code, name, data_scope, remark }) {
  if (!code || !name) {
    const e = new Error("code 和 name 必填");
    e.status = 400;
    throw e;
  }
  if (!VALID_SCOPES.includes(data_scope)) {
    const e = new Error(`data_scope 必须是 ${VALID_SCOPES.join("/")} 之一`);
    e.status = 400;
    throw e;
  }
  // code 全局唯一, 重复时直接 409
  const exists = await roleDao.findByCode(code);
  if (exists) {
    const e = new Error(`角色代码 ${code} 已存在`);
    e.status = 409;
    throw e;
  }
  const id = await roleDao.insert({ code, name, data_scope, remark: remark || null });
  return await roleDao.findById(id);
}

async function remove(id) {
  const r = await roleDao.findById(id);
  if (!r) {
    const e = new Error("Role not found");
    e.status = 404;
    throw e;
  }
  // 保护 4 个内置角色: super_admin / hr / dept_lead / staff 不能删 (代码写死)
  if (["super_admin", "hr", "dept_lead", "staff"].includes(r.code)) {
    const e = new Error(`内置角色 ${r.code} 不可删除`);
    e.status = 403;
    throw e;
  }
  // 还要检查是否还有用户在用
  const { pool } = require("../config/db");
  const [u] = await pool.query("SELECT COUNT(*) AS n FROM user_roles WHERE role_id=?", [id]);
  if (u[0].n > 0) {
    const e = new Error(`仍有 ${u[0].n} 个用户绑定了此角色, 请先解除绑定`);
    e.status = 400;
    throw e;
  }
  // 删 role 会级联删 role_menus (FK ON DELETE CASCADE)
  await roleDao.remove(id);
  return { success: true };
}

async function setMenus(id, menuIds) {
  if (!Array.isArray(menuIds)) {
    const e = new Error("menuIds 必须是数组");
    e.status = 400;
    throw e;
  }
  const r = await roleDao.findById(id);
  if (!r) {
    const e = new Error("Role not found");
    e.status = 404;
    throw e;
  }
  await roleDao.setMenus(id, menuIds);
  return { success: true };
}

module.exports = { list, get, create, remove, setMenus };
