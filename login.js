/* ==========================================
   HEALTHHIVE — ADMIN LOGIN (login.js)
   ========================================== */

(function () {
    "use strict";

    const HH = window.HealthHive;

    // Prototype credentials (in production, authentication must run on a backend server)
    const DEMO_USERNAME = "admin";
    const DEMO_PASSWORD = "123";

    if (HH.isAdminLoggedIn()) {
        window.location.href = "admin.html";
        return;
    }

    const loginForm = document.getElementById("loginForm");
    const usernameInput = document.getElementById("username");
    const passwordInput = document.getElementById("password");
    const togglePasswordBtn = document.getElementById("togglePassword");
    const errorMessage = document.getElementById("errorMessage");

    togglePasswordBtn.addEventListener("click", function () {
        const isHidden = passwordInput.type === "password";
        passwordInput.type = isHidden ? "text" : "password";
        togglePasswordBtn.textContent = isHidden ? "Hide" : "Show";
        togglePasswordBtn.setAttribute(
            "aria-label",
            isHidden ? "Hide password" : "Show password"
        );
    });

    loginForm.addEventListener("submit", function (event) {
        event.preventDefault();

        const username = usernameInput.value.trim();
        const password = passwordInput.value;

        if (username === DEMO_USERNAME && password === DEMO_PASSWORD) {
            errorMessage.hidden = true;
            HH.loginAdmin();
            window.location.href = "admin.html";
        } else {
            errorMessage.textContent = "Invalid username or password. Please try again.";
            errorMessage.hidden = false;
            passwordInput.value = "";
            passwordInput.focus();
        }
    });
})();
