// server.js
const express = require("express");
const cors = require("cors");
const path = require("path");
const { v4: uuidv4 } = require("uuid");
const https = require("https");
const fs = require("fs");
require("dotenv").config();

const app = express();


// Validate JWT_SECRET at startup
if (!process.env.JWT_SECRET) {
  console.error("❌ [Server] JWT_SECRET is not set in environment variables");
  process.exit(1);
}

// Load SSL Certificates for HTTPS
const httpsOptions = {
  key: fs.readFileSync("server-key.pem"), // Private key
  cert: fs.readFileSync("server-cert.pem"), // Certificate
};

// Log all incoming requests
app.use((req, res, next) => {
  console.log(`📥 [Server] Incoming request: ${req.method} ${req.originalUrl}`);
  console.log("Headers:", req.headers);
  next();
});

// CSRF Token Endpoint
app.get("/api/auth/csrf-token", (req, res) => {
  console.log("✅ [Server] CSRF token requested");
  console.log("Request headers:", req.headers);
  console.log("Request origin:", req.get("origin"));
  try {
    const csrfToken = uuidv4();
    console.log("✅ [Server] CSRF token generated:", csrfToken);
    res.json({ success: true, csrfToken });
  } catch (error) {
    console.error("❌ [Server] Error generating CSRF token:", error.message, error.stack);
    res.status(500).json({ success: false, error: "Failed to generate CSRF token", details: error.message });
  }
});

// Middleware
app.use(express.json()); // Replaces bodyParser.json()
app.use(
  cors({
    origin: ["http://localhost:5173", "http://localhost:3001", "https://192.168.169.219:3443"],
    credentials: true,
    methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization", "X-CSRF-Token"],
  })
);

// Serve static files from 'public' directory (root)
app.use(express.static(path.join(__dirname, "public")));

// Serve specific subdirectories
app.use("/uploads", express.static(path.join(__dirname, "uploads")));

// Serve backup files (protected route)
app.use("/backups", express.static(path.join(__dirname, "backups")));

// New /api/auth route for logging
app.use("/api/auth", (req, res, next) => {
  console.log(
    "🔗 [Server] Mounting auth routes at /api/auth, request path:",
    req.path,
    "method:",
    req.method,
    "headers:",
    req.headers
  );
  next();
});

// API Routes (all under /api/users)
const userRoutes = require("./routes/userRoutes");
app.use("/api/users", userRoutes);

// API Routes (all under /api/security)
const securityRoutes = require("./routes/security");
app.use("/api/security", securityRoutes);

// Catch-all for undefined API routes
app.use("/api/*", (req, res) => {
  console.log("❌ [Server] API route not found:", req.originalUrl);
  res.status(404).json({ success: false, error: "API route not found" });
});

// Error handling middleware
app.use((err, req, res, next) => {
  console.error("❌ [Server] Global Error:", err.message, err.stack);
  res.status(500).json({ success: false, error: "Something went wrong!", details: err.message });
});

// Test database connection
const { pool } = require("./config/db");
pool.connect((err, client, release) => {
  if (err) {
    console.error("❌ [Server] Failed to connect to the database:", err.message, err.stack);
    return;
  }
  console.log("✅ [Server] Successfully connected to the database");
  client.query("SELECT NOW()", (err, result) => {
    release();
    if (err) {
      console.error("❌ [Server] Database query failed:", err.message, err.stack);
      return;
    }
    console.log("✅ [Server] Database query successful:", result.rows[0].now);
  });
});

// Start both HTTP and HTTPS servers
const HTTP_PORT = process.env.PORT || 3000;
const HTTPS_PORT = process.env.HTTPS_PORT || 3443;

// Start HTTP Server
app.listen(HTTP_PORT, () => {
  console.log(`🚀 HTTP Server running on http://localhost:${HTTP_PORT}`);
});

// Start HTTPS Server
https.createServer(httpsOptions, app).listen(HTTPS_PORT, () => {
  console.log(`🔒 HTTPS Server running on https://localhost:${HTTPS_PORT}`);
});

module.exports = app;
