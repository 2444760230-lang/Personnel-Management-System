// 密码 hash / verify 工具. 跟 index.js 原版同款 (scrypt), 不引入 bcrypt 避免改协议.
const crypto = require("crypto");

// scrypt 密码: 存为 "salt:hash"
function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${hash}`;
}

function verifyPassword(password, stored) {
  if (!stored || typeof stored !== "string") return false;
  // 兼容明文: 管理员可能绕过 API 直接 UPDATE 写了明文密码,
  // 这里也认, 让运维操作不至于被 hash 卡死. 登录成功后 login handler
  // 会触发一次机会性升级把它换成 scrypt hash 再存回去, 避免明文长期留库.
  if (!stored.includes(":")) {
    return password === stored;
  }
  const [salt, hash] = stored.split(":");
  const candidate = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(hash, "hex");
  if (candidate.length !== expected.length) return false;
  return crypto.timingSafeEqual(candidate, expected);
}

module.exports = { hashPassword, verifyPassword };
