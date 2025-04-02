// script.js
document.addEventListener("DOMContentLoaded", () => {
    const darkModeToggle = document.querySelector(".dark-mode-toggle");
    const body = document.body;
    const loginForm = document.getElementById("loginForm");
    const registerForm = document.getElementById("registerForm");
    const forgotPasswordForm = document.getElementById("forgotPasswordForm");
    const rememberMe = document.getElementById("rememberMe");
    const emailInput = document.getElementById("email");
  
    // Check localStorage for dark mode preference
    if (localStorage.getItem("darkMode") === "true") {
      body.classList.add("dark-mode");
      darkModeToggle.innerHTML = '<i class="fas fa-sun"></i>';
    } else {
      body.classList.add("light-mode");
      darkModeToggle.innerHTML = '<i class="fas fa-moon"></i>';
    }
  
    // Load remembered email on login page
    if (emailInput && localStorage.getItem("rememberedEmail")) {
      emailInput.value = localStorage.getItem("rememberedEmail") || "";
      if (rememberMe) rememberMe.checked = true;
    }
  
    // Dark mode toggle
    darkModeToggle.addEventListener("click", () => {
      if (body.classList.contains("dark-mode")) {
        body.classList.remove("dark-mode");
        body.classList.add("light-mode");
        darkModeToggle.innerHTML = '<i class="fas fa-moon"></i>';
        localStorage.setItem("darkMode", "false");
      } else {
        body.classList.remove("light-mode");
        body.classList.add("dark-mode");
        darkModeToggle.innerHTML = '<i class="fas fa-sun"></i>';
        localStorage.setItem("darkMode", "true");
      }
    });
  
    // Form submissions
    if (loginForm) {
      loginForm.addEventListener("submit", (e) => {
        e.preventDefault();
        const email = document.getElementById("email").value;
        const password = document.getElementById("password").value;
  
        if (!email || !password) {
          alert("Please enter both email and password.");
          return;
        }
  
        if (rememberMe && rememberMe.checked) {
          localStorage.setItem("rememberedEmail", email);
        } else {
          localStorage.removeItem("rememberedEmail");
        }
  
        alert(`Logging in with ${email} and ${password}`);
        // Add your fetch logic here for actual API call
      });
    }
  
    if (registerForm) {
      registerForm.addEventListener("submit", (e) => {
        e.preventDefault();
        const email = document.getElementById("email").value;
        const password = document.getElementById("password").value;
        const confirmPassword = document.getElementById("confirmPassword").value;
  
        if (!email || !password || !confirmPassword) {
          alert("Please fill in all fields.");
          return;
        }
        if (password !== confirmPassword) {
          alert("Passwords do not match.");
          return;
        }
  
        alert(`Registering with ${email}`);
        // Add your fetch logic here for actual API call
      });
    }
  
    if (forgotPasswordForm) {
      forgotPasswordForm.addEventListener("submit", (e) => {
        e.preventDefault();
        const email = document.getElementById("email").value;
  
        if (!email) {
          alert("Please enter your email.");
          return;
        }
  
        alert(`Password reset requested for ${email}`);
        // Add your fetch logic here for actual API call
      });
    }
  
    // Close button action
    document.querySelector(".close-btn").addEventListener("click", () => {
      window.location.href = "login.html"; // Return to login page
    });
  });