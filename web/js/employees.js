const state = {
  page: 1,
  pageSize: 8,
  total: 0,
  search: "",
  department: "",
  order: "id", // 当前排序列 (data-sort 值)
  sort: "asc", // asc | desc
  editingId: null,
  accountEmployeeId: null,
  role: "staff",
  user: null
};

// $ 已在 common.js 定义

const tableBody = $("tableBody");
const pageInfo = $("pageInfo");
const drawer = $("drawer");
const drawerTitle = $("drawerTitle");
const employeeForm = $("employeeForm");
const formMsg = $("formMsg");
const roleBadge = $("roleBadge");
const btnAdd = $("btnAdd");
const btnExport = $("btnExport");
const btnImport = $("btnImport");
const btnTemplate = $("btnTemplate");
const importFile = $("importFile");
const detailDrawer = $("detailDrawer");
const btnDetailClose = $("btnDetailClose");
const detailFields = {
  name: $("detailName"),
  gender: $("detailGender"),
  age: $("detailAge"),
  phone: $("detailPhone"),
  department: $("detailDepartment"),
  title: $("detailTitle"),
  salary: $("detailSalary"),
  hireDate: $("detailHireDate"),
  birthDate: $("detailBirthDate"),
  account: $("detailAccount")
};
const statTotal = $("statTotal");
const statAvgSalary = $("statAvgSalary");
const statTopDept = $("statTopDept");
const statGender = $("statGender");
const accountDrawer = $("accountDrawer");
const accountTitle = $("accountTitle");
const accountForm = $("accountForm");
const accountMsg = $("accountMsg");
const accountToggle = $("accountToggle");
const btnAccountClose = $("btnAccountClose");
const btnAccountCancel = $("btnAccountCancel");

// showToast / createCell / createActionButton 已在 common.js 定义

// ---------- 工具 ----------
function formatDate(value) {
  if (!value) return "";
  return String(value).slice(0, 10);
}

function formatCurrency(value) {
  if (value === null || value === undefined || value === "") return "-";
  const number = Number(value);
  if (Number.isNaN(number)) return "-";
  return `￥${number.toFixed(2)}`;
}

// ---------- 抽屉 ----------
function openDrawer(title, data) {
  drawerTitle.textContent = title;
  formMsg.textContent = "";
  // 先把非 select 字段填回去 (department 等下拉框由 populateDepartmentSelect 单独处理)
  employeeForm.reset();
  if (data) {
    Object.keys(data).forEach((key) => {
      if (key === "department") return;
      const field = employeeForm.elements[key];
      if (field) field.value = data[key] ?? "";
    });
  }
  // 部门下拉: 异步加载, 同时把当前值 (编辑模式) 作为 preferred 传进去
  const preferred = data ? (data.department ?? "") : "";
  populateDepartmentSelect(preferred);
  drawer.classList.remove("hidden");
}

function closeDrawer() {
  drawer.classList.add("hidden");
  state.editingId = null;
}

function openDetail(employee) {
  detailFields.name.textContent = employee.name || "-";
  detailFields.gender.textContent = employee.gender || "-";
  detailFields.age.textContent = employee.age ?? "-";
  detailFields.phone.textContent = employee.phone || "-";
  detailFields.department.textContent = employee.department || "-";
  detailFields.title.textContent = employee.title || "-";
  detailFields.salary.textContent = formatCurrency(employee.salary);
  detailFields.hireDate.textContent = formatDate(employee.hire_date || employee.hireDate);
  detailFields.birthDate.textContent = formatDate(employee.birth_date || employee.birthDate);
  detailFields.account.textContent = employee.id || "-";
  detailDrawer.classList.remove("hidden");
}

function closeDetail() {
  detailDrawer.classList.add("hidden");
}

// ---------- Account drawer (重置密码, 账号=id 不能改) ----------
function openAccountDrawer(employee) {
  state.accountEmployeeId = employee.id;
  accountTitle.textContent = `为「${employee.name}」重置登录密码`;
  accountMsg.textContent = "";
  accountForm.reset();
  // 登录账号 = employees.id (创建时已自动生成, 此处只读展示)
  accountForm.elements.username.value = employee.id || "";
  // 重置密码显示态
  const pwInput = accountForm.elements.password;
  pwInput.type = "password";
  const eyeOpen = accountToggle.querySelector(".eye-open");
  const eyeClosed = accountToggle.querySelector(".eye-closed");
  if (eyeOpen) eyeOpen.style.display = "block";
  if (eyeClosed) eyeClosed.style.display = "none";
  accountDrawer.classList.remove("hidden");
}

function closeAccountDrawer() {
  accountDrawer.classList.add("hidden");
  state.accountEmployeeId = null;
}

// ---------- 渲染 ----------
function renderTable(items) {
  tableBody.innerHTML = "";
  if (!items.length) {
    const row = document.createElement("tr");
    const cell = document.createElement("td");
    cell.colSpan = 6;
    cell.textContent = "暂无数据";
    cell.className = "empty";
    row.appendChild(cell);
    tableBody.appendChild(row);
    return;
  }

  items.forEach((item) => {
    const row = document.createElement("tr");
    // 列表只显 6 列: 登录账号 / 姓名 / 部门 / 职位 / 薪资 / 操作
    // 其余 5 列 (性别/年龄/电话/入职日期/出生日期) 进详情抽屉, 不在列表里挤
    row.appendChild(createCell(item.id || "-"));
    row.appendChild(createCell(item.name));
    // 部门为空时显示 "未分配" (与统计/筛选占位文案保持一致)
    row.appendChild(createCell(item.department || "未分配"));
    // 职位为空时也显示 "未分配" (跟部门对齐, 改 title 清空时不留空白)
    row.appendChild(createCell(item.title || "未分配"));
    row.appendChild(createCell(item.salary == null ? "" : formatCurrency(item.salary)));

    const actionsCell = document.createElement("td");
    actionsCell.appendChild(createActionButton("详情", "detail", item.id));
    // 用 Permission.isAdmin() 而不是 state.role === "admin" —— admin 用户的 role 是 "super_admin"
    if (Permission.isAdmin()) {
      actionsCell.appendChild(createActionButton("编辑", "edit", item.id));
      actionsCell.appendChild(createActionButton("账号", "account", item.id));
      actionsCell.appendChild(createActionButton("删除", "delete", item.id, "danger"));
    }
    row.appendChild(actionsCell);
    tableBody.appendChild(row);
  });
}

async function loadEmployees() {
  const data = await api.listEmployees({
    page: state.page,
    pageSize: state.pageSize,
    search: state.search,
    department: state.department,
    order: state.order,
    sort: state.sort
  });
  // 兜底: API 异常返回时 total 可能是 undefined, 直接当 0 处理避免 NaN
  state.total = data.total ?? 0;
  renderTable(data.items || []);
  const totalPages = Math.max(Math.ceil(state.total / state.pageSize), 1);
  pageInfo.textContent = `第 ${state.page} / ${totalPages} 页（共 ${state.total} 条）`;
  renderSortIndicators();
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

async function loadStats() {
  const data = await api.getStats();
  statTotal.textContent = data.total ?? 0;
  statAvgSalary.textContent = formatCurrency(data.avgSalary);
  const topDept = (data.departments || []).sort((a, b) => b.value - a.value)[0];
  statTopDept.textContent = topDept ? `${topDept.label || "未分配"} (${topDept.value})` : "-";
  const genders = (data.genders || [])
    .map((item) => `${item.label || "未填"} ${item.value}`)
    .join(" / ");
  statGender.textContent = genders || "-";
}

// 加载部门列表, 用于"部门"下拉框
// 接受 preferred 选项: 当前编辑的员工原本的部门, 防止它在列表里被删过导致选不回来
async function populateDepartmentSelect(preferred = "") {
  const select = employeeForm.elements.department;
  if (!select) return;

  let items = [];
  try {
    const data = await api.listDepartments();
    items = data.items || [];
  } catch (err) {
    showToast(err.message || "部门加载失败", "error");
  }

  // 如果 preferred 不在当前列表里 (例如这个员工原本的部门刚被删了),
  // 把它作为 disabled 占位项加在第一行, 防止静默丢值
  const needPlaceholder = preferred && !items.some((d) => d.dept_name === preferred);

  const options = ['<option value="">未选择</option>'];
  if (needPlaceholder) {
    options.push(`<option value="${escapeHtml(preferred)}" disabled selected>${escapeHtml(preferred)} (已删除)</option>`);
  }
  options.push(...items.map((d) => `<option value="${escapeHtml(d.dept_name)}">${escapeHtml(d.dept_name)}</option>`));
  select.innerHTML = options.join("");

  // 新建模式下, 保持空选中; 编辑模式下, 选回 preferred
  if (preferred) select.value = preferred;
}

// escapeHtml 已在 common.js 定义

// 日期格式转换: 用户输入 "2024/5/1" -> 后端要 "2024-05-01"
function normalizeDate(value) {
  if (!value) return null;
  const m = value.trim().match(/^(\d{4})\/(\d{1,2})\/(\d{1,2})$/);
  if (!m) return value.trim(); // 不匹配, 原样回传让前端校验拦截
  return `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}`;
}

// 渲染到表单: "2024-05-01" -> "2024/05/01" (placeholder 风格)
function denormalizeDate(value) {
  if (!value) return "";
  return value.replace(/-/g, "/");
}

function getFormData() {
  const formData = new FormData(employeeForm);
  return {
    name: (formData.get("name") || "").trim(),
    gender: (formData.get("gender") || "").trim(),
    age: formData.get("age") ? Number(formData.get("age")) : null,
    phone: (formData.get("phone") || "").trim(),
    department: (formData.get("department") || "").trim(),
    title: (formData.get("title") || "").trim(),
    salary: formData.get("salary") ? Number(formData.get("salary")) : null,
    hireDate: normalizeDate(formData.get("hireDate")),
    birthDate: normalizeDate(formData.get("birthDate"))
  };
}

// readUser 已在 common.js 定义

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
  // 用 Permission.isAdmin() 而不是 state.role === "admin" —— admin 用户的 role 是 "super_admin"
  // (admin 用户在 admins 表, 登录后 auth-service 给的角色是 super_admin), 也应该有 admin 权限
  const isAdmin = Permission.isAdmin();
  // HR 也是数据查看者: 用 isStaff 严格区分, HR/部门主管 也走非 admin 路径
  // (admin 才看得到新增/导入/导出 + 全部菜单)
  const isStaff = Permission.role === "staff";
  // roleBadge / userName 是 sidebar 内部元素, 由 renderSidebar 注入; 加 null 守卫
  if (roleBadge) roleBadge.textContent = isAdmin ? "ADMIN" : (Permission.role || "STAFF").toUpperCase();
  const userNameEl = $("userName");
  if (userNameEl && state.user) userNameEl.textContent = state.user.username || "";

  // admin 才显示"部门管理"入口
  const navDepartments = $("navDepartments");
  if (navDepartments) navDepartments.style.display = isAdmin ? "" : "none";

  if (!isAdmin) {
    [btnAdd, btnExport, btnImport, btnTemplate].forEach((b) => {
      if (b) b.style.display = "none";
    });
    // 非 admin 时, "更多 ▾" dropdown 里的全部按钮都是 admin-only 已隐藏,
    // 整个 wrapper 也要藏起来, 否则会出现一个点开是空的按钮
    const moreActions = document.querySelector(".more-actions");
    if (moreActions) moreActions.style.display = "none";
  }

  // HR/部门主管 (dept_lead) 是数据查看者: 没有编辑权限, 隐藏编辑/账号/删除按钮
  // HR/部门主管 (dept_lead) 是数据查看者: 保留 toolbar + pagination + statsBar, 让他们能搜索/筛选/翻页
  if (isStaff) {
    const toolbar = document.querySelector(".toolbar");
    if (toolbar) toolbar.style.display = "none";
    const pagination = document.querySelector(".pagination");
    if (pagination) pagination.style.display = "none";
    const statsBar = document.querySelector(".stats-bar");
    if (statsBar) statsBar.style.display = "none";
  }

  // HR/部门主管 一次性看全公司员工 (后端 pageSize cap=100, 当前 19 个全部 fit),
  // staff 还是走默认 8 条/页
  if (Permission.role === "hr" || Permission.role === "dept_lead") {
    state.pageSize = 100;
  }
}

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

// ---------- CSV ----------
function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    const next = text[i + 1];
    if (char === '"') {
      if (inQuotes && next === '"') {
        field += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
      continue;
    }
    if (char === "," && !inQuotes) {
      row.push(field);
      field = "";
      continue;
    }
    if ((char === "\n" || char === "\r") && !inQuotes) {
      if (char === "\r" && next === "\n") i += 1;
      row.push(field);
      field = "";
      if (row.length > 1 || row[0] !== "") rows.push(row);
      row = [];
      continue;
    }
    field += char;
  }
  if (field || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

function mapCsvToItems(rows) {
  if (!rows.length) return [];
  const header = rows[0].map((cell) => cell.trim().toLowerCase());
  const mapping = {
    name: "name",
    gender: "gender",
    age: "age",
    phone: "phone",
    department: "department",
    title: "title",
    salary: "salary",
    hire_date: "hireDate",
    hiredate: "hireDate",
    birth_date: "birthDate",
    birthdate: "birthDate",
    姓名: "name",
    性别: "gender",
    年龄: "age",
    电话: "phone",
    部门: "department",
    职位: "title",
    薪资: "salary",
    入职日期: "hireDate",
    出生日期: "birthDate"
  };
  return rows.slice(1).map((row) => {
    const item = {};
    row.forEach((value, index) => {
      const key = mapping[header[index]];
      if (!key) return;
      item[key] = value.trim();
    });
    if (item.age) item.age = Number(item.age);
    if (item.salary) item.salary = Number(item.salary);
    return item;
  });
}

// ---------- 事件 ----------
// 查询只在"点击查询按钮"或"输入框内按回车"时触发, 输入过程不实时搜索
async function runSearch() {
  state.search = $("searchInput").value.trim();
  const dv = $("departmentInput").value;
  state.department = dv === "__unassigned__" ? "__unassigned__" : dv;
  state.page = 1;
  try {
    await loadEmployees();
  } catch (err) {
    showToast(err.message || "查询失败", "error");
  }
}

$("searchInput").addEventListener("keydown", (e) => {
  if (e.key === "Enter") runSearch();
});
$("departmentInput").addEventListener("change", () => runSearch());
$("btnSearch").addEventListener("click", runSearch);

btnAdd.addEventListener("click", () => {
  state.editingId = null;
  openDrawer("新增员工");
});

btnExport.addEventListener("click", async () => {
  try {
    const blob = await api.exportEmployees({
      search: state.search,
      department: state.department
    });
    downloadBlob(blob, "employees.csv");
    showToast("导出成功", "success");
  } catch (error) {
    showToast(error.message || "导出失败", "error");
  }
});

btnImport.addEventListener("click", () => {
  importFile.value = "";
  importFile.click();
});

btnTemplate.addEventListener("click", () => {
  const content = [
    "name,gender,age,phone,department,title,salary,hire_date,birth_date",
    "张三,男,26,13800001111,技术部,前端工程师,12000,2023-08-01,1998-05-12"
  ].join("\n");
  downloadBlob(new Blob([content], { type: "text/csv" }), "employees-template.csv");
});

importFile.addEventListener("change", async (event) => {
  const file = event.target.files[0];
  if (!file) return;

  // 限制 5MB
  if (file.size > 5 * 1024 * 1024) {
    showToast("文件过大, 请控制在 5MB 以内", "error");
    importFile.value = "";
    return;
  }

  try {
    const text = await file.text();
    let items = [];
    if (file.name.toLowerCase().endsWith(".json")) {
      items = JSON.parse(text);
    } else {
      const rows = parseCsv(text);
      items = mapCsvToItems(rows);
    }
    const payload = Array.isArray(items) ? items : items.items;
    if (!payload || !payload.length) {
      showToast("未识别到有效数据", "error");
      return;
    }
    const result = await api.importEmployees(payload);
    showToast(`成功导入 ${result.count} 条记录`, "success");
    await Promise.all([loadEmployees(), loadStats()]);
  } catch (error) {
    showToast(error.message || "导入失败", "error");
  } finally {
    importFile.value = "";
  }
});

$("btnCancel").addEventListener("click", closeDrawer);
btnDetailClose.addEventListener("click", closeDetail);

btnAccountClose.addEventListener("click", closeAccountDrawer);
btnAccountCancel.addEventListener("click", closeAccountDrawer);

// 点击半透明遮罩 / ESC 关闭抽屉, 防止 sticky header 不可用时用户被困住
const drawerClosers = [
  { el: drawer, close: closeDrawer },
  { el: detailDrawer, close: closeDetail },
  { el: accountDrawer, close: closeAccountDrawer }
];
drawerClosers.forEach(({ el, close }) => {
  if (!el) return;
  el.addEventListener("mousedown", (event) => {
    if (event.target === el) close();
  });
});
document.addEventListener("keydown", (event) => {
  if (event.key !== "Escape") return;
  for (let i = drawerClosers.length - 1; i >= 0; i--) {
    const { el, close } = drawerClosers[i];
    if (el && !el.classList.contains("hidden")) {
      close();
      return;
    }
  }
});

accountToggle.addEventListener("click", () => {
  const pwInput = accountForm.elements.password;
  const isPassword = pwInput.type === "password";
  pwInput.type = isPassword ? "text" : "password";
  const eyeOpen = accountToggle.querySelector(".eye-open");
  const eyeClosed = accountToggle.querySelector(".eye-closed");
  if (eyeOpen) eyeOpen.style.display = isPassword ? "none" : "block";
  if (eyeClosed) eyeClosed.style.display = isPassword ? "block" : "none";
});

accountForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  accountMsg.textContent = "";

  const password = accountForm.elements.password.value || "";
  const employeeId = state.accountEmployeeId;

  if (!employeeId) {
    accountMsg.textContent = "员工 id 缺失, 请重新打开";
    return;
  }
  if (password.length < 4) {
    accountMsg.textContent = "密码至少 4 位";
    return;
  }

  try {
    await api.setAccount(employeeId, password);
    closeAccountDrawer();
    showToast("密码已重置, 该员工可用新密码登录", "success");
  } catch (error) {
    accountMsg.textContent = error.message || "保存失败";
  }
});

$("btnPrev").addEventListener("click", async () => {
  if (state.page > 1) {
    state.page -= 1;
    await loadEmployees();
  }
});

$("btnNext").addEventListener("click", async () => {
  const totalPages = Math.max(Math.ceil(state.total / state.pageSize), 1);
  if (state.page < totalPages) {
    state.page += 1;
    await loadEmployees();
  }
});

$("btnFirst").addEventListener("click", async () => {
  if (state.page !== 1) {
    state.page = 1;
    await loadEmployees();
  }
});

$("btnLast").addEventListener("click", async () => {
  const totalPages = Math.max(Math.ceil(state.total / state.pageSize), 1);
  if (state.page !== totalPages) {
    state.page = totalPages;
    await loadEmployees();
  }
});

// 退出按钮: 由 common.js renderSidebar 内部统一注册, 这里不重复注册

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
    state.page = 1;
    try {
      await loadEmployees();
    } catch (err) {
      showToast(err.message || "排序失败", "error");
    }
  });
});

tableBody.addEventListener("click", async (event) => {
  const target = event.target.closest("button[data-action]");
  if (!target) return;
  const action = target.dataset.action;
  const id = target.dataset.id;
  if (!action || !id) return;

  try {
    if (action === "detail") {
      const data = await api.getEmployee(id);
      openDetail(data);
    }
    if (action === "edit") {
      // 不再从 DOM 单元格读取, 直接走 API
      const data = await api.getEmployee(id);
      state.editingId = id;
      openDrawer("编辑员工", {
        name: data.name,
        gender: data.gender,
        age: data.age,
        phone: data.phone,
        department: data.department,
        title: data.title,
        salary: data.salary,
        hireDate: denormalizeDate(data.hire_date),
        birthDate: denormalizeDate(data.birth_date)
      });
    }
    if (action === "account") {
      const data = await api.getEmployee(id);
      openAccountDrawer(data);
    }
    if (action === "delete") {
      if (confirm("确定删除该员工吗？")) {
        await api.deleteEmployee(id);
        showToast("删除成功", "success");
        await Promise.all([loadEmployees(), loadStats()]);
      }
    }
  } catch (error) {
    showToast(error.message || "操作失败", "error");
  }
});

employeeForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  formMsg.textContent = "";

  const payload = getFormData();
  if (!payload.name) {
    formMsg.textContent = "姓名不能为空";
    return;
  }
  if (payload.age !== null && (payload.age < 18 || payload.age > 65)) {
    formMsg.textContent = "年龄必须在 18-65 之间";
    return;
  }
  if (payload.phone && !/^1[3-9]\d{9}$/.test(payload.phone)) {
    formMsg.textContent = "请输入合法的 11 位手机号";
    return;
  }
  if (payload.birthDate && !/^\d{4}-\d{2}-\d{2}$/.test(payload.birthDate)) {
    formMsg.textContent = "出生日期格式应为 年/月/日 (例如 1998/05/12)";
    return;
  }
  if (payload.hireDate && !/^\d{4}-\d{2}-\d{2}$/.test(payload.hireDate)) {
    formMsg.textContent = "入职日期格式应为 年/月/日 (例如 2023/08/01)";
    return;
  }

  try {
    let updated;
    if (state.editingId) {
      updated = await api.updateEmployee(state.editingId, payload);
    } else {
      updated = await api.createEmployee(payload);
    }
    closeDrawer();
    showToast(state.editingId ? "更新成功" : "新增成功", "success");
    await Promise.all([loadEmployees(), loadStats()]);
    // Bug 2: HR 主管职位被改空时, 提醒超管及时指派新人
    if (updated && updated.hrSupervisorVacant) {
      alert("HR 主管职位已空缺, 请及时指派一名员工担任 HR 主管, 否则请假/出差审批将无人处理。");
    }
    // Fix A.4: title ↔ roles 联动 toast. 后端总是返回 titleRolesSynced (空数组也合法)
    if (updated && updated.titleRolesSynced) {
      const { added = [], removed = [] } = updated.titleRolesSynced;
      const parts = [];
      if (added.length)   parts.push(`新增 ${added.join("+")}`);
      if (removed.length) parts.push(`移除 ${removed.join("+")}`);
      if (parts.length) showToast(`职位联动: ${parts.join(", ")}`, "success");
    }
    // 跨 tab 通知: 其他 tab 的 employees.html / departments.html 刷新
    try { localStorage.setItem("ems_emp_change", String(Date.now())); } catch (e) { /* ignore quota */ }
  } catch (error) {
    formMsg.textContent = error.message || "保存失败";
  }
});

// 跨 tab 同步: 其他 tab 改了员工 (含部门) 后, 这个 tab 自动刷新
// (用 storage event 实现, 同源不同 tab 之间 localStorage 修改会触发)
window.addEventListener("storage", (e) => {
  if (e.key !== "ems_emp_change") return;
  loadEmployees().catch((err) => showToast(err.message || "刷新失败", "error"));
});

(async () => {
  if (!ensureLogin()) return;
  await loadPermissions();
  renderSidebar(document.getElementById("sidebar"), { activeCode: "employee:list" });
  // 填充部门筛选下拉
  try {
    const { items } = await api.listDepartments();
    const sel = $("departmentInput");
    items.forEach(d => { const o = document.createElement("option"); o.value = d.dept_name; o.textContent = d.dept_name; sel.appendChild(o); });
  } catch (e) { /* 忽略 */ }
  applyRoleUI();
  await Promise.all([loadStats(), loadEmployees()]).catch((err) => {
    showToast(err.message || "加载失败", "error");
  });
})();
