// 审批页: tab 切换 + 表格渲染 + 提交/详情/决策 抽屉

let currentTab = "mine";   // 'mine' | 'todo'
let currentDetailId = null;

const TABS = document.querySelectorAll(".approval-tabs .tab");
const tabTodo = document.getElementById("todoTab");
const tableBody = $("tableBody");
const submitDrawer = $("submitDrawer");
const submitForm = $("submitForm");
const detailDrawer = $("detailDrawer");
const detailBody = $("detailBody");
const detailActions = $("detailActions");

const TYPE_MAP = { leave: "请假", overtime: "加班", trip: "出差" };
const STATUS_MAP = { pending: "审批中", approved: "已通过", rejected: "已驳回", withdrawn: "已撤回" };

TABS.forEach(t => t.addEventListener("click", () => switchTab(t.dataset.tab)));

function switchTab(name) {
  currentTab = name;
  TABS.forEach(t => t.classList.toggle("active", t.dataset.tab === name));
  loadList().catch(err => showToast(err.message || "加载失败", "error"));
}

async function initApprovalsPage() {
  if (!ensureLogin()) return;
  if (Permission.hasMenu("approval:todo")) tabTodo.style.display = "";
  // 没有"我的申请"菜单权限的 (例如 super_admin), 隐藏"我的申请"tab, 只显示"待我审批"
  if (!Permission.hasMenu("approval:list")) {
    document.querySelector(".tab[data-tab='mine']").style.display = "none";
    switchTab("todo");
    return;
  }
  if (new URLSearchParams(location.search).get("tab") === "todo") switchTab("todo");
  else switchTab("mine");
}

async function loadList() {
  const r = currentTab === "todo"
    ? await api.listTodo()
    : await api.listMyRequests({ pageSize: 100 });
  tableBody.innerHTML = "";
  if (!r.items.length) {
    tableBody.innerHTML = '<tr><td colspan="8" class="empty">暂无数据</td></tr>';
    return;
  }
  const isTodo = currentTab === "todo";
  for (const it of r.items) {
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td>${escapeHtml(it.title)}</td>
      <td>${TYPE_MAP[it.type] || it.type}</td>
      <td>${(it.start_at || "").replace("T", " ").slice(0, 16)} ~ ${(it.end_at || "").replace("T", " ").slice(0, 16)}</td>
      <td>${escapeHtml(it.duration_hours)}</td>
      <td>${escapeHtml(it.current_level)}</td>
      <td><span class="status-pill status-${it.status}">${STATUS_MAP[it.status] || it.status}</span></td>
      <td>${(it.created_at || "").replace("T", " ").slice(0, 16)}</td>
      <td><button class="ghost" data-id="${it.id}" type="button">${isTodo ? "审批" : "查看"}</button></td>
    `;
    tableBody.appendChild(tr);
  }
  tableBody.querySelectorAll("button[data-id]").forEach(b => {
    b.addEventListener("click", () => openDetail(Number(b.dataset.id), isTodo).catch(err => showToast(err.message, "error")));
  });
}

async function openDetail(id, isTodo) {
  currentDetailId = id;
  const r = await api.getRequest(id);
  const approvals = typeof r.approvals === "string" ? JSON.parse(r.approvals) : r.approvals;
  const steps = typeof r.chain_snapshot === "string" ? JSON.parse(r.chain_snapshot) : r.chain_snapshot;
  const current = approvals.find(a => a.level === r.current_level);
  const myTurn = r.status === "pending" && current && (current.approver_id === (readUser() || {}).id || (current.approver_type === "dept_lead" && Permission.role === "dept_lead") || (current.approver_type === "hr" && (Permission.role === "hr" || Permission.role === "super_admin" || Permission.role === "admin")));

  detailBody.innerHTML = `
    <h3 style="margin:0 0 12px;">${escapeHtml(r.title)}</h3>
    <p style="color: var(--text-muted); margin: 0 0 8px;">
      类型: ${TYPE_MAP[r.type] || r.type} | 时长: ${escapeHtml(r.duration_hours)} 小时 | 状态: ${STATUS_MAP[r.status] || r.status}
    </p>
    <p style="color: var(--text-muted); margin: 0 0 4px;">起: ${(r.start_at || "").replace("T", " ").slice(0, 16)}</p>
    <p style="color: var(--text-muted); margin: 0 0 4px;">止: ${(r.end_at || "").replace("T", " ").slice(0, 16)}</p>
    ${r.reason ? `<p style="color: var(--text-muted); margin: 0 0 12px;">原因: ${escapeHtml(r.reason)}</p>` : ""}
    <h4 style="margin: 16px 0 8px;">审批流</h4>
    <ol style="padding-left: 20px; color: var(--text-muted); font-size: 13px;">
      ${steps.map((s, i) => {
        const a = approvals[i];
        return `<li style="margin: 4px 0;">
          <strong>Level ${s.level}</strong> · ${escapeHtml(s.name)} · <span class="status-pill status-${a?.status || 'pending'}">${a?.status || 'pending'}</span>
          ${a?.approver_id ? ` by ${escapeHtml(a.approver_id)}` : " (待定)"}
          ${a?.comment ? ` · "${escapeHtml(a.comment)}"` : ""}
          ${a?.decided_at ? ` · ${(a.decided_at || "").replace("T"," ").slice(0,16)}` : ""}
        </li>`;
      }).join("")}
    </ol>
  `;
  // 待审批: 显示 通过/驳回; 自己的待审批: 显示撤回
  const btnApprove = $("btnApprove");
  const btnReject = $("btnReject");
  const btnWithdraw = $("btnWithdraw");
  if (isTodo && myTurn) {
    btnApprove.style.display = "";
    btnReject.style.display = "";
    btnWithdraw.style.display = "none";
  } else if (!isTodo && r.status === "pending" && readUser() && r.user_id === readUser().id) {
    btnApprove.style.display = "none";
    btnReject.style.display = "none";
    btnWithdraw.style.display = "";
  } else {
    btnApprove.style.display = "none";
    btnReject.style.display = "none";
    btnWithdraw.style.display = "none";
  }
  detailActions.style.display = (isTodo && myTurn) || btnWithdraw.style.display === "" ? "" : "none";
  if (detailActions.style.display !== "none") {
    $("decideComment").value = "";  // 重置评论
  }
  detailDrawer.classList.remove("hidden");
}

submitForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  $("submitMsg").textContent = "";
  const fd = new FormData(submitForm);
  const body = Object.fromEntries(fd);
  // datetime-local 没带秒和时区, 补成 ISO 形式
  if (body.startAt && body.startAt.length === 16) body.startAt = body.startAt + ":00";
  if (body.endAt && body.endAt.length === 16) body.endAt = body.endAt + ":00";
  try {
    await api.createRequest(body);
    showToast("已提交", "success");
    submitDrawer.classList.add("hidden");
    submitForm.reset();
    await loadList();
  } catch (err) {
    $("submitMsg").textContent = err.message || "提交失败";
  }
});

$("btnNew").addEventListener("click", () => {
  $("submitMsg").textContent = "";
  submitForm.reset();
  submitDrawer.classList.remove("hidden");
});
$("btnSubmitClose").addEventListener("click", () => submitDrawer.classList.add("hidden"));
$("btnSubmitCancel").addEventListener("click", () => submitDrawer.classList.add("hidden"));
$("btnDetailClose").addEventListener("click", () => detailDrawer.classList.add("hidden"));

$("btnApprove").addEventListener("click", async () => {
  try {
    await api.decideRequest(currentDetailId, { decision: "approved", comment: $("decideComment").value });
    showToast("已通过", "success");
    detailDrawer.classList.add("hidden");
    await loadList();
  } catch (err) { showToast(err.message || "操作失败", "error"); }
});
$("btnReject").addEventListener("click", async () => {
  try {
    await api.decideRequest(currentDetailId, { decision: "rejected", comment: $("decideComment").value });
    showToast("已驳回", "success");
    detailDrawer.classList.add("hidden");
    await loadList();
  } catch (err) { showToast(err.message || "操作失败", "error"); }
});
