// approvals.html 启动脚本. 抽到外部文件避开 helmet CSP 拒绝 inline script
(async () => {
  await loadPermissions();
  renderSidebar(document.getElementById("sidebar"), {
    activeCode: new URLSearchParams(location.search).get("tab") === "todo"
      ? "approval:todo" : "approval:list",
  });
  initApprovalsPage();
})();
