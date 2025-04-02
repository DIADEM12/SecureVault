// fix_password.js
const { Pool } = require('pg');
const crypto = require('crypto');
require('dotenv').config();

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

// Helper: Encrypt a new password (using AES-GCM)
function encrypt(text) {
  try {
    const iv = crypto.randomBytes(16);
    const cipher = crypto.createCipheriv("aes-256-gcm", ENCRYPTION_KEY, iv);
    let encrypted = cipher.update(text, "utf8", "hex");
    encrypted += cipher.final("hex");
    const authTag = cipher.getAuthTag();
    console.log("🔍 [Encrypt] authTag (Buffer):", authTag);
    console.log("🔍 [Encrypt] authTag (hex):", authTag.toString("hex"));
    console.log("🔍 [Encrypt] authTag length (hex):", authTag.toString("hex").length);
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

// Helper: Decrypt password (using AES-GCM)
function decrypt(encryptedText, ivHex, authTagHex) {
  try {
    const iv = Buffer.from(ivHex, "hex");
    const encryptedData = Buffer.from(encryptedText, "hex");
    const authTag = Buffer.from(authTagHex, "hex");
    const decipher = crypto.createDecipheriv("aes-256-gcm", ENCRYPTION_KEY, iv);
    decipher.setAuthTag(authTag);
    let decrypted = decipher.update(encryptedData);
    decrypted = Buffer.concat([decrypted, decipher.final()]);
    return decrypted.toString("utf8");
  } catch (error) {
    console.error("❌ [Decrypt] Decryption failed:", error.message);
    throw error;
  }
}

async function fixPassword() {
  try {
    // First, fetch the current password to verify decryption
    const result = await pool.query("SELECT * FROM passwords WHERE id = $1", [2]);
    if (!result.rows.length) {
      throw new Error("Password entry not found");
    }
    const pwd = result.rows[0];
    console.log("🔍 Current encrypted_password:", pwd.encrypted_password);
    console.log("🔍 Current iv:", pwd.iv);
    console.log("🔍 Current auth_tag:", pwd.auth_tag);
    console.log("🔍 Current auth_tag length:", pwd.auth_tag.length);

    // Try to decrypt the current password
    const decryptedPassword = decrypt(pwd.encrypted_password, pwd.iv, pwd.auth_tag);
    console.log("✅ Decrypted password:", decryptedPassword);

    // Re-encrypt the password to fix the auth_tag
    const { iv, encryptedData, authTag } = encrypt(decryptedPassword);

    // Update the password in the database
    await pool.query(
      "UPDATE passwords SET encrypted_password = $1, iv = $2, auth_tag = $3, updated_at = NOW() WHERE id = $4",
      [encryptedData, iv, authTag, 2]
    );

    console.log("✅ Password updated successfully with new timestamp");
  } catch (error) {
    console.error("❌ Error updating password:", error.message);
  } finally {
    await pool.end();
  }
}

fixPassword();