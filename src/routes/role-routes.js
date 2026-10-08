// 角色路由: 全部 requirePerm(role:list), 拒绝非 admin 角色
const express = require("express");
const c = require("../controllers/role-controller");
const { authenticate } = require("../middlewares/auth");
const { requirePerm } = require("../middlewares/rbac");

const router = express.Router();

router.use(authenticate);
router.get("/",         requirePerm("role:list"), c.list);
router.get("/:id",      requirePerm("role:list"), c.get);
router.post("/",        requirePerm("role:list"), c.create);
router.delete("/:id",   requirePerm("role:list"), c.remove);
router.put("/:id/menus", requirePerm("role:list"), c.setMenus);

module.exports = router;
