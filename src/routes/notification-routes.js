const express = require("express");
const nDao = require("../daos/notification-dao");
const { authenticate } = require("../middlewares/auth");
const asyncHandler = require("../utils/async-handler");

const router = express.Router();

router.use(authenticate);

// 通知接口 - 任何登录用户都能调 (不挂 requirePerm, 普通员工也要能看自己的通知)
router.get("/", asyncHandler(async (req, res) => {
  const items = await nDao.listUnread(req.userType, req.userId);
  res.json({ items });
}));

router.get("/count", asyncHandler(async (req, res) => {
  const n = await nDao.countUnread(req.userType, req.userId);
  res.json({ count: n });
}));

router.post("/:id/read", asyncHandler(async (req, res) => {
  await nDao.markRead(Number(req.params.id), req.userType, req.userId);
  res.json({ success: true });
}));

router.post("/read-all", asyncHandler(async (req, res) => {
  const n = await nDao.markAllRead(req.userType, req.userId);
  res.json({ success: true, count: n });
}));

module.exports = router;
