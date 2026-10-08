// Bearer token 鉴权, 把 req.user / req.employeeId / req.userRole 挂上去
const { tokenStore } = require("../services/token-store");

function authenticate(req, res, next) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  const record = tokenStore.get(token);
  if (!record || record.expiresAt < Date.now()) {
    if (record) tokenStore.delete(token);
    return res.status(401).json({ message: "Unauthorized" });
  }
  req.userId = record.userId;
  req.userType = record.userType;     // 'admin' | 'employee'
  req.userRole = record.role;         // 兼容旧字段: super_admin / hr / dept_lead / staff
  req.employeeId = record.employeeId || null;
  next();
}

module.exports = { authenticate };
