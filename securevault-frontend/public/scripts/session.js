// public/scripts/session.js
let timeoutDuration = 15 * 60 * 1000; // Default: 15 minutes (in milliseconds)
let timeoutId;

function logout() {
  localStorage.removeItem("token");
  window.location.href = "/login";
}

function loadTimeoutDuration() {
  // This will be updated after fetching user data
  resetTimeout();
}

function resetTimeout() {
  clearTimeout(timeoutId);
  timeoutId = setTimeout(() => {
    console.log("⏰ [Session] Session timeout reached, logging out");
    logout();
  }, timeoutDuration);
}

function updateSessionTimeout(newDuration) {
  timeoutDuration = newDuration;
  console.log("⏰ [Session] Updated session timeout to:", newDuration / (60 * 1000), "minutes");
  resetTimeout();
}

// Listen for user activity
document.addEventListener("mousemove", resetTimeout);
document.addEventListener("keydown", resetTimeout);
document.addEventListener("click", resetTimeout);

// Initialize on page load
document.addEventListener("DOMContentLoaded", () => {
  loadTimeoutDuration();
});