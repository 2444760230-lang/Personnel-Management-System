// RBAC: 接口级 requirePerm('menu:code') — 校验当前用户的角色是否拥有指定菜单
// (菜单级由前端 /api/menu 驱动 sidebar; 数据级 dataScope 暂未应用, 见 app.js 注释)
const { pool } = require("../config/db");

function requirePerm(menuCode) {
  return async (req, res, next) => {
    try {
      const [rows] = await pool.query(
        `SELECT 1 FROM user_roles ur
         JOIN role_menus rm ON rm.role_id = ur.role_id
         JOIN menus m ON m.id = rm.menu_id
         WHERE ur.user_type=? AND ur.user_id=? AND m.code=?
         LIMIT 1`,
        [req.userType, req.userId, menuCode]
      );
      if (!rows.length) return res.status(403).json({ message: "Forbidden" });
      next();
    } catch (err) {
      next(err);
    }
  };
}

module.exports = { requirePerm };