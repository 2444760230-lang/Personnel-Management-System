// 简易 token 存储: token → { userId, userType, role, employeeId, expiresAt }
// 课设用 in-memory 即可, 重启清空; 真实场景用 Redis
const tokenStore = new Map();
const TOKEN_TTL_MS = 2 * 60 * 60 * 1000;
const crypto = require("crypto");

// 定期清理过期 token, 避免长时间运行后 tokenStore 越来越大
setInterval(() => {
  const now = Date.now();
  for (const [t, r] of tokenStore) {
    if (r.expiresAt < now) tokenStore.delete(t);
  }
}, 10 * 60 * 1000).unref();

function create(user, extra = {}) {
  const token = crypto.randomBytes(24).toString("hex");
  tokenStore.set(token, {
    userId: user.id,
    userType: user.userType || (user.id === "admin" ? "admin" : "employee"),
    role: user.role || "staff",
    employeeId: user.employeeId || null,
    expiresAt: Date.now() + TOKEN_TTL_MS,
    ...extra,
  });
  return token;
}

module.exports = { tokenStore, create };
