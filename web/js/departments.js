// $ 已在 common.js 定义

const tableBody = $("tableBody");
const roleBadge = $("roleBadge");
const btnAdd = $("btnAdd");
const btnLogout = $("btnLogout");

// 新增部门抽屉
const drawer = $("drawer");
const drawerTitle = $("drawerTitle");
const deptForm = $("deptForm");
const formMsg = $("formMsg");
const btnCancel = $("btnCancel");
const btnCancelForm = $("btnCancelForm");

// 查看员工抽屉 (点表格行)
const membersDrawer = $("membersDrawer");
const membersTitle = $("membersTitle");
const membersContent = $("membersContent");
const btnMembersClose = $("btnMembersClose");

// 部门详情抽屉 (点编辑按钮)
const detailDrawer = $("detailDrawer");
const detailTitle = $("detailTitle");
const renameForm = $("renameForm");
const renameMsg = $("renameMsg");
const memberList = $("memberList");
const memberCount = $("memberCount");
const memberMsg = $("memberMsg");
const btnDetailClose = $("btnDetailClose");
const btnAddMember = $("btnAddMember");

// 添加员工抽屉
const addMemberDrawer = $("addMemberDrawer");
const addMemberTitle = $("addMemberTitle");
const addMemberSearch = $("addMemberSearch");
const candidateList = $("candidateList");
const btnAddMemberClose = $("btnAddMemberClose");

const state = {
  role: "staff",
  user: null,
  currentDept: null,    // 当前详情抽屉里打开的部门
  currentMembers: [],   // 该部门当前员工 (含完整字段)
  membersDrawerDept: null, // "查看员工" 抽屉当前显示的部门名 (跨部门移动时用来判断要不要刷新它)
  order: "dept_id",     // 当前排序列 (data-sort 值)
  sort: "asc"           // asc | desc
};

// showToast / createCell 已在 common.js 定义

// 渲染一行员工 li (姓名 + 元信息 + 可选的右侧按钮), 三个抽屉共用
//   meta:   可选的右侧次要文字, 默认 "id · 职位"
//   button: 可选的右侧按钮 { label, className, onClick }
function buildMemberItem(emp, { meta, button } = {}) {
  const li = document.createElement("li");
  li.className = "member-item";

  const info = document.createElement("div");
  info.className = "member-info";

  const name = document.createElement("span");
  name.className = "member-name";
  name.textContent = emp.name;

  const metaEl = document.createElement("span");
  metaEl.className = "member-meta";
  metaEl.textContent = meta != null ? meta : `${emp.id} · ${emp.title || "—"}`;

  info.appendChild(name);
  info.appendChild(metaEl);
  li.appendChild(info);

  if (button) {
    const btn = document.createElement("button");
    btn.className = button.className || "ghost";
    btn.textContent = button.label;
    btn.addEventListener("click", () => button.onClick(emp));
    li.appendChild(btn);
  }
  return li;
}

// 把 items 渲染进 container, 并支持空态/加载态; 三处列表共用
function renderMemberItems(container, items, { emptyText, buildButton, meta } = {}) {
  container.innerHTML = "";
  if (!items.length) {
    const empty = document.createElement("li");
    empty.className = "members-empty";
    empty.textContent = emptyText || "暂无数据";
    container.appendChild(empty);
    return;
  }
  items.forEach((emp) => {
    container.appendChild(
      buildMemberItem(emp, {
        meta: typeof meta === "function" ? meta(emp) : meta,
        button: buildButton ? buildButton(emp) : null
      })
    );
  });
}

// createActionButton / readUser 已在 common.js 定义

function ensureLogin() {
  const token = localStorage.getItem("ems_token");
  const user = readUser();
  if (!token || !user) {
    location.href = "./login.html";
    return false;
  }
  state.user = user;
  state.role = user.role || "staff";
  return true;
}

function applyRoleUI() {
  // 用 Permission.isAdmin() —— admin 用户的 role 是 "super_admin", 也应有 admin 权限
  const isAdmin = Permission.isAdmin();
  if (roleBadge) roleBadge.textContent = isAdmin ? "ADMIN" : "STAFF";
  const userNameEl = $("userName");
  if (userNameEl) userNameEl.textContent = state.user?.username || "";
  if (!isAdmin) {
    btnAdd.style.display = "none";
  }
}

// ---------- 新增部门抽屉 ----------
function openAddDrawer() {
  drawerTitle.textContent = "新增部门";
  formMsg.textContent = "";
  deptForm.reset();
  drawer.classList.remove("hidden");
}

function closeAddDrawer() {
  drawer.classList.add("hidden");
}

// ---------- 查看员工抽屉 (点行) ----------
function openMembersDrawer(dept) {
  state.membersDrawerDept = dept.dept_name;  // 记录当前显示哪个部门, 跨部门移动时用来刷新
  membersTitle.textContent = `「${dept.dept_name}」的员工`;
  membersContent.innerHTML = '<p class="members-loading">加载中...</p>';
  membersDrawer.classList.remove("hidden");
  loadMembersList(dept.dept_name, membersContent);
}

function closeMembersDrawer() {
  membersDrawer.classList.add("hidden");
  state.membersDrawerDept = null;
}

async function loadMembersList(deptName, container) {
  try {
    // 用全部员工端点 (突破 pageSize=100 cap), 客户端按部门过滤
    const data = await api.listAllEmployees();
    const items = (data.items || []).filter(e => e.department === deptName);
    if (!items.length) {
      container.innerHTML = '<p class="members-empty">该部门暂无员工</p>';
      return;
    }
    const ul = document.createElement("ul");
    ul.className = "members-list";
    renderMemberItems(ul, items); 
    container.innerHTML = "";
    container.appendChild(ul);
  } catch (err) {
    container.innerHTML = `<p class="error">加载失败: ${err.message}</p>`;
  }
}

// ---------- 部门详情抽屉 (点编辑) ----------
function openDetailDrawer(dept) {
  state.currentDept = dept;
  detailTitle.textContent = `「${dept.dept_name}」详情`;
  renameForm.elements.deptName.value = dept.dept_name;
  renameMsg.textContent = "";
  memberMsg.textContent = "";
  detailDrawer.classList.remove("hidden");
  loadDeptMembers();
}

function closeDetailDrawer() {
  detailDrawer.classList.add("hidden");
  state.currentDept = null;
  state.currentMembers = [];
}

async function loadDeptMembers() {
  if (!state.currentDept) return;
  try {
    // 用全部员工端点, 客户端过滤 (部门详情抽屉里的"移出"按钮也基于这个列表)
    const data = await api.listAllEmployees();
    state.currentMembers = (data.items || []).filter(e => e.department === state.currentDept.dept_name);
    renderMemberList();
  } catch (err) {
    memberMsg.textContent = "加载员工失败: " + err.message;
  }
}

function renderMemberList() {
  memberCount.textContent = state.currentMembers.length;
  renderMemberItems(memberList, state.currentMembers, {
    emptyText: "该部门暂无员工, 点上方「+ 添加员工」",
    buildButton: (emp) => ({
      label: "移出",
      className: "ghost danger",
      onClick: removeMember
    })
  });
}

async function removeMember(emp) {
  if (!confirm(`将「${emp.name}」从「${state.currentDept.dept_name}」移出?`)) return;
  try {
    await api.updateEmployee(emp.id, { department: "" });
    showToast("已移出", "success");
    // 联动刷: 当前部门 detail 抽屉成员 (-1) + 外层部门表 + "查看员工" 抽屉 (如果显示当前部门)
    const tasks = [loadDeptMembers(), loadDepartments()];
    if (state.membersDrawerDept === state.currentDept.dept_name) {
      tasks.push(loadMembersList(state.membersDrawerDept, membersContent));
    }
    await Promise.all(tasks);
    // 跨 tab 通知: 其他开着 employees.html 的 tab 刷新员工列表
    try { localStorage.setItem("ems_emp_change", String(Date.now())); } catch (e) { /* ignore quota */ }
  } catch (err) {
    showToast(err.message || "移出失败", "error");
  }
}

// ---------- 添加员工抽屉 ----------
function openAddMemberDrawer() {
  addMemberTitle.textContent = `添加员工到「${state.currentDept.dept_name}」`;
  addMemberSearch.value = "";
  candidateList.innerHTML = '<li class="members-loading">加载中...</li>';
  addMemberDrawer.classList.remove("hidden");
  loadCandidates();
}

function closeAddMemberDrawer() {
  addMemberDrawer.classList.add("hidden");
}

async function loadCandidates() {
  try {
    // 用全部员工端点 (突破 100 上限); 显示公司全部员工 (含本部门成员),
    // 让 admin 完整看到公司名单. "加入" 自己部门是 no-op, 由后端 UPDATE 处理
    const data = await api.listAllEmployees();
    const all = data.items || [];
    let candidates = all;
    const q = addMemberSearch.value.trim().toLowerCase();
    if (q) {
      candidates = candidates.filter((e) =>
        (e.name || "").toLowerCase().includes(q) ||
        (e.id || "").toLowerCase().includes(q) ||
        (e.title || "").toLowerCase().includes(q)
      );
    }
    renderMemberItems(candidateList, candidates, {
      emptyText: "没有可添加的员工",
      meta: (emp) => `${emp.id} · ${emp.department || "未分配"} · ${emp.title || "—"}`,
      buildButton: (emp) => ({
        label: "加入",
        className: "primary",
        onClick: addMember
      })
    });
  } catch (err) {
    candidateList.innerHTML = `<li class="error">加载失败: ${err.message}</li>`;
  }
}

async function addMember(emp) {
  try {
    const oldDept = emp.department || "";  // 加入前所属部门 (可能是 "" 未分配)
    const newDept = state.currentDept.dept_name;
    await api.updateEmployee(emp.id, { department: newDept });
    showToast(`已将「${emp.name}」加入「${newDept}」`, "success");
    closeAddMemberDrawer();
    // 联动刷: 当前部门 detail 抽屉成员 (+1) + 外层部门表 + "查看员工" 抽屉 (如果显示旧部门或新部门)
    const tasks = [loadDeptMembers(), loadDepartments()];
    if (state.membersDrawerDept && (state.membersDrawerDept === oldDept || state.membersDrawerDept === newDept)) {
      tasks.push(loadMembersList(state.membersDrawerDept, membersContent));
    }
    await Promise.all(tasks);
    // 跨 tab 通知: 其他开着 employees.html 的 tab 刷新员工列表
    try { localStorage.setItem("ems_emp_change", String(Date.now())); } catch (e) { /* ignore quota */ }
  } catch (err) {
    showToast(err.message || "添加失败", "error");
  }
}

// ---------- 表格渲染 ----------
function renderTable(items) {
  tableBody.innerHTML = "";
  if (!items.length) {
    const row = document.createElement("tr");
    const cell = document.createElement("td");
    cell.colSpan = 4;
    cell.textContent = "暂无部门";
    cell.className = "empty";
    row.appendChild(cell);
    tableBody.appendChild(row);
    return;
  }

  items.forEach((item) => {
    const row = document.createElement("tr");
    row.dataset.id = item.dept_id;

    row.appendChild(createCell(item.dept_id));
    row.appendChild(createCell(item.dept_name));
    row.appendChild(createCell(item.member_count));

    const actionsCell = document.createElement("td");
    // 用 Permission.isAdmin() —— admin 用户的 role 是 "super_admin"
    if (Permission.isAdmin()) {
      actionsCell.appendChild(createActionButton("编辑", "edit", item.dept_id));
      actionsCell.appendChild(createActionButton("删除", "delete", item.dept_id, "danger"));
    } else {
      // HR/部门主管/普通员工: 没有编辑权限, 但也要能查看部门成员 (替代空 "—")
      actionsCell.appendChild(createActionButton("查看", "view", item.dept_id));
    }
    row.appendChild(actionsCell);

    // 点行: 如果点的是按钮, 让事件继续冒泡给 tableBody 委托处理;
    // 如果不是按钮, 才打开"查看员工"抽屉.
    // (之前在 actionsCell 上 stopPropagation 把事件拦了, 导致 tableBody 委托也收不到)
    row.addEventListener("click", (event) => {
      if (event.target.closest("button[data-action]")) return;
      openMembersDrawer(item);
    });

    tableBody.appendChild(row);
  });
}

async function loadDepartments() {
  try {
    const data = await api.listDepartments({ order: state.order, sort: state.sort });
    renderTable(data.items || []);
    renderSortIndicators();
  } catch (err) {
    showToast(err.message || "加载失败", "error");
  }
}

function renderSortIndicators() {
  document.querySelectorAll("th.sortable").forEach((th) => {
    const ind = th.querySelector(".sort-ind");
    if (!ind) return;
    if (th.dataset.sort === state.order) {
      ind.textContent = state.sort === "asc" ? " ▲" : " ▼";
    } else {
      ind.textContent = "";
    }
  });
}

// ---------- 事件 ----------
btnAdd.addEventListener("click", openAddDrawer);
btnCancel.addEventListener("click", closeAddDrawer);
btnCancelForm.addEventListener("click", closeAddDrawer);
btnMembersClose.addEventListener("click", closeMembersDrawer);
btnDetailClose.addEventListener("click", closeDetailDrawer);
btnAddMember.addEventListener("click", openAddMemberDrawer);
btnAddMemberClose.addEventListener("click", closeAddMemberDrawer);
addMemberSearch.addEventListener("input", loadCandidates);

// 关闭抽屉的兜底:
//   1. 点击半透明遮罩 (.drawer 本体, 不含 .drawer-card)
//   2. ESC 键
// 防止"内容把关闭按钮顶出视口"时用户被困住
const drawerClosers = [
  { el: drawer, close: closeAddDrawer },
  { el: membersDrawer, close: closeMembersDrawer },
  { el: detailDrawer, close: closeDetailDrawer },
  { el: addMemberDrawer, close: closeAddMemberDrawer }
];

drawerClosers.forEach(({ el, close }) => {
  if (!el) return;
  // 只在事件直接发生在 backdrop 上时关闭, 点卡片内部不触发
  el.addEventListener("mousedown", (event) => {
    if (event.target === el) close();
  });
});

document.addEventListener("keydown", (event) => {
  if (event.key !== "Escape") return;
  // 倒序关闭: 最后打开的 (z-index 最上的) 优先, 一次 ESC 只关一个
  for (let i = drawerClosers.length - 1; i >= 0; i--) {
    const { el, close } = drawerClosers[i];
    if (el && !el.classList.contains("hidden")) {
      close();
      return;
    }
  }
});

deptForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  formMsg.textContent = "";
  const deptName = deptForm.elements.deptName.value.trim();
  if (!deptName) {
    formMsg.textContent = "部门名称不能为空";
    return;
  }
  try {
    await api.createDepartment(deptName);
    closeAddDrawer();
    showToast("新增成功", "success");
    await loadDepartments();
  } catch (err) {
    formMsg.textContent = err.message || "保存失败";
  }
});

renameForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  renameMsg.textContent = "";
  const newName = renameForm.elements.deptName.value.trim();
  if (!newName) {
    renameMsg.textContent = "部门名称不能为空";
    return;
  }
  if (newName === state.currentDept.dept_name) {
    renameMsg.textContent = "未修改";
    return;
  }
  try {
    await api.updateDepartment(state.currentDept.dept_id, newName);
    showToast("部门名称已更新", "success");
    state.currentDept.dept_name = newName;
    detailTitle.textContent = `「${newName}」详情`;
    await loadDepartments();
  } catch (err) {
    renameMsg.textContent = err.message || "保存失败";
  }
});

tableBody.addEventListener("click", async (event) => {
  const target = event.target.closest("button[data-action]");
  if (!target) return;
  const action = target.dataset.action;
  const id = Number(target.dataset.id);
  if (!action || !id) return;

  const row = tableBody.querySelector(`tr[data-id="${id}"]`);
  // 表格列: [0]dept_id [1]dept_name [2]member_count [3]actions
  const deptName = row?.querySelectorAll("td")[1]?.textContent || "";

  try {
    if (action === "edit") {
      // 打开详情抽屉, 让 admin 改名 + 增删员工
      openDetailDrawer({ dept_id: id, dept_name: deptName });
    }
    if (action === "view") {
      // HR/部门主管/普通员工 点查看 → 打开成员列表抽屉 (无 403)
      openMembersDrawer({ dept_id: id, dept_name: deptName });
    }
    if (action === "delete") {
      const empCount = row?.querySelectorAll("td")[2]?.textContent || "0";
      const msg = parseInt(empCount, 10) > 0
        ? `确定删除「${deptName}」吗? 该部门下 ${empCount} 名员工将一并删除, 无法恢复!`
        : `确定删除「${deptName}」吗?`;
      if (!confirm(msg)) return;
      const resp = await api.deleteDepartment(id);
      showToast(resp.message || "删除成功", "success");
      await loadDepartments();
    }
  } catch (err) {
    showToast(err.message || "操作失败", "error");
  }
});

// 列头排序: 点击同一列翻转方向, 点击新列重置为 asc
document.querySelectorAll("th.sortable").forEach((th) => {
  th.style.cursor = "pointer";
  th.addEventListener("click", async () => {
    const key = th.dataset.sort;
    if (!key) return;
    if (state.order === key) {
      state.sort = state.sort === "asc" ? "desc" : "asc";
    } else {
      state.order = key;
      state.sort = "asc";
    }
    try {
      await loadDepartments();
    } catch (err) {
      showToast(err.message || "排序失败", "error");
    }
  });
});

// 退出按钮: 由 common.js renderSidebar 内部统一注册, 这里不重复注册

// 跨 tab 同步: 其他 tab 改了员工 (含部门) 后, 这个 tab 自动刷新
// 如果当前正开着某个部门抽屉, 也要刷对应抽屉的成员列表
window.addEventListener("storage", (e) => {
  if (e.key !== "ems_emp_change") return;
  const tasks = [loadDepartments()];
  if (state.membersDrawerDept) {
    tasks.push(loadMembersList(state.membersDrawerDept, membersContent));
  }
  Promise.all(tasks).catch((err) => showToast(err.message || "刷新失败", "error"));
});

(async () => {
  if (!ensureLogin()) return;
  await loadPermissions();
  renderSidebar(document.getElementById("sidebar"), { activeCode: "dept:list" });
  applyRoleUI();
  loadDepartments();
})();
