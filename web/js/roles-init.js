// roles.html 启动脚本. 抽到外部文件, 避开 helmet CSP 拒绝 inline script 的限制.
(async () => {
  await loadPermissions();
  renderSidebar(document.getElementById("sidebar"), { activeCode: "role:list" });
  initRolesPage();
})();
