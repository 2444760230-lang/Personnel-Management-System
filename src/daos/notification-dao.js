// 通知 DAO
const { pool } = require("../config/db");

async function create({ recipientType, recipientId, type, title, body, refType, refId }) {
  const [r] = await pool.query(
    `INSERT INTO notifications
     (recipient_type, recipient_id, type, title, body, ref_type, ref_id)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [recipientType, recipientId, type, title, body || null, refType || null, refId || null]
  );
  return r.insertId;
}

async function listUnread(recipientType, recipientId, limit = 20) {
  const [rows] = await pool.query(
    `SELECT * FROM notifications
     WHERE recipient_type=? AND recipient_id=? AND read_at IS NULL
     ORDER BY created_at DESC LIMIT ?`,
    [recipientType, recipientId, limit]
  );
  return rows;
}

async function countUnread(recipientType, recipientId) {
  const [r] = await pool.query(
    `SELECT COUNT(*) AS n FROM notifications
     WHERE recipient_type=? AND recipient_id=? AND read_at IS NULL`,
    [recipientType, recipientId]
  );
  return r[0].n;
}

async function markRead(id, recipientType, recipientId) {
  const [r] = await pool.query(
    `UPDATE notifications SET read_at=NOW()
     WHERE id=? AND recipient_type=? AND recipient_id=? AND read_at IS NULL`,
    [id, recipientType, recipientId]
  );
  return r.affectedRows;
}

async function markAllRead(recipientType, recipientId) {
  const [r] = await pool.query(
    `UPDATE notifications SET read_at=NOW()
     WHERE recipient_type=? AND recipient_id=? AND read_at IS NULL`,
    [recipientType, recipientId]
  );
  return r.affectedRows;
}

module.exports = { create, listUnread, countUnread, markRead, markAllRead };
