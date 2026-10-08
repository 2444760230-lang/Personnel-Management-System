// 用户管理页: 列出所有员工 + 管理员 + 他们的角色 + 分配角色抽屉
const tableBody = $("tableBody");

const ROLE_LABELS = {
  super_admin: "超级管理员", hr: "HR主管", dept_lead: "部门主管", staff: "普通员工",
};
const PILL_CLASS = {
  super_admin: "status-pending", hr: "status-approved", dept_lead: "status-pending", staff: "status-withdrawn",
};

// 分配角色抽屉
const assignDrawer = $("assignDrawer");
const assignTitle = $("assignTitle");
const assignHint = $("assignHint");
const assignForm = $("assignForm");
const roleList = $("roleList");
const assignMsg = $("assignMsg");
const btnAssignClose = $("btnAssignClose");
const btnAssignCancel = $("btnAssignCancel");

let allRoles = []; // [{id, code, name}]
let currentAssignUser = null; // {userType, id}

async function initUsersPage() {
  if (!ensureLogin()) return;
  if (!Permission.isAdmin()) {
    showToast("无访问权限", "error");
    return;
  }
  await Promise.all([loadAllRoles(), loadUsers()]);
}

async function loadAllRoles() {
  try {
    const { items } = await api.listAdminRoles();
    allRoles = items || [];
  } catch (e) {
    allRoles = [];
  }
}

async function loadUsers() {
  try {
    const { items } = await api.listUsers();
    tableBody.innerHTML = "";
    if (!items.length) {
      tableBody.innerHTML = '<tr><td colspan="6" class="empty">暂无数据</td></tr>';
      return;
    }
    for (const u of items) {
      const codes = (u.roles || "").split(",").filter(Boolean);
      const names = (u.role_names || "").split(",").filter(Boolean);
      const pills = codes.length
        ? codes.map((c, i) => `<span class="status-pill ${PILL_CLASS[c] || 'status-withdrawn'}">${names[i] || ROLE_LABELS[c] || c}</span>`).join(" ")
        : `<span class="status-pill status-withdrawn">普通员工</span>`;
      const tr = document.createElement("tr");
      // admins.id 固定 "admin"; 其它都是 employee. 后端 /api/admin/users 也是这个顺序
      const detectedType = u.id === "admin" ? "admin" : "employee";
      tr.innerHTML = `
        <td>${escapeHtml(u.id)}</td>
        <td>${escapeHtml(u.name)}</td>
        <td>${escapeHtml(u.department || "—")}</td>
        <td>${escapeHtml(u.title || "未分配")}</td>
        <td>${pills}</td>
        <td>
          <button class="ghost" data-action="assign" data-type="${detectedType}" data-id="${escapeHtml(u.id)}" data-name="${escapeHtml(u.name)}">分配角色</button>
        </td>
      `;
      tableBody.appendChild(tr);
    }
  } catch (err) {
    showToast(err.message || "加载失败", "error");
  }
}

function openAssignDrawer(userType, id, name) {
  currentAssignUser = { userType, id };
  assignMsg.textContent = "";
  // 找当前用户的 roles (从上一次 loadUsers 的 items 里找)
  api.listUsers().then(({ items }) => {
    const u = items.find((x) => x.id === id);
    const currentCodes = u ? (u.roles || "").split(",").filter(Boolean) : [];
    assignTitle.textContent = `分配角色给「${name}」`;
    assignHint.textContent = `账号 ${id}. 至少保留一个角色.`;
    roleList.innerHTML = allRoles.map((r) => `
      <li>
        <label>
          <span class="role-name">${escapeHtml(r.name)}</span>
          <code>${escapeHtml(r.code)}</code>
          <input type="checkbox" value="${escapeHtml(r.code)}" ${currentCodes.includes(r.code) ? "checked" : ""}>
        </label>
      </li>
    `).join("");
    assignDrawer.classList.remove("hidden");
  }).catch((e) => showToast(e.message || "加载用户失败", "error"));
}

function closeAssignDrawer() {
  assignDrawer.classList.add("hidden");
  currentAssignUser = null;
}

assignForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!currentAssignUser) return;
  assignMsg.textContent = "";
  const checked = Array.from(roleList.querySelectorAll("input:checked")).map((i) => i.value);
  if (!checked.length) {
    assignMsg.textContent = "至少要保留一个角色";
    return;
  }
  try {
    const result = await api.setUserRoles(
      currentAssignUser.userType, currentAssignUser.id, checked
    );
    closeAssignDrawer();
    if (result.titleCleared) {
      showToast("角色已更新, 该员工的职位已自动清空", "success");
    } else if (result.titleSet) {
      showToast(`角色已更新, 该员工的职位已自动设为 ${result.titleSet}`, "success");
    } else {
      showToast("角色已更新", "success");
    }
    await loadUsers();
  } catch (err) {
    assignMsg.textContent = err.message || "保存失败";
  }
});

// 表格行事件: 委托分配角色按钮
tableBody.addEventListener("click", (event) => {
  const btn = event.target.closest("button[data-action='assign']");
  if (!btn) return;
  openAssignDrawer(btn.dataset.type, btn.dataset.id, btn.dataset.name);
});

// 抽屉关闭
btnAssignClose?.addEventListener("click", closeAssignDrawer);
btnAssignCancel?.addEventListener("click", closeAssignDrawer);

// 点遮罩关闭
assignDrawer?.addEventListener("mousedown", (event) => {
  if (event.target === assignDrawer) closeAssignDrawer();
});

// ESC 关闭
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && assignDrawer && !assignDrawer.classList.contains("hidden")) {
    closeAssignDrawer();
  }
});