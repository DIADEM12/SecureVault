// controllers/securityController.js
const { Pool } = require('pg');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { sendEmail } = require('../config/emailConfig'); // Updated path to point to config/emailconfig.js

const pool = new Pool({ connectionString: process.env.DATABASE_URL });

// Load encryption key
let encryptionKey = process.env.ENCRYPTION_KEY;
if (!encryptionKey) {
  throw new Error("❌ ENCRYPTION_KEY is missing in .env file!");
}
if (encryptionKey.length !== 64) {
  throw new Error("❌ ENCRYPTION_KEY must be a 64-character hex string (32 bytes).");
}
const ENCRYPTION_KEY = Buffer.from(encryptionKey, "hex");

// Load breach dictionary
const breachDictionaryPath = path.join(__dirname, '../data/breach-dictionary.json');
let breachDictionary = [];
try {
  breachDictionary = JSON.parse(fs.readFileSync(breachDictionaryPath, 'utf-8'));
  console.log(`✅ Loaded ${breachDictionary.length} passwords into breach dictionary.`);
} catch (error) {
  console.error("❌ Error loading breach dictionary:", error.message);
}

// Helper: Decrypt password (using AES-GCM)
function decrypt(encryptedText, ivHex, authTagHex) {
  try {
    console.log("🔍 [Decrypt] encryptedText:", encryptedText);
    console.log("🔍 [Decrypt] ivHex:", ivHex);
    console.log("🔍 [Decrypt] authTagHex:", authTagHex);
    console.log("🔍 [Decrypt] ENCRYPTION_KEY:", ENCRYPTION_KEY.toString("hex"));

    // Validate inputs
    if (!encryptedText || !ivHex || !authTagHex) {
      throw new Error("encryptedText, ivHex, or authTagHex is missing");
    }
    if (!/^[0-9a-fA-F]+$/.test(encryptedText) || !/^[0-9a-fA-F]+$/.test(ivHex) || !/^[0-9a-fA-F]+$/.test(authTagHex)) {
      throw new Error("encryptedText, ivHex, or authTagHex is not a valid hex string");
    }
    if (ivHex.length !== 32) { // Expect 16-byte IV (32 hex chars)
      throw new Error(`ivHex length is ${ivHex.length}, expected 32 characters (16 bytes)`);
    }
    if (authTagHex.length !== 32) {
      throw new Error(`authTagHex length is ${authTagHex.length}, expected 32 characters (16 bytes)`);
    }

    const iv = Buffer.from(ivHex, "hex");
    const encryptedData = Buffer.from(encryptedText, "hex");
    const authTag = Buffer.from(authTagHex, "hex");

    const decipher = crypto.createDecipheriv("aes-256-gcm", ENCRYPTION_KEY, iv);
    decipher.setAuthTag(authTag);
    let decrypted = decipher.update(encryptedData);
    decrypted = Buffer.concat([decrypted, decipher.final()]);
    const result = decrypted.toString("utf8");
    console.log("✅ [Decrypt] Decrypted successfully:", result);
    return result;
  } catch (error) {
    console.error("❌ [Decrypt] Decryption failed:", error.message);
    throw error;
  }
}

// Helper: Encrypt a new password (using AES-GCM)
function encrypt(text) {
  try {
    const iv = crypto.randomBytes(16); // Use 16-byte IV to match existing data
    const cipher = crypto.createCipheriv("aes-256-gcm", ENCRYPTION_KEY, iv);
    let encrypted = cipher.update(text, "utf8", "hex");
    encrypted += cipher.final("hex");
    const authTag = cipher.getAuthTag();
    return {
      iv: iv.toString("hex"),
      encryptedData: encrypted,
      authTag: authTag.toString("hex"),
    };
  } catch (error) {
    console.error("❌ [Encrypt] Encryption failed:", error.message);
    throw error;
  }
}

// Helper: Calculate password strength
function calculatePasswordStrength(password) {
  let score = 0;
  if (password.length >= 8) score += 20;
  if (password.length >= 12) score += 20;
  if (/[A-Z]/.test(password)) score += 20;
  if (/[0-9]/.test(password)) score += 20;
  if (/[^A-Za-z0-9]/.test(password)) score += 20;
  return score;
}

// Helper: Generate a strong password
function generateStrongPassword() {
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789!@#$%^&*()_+";
  let password = "";
  for (let i = 0; i < 16; i++) {
    password += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return password;
}

// Security Overview
exports.getSecurityOverview = async (req, res) => {
  try {
    const userId = req.user.id;

    // Fetch user's master password hash (for strength estimation)
    const userResult = await pool.query("SELECT password FROM users WHERE id = $1", [userId]);
    if (!userResult.rows.length) {
      return res.status(404).json({ error: "User not found." });
    }
    const masterPasswordHash = userResult.rows[0].password;
    const masterPasswordStrength = masterPasswordHash.length > 60 ? "Strong" : "Weak"; // Simplified check

    // Fetch user's passwords for analysis
    const passwordsResult = await pool.query("SELECT * FROM passwords WHERE user_id = $1", [userId]);
    const passwords = passwordsResult.rows;

    // Calculate security score
    let securityScore = 100;
    const passwordMap = new Map();
    for (const pwd of passwords) {
      try {
        // Decrypt password to check for reuse
        const decryptedPassword = decrypt(pwd.encrypted_password, pwd.iv, pwd.auth_tag);
        if (passwordMap.has(decryptedPassword)) {
          securityScore -= 10; // Penalty for reuse
        } else {
          passwordMap.set(decryptedPassword, pwd.site_name);
        }
        // Check for weak passwords
        const strength = calculatePasswordStrength(decryptedPassword);
        if (strength < 60) {
          securityScore -= 5; // Penalty for weak password
        }
      } catch (error) {
        console.error(`❌ [getSecurityOverview] Failed to decrypt password for site ${pwd.site_name}:`, error.message);
        securityScore -= 15; // Apply a penalty for decryption failure
      }
    }

    // Fetch recent security events
    const eventsResult = await pool.query(
      "SELECT * FROM security_events WHERE user_id = $1 ORDER BY timestamp DESC LIMIT 10",
      [userId]
    );
    const recentEventsCount = eventsResult.rows.length;

    res.json({
      success: true,
      securityScore: Math.max(0, securityScore),
      masterPasswordStrength,
      recentEventsCount,
    });
  } catch (error) {
    console.error("❌ Error fetching security overview:", error);
    res.status(500).json({ error: "Failed to fetch security overview", details: error.message });
  }
};

// Recent Security Events
exports.getSecurityEvents = async (req, res) => {
  try {
    const userId = req.user.id;
    const result = await pool.query(
      "SELECT * FROM security_events WHERE user_id = $1 ORDER BY timestamp DESC LIMIT 10",
      [userId]
    );
    res.json({ success: true, events: result.rows });
  } catch (error) {
    console.error("❌ Error fetching security events:", error);
    res.status(500).json({ error: "Failed to fetch security events", details: error.message });
  }
};

// Check for Breaches
exports.checkForBreaches = async (req, res) => {
  try {
    const userId = req.user.id;
    const result = await pool.query("SELECT * FROM passwords WHERE user_id = $1", [userId]);
    const passwords = result.rows;

    const breaches = [];
    for (const pwd of passwords) {
      try {
        const decryptedPassword = decrypt(pwd.encrypted_password, pwd.iv, pwd.auth_tag);
        if (breachDictionary.includes(decryptedPassword)) {
          breaches.push({ site_name: pwd.site_name });
        }
      } catch (error) {
        console.error(`❌ [checkForBreaches] Failed to decrypt password for site ${pwd.site_name}:`, error.message);
        continue;
      }
    }

    res.json({ success: true, breaches });
  } catch (error) {
    console.error("❌ Error checking for breaches:", error);
    res.status(500).json({ error: "Failed to check for breaches", details: error.message });
  }
};

// Password Health
exports.getPasswordHealth = async (req, res) => {
  try {
    const userId = req.user.id;
    const result = await pool.query("SELECT * FROM passwords WHERE user_id = $1", [userId]);
    const passwords = result.rows;

    const issues = [];
    const passwordMap = new Map();
    const now = new Date();

    for (const pwd of passwords) {
      let decryptedPassword;
      try {
        decryptedPassword = decrypt(pwd.encrypted_password, pwd.iv, pwd.auth_tag);
      } catch (error) {
        console.error(`❌ [getPasswordHealth] Failed to decrypt password for site ${pwd.site_name}:`, error.message);
        issues.push({
          id: pwd.id,
          site_name: pwd.site_name,
          message: "Unable to decrypt password for analysis",
        });
        continue;
      }

      // Check for reused passwords
      if (passwordMap.has(decryptedPassword)) {
        issues.push({
          id: pwd.id,
          site_name: pwd.site_name,
          message: "Password is reused",
        });
      } else {
        passwordMap.set(decryptedPassword, pwd.site_name);
      }

      // Check for weak passwords
      const strength = calculatePasswordStrength(decryptedPassword);
      if (strength < 60) {
        issues.push({
          id: pwd.id,
          site_name: pwd.site_name,
          message: "Password is weak",
        });
      }

      // Check for old passwords (older than 90 days)
      const createdAt = new Date(pwd.created_at);
      const daysOld = (now - createdAt) / (1000 * 60 * 60 * 24);
      if (daysOld > 90) {
        issues.push({
          id: pwd.id,
          site_name: pwd.site_name,
          message: "Password is old (over 90 days)",
        });
      }
    }

    res.json({ success: true, issues });
  } catch (error) {
    console.error("❌ Error fetching password health:", error);
    res.status(500).json({ error: "Failed to fetch password health", details: error.message });
  }
};

// Generate New Password
exports.generateNewPassword = async (req, res) => {
  try {
    const userId = req.user.id;
    const { passwordId, siteName } = req.body;

    // Generate a new strong password
    const newPassword = generateStrongPassword();

    // Encrypt the new password
    const { iv, encryptedData, authTag } = encrypt(newPassword);

    // Update the password in the database
    await pool.query(
      "UPDATE passwords SET encrypted_password = $1, iv = $2, auth_tag = $3, created_at = NOW() WHERE id = $4 AND user_id = $5",
      [encryptedData, iv, authTag, passwordId, userId]
    );

    res.json({ success: true, newPassword });
  } catch (error) {
    console.error("❌ Error generating new password:", error);
    res.status(500).json({ error: "Failed to generate new password", details: error.message });
  }
};

// Report a Security Issue
exports.reportSecurityIssue = async (req, res) => {
  try {
    const userId = req.user.id;
    const { details } = req.body;

    // Fetch user's email for the report
    const userResult = await pool.query("SELECT email FROM users WHERE id = $1", [userId]);
    if (!userResult.rows.length) {
      return res.status(404).json({ error: "User not found." });
    }
    const userEmail = userResult.rows[0].email;

    // Send email notification using the sendEmail function from emailconfig.js
    await sendEmail(
      process.env.ADMIN_EMAIL,
      `Security Issue Report from User ${userId}`,
      `A security issue has been reported by user ${userId} (${userEmail}):\n\n${details}`
    );
    console.log(`📢 Security issue reported by user ${userId} (${userEmail}): ${details}`);

    res.json({ success: true, message: "Report submitted successfully." });
  } catch (error) {
    console.error("❌ Error submitting security report:", error);
    res.status(500).json({ error: "Failed to submit security report", details: error.message });
  }
};