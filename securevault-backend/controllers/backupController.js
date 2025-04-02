// controllers/backupController.js
const { Pool } = require('pg');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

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
  breachDictionary = []; // Fallback to empty array to prevent crashes
}

// Helper: Decrypt password (used for security features)
function decrypt(encryptedText, ivHex) {
  const iv = Buffer.from(ivHex, "hex");
  const encryptedData = Buffer.from(encryptedText, "hex");
  const decipher = crypto.createDecipheriv("aes-256-cbc", ENCRYPTION_KEY, iv);
  let decrypted = decipher.update(encryptedData);
  decrypted = Buffer.concat([decrypted, decipher.final()]);
  return decrypted.toString("utf8");
}

// Helper: Calculate password strength (used for security features)
function calculatePasswordStrength(password) {
  let score = 0;
  if (password.length >= 8) score += 20;
  if (password.length >= 12) score += 20;
  if (/[A-Z]/.test(password)) score += 20;
  if (/[0-9]/.test(password)) score += 20;
  if (/[^A-Za-z0-9]/.test(password)) score += 20;
  return score;
}

// Helper: Generate a strong password (used for security features)
function generateStrongPassword() {
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789!@#$%^&*()_+";
  let password = "";
  for (let i = 0; i < 16; i++) {
    password += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return password;
}

// Helper: Encrypt a new password (used for security features)
function encrypt(text) {
  const iv = crypto.randomBytes(16);
  const cipher = crypto.createCipheriv("aes-256-cbc", ENCRYPTION_KEY, iv);
  let encrypted = cipher.update(text, "utf8", "hex");
  encrypted += cipher.final("hex");
  return { iv: iv.toString("hex"), encryptedData: encrypted };
}

// Helper: Encrypt the backup data (using AES-GCM for backup/restore)
function encryptBackup(data) {
  try {
    const iv = crypto.randomBytes(16); // 16-byte IV
    const cipher = crypto.createCipheriv("aes-256-gcm", ENCRYPTION_KEY, iv);
    let encrypted = cipher.update(JSON.stringify(data), "utf8", "hex");
    encrypted += cipher.final("hex");
    const authTag = cipher.getAuthTag();
    return {
      iv: iv.toString("hex"),
      encryptedData: encrypted,
      authTag: authTag.toString("hex"),
    };
  } catch (error) {
    console.error("❌ [Encrypt Backup] Encryption failed:", error.message);
    throw error;
  }
}

// Helper: Decrypt the backup data (using AES-GCM for backup/restore)
function decryptBackup(encryptedContent) {
  try {
    const [ivHex, encryptedTextHex, authTagHex] = encryptedContent.split(':');
    if (!ivHex || !encryptedTextHex || !authTagHex) {
      throw new Error("Invalid backup file format: Expected iv:encryptedData:authTag");
    }

    const iv = Buffer.from(ivHex, "hex");
    const encryptedData = Buffer.from(encryptedTextHex, "hex");
    const authTag = Buffer.from(authTagHex, "hex");

    const decipher = crypto.createDecipheriv("aes-256-gcm", ENCRYPTION_KEY, iv);
    decipher.setAuthTag(authTag);
    let decrypted = decipher.update(encryptedData, "hex", "utf8");
    decrypted += decipher.final("utf8");

    return JSON.parse(decrypted);
  } catch (error) {
    console.error("❌ [Decrypt Backup] Decryption failed:", error.message);
    throw error;
  }
}

// Export the user's vault (passwords) as an encrypted file
exports.exportVault = async (req, res, next) => {
  try {
    const userId = req.user.id;

    // Fetch user's passwords from the database
    const result = await pool.query('SELECT * FROM passwords WHERE user_id = $1', [userId]);
    const passwords = result.rows;

    // Create a backup object
    const backupData = {
      userId,
      passwords,
      timestamp: new Date().toISOString(),
    };

    // Encrypt the backup data
    const { iv, encryptedData, authTag } = encryptBackup(backupData);

    // Format the encrypted data as iv:encryptedData:authTag
    const backupContent = `${iv}:${encryptedData}:${authTag}`;

    // Define the file path for the backup
    const backupDir = path.join(__dirname, '../backups');
    if (!fs.existsSync(backupDir)) {
      fs.mkdirSync(backupDir, { recursive: true });
    }
    const backupFileName = `backup-${userId}-${Date.now()}.enc`;
    const backupFilePath = path.join(backupDir, backupFileName);

    // Write the encrypted backup to a file
    fs.writeFileSync(backupFilePath, backupContent);

    // Return the file name so the frontend can download it
    res.json({ success: true, backupFile: backupFileName });
  } catch (error) {
    console.error('❌ [BackupController] Error exporting vault:', error.message, error.stack);
    res.status(500).json({ success: false, message: 'Failed to export vault', details: error.message });
  }
};

// Restore the user's vault from a backup file
exports.restoreVault = async (req, res, next) => {
  try {
    const userId = req.user.id;
    const backupFile = req.file; // Uploaded file from multer

    if (!backupFile) {
      return res.status(400).json({ success: false, message: 'No backup file uploaded' });
    }

    // Read the backup file
    const encryptedContent = fs.readFileSync(backupFile.path, 'utf-8');
    console.log(`🔍 [BackupController] Restore file content (first 100 chars): ${encryptedContent.substring(0, 100)}...`);
    console.log(`🔍 [BackupController] Restore file content length: ${encryptedContent.length} characters`);

    // Validate the backup file format (iv:encryptedData:authTag)
    const parts = encryptedContent.split(':');
    if (parts.length !== 3) {
      console.error(`❌ [BackupController] Invalid backup file format: Expected 'iv:encryptedData:authTag', got ${parts.length} parts.`);
      return res.status(400).json({
        success: false,
        message: `Invalid backup file format: Expected 'iv:encryptedData:authTag', got ${parts.length} parts.`,
      });
    }
    const [ivHex, encryptedTextHex, authTagHex] = parts;
    if (!ivHex || !encryptedTextHex || !authTagHex) {
      console.error(`❌ [BackupController] Invalid backup file format: One or more parts are empty.`);
      return res.status(400).json({
        success: false,
        message: 'Invalid backup file format: IV, encrypted data, or auth tag is empty.',
      });
    }
    if (ivHex.length !== 32) {
      console.error(`❌ [BackupController] Invalid IV length: Expected 32 characters, got ${ivHex.length}.`);
      return res.status(400).json({
        success: false,
        message: `Invalid backup file format: Invalid IV length. Expected 32 characters, got ${ivHex.length}.`,
      });
    }
    if (!/^[0-9a-fA-F]+$/.test(ivHex) || !/^[0-9a-fA-F]+$/.test(encryptedTextHex) || !/^[0-9a-fA-F]+$/.test(authTagHex)) {
      console.error(`❌ [BackupController] Invalid backup file format: IV, encrypted data, or auth tag contains non-hex characters.`);
      return res.status(400).json({
        success: false,
        message: 'Invalid backup file format: IV, encrypted data, or auth tag contains non-hex characters.',
      });
    }

    // Decrypt the backup data
    const backupData = decryptBackup(encryptedContent);

    // Validate the backup data
    if (backupData.userId !== userId) {
      console.error(`❌ [BackupController] Backup file user ID mismatch: Expected ${userId}, got ${backupData.userId}.`);
      return res.status(403).json({ success: false, message: 'Backup file does not belong to this user' });
    }

    // Delete existing passwords for the user
    await pool.query('DELETE FROM passwords WHERE user_id = $1', [userId]);
    console.log(`✅ [BackupController] Deleted existing passwords for user ${userId}`);

    // Insert the passwords from the backup
    for (const password of backupData.passwords) {
      await pool.query(
        'INSERT INTO passwords (user_id, site_name, encrypted_password, iv, auth_tag, created_at) VALUES ($1, $2, $3, $4, $5, $6)',
        [
          userId,
          password.site_name,
          password.encrypted_password,
          password.iv,
          password.auth_tag || null, // Handle cases where auth_tag might be missing
          password.created_at || new Date(),
        ]
      );
    }
    console.log(`✅ [BackupController] Restored ${backupData.passwords.length} passwords for user ${userId}`);

    // Delete the uploaded file
    fs.unlinkSync(backupFile.path);
    console.log(`🗑️ [BackupController] Deleted uploaded file: ${backupFile.path}`);

    res.json({ success: true, message: 'Vault restored successfully' });
  } catch (error) {
    console.error('❌ [BackupController] Error restoring vault:', error.message, error.stack);
    res.status(500).json({ success: false, message: 'Failed to restore vault', details: error.message });
  }
};

// Security Overview
exports.getSecurityOverview = async (req, res) => {
  try {
    const userId = req.user.id;

    // Fetch user's master password hash (for strength estimation)
    const userResult = await pool.query("SELECT password FROM users WHERE id = $1", [userId]);
    if (!userResult.rows.length) {
      return res.status(404).json({ success: false, message: "User not found." });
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
      // Decrypt password to check for reuse
      const decryptedPassword = decrypt(pwd.encrypted_password, pwd.iv);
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
    console.error("❌ [BackupController] Error fetching security overview:", error.message, error.stack);
    res.status(500).json({ success: false, message: "Failed to fetch security overview", details: error.message });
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
    console.error("❌ [BackupController] Error fetching security events:", error.message, error.stack);
    res.status(500).json({ success: false, message: "Failed to fetch security events", details: error.message });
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
      // Decrypt the password
      const decryptedPassword = decrypt(pwd.encrypted_password, pwd.iv);
      if (breachDictionary.includes(decryptedPassword)) {
        breaches.push({ site_name: pwd.site_name });
      }
    }

    res.json({ success: true, breaches });
  } catch (error) {
    console.error("❌ [BackupController] Error checking for breaches:", error.message, error.stack);
    res.status(500).json({ success: false, message: "Failed to check for breaches", details: error.message });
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
      // Decrypt the password
      const decryptedPassword = decrypt(pwd.encrypted_password, pwd.iv);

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
    console.error("❌ [BackupController] Error fetching password health:", error.message, error.stack);
    res.status(500).json({ success: false, message: "Failed to fetch password health", details: error.message });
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
    const { iv, encryptedData } = encrypt(newPassword);

    // Update the password in the database
    await pool.query(
      "UPDATE passwords SET encrypted_password = $1, iv = $2, created_at = NOW() WHERE id = $3 AND user_id = $4",
      [encryptedData, iv, passwordId, userId]
    );

    res.json({ success: true, newPassword });
  } catch (error) {
    console.error("❌ [BackupController] Error generating new password:", error.message, error.stack);
    res.status(500).json({ success: false, message: "Failed to generate new password", details: error.message });
  }
};

// Report a Security Issue
exports.reportSecurityIssue = async (req, res) => {
  try {
    const userId = req.user.id;
    const { details } = req.body;

    // Log the report (in a real app, you'd save this to a database or send an email)
    console.log(`📢 Security issue reported by user ${userId}: ${details}`);

    res.json({ success: true, message: "Report submitted successfully." });
  } catch (error) {
    console.error("❌ [BackupController] Error submitting security report:", error.message, error.stack);
    res.status(500).json({ success: false, message: "Failed to submit security report", details: error.message });
  }
};