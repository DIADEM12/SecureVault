// authMiddleware.js
const jwt = require("jsonwebtoken");
require("dotenv").config();

const authenticateToken = (req, res, next) => {
  console.log("🔍 [Middleware] Full URL:", req.originalUrl);
  console.log("🔍 [Middleware] Request path:", req.path);
  console.log("🔍 [Middleware] Base URL:", req.baseUrl);
  console.log("🔍 [Middleware] Route:", req.route ? req.route.path : "No route");
  console.log("🔍 [Middleware] Request body:", req.body);
  console.log("🔍 [Middleware] Request headers:", req.headers);

  const publicFullUrls = [
    "/api/users/login",
    "/api/users/register",
    "/api/users/verify-otp",
    "/api/users/resend-otp",
    "/api/users/password-reset/request",
    "/api/users/password-reset/verify-otp",
    "/api/users/password-reset/reset",
    "/api/users/breaches",
    "/api/auth/csrf-token",
    "/api/users/emergency-access/login", // ✅ Allow emergency login without a token
  ];
  

  const publicPaths = [
    "/login",
    "/register",
    "/verify-otp",
    "/resend-otp",
    "/password-reset/request",
    "/password-reset/verify-otp",
    "/password-reset/reset",
    "/breaches",
  ];

  if (publicFullUrls.includes(req.originalUrl) || publicPaths.includes(req.path)) {
    console.log("✅ [Middleware] Public route, skipping token validation:", req.originalUrl);
    return next();
  }

  const authHeader = req.headers["authorization"];
  const token = authHeader && authHeader.split(" ")[1];

  if (!token) {
    console.log("🔒 [Middleware] Access Denied: No token provided for protected route:", req.originalUrl);
    return res.status(401).json({ success: false, error: "No token provided" });
  }

  console.log("🔍 [Middleware] Token:", token);

  const secret = process.env.JWT_SECRET;
  if (!secret) {
    console.error("❌ [Middleware] JWT_SECRET is not set in environment variables");
    return res.status(500).json({ success: false, error: "Server configuration error: JWT_SECRET missing" });
  }

  jwt.verify(token, secret, (err, user) => {
    if (err) {
      console.log("🔒 [Middleware] Invalid token error:", err.message);
      return res.status(401).json({ success: false, error: "Invalid token. Please log in again." });
    }
    req.user = user;
    console.log("✅ [Middleware] Token validated for user:", user);
    next();
  });
};

module.exports = { authenticateToken };