// 登录限流中间件. 课设场景下经常反复测不同账号, 20 次/15min 太紧.
// 放宽到 500 次/15min, 既保留基本的防爆破, 又不会因为反复测试把所有人都卡死.
const rateLimit = require("express-rate-limit");

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 500,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: "Too many login attempts, please try later" },
});

module.exports = { loginLimiter };
