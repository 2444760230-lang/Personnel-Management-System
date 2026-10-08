// 数据库连接池, 整个应用共享一个 pool
// 配置文件由 .env 决定, 启动时 require('./config/db') 拿到 pool
//
// 注意: 之前这个文件叫 db.config.js, 留在项目根, 通过兼容垫片转发到此处,
// 后续所有新代码应该 require("../config/db") 或 require("./config/db") (按路径).
const mysql = require("mysql2/promise");
require("dotenv").config();

const pool = mysql.createPool({
  host: process.env.DB_HOST || "localhost",
  port: Number(process.env.DB_PORT) || 3306,
  user: process.env.DB_USER || "root",
  password: process.env.DB_PASSWORD || "",
  database: process.env.DB_NAME || "employee_system",
  waitForConnections: true,
  connectionLimit: Number(process.env.DB_CONNECTION_LIMIT) || 10,
  queueLimit: 0,
  charset: "utf8mb4",
  // dateStrings: 跟旧 db.config.js 保持一致, DATETIME 列返回字符串而非 Date 对象
  dateStrings: true
});

module.exports = { pool };
