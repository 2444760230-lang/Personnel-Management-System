const asyncHandler = require("../utils/async-handler");
const svc = require("../services/role-service");

exports.list = asyncHandler(async (req, res) => {
  const items = await svc.list();
  res.json({ items });
});

exports.get = asyncHandler(async (req, res) => {
  res.json(await svc.get(Number(req.params.id)));
});

exports.create = asyncHandler(async (req, res) => {
  const created = await svc.create(req.body);
  res.status(201).json(created);
});

exports.remove = asyncHandler(async (req, res) => {
  const result = await svc.remove(Number(req.params.id));
  res.json(result);
});

exports.setMenus = asyncHandler(async (req, res) => {
  const result = await svc.setMenus(Number(req.params.id), req.body.menuIds);
  res.json(result);
});
