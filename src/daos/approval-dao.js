// 审批模块 DAO. JSON 字段读写直接由 mysql2 处理, 业务层用 typeof === 'string' 兜底解析.
const { pool } = require("../config/db");

async function findChainByCode(code) {
  const [rows] = await pool.query(
    "SELECT * FROM approval_chains WHERE code=? AND enabled=1", [code]
  );
  return rows[0] || null;
}

async function insertRequest(req) {
  const [r] = await pool.query(
    `INSERT INTO leave_requests
       (user_type, user_id, type, title, start_at, end_at, duration_hours, reason,
        chain_snapshot, approvals, status, current_level)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', 1)`,
    [req.userType, req.userId, req.type, req.title, req.startAt, req.endAt,
     req.durationHours, req.reason || null,
     JSON.stringify(req.chainSnapshot), JSON.stringify(req.approvals || [])]
  );
  return r.insertId;
}

async function findById(id) {
  const [rows] = await pool.query("SELECT * FROM leave_requests WHERE id=?", [id]);
  return rows[0] || null;
}

async function findPagedByUser({ userType, userId, status, limit, offset }) {
  const where = ["user_type=?", "user_id=?"];
  const params = [userType, userId];
  if (status) { where.push("status=?"); params.push(status); }
  const [rows] = await pool.query(
    `SELECT * FROM leave_requests WHERE ${where.join(" AND ")}
     ORDER BY created_at DESC LIMIT ? OFFSET ?`,
    [...params, limit, offset]
  );
  return rows;
}

// 简化: 拉所有 pending, 业务层再过滤
async function findTodoForUser({ limit, offset }) {
  const [rows] = await pool.query(
    `SELECT * FROM leave_requests WHERE status='pending'
     ORDER BY created_at ASC LIMIT ? OFFSET ?`,
    [limit, offset]
  );
  return rows;
}

async function updateDecision(id, approvals, status, currentLevel) {
  const [r] = await pool.query(
    `UPDATE leave_requests SET approvals=?, status=?, current_level=?, updated_at=NOW()
     WHERE id=? AND status='pending'`,
    [JSON.stringify(approvals), status, currentLevel, id]
  );
  return r.affectedRows;
}

// 申请人撤回申请: status 变 withdrawn, 不走审批流
async function withdraw(id, userId, userType) {
  const [r] = await pool.query(
    `UPDATE leave_requests SET status='withdrawn', updated_at=NOW()
     WHERE id=? AND user_id=? AND user_type=? AND status='pending'`,
    [id, userId, userType]
  );
  return r.affectedRows;
}

module.exports = {
  findChainByCode, insertRequest, findById, findPagedByUser,
  findTodoForUser, updateDecision, withdraw,
};
