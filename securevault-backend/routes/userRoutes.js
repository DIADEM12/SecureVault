// routes/userRoutes.js
const express = require("express");
const router = express.Router();
const multer = require("multer");
const path = require("path");
const rateLimit = require("express-rate-limit");
const { authenticateToken } = require("../middleware/authMiddleware");
const { pool } = require("../config/db");

router.use((req, res, next) => {
  console.log(`🔍 [Router] Received request: ${req.method} ${req.originalUrl}`);
  next();
});


const {
  registerUser,
  loginUser,
  verifyOTP,
  resendOTP,
  createPassword,
  requestPasswordReset,
  verifyPasswordResetOTP,
  resetPassword,
  getUserPasswords,
  editPassword,
  removePassword,
  addEmergencyContact,
  getEmergencyContacts,
  deleteEmergencyContact,
  requestEmergencyAccess,
  respondToEmergencyAccess,
  loginWithEmergencyAccess,
  getSinglePassword,
  getUserProfile,
  changeEmail,
  changeUsername,
  changeMasterPassword,
  uploadProfilePicture,
  deleteAccount,
  getSecurityData,
  generateSecurityReport,
  updateUserSettings,
  getPendingEmergencyAccessRequests,
  updateEmergencyContactStatus
} = require("../controllers/userController");

const { exportVault, restoreVault } = require("../controllers/backupController");

const {
  getSecurityOverview,
  getSecurityEvents,
  getPasswordHealth,
  generateNewPassword,
  reportSecurityIssue,
} = require("../controllers/securityController");

// Rate limiting for public routes
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 10, // Limit each IP to 10 login requests per window
  message: { success: false, error: "Too many login attempts, please try again later." },
});

const otpLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 5, // Limit each IP to 5 OTP requests per window
  message: { success: false, error: "Too many OTP requests, please try again later." },
});

// Configure multer for backup file uploads
const backupUpload = multer({
  dest: "uploads/",
  limits: {
    fileSize: 5 * 1024 * 1024, // 5MB limit
    files: 1,
  },
  fileFilter: (req, file, cb) => {
    const filetypes = /json/;
    const extname = filetypes.test(path.extname(file.originalname).toLowerCase());
    const mimetype = filetypes.test(file.mimetype);
    if (extname && mimetype) {
      return cb(null, true);
    } else {
      cb(new Error("Only JSON files are allowed for backup restore"));
    }
  },
});

// Configure multer for profile picture uploads
const profilePictureStorage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, "public/images");
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + "-" + Math.round(Math.random() * 1e9);
    cb(null, uniqueSuffix + path.extname(file.originalname));
  },
});

const profilePictureUpload = multer({
  storage: profilePictureStorage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const filetypes = /jpeg|jpg|png|gif/;
    const extname = filetypes.test(path.extname(file.originalname).toLowerCase());
    const mimetype = filetypes.test(file.mimetype);
    if (extname && mimetype) {
      return cb(null, true);
    } else {
      cb(new Error("Only images (jpeg, jpg, png, gif) are allowed"));
    }
  },
});

// 🔓 Public routes (no authentication required)
router.post("/login", loginLimiter, loginUser);
router.post("/register", registerUser);
router.post("/verify-otp", otpLimiter, verifyOTP);
router.post("/resend-otp", otpLimiter, resendOTP);
router.post("/password-reset/request", requestPasswordReset);
router.post("/password-reset/verify-otp", verifyPasswordResetOTP);
router.post("/password-reset/reset", resetPassword);

// 🔐 Protected routes (require authentication)
router.use(authenticateToken);

// 📂 User management routes
router.get("/profile", getUserProfile);
router.post("/change-email", changeEmail);
router.post("/change-username", changeUsername);
router.post("/change-master-password", changeMasterPassword);
router.post(
  "/upload-profile-picture",
  profilePictureUpload.single("file"),
  uploadProfilePicture,
  (err, req, res, next) => {
    if (err instanceof multer.MulterError) {
      if (err.code === "LIMIT_UNEXPECTED_FILE") {
        return res.status(400).json({ success: false, error: "Unexpected field in file upload. Expected field name 'file'." });
      }
      if (err.code === "LIMIT_FILE_SIZE") {
        return res.status(400).json({ success: false, error: "File too large. Maximum size is 5MB." });
      }
      return res.status(400).json({ success: false, error: `File upload error: ${err.message}` });
    } else if (err.message === "Only images (jpeg, jpg, png, gif) are allowed") {
      return res.status(400).json({ success: false, error: err.message });
    }
    next(err);
  }
);
router.put(
  "/update-profile",
  profilePictureUpload.single("profilePicture"),
  async (req, res, next) => {
    console.log("🚀 [Router] /update-profile route hit");
    try {
      if (!req.file) {
        console.log("❌ [Router] No file uploaded");
        return res.status(400).json({ success: false, error: "No file uploaded" });
      }

      const profilePictureUrl = `/images/${req.file.filename}`;
      console.log("✅ [Router] File uploaded, URL:", profilePictureUrl);

      const query = `
        UPDATE users
        SET profile_picture = $1
        WHERE id = $2
        RETURNING email, profile_picture;
      `;
      const values = [profilePictureUrl, req.user.id];
      const result = await pool.query(query, values);

      if (result.rows.length === 0) {
        console.log("❌ [Router] User not found for ID:", req.user.id);
        return res.status(404).json({ success: false, error: "User not found" });
      }

      const updatedUser = {
        email: result.rows[0].email,
        profilePicture: result.rows[0].profile_picture,
      };
      console.log("✅ [Router] User updated:", updatedUser);

      res.json({ success: true, user: updatedUser });
    } catch (error) {
      console.error("❌ [Router] Error updating profile:", error.message);
      next(error);
    }
  },
  (err, req, res, next) => {
    if (err instanceof multer.MulterError) {
      if (err.code === "LIMIT_FILE_SIZE") {
        return res.status(400).json({ success: false, error: "File too large. Maximum size is 5MB." });
      }
      return res.status(400).json({ success: false, error: `File upload error: ${err.message}` });
    } else if (err.message === "Only images (jpeg, jpg, png, gif) are allowed") {
      return res.status(400).json({ success: false, error: err.message });
    }
    next(err);
  }
);
router.delete("/delete", deleteAccount);

// Update settings
router.put("/settings", updateUserSettings);

// 📋 Password management routes
router.post("/passwords", createPassword);
router.get("/passwords", getUserPasswords);
router.get("/passwords/:id", getSinglePassword);
router.put("/passwords/:id", editPassword);
router.delete("/passwords/:id", removePassword);

// 👥 Emergency contacts routes
router.post("/emergency-contacts", addEmergencyContact);
router.get("/emergency-contacts", getEmergencyContacts);
router.delete("/emergency-contacts/:id", (req, res, next) => {
  console.log("🔍 [UserRoutes] DELETE /emergency-contacts/:id - req.params:", req.params);
  deleteEmergencyContact(req, res, next);
});

// Emergency access routes
router.post("/emergency-access/request", requestEmergencyAccess);
router.get("/emergency-access/requests", getPendingEmergencyAccessRequests);
router.post("/emergency-access/respond", respondToEmergencyAccess);
router.post("/emergency-access/login", loginWithEmergencyAccess);
router.put("/emergency-contacts/update-status", updateEmergencyContactStatus); // New route

// 💾 Backup and restore routes
router.get("/backup/export", exportVault);
router.post(
  "/backup/restore",
  backupUpload.single("backup"),
  restoreVault,
  (err, req, res, next) => {
    if (err instanceof multer.MulterError) {
      if (err.code === "LIMIT_UNEXPECTED_FILE") {
        return res.status(400).json({ success: false, error: "Unexpected field in file upload. Expected field name 'backup'." });
      }
      if (err.code === "LIMIT_FILE_SIZE") {
        return res.status(400).json({ success: false, error: "File too large. Maximum size is 5MB." });
      }
      return res.status(400).json({ success: false, error: `File upload error: ${err.message}` });
    } else if (err.message === "Only JSON files are allowed for backup restore") {
      return res.status(400).json({ success: false, error: err.message });
    }
    next(err);
  }
);

// 🔒 Security center routes
router.get("/security/data", getSecurityData);
router.post("/security/report", generateSecurityReport);
router.get("/security/overview", getSecurityOverview);
router.get("/security/events", getSecurityEvents);
router.get("/security/password-health", getPasswordHealth);
router.post("/security/generate-password", generateNewPassword);
router.post("/security/report-issue", reportSecurityIssue);

module.exports = router;