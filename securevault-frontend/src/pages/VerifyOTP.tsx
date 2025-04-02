// src/pages/VerifyOTP.tsx
import React, { useState, useEffect, FormEvent } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import "../styles/styles.css";
import { toast } from "react-toastify";

const VerifyOTP: React.FC = () => {
  const [otp, setOtp] = useState("");
  const [failedAttempts, setFailedAttempts] = useState(0);
  const [isLockedOut, setIsLockedOut] = useState(false);
  const [lockoutEndTime, setLockoutEndTime] = useState<number | null>(null);
  const [remainingTime, setRemainingTime] = useState<number>(0);
  const navigate = useNavigate();
  const location = useLocation();
  const { state } = location as { state: { email: string; userId: string } };

  const MAX_ATTEMPTS = 3;
  const LOCKOUT_DURATION = 10 * 60 * 1000; // 10 minutes

  // Load lockout state from localStorage on mount
  useEffect(() => {
    const storedAttempts = localStorage.getItem("verifyOtpFailedAttempts");
    const storedLockoutEndTime = localStorage.getItem("verifyOtpLockoutEndTime");

    if (storedAttempts) {
      setFailedAttempts(parseInt(storedAttempts, 10));
    }

    if (storedLockoutEndTime) {
      const endTime = parseInt(storedLockoutEndTime, 10);
      const currentTime = Date.now();

      if (currentTime < endTime) {
        setIsLockedOut(true);
        setLockoutEndTime(endTime);
        setRemainingTime(Math.ceil((endTime - currentTime) / 1000));
      } else {
        resetLockout();
      }
    }
  }, []);

  // Countdown timer for lockout period
  useEffect(() => {
    if (isLockedOut && lockoutEndTime) {
      const interval = setInterval(() => {
        const remaining = Math.ceil((lockoutEndTime - Date.now()) / 1000);
        setRemainingTime(remaining);

        if (remaining <= 0) {
          resetLockout();
          clearInterval(interval);
        }
      }, 1000);

      return () => clearInterval(interval);
    }
  }, [isLockedOut, lockoutEndTime]);

  // Reset lockout state
  const resetLockout = () => {
    setFailedAttempts(0);
    setIsLockedOut(false);
    setLockoutEndTime(null);
    setRemainingTime(0);
    localStorage.removeItem("verifyOtpFailedAttempts");
    localStorage.removeItem("verifyOtpLockoutEndTime");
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
    const toggleButton = document.querySelector(".dark-mode-toggle");
    if (toggleButton) {
      toggleButton.innerHTML = isDark
        ? '<i class="fas fa-moon"></i>'
        : '<i class="fas fa-sun"></i>';
    }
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

  const handleVerify = (e: FormEvent) => {
    e.preventDefault();

    if (isLockedOut) {
      toast.error(`Too many failed OTP attempts. Try again in ${remainingTime} seconds.`);
      return;
    }

    if (!otp) {
      toast.error("Please enter the OTP.");
      return;
    }

    if (!state?.userId) {
      toast.error("User ID not found. Please try logging in again.");
      navigate("/login");
      return;
    }

    fetch("http://localhost:3000/api/users/verify-otp", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId: state.userId, otp }),
    })
      .then((response) => {
        if (!response.ok) {
          throw new Error(`HTTP error! status: ${response.status}`);
        }
        return response.json();
      })
      .then((data) => {
        console.log("🔍 [Frontend] Verify OTP Response:", data);
        if (data.success) {
          toast.success("OTP verified successfully!");
          localStorage.setItem("token", data.token);
          localStorage.removeItem("userId");
          resetLockout();
          navigate("/dashboard"); // Redirect to a React route
        } else {
          const newAttempts = failedAttempts + 1;
          setFailedAttempts(newAttempts);
          localStorage.setItem("verifyOtpFailedAttempts", newAttempts.toString());

          if (newAttempts >= MAX_ATTEMPTS) {
            setIsLockedOut(true);
            const endTime = Date.now() + LOCKOUT_DURATION;
            setLockoutEndTime(endTime);
            setRemainingTime(Math.ceil(LOCKOUT_DURATION / 1000));
            localStorage.setItem("verifyOtpLockoutEndTime", endTime.toString());
            toast.error("Too many failed attempts. Locked for 10 minutes.");
          } else {
            toast.error(data.error || "Invalid OTP.");
          }
        }
      })
      .catch((error) => {
        console.error("❌ [Frontend] Error verifying OTP:", error);
        const newAttempts = failedAttempts + 1;
        setFailedAttempts(newAttempts);
        localStorage.setItem("verifyOtpFailedAttempts", newAttempts.toString());

        if (newAttempts >= MAX_ATTEMPTS) {
          setIsLockedOut(true);
          const endTime = Date.now() + LOCKOUT_DURATION;
          setLockoutEndTime(endTime);
          setRemainingTime(Math.ceil(LOCKOUT_DURATION / 1000));
          localStorage.setItem("verifyOtpLockoutEndTime", endTime.toString());
          toast.error("Too many failed attempts. Locked for 10 minutes.");
        } else {
          toast.error("Error verifying OTP: " + error.message);
        }
      });
  };

  const resendOTP = () => {
    if (!state?.userId || !state?.email) {
      toast.error("User session not found. Please log in again.");
      navigate("/login");
      return;
    }

    fetch("http://localhost:3000/api/users/resend-otp", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId: state.userId, email: state.email }),
    })
      .then((response) => {
        if (!response.ok) {
          throw new Error(`HTTP error! status: ${response.status}`);
        }
        return response.json();
      })
      .then((data) => {
        if (data.success) {
          toast.success("OTP resent successfully!");
        } else {
          toast.error(data.message || "Failed to resend OTP.");
        }
      })
      .catch((error) => toast.error("Error resending OTP: " + error.message));
  };

  const toggleDarkMode = () => {
    const isDark = !document.body.classList.contains("dark-mode");
    document.body.classList.toggle("dark-mode", isDark);
    document.body.classList.toggle("light-mode", !isDark);
    const toggleButton = document.querySelector(".dark-mode-toggle");
    if (toggleButton) {
      toggleButton.innerHTML = isDark
        ? '<i class="fas fa-moon"></i>'
        : '<i class="fas fa-sun"></i>';
    }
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
        <h2>Verify OTP</h2>
        {isLockedOut && (
          <p className="lockout-message">
            Account locked. Please try again in {remainingTime} seconds.
          </p>
        )}
        <form id="verifyOtpForm" onSubmit={handleVerify}>
          <div className="input-group">
            <input
              type="text"
              placeholder="Enter OTP"
              value={otp}
              onChange={(e) => setOtp(e.target.value)}
              required
              disabled={isLockedOut}
            />
            <i className="fas fa-key input-icon"></i>
          </div>
          <button type="submit" className="btn" disabled={isLockedOut}>
            Verify
          </button>
          <p className="resend-text">
            Didn't receive OTP?{" "}
            <button
              type="button"
              className="resend-btn"
              onClick={resendOTP}
              disabled={isLockedOut}
            >
              Resend OTP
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

export default VerifyOTP;