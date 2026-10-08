// 审批 service: 提交 / 我的列表 / 待办 / 决策. 业务核心在 resolveApprovers (把 chain 展开成 approvals)
const { pool } = require("../config/db");
const approvalDao = require("../daos/approval-dao");

function calcHours(start, end) {
  return ((new Date(end) - new Date(start)) / 36e5).toFixed(2);
}

// 找 "dept_lead 角色" + 在该部门内的员工 (作为审批人)
// 简化: 部门主管 1 个, 用 (user_type='employee' + role='dept_lead' + department=?) LIMIT 1
async function findDeptLeadForDept(deptName) {
  if (!deptName) return null;
  const [rows] = await pool.query(
    `SELECT ur.user_id FROM user_roles ur
     JOIN employees e ON e.id = ur.user_id
     JOIN roles r ON r.id = ur.role_id
     WHERE r.code='dept_lead' AND e.department=? LIMIT 1`,
    [deptName]
  );
  return rows[0]?.user_id || null;
}

// 找任意 hr 角色用户
async function findAnyHr() {
  const [rows] = await pool.query(
    `SELECT user_id FROM user_roles ur
     JOIN roles r ON r.id = ur.role_id
     WHERE r.code='hr' LIMIT 1`
  );
  return rows[0]?.user_id || null;
}

// 把 chain.steps 展开成 approvals 数组, 填 approver_id
async function resolveApprovers(chain, applicantCtx) {
  const steps = typeof chain.steps === "string" ? JSON.parse(chain.steps) : chain.steps;
  const approvals = [];
  for (const step of steps) {
    let approverId = null;
    if (step.approver_type === "dept_lead") {
      approverId = await findDeptLeadForDept(applicantCtx.deptName);
    } else if (step.approver_type === "hr") {
      approverId = await findAnyHr();
    } else if (step.approver_type === "super_admin") {
      // 找 admin (super_admin)
      const [rows] = await pool.query("SELECT 'admin' AS uid");
      approverId = rows[0]?.uid || null;
    }
    approvals.push({
      level: step.level,
      approver_type: step.approver_type,
      approver_id: approverId,
      status: "pending",
      comment: null,
      decided_at: null,
    });
  }
  return { steps, approvals };
}

// 当前用户能否决策某条审批的 current level
function canDecide(currentStep, userCtx) {
  if (!currentStep) return false;
  // 精确匹配: approver_id 就是这个人 (resolveApprovers 已算出)
  if (currentStep.approver_id && currentStep.approver_id === userCtx.userId) return true;
  // super_admin 可越级审批任何步骤
  if (userCtx.userRole === "super_admin" || userCtx.userRole === "admin") return true;
  // HR 池: 任一 HR 角色用户可审批 hr 类型步骤
  if (currentStep.approver_type === "hr" && userCtx.userRole === "hr") return true;
  return false;
}

async function submit(userCtx, body) {
  if (!body.title || !body.type || !body.startAt || !body.endAt) {
    const e = new Error("title/type/startAt/endAt 必填");
    e.status = 400;
    throw e;
  }
  if (new Date(body.endAt) <= new Date(body.startAt)) {
    const e = new Error("结束时间必须晚于开始时间");
    e.status = 400;
    throw e;
  }
  const chain = await approvalDao.findChainByCode(body.type);
  if (!chain) {
    const e = new Error("审批流未配置: " + body.type);
    e.status = 400;
    throw e;
  }
  // 补全申请人部门 (auth 中间件不设 deptName, 此处查)
  if (!userCtx.deptName && userCtx.userId) {
    const [emp] = await pool.query("SELECT department FROM employees WHERE id=?", [userCtx.userId]);
    userCtx.deptName = emp[0]?.department || null;
  }
  const { steps, approvals } = await resolveApprovers(chain, userCtx);
  const id = await approvalDao.insertRequest({
    userType: userCtx.userType,
    userId: userCtx.userId,
    type: body.type,
    title: body.title,
    startAt: body.startAt,
    endAt: body.endAt,
    durationHours: calcHours(body.startAt, body.endAt),
    reason: body.reason,
    chainSnapshot: steps,
    approvals,
  });
  // 给 level1 审批人发通知
  const nDao = require("../daos/notification-dao");
  const lvl1 = approvals.find(a => a.level === 1 && a.approver_id);
  if (lvl1 && lvl1.approver_id !== userCtx.userId) {
    await nDao.create({
      recipientType: "employee", recipientId: lvl1.approver_id,
      type: "approval_new",
      title: "新审批待你处理",
      body: `${userCtx.userId} 提交了 ${body.title}`,
      refType: "leave_request", refId: id,
    });
  }
  return await approvalDao.findById(id);
}

async function myList(userCtx, query) {
  const limit = Math.min(parseInt(query.pageSize) || 10, 100);
  const offset = ((parseInt(query.page) || 1) - 1) * limit;
  const items = await approvalDao.findPagedByUser({
    userType: userCtx.userType, userId: userCtx.userId,
    status: query.status, limit, offset,
  });
  return { items };
}

async function todoList(userCtx) {
  // 简化: 拉所有 pending, 业务层用 canDecide 过滤
  const items = await approvalDao.findTodoForUser({
    limit: 100, offset: 0,
  });
  const filtered = [];
  for (const r of items) {
    const approvals = typeof r.approvals === "string" ? JSON.parse(r.approvals) : r.approvals;
    const current = approvals.find(a => a.level === r.current_level);
    if (canDecide(current, userCtx)) filtered.push(r);
  }
  return { items: filtered };
}

async function decide(userCtx, id, { decision, comment }) {
  if (decision !== "approved" && decision !== "rejected") {
    const e = new Error("decision 必须是 approved 或 rejected");
    e.status = 400;
    throw e;
  }
  const r = await approvalDao.findById(Number(id));
  if (!r) {
    const e = new Error("Not found");
    e.status = 404;
    throw e;
  }
  if (r.status !== "pending") {
    const e = new Error("已审批, 不能重复操作");
    e.status = 409;
    throw e;
  }
  const approvals = typeof r.approvals === "string" ? JSON.parse(r.approvals) : r.approvals;
  const steps = typeof r.chain_snapshot === "string" ? JSON.parse(r.chain_snapshot) : r.chain_snapshot;
  const current = approvals.find(a => a.level === r.current_level);
  if (!canDecide(current, userCtx)) {
    const e = new Error("Forbidden");
    e.status = 403;
    throw e;
  }
  // 标记当前 step
  current.status = decision;
  current.comment = comment || null;
  current.decided_at = new Date().toISOString();
  if (!current.approver_id) current.approver_id = userCtx.userId;
  // 推进
  let newStatus = "pending";
  let newLevel = r.current_level;
  if (decision === "rejected") {
    newStatus = "rejected";
  } else if (r.current_level >= steps.length) {
    newStatus = "approved";
  } else {
    newLevel = r.current_level + 1;
  }
  await approvalDao.updateDecision(Number(id), approvals, newStatus, newLevel);
  // 通知申请人
  const nDao = require("../daos/notification-dao");
  await nDao.create({
    recipientType: r.user_type, recipientId: r.user_id,
    type: "approval_decided",
    title: newStatus === "approved" ? "你的申请已通过"
         : newStatus === "pending" ? `第 ${r.current_level} 级已通过, 进入下一级`
         : "你的申请被驳回",
    body: `${userCtx.userId} 处理了你的申请 (${decision})`,
    refType: "leave_request", refId: r.id,
  });
  // 终态时通知 level2 的人
  if (newStatus === "approved" || newStatus === "rejected") {
    const lvl2 = approvals.find(a => a.level === 2 && a.approver_id);
    if (lvl2 && lvl2.approver_id !== userCtx.userId) {
      await nDao.create({
        recipientType: "employee", recipientId: lvl2.approver_id,
        type: "approval_decided",
        title: "审批已终结",
        body: `你负责的 ${r.user_id} 申请状态变为 ${newStatus}`,
        refType: "leave_request", refId: r.id,
      });
    }
  }
  return await approvalDao.findById(Number(id));
}

// 申请人撤回 (只有 status=pending 且 user_id/user_type 匹配的才能撤)
async function withdraw(userCtx, id) {
  const affected = await approvalDao.withdraw(Number(id), userCtx.userId, userCtx.userType);
  if (!affected) {
    const e = new Error("只能撤回自己的待审批申请");
    e.status = 403;
    throw e;
  }
  return { success: true };
}

module.exports = { submit, myList, todoList, decide, withdraw };
