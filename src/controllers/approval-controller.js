const asyncHandler = require("../utils/async-handler");
const svc = require("../services/approval-service");
const approvalDao = require("../daos/approval-dao");

exports.submit = asyncHandler(async (req, res) => {
  const created = await svc.submit(req, req.body);
  res.status(201).json(created);
});

exports.myList = asyncHandler(async (req, res) => {
  res.json(await svc.myList(req, req.query));
});

exports.todo = asyncHandler(async (req, res) => {
  res.json(await svc.todoList(req));
});

exports.getOne = asyncHandler(async (req, res) => {
  const r = await approvalDao.findById(Number(req.params.id));
  if (!r) return res.status(404).json({ message: "Not found" });
  res.json(r);
});

exports.decide = asyncHandler(async (req, res) => {
  const r = await svc.decide(req, Number(req.params.id), req.body);
  res.json(r);
});

exports.withdraw = asyncHandler(async (req, res) => {
  const r = await svc.withdraw(req, Number(req.params.id));
  res.json(r);
});
