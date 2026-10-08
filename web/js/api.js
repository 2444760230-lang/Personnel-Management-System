const api = (() => {
  const baseUrl = "/api";
  const TOKEN_KEY = "ems_token";
  const USER_KEY = "ems_user";

  const getToken = () => localStorage.getItem(TOKEN_KEY) || "";

  const logoutAndRedirect = () => {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
    if (!location.pathname.endsWith("login.html")) {
      location.href = "./login.html";
    }
  };

  const handleUnauthorized = (response) => {
    if (response.status === 401) {
      logoutAndRedirect();
      throw new Error("Unauthorized");
    }
  };

  const buildHeaders = (extra = {}) => {
    const headers = { ...extra };
    if (!headers["Content-Type"] && !(extra.body instanceof FormData)) {
      headers["Content-Type"] = "application/json";
    }
    const token = getToken();
    if (token) headers.Authorization = `Bearer ${token}`;
    return headers;
  };

  // 共享 fetch + 鉴权 + 错误处理, 业务层 (request / requestBlob) 只负责解析 response body
  async function _fetch(path, options = {}) {
    const response = await fetch(`${baseUrl}${path}`, {
      ...options,
      headers: buildHeaders(options.headers)
    });

    handleUnauthorized(response);

    if (!response.ok) {
      const data = await response.json().catch(() => ({}));
      throw new Error(data.message || "Request failed");
    }

    return response;
  }

  async function request(path, options = {}) {
    const response = await _fetch(path, options);
    return response.json();
  }

  async function requestBlob(path, options = {}) {
    const response = await _fetch(path, options);
    return response.blob();
  }

  return {
    login: (account, password) =>
      request("/login", {
        method: "POST",
        body: JSON.stringify({ account, password })
      }),
    getStats: () => request("/stats"),
    listEmployees: (params) => {
      const query = new URLSearchParams(params).toString();
      return request(`/employees?${query}`);
    },
    getEmployee: (id) => request(`/employees/${id}`),
    createEmployee: (payload) =>
      request("/employees", { method: "POST", body: JSON.stringify(payload) }),
    updateEmployee: (id, payload) =>
      request(`/employees/${id}`, { method: "PUT", body: JSON.stringify(payload) }),
    deleteEmployee: (id) => request(`/employees/${id}`, { method: "DELETE" }),
    exportEmployees: (params) => {
      const query = new URLSearchParams(params || {}).toString();
      return requestBlob(`/employees/export?${query}`);
    },
    importEmployees: (items) =>
      request("/employees/import", { method: "POST", body: JSON.stringify({ items }) }),
    setAccount: (employeeId, password) =>
      request(`/employees/${employeeId}/account`, {
        method: "POST",
        body: JSON.stringify({ password })
      }),
    listDepartments: (params) => {
      const query = new URLSearchParams(params || {}).toString();
      return request(`/departments${query ? `?${query}` : ""}`);
    },
    createDepartment: (deptName) =>
      request("/departments", { method: "POST", body: JSON.stringify({ deptName }) }),
    updateDepartment: (id, deptName) =>
      request(`/departments/${id}`, { method: "PUT", body: JSON.stringify({ deptName }) }),
    deleteDepartment: (id) =>
      request(`/departments/${id}`, { method: "DELETE" }),

    // -------- RBAC + 审批 (Task 3.1) --------
    // 当前用户可见菜单 (驱动 sidebar 渲染)
    getMenu: () => request("/menu"),
    // 角色管理
    listRoles: () => request("/roles"),
    getRole: (id) => request(`/roles/${id}`),
    createRole: (payload) => request("/roles", { method: "POST", body: JSON.stringify(payload) }),
    deleteRole: (id) => request(`/roles/${id}`, { method: "DELETE" }),
    setRoleMenus: (id, menuIds) =>
      request(`/roles/${id}/menus`, { method: "PUT", body: JSON.stringify({ menuIds }) }),
    // 全量菜单 (admin/super_admin 分配菜单时用, 拿到所有菜单而不是当前用户可见的)
    listAllMenus: () => request("/admin/menus"),
    // 用户管理
    listUsers: () => request("/admin/users"),
    listAdminRoles: () => request("/admin/roles"),
    setUserRoles: (userType, id, roleCodes) =>
      request(`/admin/users/${userType}/${encodeURIComponent(id)}/roles`, {
        method: "PUT",
        body: JSON.stringify({ role_codes: roleCodes }),
      }),
    // 审批
    listMyRequests: (params) => {
      const query = new URLSearchParams(params || {}).toString();
      return request(`/approvals?${query}`);
    },
    createRequest: (payload) =>
      request("/approvals", { method: "POST", body: JSON.stringify(payload) }),
    getRequest: (id) => request(`/approvals/${id}`),
    listTodo: () => request("/approvals/todo"),
    decideRequest: (id, decision) =>
      request(`/approvals/${id}/decision`, { method: "POST", body: JSON.stringify(decision) }),
    withdrawRequest: (id) => request(`/approvals/${id}/withdraw`, { method: "POST" }),
    // 通知
    notificationCount: () => request("/notifications/count"),
    listNotifications: () => request("/notifications"),
    markNotificationRead: (id) =>
      request(`/notifications/${id}/read`, { method: "POST" }),
    markAllNotificationsRead: () =>
      request("/notifications/read-all", { method: "POST" }),
    // 全部员工 (部门管理"查看员工"/"添加员工"用, 不分页)
    listAllEmployees: () =>
      request("/employees/all"),
  };
})();
