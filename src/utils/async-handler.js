// 包装 async 路由, 统一异常 → next(err) → 全局错误中间件
module.exports = (fn) => (req, res, next) =>
  Promise.resolve(fn(req, res, next)).catch(next);
