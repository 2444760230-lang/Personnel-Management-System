// 角色管理页: 列表 + 分配菜单抽屉 + 新建/删除角色
// UI 风格沿用 employees.html / departments.html, 保持 240px sidebar + 主区表格

const tableBody = $("tableBody");
const assignDrawer = $("assignDrawer");
const assignTitle = $("assignTitle");
const menuList = $("menuList");
const assignForm = $("assignForm");
const createDrawer = $("createDrawer");
const createForm = $("createForm");
const createMsg = $("createMsg");
let currentRoleId = null;
let allMenus = []; // 缓存: 拉一次, 多个角色复用

const BUILTIN_ROLES = new Set(["super_admin", "hr", "dept_lead", "staff"]);

async function initRolesPage() {
  if (!ensureLogin()) return;
  if (!Permission.isAdmin() && !Permission.hasMenu("role:list")) {
    showToast("无访问权限", "error");
    return;
  }
  await loadAllMenus();
  await loadRoles();
}

async function loadAllMenus() {
  // 分配菜单 UI 要看到所有菜单, 不受当前用户可见菜单的限制
  // (super_admin 可以给别人分配他自己都没有的菜单, 比如给 staff 加 approval:todo)
  try {
    const { items } = await api.listAllMenus();
    allMenus = items;
  } catch (e) {
    allMenus = Permission.menus.slice();
  }
}

async function loadRoles() {
  const { items } = await api.listRoles();
  tableBody.innerHTML = "";
  for (const r of items) {
    const isBuiltin = BUILTIN_ROLES.has(r.code);
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td>${escapeHtml(r.id)}</td>
      <td>${escapeHtml(r.code)}</td>
      <td>${escapeHtml(r.name)}</td>
      <td>${escapeHtml(r.data_scope)}</td>
      <td id="mcount-${r.id}">-</td>
      <td>
        <button class="ghost" data-action="assign" data-id="${r.id}">分配菜单</button>
        <button class="ghost danger" data-action="delete" data-id="${r.id}" ${isBuiltin ? "disabled title='内置角色不可删除'" : ""}>删除</button>
      </td>
    `;
    tableBody.appendChild(tr);
  }
  tableBody.querySelectorAll("button[data-action]").forEach(b => {
    b.addEventListener("click", () => {
      const id = Number(b.dataset.id);
      if (b.dataset.action === "assign") openAssign(id);
      if (b.dataset.action === "delete") deleteRole(id, items.find(r => r.id === id));
    });
  });
  // 后台异步补菜单数
  items.forEach(async (r) => {
    try {
      const detail = await api.getRole(r.id);
      const el = document.getElementById(`mcount-${r.id}`);
      if (el) el.textContent = (detail.menus || []).length;
    } catch {}
  });
}

async function openAssign(roleId) {
  currentRoleId = roleId;
  const detail = await api.getRole(roleId);
  assignTitle.textContent = `分配菜单给「${detail.name}」`;
  const checked = new Set((detail.menus || []).map(m => m.id));
  // 始终展示全量菜单 (6 个选项), 已绑定的勾上, 未绑的不勾
  // 之前用 detail.menus 兜底, 角色只有 1 个菜单时只显示 1 个, super_admin 想加菜都加不了
  menuList.innerHTML = allMenus.map(m => `
    <li>
      <label>
        <input type="checkbox" value="${escapeHtml(m.id)}" ${checked.has(m.id) ? "checked" : ""}>
        <span>${escapeHtml(m.name)}</span>
        <code>${escapeHtml(m.code)}</code>
      </label>
    </li>
  `).join("");
  assignDrawer.classList.remove("hidden");
}

assignForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const menuIds = Array.from(menuList.querySelectorAll("input:checked")).map(i => Number(i.value));
  await api.setRoleMenus(currentRoleId, menuIds);
  showToast("已保存", "success");
  assignDrawer.classList.add("hidden");
  await loadRoles();
});

async function deleteRole(id, role) {
  if (!role) return;
  if (BUILTIN_ROLES.has(role.code)) {
    showToast("内置角色不可删除", "error");
    return;
  }
  if (!confirm(`确定删除角色「${role.name}」吗?`)) return;
  try {
    await api.deleteRole(id);
    showToast("已删除", "success");
    await loadRoles();
  } catch (err) {
    showToast(err.message || "删除失败", "error");
  }
}

// 新建角色抽屉
function openCreateDrawer() {
  createMsg.textContent = "";
  createForm.reset();
  createDrawer.classList.remove("hidden");
}

createForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  createMsg.textContent = "";
  const fd = new FormData(createForm);
  const body = Object.fromEntries(fd);
  try {
    await api.createRole(body);
    showToast("已创建", "success");
    createDrawer.classList.add("hidden");
    await loadRoles();
  } catch (err) {
    createMsg.textContent = err.message || "创建失败";
  }
});

$("btnAssignClose").addEventListener("click", () => assignDrawer.classList.add("hidden"));
$("btnAssignCancel").addEventListener("click", () => assignDrawer.classList.add("hidden"));
$("btnCreateClose")?.addEventListener("click", () => createDrawer.classList.add("hidden"));
$("btnCreateCancel")?.addEventListener("click", () => createDrawer.classList.add("hidden"));
$("btnCreateNew")?.addEventListener("click", openCreateDrawer);
