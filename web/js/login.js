const btnLogin = document.getElementById("btnLogin");
const msg = document.getElementById("msg");
const usernameInput = document.getElementById("username");
const passwordInput = document.getElementById("password");

// showToast 已在 common.js 定义

function tryRedirectIfLoggedIn() {
  const token = localStorage.getItem("ems_token");
  const user = localStorage.getItem("ems_user");
  if (token && user) {
    location.href = "./employees.html";
    return true;
  }
  return false;
}

function setActiveRole(role) {
  const roleBtns = document.querySelectorAll(".role-btn");
  roleBtns.forEach((b) => b.classList.toggle("active", b.dataset.role === role));
}

function applyRoleDefaultUsername(role) {
  const savedUser = localStorage.getItem("ems_remember");
  if (savedUser) return; // 有记住的用户名就不覆盖
  const defaultUsers = { admin: "admin", staff: "HR472001" };
  if (defaultUsers[role]) usernameInput.value = defaultUsers[role];
}

async function doLogin() {
  const username = usernameInput.value.trim();
  const password = passwordInput.value;

  msg.textContent = "";
  if (!username || !password) {
    msg.textContent = "请输入用户名和密码";
    return;
  }

  btnLogin.disabled = true;
  btnLogin.classList.add("loading");
  try {
    const result = await api.login(username, password);
    localStorage.setItem("ems_token", result.token);
    localStorage.setItem("ems_user", JSON.stringify(result.user));

    const rememberMe = document.getElementById("rememberMe")?.checked;
    if (rememberMe) {
      localStorage.setItem("ems_remember", username);
    } else {
      localStorage.removeItem("ems_remember");
    }

    showToast("登录成功", "success", 1200);
    location.href = "./employees.html";
  } catch (error) {
    msg.textContent = error.message || "登录失败，请检查用户名和密码";
    showToast(msg.textContent, "error");
  } finally {
    btnLogin.disabled = false;
    btnLogin.classList.remove("loading");
  }
}

// 自动填充记住的用户名
const savedUser = localStorage.getItem("ems_remember");
if (savedUser) {
  usernameInput.value = savedUser;
  const rememberCheck = document.getElementById("rememberMe");
  if (rememberCheck) rememberCheck.checked = true;
}

// 角色选择器
document.querySelectorAll(".role-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    const role = btn.dataset.role;
    setActiveRole(role);
    applyRoleDefaultUsername(role);
    usernameInput.focus();
  });
});

// 密码显示/隐藏
const togglePassword = document.getElementById("togglePassword");
if (togglePassword) {
  togglePassword.addEventListener("click", () => {
    const isPassword = passwordInput.type === "password";
    passwordInput.type = isPassword ? "text" : "password";
    const eyeOpen = togglePassword.querySelector(".eye-open");
    const eyeClosed = togglePassword.querySelector(".eye-closed");
    if (eyeOpen) eyeOpen.style.display = isPassword ? "none" : "block";
    if (eyeClosed) eyeClosed.style.display = isPassword ? "block" : "none";
  });
}

btnLogin.addEventListener("click", doLogin);

// 回车登录
[usernameInput, passwordInput].forEach((el) => {
  el.addEventListener("keydown", (e) => {
    if (e.key === "Enter") doLogin();
  });
});

// 默认选中管理员
setActiveRole("admin");
applyRoleDefaultUsername("admin");

tryRedirectIfLoggedIn();
