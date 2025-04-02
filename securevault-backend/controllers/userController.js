// userController.js
const fs = require("fs");
const path = require("path");
const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");
const speakeasy = require("speakeasy");
const axios = require("axios");
const validator = require("validator");
const { sendOTPEmail } = require("../config/emailConfig");
const { pool } = require("../config/db");
const { encryptPassword, decryptPassword } = require("../utils/encryption");

const {
  createUser,
  findUserByEmail,
  updateUserEmail,
  updateUserUsername,
  updateUserPassword,
  updateUserProfilePicture,
  deleteUser,
  addPassword,
  getPasswordsByUserId,
  updatePassword,
  deletePassword,
  logSecurityEvent,
  getSecurityData: fetchSecurityData,
  getEmergencyContacts: fetchEmergencyContacts,
  addEmergencyContact: addEmergencyContactToDB,
  deleteEmergencyContact: deleteEmergencyContactModel, // Added import for deleteEmergencyContact
} = require("../models/userModel");

// Validate environment variables at startup
const requiredEnvVars = ["OTP_SECRET", "JWT_SECRET"];
requiredEnvVars.forEach((varName) => {
  if (!process.env[varName]) {
    throw new Error(`Missing required environment variable: ${varName}`);
  }
});

const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_DURATION_MINUTES = 10;
const WARNING_THRESHOLD = 3;
const OTP_RESEND_COOLDOWN_SECONDS = 30;

// Load weak passwords from file
const weakPasswords = new Set(
  fs
    .readFileSync(path.join(__dirname, "../500-worst-passwords.txt"), "utf-8")
    .split("\n")
    .map((password) => password.trim())
);

// Function to send lockout email
const sendLockoutEmail = async (email, lockoutTime) => {
  try {
    const subject = "Account Locked Due to Multiple Failed Login Attempts";
    const message = `
      Dear User,

      Your account has been locked due to ${MAX_FAILED_ATTEMPTS} failed login attempts. 
      The lockout will expire on ${lockoutTime.toLocaleString()}.

      If this wasn’t you, please contact support immediately.

      Best,
      SecureVault Team
    `;
    await sendOTPEmail(email, subject, message);
    console.log(`✅ Lockout email sent to ${email}`);
  } catch (error) {
    console.error("❌ Error sending lockout email:", error.message);
    throw new Error("Failed to send lockout email");
  }
};

// Generate OTP and store in DB
const generateOTP = async (userId, email) => {
  if (!userId || !email) {
    throw new Error("Missing userId or email for OTP generation");
  }

  const otp = speakeasy.totp({
    secret: process.env.OTP_SECRET,
    encoding: "base32",
    digits: 6,
    step: 300, // OTP valid for 5 minutes
  });

  const otpExpiresAt = new Date(Date.now() + 5 * 60 * 1000);

  await pool.query(
    "UPDATE users SET otp = $1, otp_expires_at = $2 WHERE id = $3",
    [otp, otpExpiresAt, userId]
  );
  console.log(`OTP for ${email}: ${otp}`);

  await sendOTPEmail(email, "Your OTP Code", `Your OTP code is: ${otp}`);
};

// Register User
const registerUser = async (req, res) => {
  try {
    const { username, email, password } = req.body;

    // Input validation
    if (!username || !email || !password) {
      return res.status(400).json({ success: false, error: "Username, email, and password are required" });
    }
    if (!validator.isEmail(email)) {
      return res.status(400).json({ success: false, error: "Invalid email format" });
    }
    if (password.length < 8) {
      return res.status(400).json({ success: false, error: "Password must be at least 8 characters long" });
    }
    if (weakPasswords.has(password)) {
      return res.status(400).json({ success: false, error: "Password is too weak. Choose a stronger password." });
    }

    const existingUser = await findUserByEmail(email);
    if (existingUser) {
      return res.status(400).json({ success: false, error: "Email already in use" });
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    const user = await createUser(username, email, hashedPassword);

    await logSecurityEvent(user.id, "USER_REGISTERED", `User ${email} registered successfully.`);

    // Send welcome email
    const subject = "Welcome to SecureVault";
    const message = "WELCOME TO SECUREVAULT, REGISTRATION SUCCESSFUL. PROCEED TO LOGIN";
    await sendOTPEmail(email, subject, message);
    console.log(`✅ Welcome email sent to ${email}`);

    res.status(201).json({ success: true, message: "User registered successfully", user });
  } catch (err) {
    console.error("Error registering user:", err.message);
    res.status(500).json({ success: false, error: "Error registering user", details: err.message });
  }
};

// Login User
const loginUser = async (req, res) => {
  try {
    console.log("🔍 [Backend] Login attempt for email:", req.body.email);
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ success: false, error: "Email and password are required" });
    }
    if (!validator.isEmail(email)) {
      return res.status(400).json({ success: false, error: "Invalid email format" });
    }

    const userResult = await pool.query("SELECT * FROM users WHERE email = $1", [email]);
    if (userResult.rows.length === 0) {
      console.log("❌ [Backend] User not found");
      return res.status(404).json({ success: false, error: "User not found" });
    }

    const user = userResult.rows[0];

    // ✅ Check if account is locked
    if (user.is_locked) {
      const lockoutExpiresAt = new Date(user.lockout_expires_at);
      const now = new Date();
      if (now < lockoutExpiresAt) {
        return res.status(403).json({
          success: false,
          error: `Account locked. Try again after ${lockoutExpiresAt.toLocaleString()}.`,
        });
      } else {
        await pool.query(
          "UPDATE users SET is_locked = FALSE, failed_attempts = 0, lockout_expires_at = NULL WHERE email = $1",
          [email]
        );
        console.log("🔓 [Backend] Unlocked account for email:", email);
      }
    }

    // ✅ Verify password
    const isPasswordValid = await bcrypt.compare(password, user.password);
    if (!isPasswordValid) {
      const newFailedAttempts = user.failed_attempts + 1;
      if (newFailedAttempts >= MAX_FAILED_ATTEMPTS) {
        const lockoutTime = new Date(Date.now() + LOCKOUT_DURATION_MINUTES * 60 * 1000);
        await pool.query(
          "UPDATE users SET is_locked = TRUE, failed_attempts = $1, lockout_expires_at = $2 WHERE email = $3",
          [newFailedAttempts, lockoutTime, email]
        );
        await logSecurityEvent(user.id, "ACCOUNT_LOCKOUT", `User ${email} locked due to multiple failed logins.`);
        await sendLockoutEmail(email, lockoutTime);

        return res.status(403).json({
          success: false,
          error: `Too many failed attempts. Your account is locked until ${lockoutTime.toLocaleString()}.`,
        });
      } else {
        await pool.query("UPDATE users SET failed_attempts = $1 WHERE email = $2", [
          newFailedAttempts,
          email,
        ]);
        await logSecurityEvent(user.id, "FAILED_LOGIN", `Incorrect password entered for ${email}`);

        if (newFailedAttempts >= WARNING_THRESHOLD) {
          const remainingAttempts = MAX_FAILED_ATTEMPTS - newFailedAttempts;
          return res.status(401).json({
            success: false,
            error: "Invalid credentials",
            warning: `You have ${remainingAttempts} attempt${remainingAttempts !== 1 ? "s" : ""} remaining before your account is locked.`,
          });
        }
        return res.status(401).json({ success: false, error: "Invalid credentials" });
      }
    }

    // ✅ Reset failed attempts on successful login
    await pool.query(
      "UPDATE users SET failed_attempts = 0, last_login = CURRENT_TIMESTAMP WHERE email = $1",
      [email]
    );

    // ✅ Generate OTP and send email
    await generateOTP(user.id, email);
    await logSecurityEvent(user.id, "OTP_SENT", `OTP sent to ${email} for login verification.`);

    // ✅ Android-specific response handling
    console.log(`📲 [Backend] Login successful for ${email}, OTP required`);

    return res.status(200).json({
      success: true,
      requiresOtp: true,
      userId: user.id,  // ✅ Android should use this to navigate to OTP screen
      email,
      message: "OTP sent. Please verify to proceed.",
    });

  } catch (err) {
    console.error("❌ [Backend] Error in loginUser:", err.message);
    return res.status(500).json({ success: false, error: "Error logging in", details: err.message });
  }
};


// Verify OTP
const verifyOTP = async (req, res) => {
  try {
    const { userId, otp } = req.body;

    if (!userId || !otp) {
      return res.status(400).json({ success: false, error: "User ID and OTP are required" });
    }

    const result = await pool.query("SELECT * FROM users WHERE id = $1", [userId]);
    if (result.rows.length === 0) {
      return res.status(404).json({ success: false, error: "User not found" });
    }

    const user = result.rows[0];

    if (new Date(user.otp_expires_at) < new Date()) {
      return res.status(400).json({ success: false, error: "OTP has expired. Request a new one." });
    }

    if (otp !== user.otp) {
      return res.status(401).json({ success: false, error: "Invalid OTP. Please try again." });
    }

    await pool.query(
      "UPDATE users SET otp = NULL, otp_expires_at = NULL, failed_attempts = 0, is_locked = FALSE, lockout_expires_at = NULL WHERE id = $1",
      [userId]
    );

    await logSecurityEvent(user.id, "OTP_VERIFIED", `User ${user.email} verified OTP successfully.`);

    const token = jwt.sign(
      { id: user.id, email: user.email },
      process.env.JWT_SECRET,
      { expiresIn: "1h" }
    );

    res.status(200).json({ success: true, message: "OTP verified successfully", token });
  } catch (err) {
    console.error("Error verifying OTP:", err.message);
    res.status(500).json({ success: false, error: "Error verifying OTP", details: err.message });
  }
};

// Resend OTP
const resendOTP = async (req, res) => {
  try {
    const { userId, email } = req.body;

    if (!userId || !email) {
      return res.status(400).json({ success: false, error: "User ID and email are required" });
    }
    if (!validator.isEmail(email)) {
      return res.status(400).json({ success: false, error: "Invalid email format" });
    }

    const userResult = await pool.query("SELECT * FROM users WHERE id = $1 AND email = $2", [
      userId,
      email,
    ]);
    if (userResult.rows.length === 0) {
      return res.status(404).json({ success: false, error: "User not found" });
    }

    const user = userResult.rows[0];

    // Check for OTP resend cooldown
    const lastOtpSent = user.otp_expires_at ? new Date(user.otp_expires_at).getTime() - 5 * 60 * 1000 : 0;
    const now = Date.now();
    if (lastOtpSent && (now - lastOtpSent) < OTP_RESEND_COOLDOWN_SECONDS * 1000) {
      const waitTime = Math.ceil((OTP_RESEND_COOLDOWN_SECONDS * 1000 - (now - lastOtpSent)) / 1000);
      return res.status(429).json({
        success: false,
        error: `Please wait ${waitTime} seconds before requesting a new OTP.`,
      });
    }

    await generateOTP(user.id, email);
    await logSecurityEvent(user.id, "OTP_SENT", `New OTP sent to ${email} for login verification.`);

    return res.status(200).json({ success: true, message: "New OTP sent. Please check your email." });
  } catch (err) {
    console.error("Error resending OTP:", err.message);
    return res.status(500).json({ success: false, error: "Error resending OTP", details: err.message });
  }
};

// Request Password Reset (Generate & Send OTP)
const requestPasswordReset = async (req, res) => {
  try {
    const { email } = req.body;

    if (!email) {
      return res.status(400).json({ success: false, error: "Email is required" });
    }
    if (!validator.isEmail(email)) {
      return res.status(400).json({ success: false, error: "Invalid email format" });
    }

    const userResult = await pool.query("SELECT id FROM users WHERE email = $1", [email]);
    if (userResult.rows.length === 0) {
      return res.status(404).json({ success: false, error: "User not found" });
    }

    const user = userResult.rows[0];

    await generateOTP(user.id, email);
    await logSecurityEvent(user.id, "PASSWORD_RESET_REQUEST", `Password reset OTP sent to ${email}`);

    res.status(200).json({ success: true, message: "Password reset OTP sent. Check your email." });
  } catch (err) {
    console.error("Error requesting password reset:", err.message);
    res.status(500).json({ success: false, error: "Error requesting password reset", details: err.message });
  }
};

// Verify Password Reset OTP
const verifyPasswordResetOTP = async (req, res) => {
  try {
    const { email, otp } = req.body;

    if (!email || !otp) {
      return res.status(400).json({ success: false, error: "Email and OTP are required" });
    }
    if (!validator.isEmail(email)) {
      return res.status(400).json({ success: false, error: "Invalid email format" });
    }

    const result = await pool.query("SELECT * FROM users WHERE email = $1", [email]);
    if (result.rows.length === 0) {
      return res.status(404).json({ success: false, error: "User not found" });
    }
    const user = result.rows[0];

    if (new Date(user.otp_expires_at) < new Date()) {
      return res.status(400).json({ success: false, error: "OTP has expired. Request a new one." });
    }

    if (otp !== user.otp) {
      return res.status(401).json({ success: false, error: "Invalid OTP." });
    }

    return res.status(200).json({ success: true, message: "OTP verified. Proceed with password reset." });
  } catch (err) {
    console.error("Error verifying OTP:", err.message);
    res.status(500).json({ success: false, error: "Error verifying OTP", details: err.message });
  }
};

// Reset Password
const resetPassword = async (req, res) => {
  try {
    const { email, otp, newPassword } = req.body;

    if (!email || !otp || !newPassword) {
      return res.status(400).json({ success: false, error: "Email, OTP, and new password are required" });
    }
    if (!validator.isEmail(email)) {
      return res.status(400).json({ success: false, error: "Invalid email format" });
    }
    if (newPassword.length < 8) {
      return res.status(400).json({ success: false, error: "New password must be at least 8 characters long" });
    }

    const result = await pool.query("SELECT * FROM users WHERE email = $1", [email]);
    if (result.rows.length === 0) {
      return res.status(404).json({ success: false, error: "User not found" });
    }
    const user = result.rows[0];

    if (new Date(user.otp_expires_at) < new Date()) {
      return res.status(400).json({ success: false, error: "OTP has expired. Request a new one." });
    }

    if (otp !== user.otp) {
      return res.status(401).json({ success: false, error: "Invalid OTP. Please try again." });
    }

    if (weakPasswords.has(newPassword)) {
      return res.status(400).json({ success: false, error: "Weak password detected. Please choose a stronger password." });
    }

    const hashedPassword = await bcrypt.hash(newPassword, 10);

    await pool.query(
      `UPDATE users 
       SET password = $1, otp = NULL, otp_expires_at = NULL, failed_attempts = 0, is_locked = FALSE, lockout_expires_at = NULL
       WHERE email = $2`,
      [hashedPassword, email]
    );
    await logSecurityEvent(user.id, "PASSWORD_RESET", `User ${email} reset their password.`);

    return res.status(200).json({ success: true, message: "Password reset successful. You can now log in." });
  } catch (err) {
    console.error("Error resetting password:", err.message);
    res.status(500).json({ success: false, error: "Error resetting password", details: err.message });
  }
};

// Get Favicon for a site
const getFavicon = async (siteUrl) => {
  try {
    const url = new URL(siteUrl);
    const faviconUrl = `https://www.google.com/s2/favicons?sz=64&domain=${url.hostname}`;
    const response = await axios.get(faviconUrl, { timeout: 5000 });
    if (response.status === 200) {
      return faviconUrl;
    }
  } catch (error) {
    console.warn(`⚠️ Failed to fetch favicon for ${siteUrl}, using default icon.`, error.message);
  }
  return "/default-icon.png";
};

// Predefined icons
const predefinedIcons = {
  Netflix: "https://upload.wikimedia.org/wikipedia/commons/6/69/Netflix_logo.svg",
  GitHub: "https://github.githubassets.com/favicons/favicon.png",
  Spotify: "https://www.scdn.co/i/_global/favicon.png",
  Facebook: "https://static.xx.fbcdn.net/rsrc.php/yo/r/iRmz9lCMBD2.ico",
  Google: "https://www.google.com/favicon.ico",
};

// Create Password
const createPassword = async (req, res) => {
  try {
    const { siteName, siteUrl, username, password } = req.body;
    const userId = req.user.id;

    if (!siteName || !siteUrl || !username || !password) {
      return res.status(400).json({ success: false, error: "All fields are required" });
    }
    if (!validator.isURL(siteUrl)) {
      return res.status(400).json({ success: false, error: "Invalid site URL" });
    }

    const { encryptedData, iv, authTag } = encryptPassword(password);

    let iconUrl = predefinedIcons[siteName] || (await getFavicon(siteUrl));

    const newPassword = await addPassword(
      userId,
      siteName,
      siteUrl,
      username,
      encryptedData,
      iv,
      authTag,
      iconUrl
    );

    res.status(201).json({ success: true, message: "Password added successfully", password: newPassword });
  } catch (err) {
    console.error("Error adding password:", err.message);
    res.status(500).json({ success: false, error: "Error adding password", details: err.message });
  }
};

// Get Single Password
const getSinglePassword = async (req, res) => {
  try {
    const { id } = req.params;
    const userId = req.user.id;

    if (!validator.isInt(id)) {
      return res.status(400).json({ success: false, error: "Invalid password ID" });
    }

    const result = await pool.query(
      "SELECT id, site_name, site_url, username, encrypted_password, iv, auth_tag, icon_url, strength FROM passwords WHERE id = $1 AND user_id = $2",
      [id, userId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ success: false, message: "Password not found" });
    }

    let password = result.rows[0];
    try {
      password.decryptedPassword = decryptPassword(
        password.encrypted_password,
        password.iv,
        password.auth_tag
      );
      res.status(200).json({ success: true, password });
    } catch (decryptionError) {
      console.error(`❌ [getSinglePassword] Failed to decrypt password for site ${password.site_name}:`, decryptionError.message);
      res.status(200).json({
        success: false,
        message: "Failed to decrypt password",
        details: decryptionError.message,
        password: {
          id: password.id,
          site_name: password.site_name,
          site_url: password.site_url,
          username: password.username,
          icon_url: password.icon_url,
          strength: password.strength,
        },
      });
    }
  } catch (err) {
    console.error("Error retrieving password:", err.message);
    res.status(500).json({ success: false, error: "Error retrieving password", details: err.message });
  }
};

// Edit Password
const editPassword = async (req, res) => {
  try {
    const { id } = req.params;
    const { siteName, siteUrl, username, password } = req.body;
    const userId = req.user.id;

    if (!validator.isInt(id)) {
      return res.status(400).json({ success: false, error: "Invalid password ID" });
    }
    if (!siteName || !siteUrl || !username || !password) {
      return res.status(400).json({ success: false, error: "All fields are required" });
    }
    if (!validator.isURL(siteUrl)) {
      return res.status(400).json({ success: false, error: "Invalid site URL" });
    }

    let iconUrl = predefinedIcons[siteName] || (await getFavicon(siteUrl));

    const updatedPassword = await updatePassword(id, siteName, siteUrl, username, password, iconUrl);

    if (!updatedPassword) {
      return res.status(404).json({ success: false, error: "Password not found or you don't have permission to edit it" });
    }

    res.status(200).json({ success: true, message: "Password updated successfully" });
  } catch (err) {
    console.error("Error updating password:", err.message);
    res.status(500).json({ success: false, error: "Error updating password", details: err.message });
  }
};

// Get User Passwords
const getUserPasswords = async (req, res) => {
  try {
    const userId = req.user.id;
    const passwords = await getPasswordsByUserId(userId);

    res.status(200).json({ success: true, passwords });
  } catch (err) {
    console.error("Error retrieving passwords:", err.message);
    res.status(500).json({ success: false, error: "Error retrieving passwords", details: err.message });
  }
};

// Check for Breaches (Disabled since we're using a local dictionary)
const checkForBreaches = async (req, res) => {
  return res.status(501).json({
    success: false,
    error: "Email breach checking is not implemented. This application uses a local dictionary for password strength checking instead.",
  });
};

// Delete Password
const removePassword = async (req, res) => {
  try {
    const { id } = req.params;

    if (!validator.isInt(id)) {
      return res.status(400).json({ success: false, error: "Invalid password ID" });
    }

    const deletedPassword = await deletePassword(id);

    if (!deletedPassword) {
      return res.status(404).json({ success: false, error: "Password not found" });
    }

    res.status(200).json({ success: true, message: "Password deleted successfully" });
  } catch (err) {
    console.error("Error deleting password:", err.message);
    res.status(500).json({ success: false, error: "Error deleting password", details: err.message });
  }
};

// Add Emergency Contact
const addEmergencyContact = async (req, res) => {
  try {
    console.log("🔍 [UserController] Request headers:", req.headers);
    console.log("🔍 [UserController] Request body:", req.body);

    if (!req.body) {
      console.log("❌ [UserController] Request body is undefined");
      return res.status(400).json({ success: false, error: "Request body is missing" });
    }

    const { name, email: contactEmail, accessDelay } = req.body;
    const userId = req.user.id;

    // Validate required fields
    if (!name || !contactEmail || !accessDelay) {
      console.log(`❌ [UserController] Validation failed: Missing fields - name: ${name}, email: ${contactEmail}, accessDelay: ${accessDelay}`);
      return res.status(400).json({ success: false, error: "Name, email, and access delay are required." });
    }

    // Validate email format
    if (!validator.isEmail(contactEmail)) {
      console.log(`❌ [UserController] Validation failed: Invalid email format - ${contactEmail}`);
      return res.status(400).json({ success: false, error: "Invalid email format." });
    }

    // Validate access delay
    const accessDelayNum = parseInt(accessDelay, 10);
    if (isNaN(accessDelayNum) || accessDelayNum < 1 || accessDelayNum > 30) {
      console.log(`❌ [UserController] Validation failed: Invalid access delay - ${accessDelay}`);
      return res.status(400).json({ success: false, error: "Access delay must be a number between 1 and 30 days." });
    }

    console.log(`🔍 [UserController] Adding emergency contact for user ${userId}: ${name} (${contactEmail}), delay: ${accessDelayNum} days`);

    const newContact = await addEmergencyContactToDB(userId, name, contactEmail, accessDelayNum);
    await logSecurityEvent(userId, "EMERGENCY_CONTACT_ADDED", `Added emergency contact ${name} (${contactEmail})`);

    console.log(`✅ [UserController] Emergency contact added:`, newContact);

    res.status(201).json({
      success: true,
      message: "Contact added successfully!",
      contact: newContact,
    });
  } catch (error) {
    console.error("❌ [UserController] Error adding emergency contact:", error.message, error.stack);
    res.status(500).json({ success: false, error: "Failed to add emergency contact", details: error.message });
  }
};

// Get Emergency Contacts
const getEmergencyContacts = async (req, res) => {
  try {
    const userId = req.user.id;
    const contacts = await fetchEmergencyContacts(userId);

    res.status(200).json({ success: true, contacts });
  } catch (err) {
    console.error("Error fetching emergency contacts:", err.message);
    res.status(500).json({ success: false, error: "Failed to fetch emergency contacts", details: err.message });
  }
};

// Delete Emergency Contact
const deleteEmergencyContact = async (req, res) => {
  try {
    // Log the request for debugging
    console.log("🔍 [UserController] deleteEmergencyContact - req.params:", req.params);
    console.log("🔍 [UserController] deleteEmergencyContact - req.user:", req.user);

    // Check if req.params and req.params.id exist
    if (!req.params || !req.params.id) {
      console.log("❌ [UserController] Contact ID is missing in request parameters");
      return res.status(400).json({ success: false, error: "Contact ID is required" });
    }
    const id = req.params.id;

    // Validate the ID
    if (!validator.isInt(id)) {
      console.log("❌ [UserController] Invalid contact ID:", id);
      return res.status(400).json({ success: false, error: "Invalid contact ID" });
    }

    // Ensure user is authenticated
    if (!req.user || !req.user.id) {
      console.log("❌ [UserController] User not authenticated");
      return res.status(401).json({ success: false, error: "Unauthorized" });
    }
    const userId = req.user.id;

    // Call the model function to delete the contact
    const deletedContact = await deleteEmergencyContactModel(id, userId);

    if (!deletedContact) {
      console.log("❌ [UserController] Contact not found or user lacks permission - ID:", id, "User ID:", userId);
      return res.status(404).json({ success: false, error: "Contact not found or you do not have permission to delete it" });
    }

    await logSecurityEvent(
      userId,
      "EMERGENCY_CONTACT_DELETED",
      `Deleted emergency contact ${deletedContact.name} (${deletedContact.contact_email})`
    );

    console.log("✅ [UserController] Contact deleted successfully - ID:", id);
    return res.status(200).json({ success: true, message: "Contact deleted successfully!" });
  } catch (error) {
    console.error("❌ [UserController] Error deleting emergency contact:", error.message, error.stack);
    // Check if res.status is a function
    if (res && typeof res.status === "function") {
      return res.status(500).json({ success: false, error: "Failed to delete emergency contact", details: error.message });
    } else {
      console.error("❌ [UserController] res is not a valid response object:", res);
      // Since res is invalid, we can't send a response. Log the error and stop.
      return;
    }
  }
};

// Request Emergency Access
const requestEmergencyAccess = async (req, res) => {
  try {
    const { ownerEmail } = req.body;
    const userId = req.user.id;

    if (!ownerEmail) {
      return res.status(400).json({ success: false, error: "Owner email is required" });
    }
    if (!validator.isEmail(ownerEmail)) {
      return res.status(400).json({ success: false, error: "Invalid owner email format" });
    }

    const userResult = await pool.query("SELECT email FROM users WHERE id = $1", [userId]);
    if (userResult.rows.length === 0) {
      return res.status(404).json({ success: false, error: "User not found" });
    }
    const requesterEmail = userResult.rows[0].email;

    const ownerResult = await pool.query("SELECT id FROM users WHERE email = $1", [ownerEmail]);
    if (ownerResult.rows.length === 0) {
      return res.status(404).json({ success: false, error: "Account owner not found" });
    }

    const ownerId = ownerResult.rows[0].id;

    // Check if a pending request already exists
    const existingRequest = await pool.query(
      "SELECT * FROM emergency_access_requests WHERE requester_email = $1 AND owner_id = $2 AND status = 'PENDING'",
      [requesterEmail, ownerId]
    );
    if (existingRequest.rows.length > 0) {
      return res.status(400).json({ success: false, error: "A pending emergency access request already exists for this owner." });
    }

    const query = `
      INSERT INTO emergency_access_requests (requester_email, owner_id, status, created_at)
      VALUES ($1, $2, 'PENDING', CURRENT_TIMESTAMP)
      RETURNING *;
    `;
    const result = await pool.query(query, [requesterEmail, ownerId]);
    const newRequest = result.rows[0];

    await logSecurityEvent(userId, "EMERGENCY_ACCESS_REQUESTED", `Emergency access requested for ${ownerEmail}`);

    res.status(200).json({ success: true, message: "Emergency access request sent. Waiting for approval." });
  } catch (err) {
    console.error("Error requesting emergency access:", err.message);
    res.status(500).json({ success: false, error: "Error requesting emergency access", details: err.message });
  }
};

const respondToEmergencyAccess = async (req, res) => {
  try {
    const { ownerEmail, requesterEmail, decision } = req.body;

    if (!ownerEmail || !requesterEmail || !decision) {
      return res.status(400).json({ success: false, error: "Owner email, requester email, and decision are required" });
    }

    const ownerResult = await pool.query("SELECT id FROM users WHERE email = $1", [ownerEmail]);
    if (ownerResult.rows.length === 0) {
      return res.status(404).json({ success: false, error: "Owner not found" });
    }
    const ownerId = ownerResult.rows[0].id;

    const query = `
      UPDATE emergency_access_requests 
      SET status = $1, updated_at = CURRENT_TIMESTAMP
      WHERE requester_email = $2 AND owner_id = $3 AND status = 'PENDING'
      RETURNING *;
    `;
    const result = await pool.query(query, [decision, requesterEmail, ownerId]);

    if (result.rowCount === 0) {
      return res.status(404).json({ success: false, error: "No pending request found" });
    }

    if (decision === "APPROVED") {
      console.log(`✅ [Backend] Emergency access approved for ${requesterEmail}`);
      
      // ✅ Generate OTP for the **requester, not the owner**
      const emergencyOtp = Math.floor(100000 + Math.random() * 900000);
      const otpExpiresAt = new Date(Date.now() + 10 * 60 * 1000); // Valid for 10 mins
      
      await pool.query(
        "UPDATE users SET otp = $1, otp_expires_at = $2 WHERE email = $3",
        [emergencyOtp, otpExpiresAt, requesterEmail]
      );

      // ✅ Send OTP to the requester
      await sendEmail({
        to: requesterEmail,
        subject: "SecureVault Emergency Access OTP",
        text: `Your OTP for emergency access is: ${emergencyOtp}. This code expires in 10 minutes.`,
      });

      console.log(`✅ [Backend] Emergency OTP sent to ${requesterEmail}: ${emergencyOtp}`);
    }

    res.status(200).json({ success: true, message: `Emergency access ${decision.toLowerCase()} for ${requesterEmail}` });
  } catch (err) {
    console.error("Error processing emergency access:", err.message);
    res.status(500).json({ success: false, error: "Error processing emergency access", details: err.message });
  }
};


// Login with Emergency Access
const loginWithEmergencyAccess = async (req, res) => {
  try {
    const { email, ownerEmail, otp } = req.body;

    if (!email || !ownerEmail || !otp) {
      return res.status(400).json({ success: false, error: "Email, owner email, and OTP are required" });
    }
    if (!validator.isEmail(email) || !validator.isEmail(ownerEmail)) {
      return res.status(400).json({ success: false, error: "Invalid email format" });
    }

    const requestResult = await pool.query(
      "SELECT * FROM emergency_access_requests WHERE requester_email = $1 AND owner_id = (SELECT id FROM users WHERE email = $2) AND status = 'APPROVED'",
      [email, ownerEmail]
    );

    if (requestResult.rows.length === 0) {
      return res.status(403).json({ success: false, error: "Emergency access not approved" });
    }

    const ownerResult = await pool.query("SELECT * FROM users WHERE email = $1", [ownerEmail]);
    if (ownerResult.rows.length === 0) {
      return res.status(404).json({ success: false, error: "Account owner not found" });
    }

    const owner = ownerResult.rows[0];
    if (new Date(owner.otp_expires_at) < new Date() || otp !== owner.otp) {
      return res.status(401).json({ success: false, error: "Invalid or expired OTP" });
    }

    const token = jwt.sign({ id: owner.id, email: owner.email }, process.env.JWT_SECRET, {
      expiresIn: "1h",
    });

    await logSecurityEvent(owner.id, "EMERGENCY_LOGIN", `Emergency login by ${email}`);

    res.status(200).json({ success: true, message: "Emergency access granted", token });
  } catch (err) {
    console.error("Error in emergency login:", err.message);
    res.status(500).json({ success: false, error: "Error in emergency login", details: err.message });
  }
};

// Get User Profile
const getUserProfile = async (req, res) => {
  try {
    if (!req.user || !req.user.id) {
      console.log("❌ [Backend] No user in request:", req.user);
      return res.status(401).json({ success: false, error: "Unauthorized" });
    }

    const userId = req.user.id;
    console.log("🔍 [Backend] Fetching profile for user ID:", userId);

    const result = await pool.query(
      "SELECT id, email, username, profile_picture, created_at, last_login, theme, session_timeout FROM users WHERE id = $1",
      [userId]
    );

    if (result.rows.length === 0) {
      console.log("❌ [Backend] User not found for ID:", userId);
      return res.status(404).json({ success: false, error: "User not found" });
    }

    const user = result.rows[0];
    console.log("✅ [Backend] User profile fetched:", { id: user.id, email: user.email });

    let profilePicture = user.profile_picture || "/images/default-profile.png";

    res.status(200).json({
      success: true,
      user: {
        id: user.id,
        email: user.email,
        username: user.username || "N/A",
        profilePicture: profilePicture,
        accountCreated: user.created_at,
        lastLogin: user.last_login,
        theme: user.theme || "dark",
        sessionTimeout: user.session_timeout || 30,
      },
    });
  } catch (err) {
    console.error("❌ [Backend] Error fetching user profile:", err.message, err.stack);
    res.status(500).json({ success: false, error: "Error fetching user profile", details: err.message });
  }
};

// Change Email
const changeEmail = async (req, res) => {
  try {
    const { newEmail, password } = req.body;
    const userId = req.user.id;

    if (!newEmail || !password) {
      return res.status(400).json({ success: false, error: "New email and password are required" });
    }
    if (!validator.isEmail(newEmail)) {
      return res.status(400).json({ success: false, error: "Invalid email format" });
    }

    const userResult = await pool.query("SELECT * FROM users WHERE id = $1", [userId]);
    if (userResult.rows.length === 0) {
      return res.status(404).json({ success: false, error: "User not found" });
    }

    const user = userResult.rows[0];
    const isPasswordValid = await bcrypt.compare(password, user.password);
    if (!isPasswordValid) {
      return res.status(401).json({ success: false, error: "Incorrect password" });
    }

    const emailCheck = await pool.query(
      "SELECT * FROM users WHERE email = $1 AND id != $2",
      [newEmail, userId]
    );
    if (emailCheck.rows.length > 0) {
      return res.status(400).json({ success: false, error: "Email already in use" });
    }

    await updateUserEmail(userId, newEmail);
    await logSecurityEvent(userId, "EMAIL_CHANGED", `User changed email from ${user.email} to ${newEmail}`);

    res.status(200).json({ success: true, message: "Email updated successfully" });
  } catch (err) {
    console.error("Error changing email:", err.message);
    res.status(500).json({ success: false, error: "Error changing email", details: err.message });
  }
};

// Change Username
const changeUsername = async (req, res) => {
  try {
    const { newUsername, password } = req.body;
    const userId = req.user.id;

    if (!newUsername || !password) {
      return res.status(400).json({ success: false, error: "New username and password are required" });
    }
    if (!validator.isLength(newUsername, { min: 3, max: 50 })) {
      return res.status(400).json({ success: false, error: "Username must be between 3 and 50 characters" });
    }

    const userResult = await pool.query("SELECT * FROM users WHERE id = $1", [userId]);
    if (userResult.rows.length === 0) {
      return res.status(404).json({ success: false, error: "User not found" });
    }

    const user = userResult.rows[0];
    const isPasswordValid = await bcrypt.compare(password, user.password);
    if (!isPasswordValid) {
      return res.status(401).json({ success: false, error: "Incorrect password" });
    }

    const usernameCheck = await pool.query(
      "SELECT * FROM users WHERE username = $1 AND id != $2",
      [newUsername, userId]
    );
    if (usernameCheck.rows.length > 0) {
      return res.status(400).json({ success: false, error: "Username already in use" });
    }

    await updateUserUsername(userId, newUsername);
    await logSecurityEvent(userId, "USERNAME_CHANGED", `User changed username to ${newUsername}`);

    res.status(200).json({ success: true, message: "Username updated successfully" });
  } catch (err) {
    console.error("Error changing username:", err.message);
    res.status(500).json({ success: false, error: "Error changing username", details: err.message });
  }
};

// Change Master Password
const changeMasterPassword = async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;
    const userId = req.user.id;

    if (!currentPassword || !newPassword) {
      return res.status(400).json({ success: false, error: "Current and new passwords are required" });
    }
    if (newPassword.length < 8) {
      return res.status(400).json({ success: false, error: "New password must be at least 8 characters long" });
    }

    const userResult = await pool.query("SELECT * FROM users WHERE id = $1", [userId]);
    if (userResult.rows.length === 0) {
      return res.status(404).json({ success: false, error: "User not found" });
    }

    const user = userResult.rows[0];
    const isPasswordValid = await bcrypt.compare(currentPassword, user.password);
    if (!isPasswordValid) {
      return res.status(401).json({ success: false, error: "Incorrect current password" });
    }

    if (weakPasswords.has(newPassword)) {
      return res.status(400).json({ success: false, error: "Weak password detected. Please choose a stronger password." });
    }

    const hashedPassword = await bcrypt.hash(newPassword, 10);

    await updateUserPassword(userId, hashedPassword);
    await logSecurityEvent(userId, "MASTER_PASSWORD_CHANGED", `User ${user.email} changed their master password`);

    res.status(200).json({ success: true, message: "Master password updated successfully" });
  } catch (err) {
    console.error("Error changing master password:", err.message);
    res.status(500).json({ success: false, error: "Error changing master password", details: err.message });
  }
};

// Upload Profile Picture
const uploadProfilePicture = async (req, res) => {
  try {
    const userId = req.user.id;
    const file = req.file;

    if (!file) {
      return res.status(400).json({ success: false, error: "No file uploaded" });
    }

    const uploadDir = path.join(__dirname, "../uploads");
    if (!fs.existsSync(uploadDir)) {
      fs.mkdirSync(uploadDir, { recursive: true });
    }

    const fileName = `${userId}-${Date.now()}${path.extname(file.originalname)}`;
    const filePath = path.join(uploadDir, fileName);
    fs.renameSync(file.path, filePath);

    const profilePictureUrl = `/uploads/${fileName}`;
    await updateUserProfilePicture(userId, profilePictureUrl);
    await logSecurityEvent(userId, "PROFILE_PICTURE_UPDATED", `User updated their profile picture`);

    res.status(200).json({
      success: true,
      message: "Profile picture uploaded successfully",
      profilePicture: profilePictureUrl,
    });
  } catch (err) {
    console.error("Error uploading profile picture:", err.message);
    res.status(500).json({ success: false, error: "Error uploading profile picture", details: err.message });
  }
};

// Delete Account
const deleteAccount = async (req, res) => {
  try {
    const userId = req.user.id;

    const userResult = await pool.query("SELECT email FROM users WHERE id = $1", [userId]);
    if (userResult.rows.length === 0) {
      return res.status(404).json({ success: false, error: "User not found" });
    }

    await deleteUser(userId);
    await logSecurityEvent(
      userId,
      "ACCOUNT_DELETED",
      `User ${userResult.rows[0].email} deleted their account.`
    );

    res.status(200).json({ success: true, message: "Account deleted successfully" });
  } catch (err) {
    console.error("Error deleting account:", err.message);
    res.status(500).json({ success: false, error: "Error deleting account", details: err.message });
  }
};

// Get Security Data
const getSecurityData = async (req, res) => {
  try {
    const userId = req.user.id;
    const securityData = await fetchSecurityData(userId);

    const passwords = await getPasswordsByUserId(userId);
    const stats = {
      total: passwords.length,
      weak: passwords.filter((p) => p.strength === "Weak").length,
      medium: passwords.filter((p) => p.strength === "Medium").length,
      secure: passwords.filter((p) => p.strength === "Secure").length,
    };

    res.status(200).json({ success: true, stats });
  } catch (err) {
    console.error("Error fetching security data:", err.message);
    res.status(500).json({ success: false, error: "Error fetching security data", details: err.message });
  }
};

// Generate Security Report
const generateSecurityReport = async (req, res) => {
  try {
    const userId = req.user.id;
    const userResult = await pool.query("SELECT email FROM users WHERE id = $1", [userId]);
    if (userResult.rows.length === 0) {
      return res.status(404).json({ success: false, error: "User not found" });
    }
    const email = userResult.rows[0].email;

    const securityData = await fetchSecurityData(userId);

    const subject = "Your SecureVault Security Report";
    const message = `
      Dear User,

      Here is your latest security report:

      - Security Score: ${securityData.securityScore}%
      - Weak Passwords: ${securityData.weakPasswords}
      - Last Login: ${securityData.lastLogin.toLocaleString()}

      Stay secure!
      SecureVault Team
    `;
    await sendOTPEmail(email, subject, message);

    await logSecurityEvent(userId, "SECURITY_REPORT_GENERATED", `Security report sent to ${email}`);

    res.status(200).json({ success: true, message: "Security report sent to your email!" });
  } catch (err) {
    console.error("Error generating security report:", err.message);
    res.status(500).json({ success: false, error: "Error generating security report", details: err.message });
  }
};
// Get Pending Emergency Access Requests
const getPendingEmergencyAccessRequests = async (req, res) => {
  try {
    const userId = req.user.id;

    const query = `
      SELECT requester_email, created_at
      FROM emergency_access_requests
      WHERE owner_id = $1 AND status = 'PENDING';
    `;
    const result = await pool.query(query, [userId]);

    res.status(200).json({ success: true, requests: result.rows });
  } catch (err) {
    console.error("Error fetching pending emergency access requests:", err.message);
    res.status(500).json({ success: false, error: "Failed to fetch pending requests", details: err.message });
  }
};

// Export the new function
module.exports = {
  // ... other exports ...
  getPendingEmergencyAccessRequests,
};

// Update User Settings
const updateUserSettings = async (req, res) => {
  try {
    const { theme, sessionTimeout, currentPassword, newPassword } = req.body;
    const userId = req.user.id;

    // Validate inputs
    if (!theme || !sessionTimeout) {
      console.log("❌ [Controller] Theme and session timeout are required");
      return res.status(400).json({ success: false, error: "Theme and session timeout are required" });
    }

    const sessionTimeoutValue = parseInt(sessionTimeout);
    if (isNaN(sessionTimeoutValue) || sessionTimeoutValue < 1 || sessionTimeoutValue > 60) {
      console.log("❌ [Controller] Invalid session timeout value:", sessionTimeout);
      return res.status(400).json({ success: false, error: "Session timeout must be between 1 and 60 minutes" });
    }

    if (!["dark", "light"].includes(theme)) {
      return res.status(400).json({ success: false, error: "Theme must be 'dark' or 'light'" });
    }

    const userResult = await pool.query("SELECT * FROM users WHERE id = $1", [userId]);
    if (userResult.rows.length === 0) {
      console.log("❌ [Controller] User not found for ID:", userId);
      return res.status(404).json({ success: false, error: "User not found" });
    }

    const user = userResult.rows[0];

    let newPasswordHash = user.password;
    if (newPassword) {
      if (!currentPassword) {
        console.log("❌ [Controller] Current password required to change password");
        return res.status(400).json({ success: false, error: "Current password is required to change password" });
      }

      const isPasswordValid = await bcrypt.compare(currentPassword, user.password);
      if (!isPasswordValid) {
        console.log("❌ [Controller] Invalid current password");
        return res.status(401).json({ success: false, error: "Incorrect current password" });
      }

      if (newPassword.length < 8) {
        return res.status(400).json({ success: false, error: "New password must be at least 8 characters long" });
      }
      if (weakPasswords.has(newPassword)) {
        return res.status(400).json({ success: false, error: "Weak password detected. Please choose a stronger password." });
      }

      newPasswordHash = await bcrypt.hash(newPassword, 10);
      console.log("✅ [Controller] Password will be updated");
    }

    const updateQuery = `
      UPDATE users
      SET
        theme = $1,
        session_timeout = $2,
        password = $3
      WHERE id = $4
      RETURNING email, theme, session_timeout;
    `;
    const updateValues = [
      theme,
      sessionTimeoutValue,
      newPasswordHash,
      userId,
    ];
    const updateResult = await pool.query(updateQuery, updateValues);

    if (updateResult.rows.length === 0) {
      console.log("❌ [Controller] User not found for ID:", userId);
      return res.status(404).json({ success: false, error: "User not found" });
    }

    const updatedUser = {
      email: updateResult.rows[0].email,
      theme: updateResult.rows[0].theme,
      sessionTimeout: updateResult.rows[0].session_timeout,
    };
    console.log("✅ [Controller] Settings updated:", updatedUser);

    await logSecurityEvent(userId, "SETTINGS_UPDATED", `User updated settings: theme=${theme}, sessionTimeout=${sessionTimeoutValue}${newPassword ? ", changed master password" : ""}`);

    res.status(200).json({ success: true, user: updatedUser });
  } catch (error) {
    console.error("❌ [Controller] Error in updateUserSettings:", error.message, error.stack);
    res.status(500).json({ success: false, error: "Error updating settings", details: error.message });
  }
};
// Update Emergency Contact Status
const updateEmergencyContactStatus = async (req, res) => {
  try {
    const userId = req.user.id; // The authenticated user (owner)
    const { contactEmail, status } = req.body;

    if (!contactEmail || !status) {
      return res.status(400).json({ success: false, error: "Contact email and status are required" });
    }

    if (!["accepted", "rejected"].includes(status)) {
      return res.status(400).json({ success: false, error: "Invalid status value" });
    }

    const query = `
      UPDATE emergency_contacts
      SET status = $1
      WHERE user_id = $2 AND contact_email = $3
      RETURNING *;
    `;
    const result = await pool.query(query, [status, userId, contactEmail]);

    if (result.rowCount === 0) {
      return res.status(404).json({ success: false, error: "Emergency contact not found" });
    }

    res.status(200).json({ success: true, message: "Emergency contact status updated successfully", contact: result.rows[0] });
  } catch (err) {
    console.error("Error updating emergency contact status:", err.message);
    res.status(500).json({ success: false, error: "Failed to update emergency contact status", details: err.message });
  }
};

// Export the new function
module.exports = {
  // ... other exports ...
  updateEmergencyContactStatus,
};

module.exports = {
  registerUser,
  loginUser,
  verifyOTP,
  resendOTP,
  requestPasswordReset,
  verifyPasswordResetOTP,
  resetPassword,
  createPassword,
  getUserPasswords,
  editPassword,
  removePassword,
  changeUsername,
  getUserProfile,
  deleteAccount,
  changeEmail,
  uploadProfilePicture,
  requestEmergencyAccess,
  getEmergencyContacts,
  addEmergencyContact,
  deleteEmergencyContact,
  respondToEmergencyAccess,
  loginWithEmergencyAccess,
  getSinglePassword,
  checkForBreaches,
  changeMasterPassword,
  getSecurityData,
  generateSecurityReport,
  updateUserSettings,
  getPendingEmergencyAccessRequests,
  updateEmergencyContactStatus
};