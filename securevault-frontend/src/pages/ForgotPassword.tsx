import React, { useState, useEffect, FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import "../styles/styles.css";
import { toast } from "react-toastify";

const ForgotPassword: React.FC = () => {
  const [email, setEmail] = useState("");
  const [failedAttempts, setFailedAttempts] = useState(0);
  const [isLockedOut, setIsLockedOut] = useState(false);
  const [lockoutEndTime, setLockoutEndTime] = useState<number | null>(null);
  const navigate = useNavigate();

  const MAX_ATTEMPTS = 3;
  const LOCKOUT_DURATION = 10 * 60 * 1000; // 10 minutes

  // Load lockout state from localStorage on mount
  useEffect(() => {
    const storedAttempts = localStorage.getItem("forgotPasswordFailedAttempts");
    const storedLockoutEndTime = localStorage.getItem("forgotPasswordLockoutEndTime");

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

  // Timer to check if lockout period has expired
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

  // Reset lockout state
  const resetLockout = () => {
    setFailedAttempts(0);
    setIsLockedOut(false);
    setLockoutEndTime(null);
    localStorage.removeItem("forgotPasswordFailedAttempts");
    localStorage.removeItem("forgotPasswordLockoutEndTime");
  };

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
      ? '<i className="fas fa-moon"></i>'
      : '<i className="fas fa-sun"></i>';
  }, []);

  // Click Outside to Trigger Scale Animation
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
      toast.error(`Too many failed password reset attempts. Try again in ${remainingSeconds} seconds.`);
      return;
    }

    if (!email) {
      toast.error("Please enter your email.");
      return;
    }

    // Basic email validation
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      toast.error("Please enter a valid email address.");
      return;
    }

    fetch("http://localhost:5000/api/users/password-reset/request", { // Updated endpoint
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email }),
    })
      .then((response: Response) => {
        if (!response.ok) {
          throw new Error(`HTTP error! status: ${response.status}`);
        }
        return response.json();
      })
      .then((data: any) => {
        toast.success("Password reset OTP sent! Check your email.");
        resetLockout();
        navigate("/verify-otp", { state: { email } });
      })
      .catch((error: Error) => {
        const newAttempts = failedAttempts + 1;
        setFailedAttempts(newAttempts);
        localStorage.setItem("forgotPasswordFailedAttempts", newAttempts.toString());

        if (newAttempts >= MAX_ATTEMPTS) {
          setIsLockedOut(true);
          const endTime = Date.now() + LOCKOUT_DURATION;
          setLockoutEndTime(endTime);
          localStorage.setItem("forgotPasswordLockoutEndTime", endTime.toString());
          toast.error("Too many failed attempts. Locked for 10 minutes.");
        } else {
          toast.error(error.message || "Invalid email or failed to send reset OTP.");
        }
      });
  };

  const handleResend = () => {
    if (isLockedOut) {
      const remainingSeconds = Math.ceil(((lockoutEndTime || 0) - Date.now()) / 1000);
      toast.error(`Too many failed password reset attempts. Try again in ${remainingSeconds} seconds.`);
      return;
    }

    if (!email) {
      toast.error("Please enter your email first.");
      return;
    }

    // Basic email validation
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      toast.error("Please enter a valid email address.");
      return;
    }

    fetch("http://localhost:3000/api/users/password-reset/request", { // Updated endpoint
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email }),
    })
      .then((response: Response) => {
        if (!response.ok) {
          throw new Error(`HTTP error! status: ${response.status}`);
        }
        return response.json();
      })
      .then((data: any) => {
        toast.success("New password reset OTP sent! Check your email.");
        resetLockout();
      })
      .catch((error: Error) => {
        const newAttempts = failedAttempts + 1;
        setFailedAttempts(newAttempts);
        localStorage.setItem("forgotPasswordFailedAttempts", newAttempts.toString());

        if (newAttempts >= MAX_ATTEMPTS) {
          setIsLockedOut(true);
          const endTime = Date.now() + LOCKOUT_DURATION;
          setLockoutEndTime(endTime);
          localStorage.setItem("forgotPasswordLockoutEndTime", endTime.toString());
          toast.error("Too many failed attempts. Locked for 10 minutes.");
        } else {
          toast.error(error.message || "Failed to resend reset OTP.");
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
      <button className="close-btn" onClick={() => navigate("/")}>
        ✕
      </button>
      <div className="login-form">
        <h2>Forgot Password</h2>
        <form id="forgotPasswordForm" onSubmit={handleSubmit}>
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
          <button type="submit" className="btn" disabled={isLockedOut}>
            Send Reset OTP
          </button>
          <p className="signup-text">
            Remember your password? <a href="/login">Login</a>
          </p>
          <p className="resend-text">
            Didn’t receive the OTP?{" "}
            <button type="button" className="resend-btn" onClick={handleResend} disabled={isLockedOut}>
              Resend
            </button>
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

export default ForgotPassword;