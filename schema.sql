-- ============================================================================
-- 员工管理系统 — 数据库初始化脚本
-- ----------------------------------------------------------------------------
-- 用法: mysql -u root -p < schema.sql
--
-- 设计:
--   - admins 表: 只存管理员 (id='admin', name='管理员')
--   - employees 表: 存员工, id 是登录账号 (HR472xxx), password 存自己
--   - departments 表: 维护可选部门, 含 stroke_count 用于按首字笔画排序
--   - 各自表管自己的密码和身份, 没有 users 中间表
--
-- 全部 INSERT 都用 ON DUPLICATE KEY UPDATE, 重复执行不报错也不会留半截
--
-- 测试账号 (初始化完成后可用):
--   管理员: admin / admin              → 显示名 "管理员"
--   员工:   HR472001 ~ HR472018 / 123456 → 显示名 "张伟" ... "冯子墨"
-- ============================================================================

CREATE DATABASE IF NOT EXISTS employee_system DEFAULT CHARACTER SET utf8mb4;
USE employee_system;

-- ----------------------------------------------------------------------------
-- 表结构
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS admins (
  id VARCHAR(20) PRIMARY KEY,
  name VARCHAR(50) NOT NULL,
  password VARCHAR(255) NOT NULL COMMENT 'scrypt 格式: salt:hash'
);

CREATE TABLE IF NOT EXISTS employees (
  id VARCHAR(20) PRIMARY KEY COMMENT '登录账号, 如 HR472001',
  name VARCHAR(50) NOT NULL,
  password VARCHAR(255) NOT NULL COMMENT 'scrypt 格式: salt:hash',
  gender VARCHAR(10),
  age INT,
  phone VARCHAR(20),
  department VARCHAR(50),
  title VARCHAR(50),
  salary DECIMAL(10,2),
  hire_date DATE,
  birth_date DATE,
  UNIQUE INDEX uniq_phone (phone),
  INDEX idx_name (name),
  INDEX idx_department (department)
);

CREATE TABLE IF NOT EXISTS departments (
  dept_id INT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  dept_name VARCHAR(50) NOT NULL,
  stroke_count INT UNSIGNED NOT NULL DEFAULT 9999,
  UNIQUE INDEX uniq_dept_name (dept_name)
) DEFAULT CHARACTER SET utf8mb4;



-- 修复 mysql client 默认 latin1 导致的 Data too long 报错.
-- 显式声明 client 字符集与 server 一致, 让中文字节按 utf8mb4 (每字符最多 4 字节) 计算宽度.
SET NAMES utf8mb4;

INSERT INTO admins (id, name, password) VALUES
  ('admin', '管理员', 'admin')
  ON DUPLICATE KEY UPDATE name = VALUES(name);

-- 7 个部门 (含 stroke_count, 后端 STROKE_COUNT_MAP 也要对应上)
INSERT INTO departments (dept_name, stroke_count) VALUES
  ('技术部',  7),  -- 技
  ('人事部',  2),  -- 人
  ('市场部',  5),  -- 市
  ('产品部',  6),  -- 产
  ('设计部',  6),  -- 设
  ('财务部',  9),  -- 财
  ('运营部',  6)   -- 运
  ON DUPLICATE KEY UPDATE stroke_count = VALUES(stroke_count);

-- 18 个员工 (id 显式指定, 不用 AUTO_INCREMENT)
INSERT INTO employees (id, name, password, gender, age, phone, department, title, salary, hire_date, birth_date) VALUES
  ('HR472001', '张伟',   '123456', '男', 28, '13800000001', '技术部', '前端工程师',   12000, '2022-06-01', '1994-03-15'),
  ('HR472002', '李娜',   '123456', '女', 32, '13800000002', '人事部', 'HR 主管',      11000, '2021-03-15', '1989-07-22'),
  ('HR472003', '王磊',   '123456', '男', 25, '13800000003', '市场部', '市场专员',      9000, '2023-01-20', '1998-11-08'),
  ('HR472004', '陈思远', '123456', '男', 27, '13800000004', '技术部', '后端工程师',   13500, '2023-04-12', '1996-05-30'),
  ('HR472005', '林雨桐', '123456', '女', 24, '13800000005', '技术部', '前端实习生',    6000, '2025-09-01', '2001-04-12'),
  ('HR472006', '赵子轩', '123456', '男', 35, '13800000006', '技术部', '技术总监',     35000, '2019-02-20', '1984-09-25'),
  ('HR472007', '吴婧仪', '123456', '女', 29, '13800000007', '产品部', '产品经理',     18000, '2022-11-15', '1993-12-03'),
  ('HR472008', '郑昊然', '123456', '男', 31, '13800000008', '产品部', '高级产品',     22000, '2021-07-08', '1990-06-17'),
  ('HR472009', '孙佳怡', '123456', '女', 26, '13800000009', '设计部', 'UI 设计师',    14000, '2023-03-22', '1997-02-28'),
  ('HR472010', '黄子瑜', '123456', '男', 30, '13800000010', '设计部', '视觉总监',     25000, '2020-09-14', '1990-10-11'),
  ('HR472011', '周晓彤', '123456', '女', 28, '13800000011', '市场部', '市场经理',     16000, '2022-05-30', '1994-08-05'),
  ('HR472012', '吴俊杰', '123456', '男', 33, '13800000012', '市场部', 'BD 经理',      19000, '2021-08-19', '1988-04-19'),
  ('HR472013', '徐婉婷', '123456', '女', 25, '13800000013', '人事部', 'HR 专员',       8500, '2024-02-07', '1999-01-23'),
  ('HR472014', '朱嘉宁', '123456', '男', 38, '13800000014', '人事部', 'HRBP',         17000, '2018-12-01', '1980-11-14'),
  ('HR472015', '胡天阳', '123456', '男', 26, '13800000015', '财务部', '会计',         11000, '2023-08-25', '1997-07-09'),
  ('HR472016', '郭欣怡', '123456', '女', 41, '13800000016', '财务部', '财务总监',     30000, '2017-04-10', '1976-03-26'),
  ('HR472017', '唐艺凡', '123456', '男', 23, '13800000017', '运营部', '运营专员',      7500, '2025-07-01', '2002-05-04'),
  ('HR472018', '冯子墨', '123456', '男', 45, '13800000018', '运营部', 'COO',          50000, '2016-01-05', '1971-08-15')
  ON DUPLICATE KEY UPDATE name = VALUES(name);

-- ============================================================================
-- RBAC 三级权限: 角色 + 菜单 + 关联
-- ----------------------------------------------------------------------------
-- 设计:
--   roles:        角色 (super_admin / hr / dept_lead / staff)
--   menus:        菜单 (前端 sidebar 渲染用, 也代表一个功能域)
--   role_menus:   角色 <-> 菜单 多对多
--   user_roles:   用户 <-> 角色 多对多 (一个用户可多角色, 本期简化为 1 个)
--   用户身份仍然在 admins / employees 两表存; user_roles 把它们统一到 RBAC
-- ============================================================================

CREATE TABLE IF NOT EXISTS roles (
  id INT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  code VARCHAR(30) NOT NULL UNIQUE COMMENT '角色代码: super_admin / hr / dept_lead / staff',
  name VARCHAR(50) NOT NULL COMMENT '中文名: 超级管理员 / 人事HR / 部门主管 / 普通员工',
  data_scope ENUM('all','dept','self') NOT NULL DEFAULT 'all'
    COMMENT '数据权限: all=全部 / dept=本部门 / self=自己',
  remark VARCHAR(200),
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS menus (
  id INT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  code VARCHAR(50) NOT NULL UNIQUE COMMENT '前端路由唯一标识, 如 employee:list',
  name VARCHAR(50) NOT NULL,
  icon VARCHAR(50) COMMENT '前端 SVG 名字 (前端自维护映射)',
  path VARCHAR(100) NOT NULL COMMENT '前端相对路径, 如 ./employees.html',
  parent_id INT UNSIGNED COMMENT '二级菜单父 id, NULL 表示顶级',
  sort_order INT NOT NULL DEFAULT 0,
  INDEX idx_parent (parent_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 自引用 FK: 删父菜单时连同子菜单一起删, 避免悬空 parent_id
-- MySQL 8 不允许在 CREATE TABLE 同一语句里加自引用 FK, 所以分两步.
-- 用 INFORMATION_SCHEMA 探测保证 schema 整体可重复执行 (idempotent)
SET @fk_exists := (SELECT COUNT(*) FROM information_schema.TABLE_CONSTRAINTS
                   WHERE CONSTRAINT_SCHEMA = DATABASE()
                     AND TABLE_NAME = 'menus'
                     AND CONSTRAINT_NAME = 'fk_menus_parent');
SET @sql := IF(@fk_exists = 0,
  'ALTER TABLE menus ADD CONSTRAINT fk_menus_parent FOREIGN KEY (parent_id) REFERENCES menus(id) ON DELETE CASCADE',
  'DO 0');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

CREATE TABLE IF NOT EXISTS role_menus (
  role_id INT UNSIGNED NOT NULL,
  menu_id INT UNSIGNED NOT NULL,
  PRIMARY KEY (role_id, menu_id),
  FOREIGN KEY (role_id) REFERENCES roles(id) ON DELETE CASCADE,
  FOREIGN KEY (menu_id) REFERENCES menus(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 用户角色关联: user_type 区分 admin/employee, user_id 对应两表的主键
CREATE TABLE IF NOT EXISTS user_roles (
  id INT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  user_type ENUM('admin','employee') NOT NULL,
  user_id VARCHAR(20) NOT NULL COMMENT 'admins.id 或 employees.id',
  role_id INT UNSIGNED NOT NULL,
  UNIQUE KEY uniq_user_role (user_type, user_id, role_id),
  INDEX idx_user (user_type, user_id),
  FOREIGN KEY (role_id) REFERENCES roles(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ============================================================================
-- 审批模块: 请假 / 加班 / 出差 申请 + 多级审批
-- ----------------------------------------------------------------------------
-- leave_requests: 一条申请, 一个申请人, 多个审批步 (approval_chain 展开)
-- approval_chains: 审批流模板, 决定一个申请需要几级, 每级谁来批
-- 简化设计: 申请记录自身存一个 json 数组 current_approvers (存当前应批的人 ids),
--   全部 approve 后 status='approved'; 任一 reject 立刻 status='rejected'.
-- ============================================================================

CREATE TABLE IF NOT EXISTS approval_chains (
  id INT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  code VARCHAR(30) NOT NULL UNIQUE COMMENT 'leave / overtime / trip',
  name VARCHAR(50) NOT NULL,
  -- 审批步: 数组, 每步 { "level": 1, "approver_type": "dept_lead" | "hr" | "role:xxx" }
  steps JSON NOT NULL,
  enabled TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS leave_requests (
  id INT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  -- 申请人: 复用现有 admins/employees 两表, 用 (user_type, user_id) 复合
  user_type ENUM('admin','employee') NOT NULL,
  user_id VARCHAR(20) NOT NULL,
  type ENUM('leave','overtime','trip') NOT NULL COMMENT '对应 approval_chains.code',
  title VARCHAR(100) NOT NULL COMMENT '如: 请假 2026-06-20 上午 事假',
  start_at DATETIME NOT NULL,
  end_at DATETIME NOT NULL,
  duration_hours DECIMAL(6,2) COMMENT '自动计算: (end-start) 小时数',
  reason TEXT,
  -- 审批流快照: 申请时把 approval_chain.steps 抄过来, 防止以后改 chain 影响历史
  chain_snapshot JSON NOT NULL COMMENT '申请时刻的 approval_chains.steps 副本',
  -- 审批进度: [{level, approver_type, approver_id, status, comment, decided_at}]
  -- 简化: 存为 json 数组, 每条申请一行
  approvals JSON NOT NULL DEFAULT (JSON_ARRAY()) COMMENT '审批历史, 数组',
  status ENUM('pending','approved','rejected','withdrawn') NOT NULL DEFAULT 'pending',
  current_level INT NOT NULL DEFAULT 1 COMMENT '当前待批的 level; 通过=steps.length',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_user (user_type, user_id),
  INDEX idx_status (status),
  INDEX idx_type_status (type, status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 4 个内置角色
INSERT INTO roles (code, name, data_scope, remark) VALUES
  ('super_admin', '超级管理员', 'all',   '系统全部权限'),
  ('hr',          'HR主管',     'all',   '管员工/部门/审批/薪资查看'),
  ('dept_lead',   '部门主管',   'dept',  '看本部门员工 + 审批本部门申请'),
  ('staff',       '普通员工',   'self',  '看自己 + 提交申请')
  ON DUPLICATE KEY UPDATE name=VALUES(name), data_scope=VALUES(data_scope);

-- 6 个菜单 (覆盖现有 2 个 + 给后续审批/角色留位)
INSERT INTO menus (code, name, icon, path, parent_id, sort_order) VALUES
  ('employee:list', '员工列表', 'users',     './employees.html',   NULL, 10),
  ('dept:list',     '部门管理', 'grid',      './departments.html', NULL, 20),
  ('approval:list', '我的申请', 'inbox',     './approvals.html',   NULL, 30),
  ('approval:todo', '待我审批', 'check',     './approvals.html?tab=todo', NULL, 40),
  ('role:list',     '角色管理', 'shield',    './roles.html',       NULL, 50),
  ('user:list',     '用户管理', 'user',      './users.html',       NULL, 60)
  ON DUPLICATE KEY UPDATE name=VALUES(name), path=VALUES(path);

-- super_admin 全有; hr 看员工/部门/审批; dept_lead 看本部门+审批; staff 仅自己+提交申请
INSERT IGNORE INTO role_menus (role_id, menu_id)
SELECT r.id, m.id FROM roles r, menus m WHERE r.code='super_admin';

INSERT IGNORE INTO role_menus (role_id, menu_id)
SELECT r.id, m.id FROM roles r, menus m
WHERE r.code='hr' AND m.code IN ('employee:list','dept:list','approval:list','approval:todo');

INSERT IGNORE INTO role_menus (role_id, menu_id)
SELECT r.id, m.id FROM roles r, menus m
WHERE r.code='dept_lead' AND m.code IN ('employee:list','approval:list','approval:todo');

INSERT IGNORE INTO role_menus (role_id, menu_id)
SELECT r.id, m.id FROM roles r, menus m
WHERE r.code='staff' AND m.code IN ('approval:list','employee:list');

-- 现有 admin 默认绑定 super_admin
INSERT IGNORE INTO user_roles (user_type, user_id, role_id)
SELECT 'admin', 'admin', id FROM roles WHERE code='super_admin';

-- 现有 18 个员工默认绑定 staff 角色
INSERT IGNORE INTO user_roles (user_type, user_id, role_id)
SELECT 'employee', e.id, r.id FROM employees e, roles r WHERE r.code='staff';

-- 3 个审批链: leave (两级) / overtime (一级) / trip (两级)
INSERT INTO approval_chains (code, name, steps, enabled) VALUES
  ('leave', '请假审批流',
   JSON_ARRAY(
     JSON_OBJECT('level', 1, 'approver_type', 'dept_lead', 'name', '部门主管'),
     JSON_OBJECT('level', 2, 'approver_type', 'hr',         'name', 'HR主管')
   ), 1),
  ('overtime', '加班审批流',
   JSON_ARRAY(
     JSON_OBJECT('level', 1, 'approver_type', 'dept_lead', 'name', '部门主管')
   ), 1),
  ('trip', '出差审批流',
   JSON_ARRAY(
     JSON_OBJECT('level', 1, 'approver_type', 'dept_lead', 'name', '部门主管'),
     JSON_OBJECT('level', 2, 'approver_type', 'hr',         'name', 'HR主管')
   ), 1)
  ON DUPLICATE KEY UPDATE steps=VALUES(steps), enabled=VALUES(enabled);

-- ============================================================================
-- 通知 + 操作日志 (辅助表, 不参与业务核心, 只被中间件 / DAO 写)
-- ----------------------------------------------------------------------------
-- notifications: 收件人收件箱 (申请通知 / 审批结果通知)
--   recipient_type / recipient_id 软引用 admins / employees (跟 user_roles 一致)
--   read_at NULL 表示未读, 配合 listUnread / countUnread
-- operation_logs: 每次请求 1 行, 由 app.js 异步写, 不阻塞响应
-- ============================================================================

CREATE TABLE IF NOT EXISTS notifications (
  id INT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  recipient_type ENUM('admin','employee') NOT NULL,
  recipient_id VARCHAR(20) NOT NULL,
  type VARCHAR(40) NOT NULL COMMENT 'approval_new / approval_decided 等',
  title VARCHAR(100) NOT NULL,
  body TEXT,
  ref_type VARCHAR(40) COMMENT '关联业务类型, 如 leave_request',
  ref_id INT UNSIGNED COMMENT '关联业务 id',
  read_at DATETIME NULL COMMENT '已读时间, NULL = 未读',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_recipient (recipient_type, recipient_id, read_at),
  INDEX idx_created (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS operation_logs (
  id BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  user_type VARCHAR(20) NOT NULL DEFAULT 'anonymous',
  user_id VARCHAR(20) NOT NULL DEFAULT '-',
  method VARCHAR(10) NOT NULL,
  path VARCHAR(255) NOT NULL,
  status_code SMALLINT UNSIGNED NOT NULL,
  duration_ms INT UNSIGNED NOT NULL,
  ip VARCHAR(45) NOT NULL COMMENT '兼容 IPv6',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_user (user_type, user_id),
  INDEX idx_created (created_at),
  INDEX idx_status (status_code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
