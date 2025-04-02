import React, { useState, useEffect, FormEvent } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import "../styles/styles.css";
import { toast } from "react-toastify";

const ResetPassword: React.FC = () => {
  const [newPassword, setNewPassword] = useState("");
  const [confirmNewPassword, setConfirmNewPassword] = useState("");
  const navigate = useNavigate();
  const location = useLocation();

  // Get email from navigation state (passed from VerifyOTP)
  const email = location.state?.email || "";

  // Idle Timer Logic
  useEffect(() => {
    let idleTimer: NodeJS.Timeout;

    const resetIdleTimer = () => {
      clearTimeout(idleTimer);
      document.body.classList.remove("idle-animation");
      idleTimer = setTimeout(() => {
        document.body.classList.add("idle-animation");
      }, 2 * 60 * 1000); // 2 minutes
    };

    window.addEventListener("mousemove", resetIdleTimer);
    window.addEventListener("keydown", resetIdleTimer);
    window.addEventListener("click", resetIdleTimer);

    resetIdleTimer();

    return () => {
      clearTimeout(idleTimer);
      window.removeEventListener("mousemove", resetIdleTimer);
      window.removeEventListener("keydown", resetIdleTimer);
      window.removeEventListener("click", resetIdleTimer);
    };
  }, []);

  // Dark Mode Initialization
  useEffect(() => {
    const isDark = localStorage.getItem("darkMode") === "true";
    document.body.classList.toggle("dark-mode", isDark);
    document.body.classList.toggle("light-mode", !isDark);
    document.querySelector(".dark-mode-toggle")!.innerHTML = isDark
      ? '<i className="fas fa-sun"></i>'
      : '<i className="fas fa-moon"></i>';
  }, []);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!email || !newPassword || !confirmNewPassword) {
      toast.error("Please fill in all fields.");
      return;
    }
    if (newPassword !== confirmNewPassword) {
      toast.error("Passwords do not match.");
      return;
    }

    fetch("/api/reset-password", { // Proxy will rewrite to /api/users/password-reset/reset
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, newPassword, confirmNewPassword }),
    })
      .then((response) => response.json())
      .then((data) => {
        if (data.success) {
          toast.success("Password reset successfully!");
          navigate("/login");
        } else {
          toast.error(data.message || "Failed to reset password.");
        }
      })
      .catch((error) => toast.error("Error: " + error.message));
  };

  const toggleDarkMode = () => {
    const isDark = !document.body.classList.contains("dark-mode");
    document.body.classList.toggle("dark-mode", isDark);
    document.body.classList.toggle("light-mode", !isDark);
    document.querySelector(".dark-mode-toggle")!.innerHTML = isDark
      ? '<i className="fas fa-sun"></i>'
      : '<i className="fas fa-moon"></i>';
    localStorage.setItem("darkMode", isDark.toString());
  };

  return (
    <div className="login-container">
      <div className="wave-layer-1"></div>
      <div className="wave-layer-2"></div>
      <button className="close-btn" onClick={() => navigate("/login")}>
        ✕
      </button>
      <div className="login-form">
        <h2>Reset Password</h2>
        <form id="resetPasswordForm" onSubmit={handleSubmit}>
          <div className="input-group">
            <input
              type="email"
              placeholder="Email"
              value={email}
              onChange={(e) => navigate(location.pathname, { state: { email: e.target.value } })}
              required
              readOnly={!!location.state?.email}
            />
            <i className="fas fa-envelope input-icon"></i>
          </div>
          <div className="input-group">
            <input
              type="password"
              placeholder="New Password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              required
            />
            <i className="fas fa-lock input-icon"></i>
          </div>
          <div className="input-group">
            <input
              type="password"
              placeholder="Confirm New Password"
              value={confirmNewPassword}
              onChange={(e) => setConfirmNewPassword(e.target.value)}
              required
            />
            <i className="fas fa-lock input-icon"></i>
          </div>
          <button type="submit" className="btn">
            Reset Password
          </button>
          <p className="signup-text">
            Back to <a href="/login">Login</a>
          </p>
        </form>
      </div>
      <button className="dark-mode-toggle" onClick={toggleDarkMode}>
        <i className="fas fa-moon"></i>
      </button>
      <div className="penguin-container">
        <div className="penguin-1"></div>
        <div className="penguin-2"></div>
        <div className="penguin-3"></div>
        <div className="portal"></div>
      </div>
    </div>
  );
};

export default ResetPassword;