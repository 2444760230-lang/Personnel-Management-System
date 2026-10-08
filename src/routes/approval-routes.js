// 审批路由: 全部要登录, 提交/查看自己列表用 approval:list, 待办/决策用 approval:todo
const express = require("express");
const c = require("../controllers/approval-controller");
const { authenticate } = require("../middlewares/auth");
const { requirePerm } = require("../middlewares/rbac");

const router = express.Router();

router.use(authenticate);
router.post("/",              requirePerm("approval:list"), c.submit);
router.get("/",               requirePerm("approval:list"), c.myList);
router.get("/todo",           requirePerm("approval:todo"), c.todo);
router.get("/:id",            requirePerm("approval:list"), c.getOne);
router.post("/:id/decision",  requirePerm("approval:todo"), c.decide);
// 申请人撤回 (任何 approval:list 权限都能撤自己的)
router.post("/:id/withdraw",  requirePerm("approval:list"), c.withdraw);

module.exports = router;
