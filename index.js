// 兼容旧启动方式: node index.js = node src/app.js
// 真正实现在 src/app.js, 该文件把所有路由 + 启动逻辑拆到 src/ 各层
// (config / daos / services / controllers / routes / middlewares / utils)
//
// 为什么要保留这个 1 行垫片:
//   1. 团队/部署脚本可能用 "node index.js" 启动, 不破坏现有调用方式
//   2. README / 文档可能引用 "index.js", 不需要全改
//   3. 老 db.config.js 也走类似兼容垫片, 整个迁移是渐进式
require("./src/app");
