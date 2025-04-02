// src/pages/Login.tsx
import React, { useState, useEffect, FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import "../styles/styles.css";
import { toast } from "react-toastify";

const Login: React.FC = () => {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [failedAttempts, setFailedAttempts] = useState(0);
  const [isLockedOut, setIsLockedOut] = useState(false);
  const [lockoutEndTime, setLockoutEndTime] = useState<number | null>(null);
  const navigate = useNavigate();

  const MAX_ATTEMPTS = 5;
  const LOCKOUT_DURATION = 10 * 60 * 1000; // 10 minutes

  // Check if already logged in
  useEffect(() => {
    const token = localStorage.getItem("token");
    if (token) {
      // If token exists, redirect to home.html
      window.location.href = "/html/home.html";
    }
  }, []);

  useEffect(() => {
    const storedAttempts = localStorage.getItem("failedAttempts");
    const storedLockoutEndTime = localStorage.getItem("lockoutEndTime");

    if (storedAttempts) {
      setFailedAttempts(parseInt(storedAttempts, 10));
    }

    if (storedLockoutEndTime) {
      const endTime = parseInt(storedLockoutEndTime, 10);
      const currentTime = Date.now();

      if (currentTime < endTime) {
        setIsLockedOut(true);
        setLockoutEndTime(endTime);
      } else {
        resetLockout();
      }
    }
  }, []);

  useEffect(() => {
    if (isLockedOut && lockoutEndTime) {
      const remainingTime = lockoutEndTime - Date.now();
      if (remainingTime <= 0) {
        resetLockout();
      } else {
        const timer = setTimeout(() => {
          resetLockout();
        }, remainingTime);
        return () => clearTimeout(timer);
      }
    }
  }, [isLockedOut, lockoutEndTime]);

  const resetLockout = () => {
    setFailedAttempts(0);
    setIsLockedOut(false);
    setLockoutEndTime(null);
    localStorage.removeItem("failedAttempts");
    localStorage.removeItem("lockoutEndTime");
  };

  useEffect(() => {
    let idleTimer: NodeJS.Timeout;

    const resetIdleTimer = () => {
      clearTimeout(idleTimer);
      document.body.classList.remove("idle-animation");
      idleTimer = setTimeout(() => {
        document.body.classList.add("idle-animation");
      }, 2 * 60 * 1000);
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

  useEffect(() => {
    const isDark = localStorage.getItem("darkMode") === "true";
    document.body.classList.toggle("dark-mode", isDark);
    document.body.classList.toggle("light-mode", !isDark);
    document.querySelector(".dark-mode-toggle")!.innerHTML = isDark
      ? '<i className="fas fa-moon"></i>'
      : '<i className="fas fa-sun"></i>';
  }, []);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      const form = document.querySelector(".login-form");
      const darkModeToggle = document.querySelector(".dark-mode-toggle");
      const closeBtn = document.querySelector(".close-btn");

      if (
        form &&
        !form.contains(event.target as Node) &&
        darkModeToggle &&
        !darkModeToggle.contains(event.target as Node) &&
        closeBtn &&
        !closeBtn.contains(event.target as Node)
      ) {
        document.body.classList.add("scale-move");
      }
    };

    window.addEventListener("click", handleClickOutside);
    return () => {
      window.removeEventListener("click", handleClickOutside);
    };
  }, []);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();

    if (isLockedOut) {
      const remainingSeconds = Math.ceil(((lockoutEndTime || 0) - Date.now()) / 1000);
      toast.error(`Too many failed attempts. Please try again in ${remainingSeconds} seconds.`);
      return;
    }

    if (!email || !password) {
      toast.error("Please fill in all fields.");
      return;
    }

    fetch("http://localhost:3000/api/users/login", { // Added /api prefix
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    })
      .then((response) => {
        if (!response.ok) {
          throw new Error(`HTTP error! status: ${response.status}`);
        }
        return response.json();
      })
      .then((data) => {
        if (data.success && data.requiresOtp) {
          toast.success("OTP sent to your email. Please verify.");
          localStorage.setItem("userId", data.userId);
          navigate("/verify-otp", { state: { email: data.email, userId: data.userId } });
          resetLockout();
        } else if (data.success) {
          toast.success("Login successful!");
          localStorage.setItem("token", data.token);
          resetLockout();
          window.location.href = "/html/home.html";
        } else {
          const newAttempts = failedAttempts + 1;
          setFailedAttempts(newAttempts);
          localStorage.setItem("failedAttempts", newAttempts.toString());

          if (newAttempts >= MAX_ATTEMPTS) {
            setIsLockedOut(true);
            const endTime = Date.now() + LOCKOUT_DURATION;
            setLockoutEndTime(endTime);
            localStorage.setItem("lockoutEndTime", endTime.toString());
            toast.error("Too many failed attempts. Account locked for 10 minutes.");
          } else {
            toast.error(data.error || "Login failed.");
            if (data.warning) {
              toast.warn(data.warning);
            }
          }
        }
      })
      .catch((error) => {
        const newAttempts = failedAttempts + 1;
        setFailedAttempts(newAttempts);
        localStorage.setItem("failedAttempts", newAttempts.toString());

        if (newAttempts >= MAX_ATTEMPTS) {
          setIsLockedOut(true);
          const endTime = Date.now() + LOCKOUT_DURATION;
          setLockoutEndTime(endTime);
          localStorage.setItem("lockoutEndTime", endTime.toString());
          toast.error("Too many failed attempts. Account locked for 10 minutes.");
        } else {
          console.error("Fetch error:", error.message);
          toast.error("Error: " + error.message);
        }
      });
  };

  const toggleDarkMode = () => {
    const isDark = !document.body.classList.contains("dark-mode");
    document.body.classList.toggle("dark-mode", isDark);
    document.body.classList.toggle("light-mode", !isDark);
    document.querySelector(".dark-mode-toggle")!.innerHTML = isDark
      ? '<i className="fas fa-moon"></i>'
      : '<i className="fas fa-sun"></i>';
    localStorage.setItem("darkMode", isDark.toString());
  };

  return (
    <div className="login-container">
      <div className="wave-layer-1"></div>
      <div className="wave-layer-2"></div>
      <button className="close-btn" onClick={() => (window.location.href = "/html/home.html")}>
        ✕
      </button>
      <div className="login-form">
        <h2>Login</h2>
        <form id="loginForm" onSubmit={handleSubmit}>
          <div className="input-group">
            <input
              type="email"
              placeholder="Email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              disabled={isLockedOut}
            />
            <i className="fas fa-envelope input-icon"></i>
          </div>
          <div className="input-group">
            <input
              type="password"
              placeholder="Password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              disabled={isLockedOut}
            />
            <i className="fas fa-lock input-icon"></i>
          </div>
          <div className="options">
            <div className="remember-me">
              <input type="checkbox" id="rememberMe" disabled={isLockedOut} />
              <span>Remember Me</span>
            </div>
            <a href="/forgot-password">Forgot Password?</a>
          </div>
          <button type="submit" className="btn" disabled={isLockedOut}>
            Login
          </button>
          <p className="signup-text">
            Don’t have an account? <a href="/register">Register</a>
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

export default Login;