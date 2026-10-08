const { pool } = require("../config/db");

async function findByUser(userType, userId) {
  const [rows] = await pool.query(
    `SELECT m.* FROM user_roles ur
     JOIN role_menus rm ON rm.role_id = ur.role_id
     JOIN menus m ON m.id = rm.menu_id
     WHERE ur.user_type=? AND ur.user_id=?
     GROUP BY m.id
     ORDER BY m.parent_id, m.sort_order`,
    [userType, userId]
  );
  return rows;
}

module.exports = { findByUser };