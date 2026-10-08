// ---------- 跨页面共享工具 ----------
// 依赖: api.js (处理 401 自动跳登录页)
//
// 加载顺序: common.js 必须在 api.js / employees.js / departments.js / login.js 之前加载,
// 因为以下函数会被它们调用, 而 $ 也会被 employees.js / departments.js 直接使用.

// 注入 SVG <symbol> 集中定义, 让 HTML 用 <use href="#icon-..."/> 复用. 同步执行, 保证后续脚本能用
(function injectIconDefs() {
  if (document.getElementById("__icon_defs__")) return;
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.id = "__icon_defs__";
  svg.setAttribute("aria-hidden", "true");
  svg.style.cssText = "position:absolute;width:0;height:0;overflow:hidden;";
  svg.innerHTML = `
    <defs>
      <symbol id="icon-close" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
        <line x1="18" y1="6" x2="6" y2="18"/>
        <line x1="6" y1="6" x2="18" y2="18"/>
      </symbol>
      <symbol id="icon-eye-open" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
        <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/>
        <circle cx="12" cy="12" r="3"/>
      </symbol>
      <symbol id="icon-eye-closed" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
        <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/>
        <line x1="1" y1="1" x2="23" y2="23"/>
      </symbol>
    </defs>`;
  (document.body || document.documentElement).appendChild(svg);
})();

// getElementById 简写
const $ = (id) => document.getElementById(id);

// 显示一条 toast (info / success / error), 2400ms 后淡出
function showToast(message, type = "info", duration = 2400) {
  const container = $("toastContainer");
  if (!container) return;
  const el = document.createElement("div");
  el.className = `toast toast-${type}`;
  el.textContent = message;
  container.appendChild(el);
  // 强制回流, 触发 transition
  void el.offsetWidth;
  el.classList.add("show");
  setTimeout(() => {
    el.classList.remove("show");
    setTimeout(() => el.remove(), 300);
  }, duration);
}

// 安全的创建 td (null/undefined 转空串)
function createCell(text) {
  const td = document.createElement("td");
  td.textContent = text == null ? "" : String(text);
  return td;
}

// 创建带 data-action / data-id 的 ghost 按钮
function createActionButton(label, action, id, extraClass = "") {
  const btn = document.createElement("button");
  btn.className = `ghost ${extraClass}`.trim();
  btn.dataset.action = action;
  btn.dataset.id = id;
  btn.textContent = label;
  return btn;
}

// 读 localStorage 里的登录用户, 解析失败返回 null
function readUser() {
  try {
    return JSON.parse(localStorage.getItem("ems_user") || "null");
  } catch {
    return null;
  }
}

// 校验登录状态: 有 token + user 算登录; 否则跳 login.html
// 返回 true=已登录, false=未登录 (并已跳转)
function ensureLogin() {
  const token = localStorage.getItem("ems_token");
  const user = readUser();
  if (!token || !user) {
    location.href = "./login.html";
    return false;
  }
  return true;
}

// ---------- RBAC 工具 (Task 3.2) ----------
// 缓存当前用户的菜单 + 角色. 登录后由 /api/menu 写入, 退出时清.
const Permission = (() => {
  let _menus = [];
  let _role = "staff";
  let _dataScope = "self";
  let _user = null;

  return {
    set({ menus, role, dataScope, user }) {
      _menus = menus || [];
      _role = role || "staff";
      _dataScope = dataScope || "self";
      _user = user || null;
    },
    clear() {
      _menus = []; _role = "staff"; _dataScope = "self"; _user = null;
    },
    get menus() { return _menus; },
    get role() { return _role; },
    get dataScope() { return _dataScope; },
    get user() { return _user; },
    hasMenu(code) { return _menus.some(m => m.code === code); },
    isAdmin() { return _role === "super_admin" || _role === "admin"; },
    canSeeDept() { return _dataScope === "all" || _dataScope === "dept"; },
  };
})();

// 加载当前用户的权限 (登录后调一次). 失败会被 api.js 401 跳登录页接管
async function loadPermissions() {
  try {
    const [{ items: menus }, user] = [await api.getMenu(), readUser()];
    // data_scope 后端目前不返回, 走 role 推断: super_admin/hr=admin, dept_lead=dept, staff=self
    const scopeByRole = { super_admin: "all", admin: "all", hr: "all", dept_lead: "dept", staff: "self" };
    Permission.set({
      menus,
      role: user?.role || "staff",
      dataScope: scopeByRole[user?.role] || "self",
      user,
    });
  } catch (e) {
    // 401 时 api.js 已跳登录页
    console.warn("[permissions] load failed:", e.message);
  }
}

// ---------- sidebar 渲染 (Task 3.3) ----------
// 新页面 (roles.html / approvals.html) 用这个, 旧页面继续用硬编码 sidebar
// 保持现有 UI 风格: 240px 固定 / 顶部 brand / 中部 nav / 底部 user+logout
const ICON_SVG = {
  users: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a 4 4 0 0 1 0 7.75"/></svg>',
  grid:  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/></svg>',
  inbox: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="22 12 16 12 14 15 10 15 8 12 2 12"/><path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"/></svg>',
  check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>',
  shield:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>',
  user:  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>',
  default:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="2"/></svg>',
};

function iconForMenu(name) {
  return ICON_SVG[name] || ICON_SVG.default;
}

// HTML 模板保持跟现有 employees.html / departments.html 一致, 避免破坏 UI 风格
function renderSidebar(container, { activeCode } = {}) {
  if (!container) return;
  const u = Permission.user || readUser() || {};
  const roleLabel = (Permission.role || u.role || "staff").toUpperCase();
  // Bug 11: 非 admin 看到的"员工列表"其实是自己的信息, 改名为"我的信息"避免误导.
  const renameSelfView = (m) => (!Permission.isAdmin() && m.code === "employee:list"
    ? { ...m, name: "我的信息" }
    : m);
  const html = `
    <div class="sidebar-brand">
      <div class="brand-icon"><span class="brand-icon-text">HR</span></div>
      <span class="sidebar-brand-name">员工管理系统</span>
    </div>
    <nav class="sidebar-nav">
      ${Permission.menus.map(m => renameSelfView(m)).map(m => `
        <a class="sidebar-nav-item${m.code === activeCode ? " active" : ""}"
           href="${m.path}"${m.code === activeCode ? ' aria-current="page"' : ""}>
          ${iconForMenu(m.icon)}
          <span>${escapeHtml(m.name)}</span>
        </a>
      `).join("")}
    </nav>
    <div class="sidebar-footer">
      <div class="sidebar-user">
        <span id="userName" class="sub">${escapeHtml(u.username || "")}</span>
        <span id="roleBadge" class="badge">${escapeHtml(roleLabel)}</span>
      </div>
      <button id="btnLogout" class="ghost sidebar-logout">退出</button>
    </div>
  `;
  container.innerHTML = html;
  // 重绑退出按钮 (因为 innerHTML 替换了原节点)
  const btn = $("btnLogout");
  if (btn) btn.addEventListener("click", () => {
    localStorage.removeItem("ems_token");
    localStorage.removeItem("ems_user");
    location.href = "./login.html";
  });
  refreshNotificationBadge();
}

// 红点: 给"待我审批"菜单项加未读数角标
async function refreshNotificationBadge() {
  try {
    const { count } = await api.notificationCount();
    const item = document.querySelector(".sidebar-nav-item[href*='tab=todo']");
    if (!item) return;
    // 移除旧角标
    const old = item.querySelector(".nav-badge");
    if (old) old.remove();
    if (count > 0) {
      const badge = document.createElement("span");
      badge.className = "nav-badge";
      badge.textContent = count > 99 ? "99+" : String(count);
      item.appendChild(badge);
    }
  } catch (e) {

  }
}

function escapeHtml(s) {
  return s == null ? "" : String(s)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}
