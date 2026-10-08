// users.html 启动脚本（外部文件，兼容 helmet CSP）
(async () => {
  await loadPermissions();
  renderSidebar(document.getElementById("sidebar"), { activeCode: "user:list" });
  initUsersPage();
})();
