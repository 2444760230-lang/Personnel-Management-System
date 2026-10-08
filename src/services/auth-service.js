// 登录 + token 颁发. 整合到 RBAC: 登录时把 user.roles 一并写入 token 记录.
// 注: 当前对外行为跟原 index.js 一致, 仅在查 user 时顺便取 role. 失败仍按原版 401.
const { pool } = require("../config/db");
const { verifyPassword } = require("../utils/crypto");
const { create } = require("./token-store");

async function login(account, password) {
  // 先 admin 表
  const [admins] = await pool.query(
    `SELECT a.id, a.name, a.password,
            (SELECT r.code FROM user_roles ur JOIN roles r ON r.id=ur.role_id
             WHERE ur.user_type='admin' AND ur.user_id=a.id LIMIT 1) AS role_code
     FROM admins a WHERE a.id=?`,
    [account]
  );
  if (admins.length && verifyPassword(password, admins[0].password)) {
    const a = admins[0];
    return issueToken({
      id: a.id, name: a.name, userType: "admin",
      role: a.role_code || "super_admin",  // 没绑角色时默认 super_admin (单 admin 系统)
    });
  }
  // 再 employee 表
  const [emps] = await pool.query(
    `SELECT e.id, e.name, e.password,
            (SELECT r.code FROM user_roles ur JOIN roles r ON r.id=ur.role_id
             WHERE ur.user_type='employee' AND ur.user_id=e.id LIMIT 1) AS role_code
     FROM employees e WHERE e.id=?`,
    [account]
  );
  if (emps.length && verifyPassword(password, emps[0].password)) {
    const e = emps[0];
    return issueToken({
      id: e.id, name: e.name, userType: "employee", employeeId: e.id,
      role: e.role_code || "staff",
    });
  }
  return null;
}

function issueToken(user) {
  const token = create(user);
  return {
    token,
    user: {
      id: user.id,
      username: user.name,
      role: user.role,
      userType: user.userType,
      employeeId: user.employeeId,
    },
  };
}

module.exports = { login };
