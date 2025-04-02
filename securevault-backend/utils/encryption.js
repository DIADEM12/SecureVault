const crypto = require('crypto');
require('dotenv').config(); // Ensure environment variables are loaded

const ALGORITHM = 'aes-256-gcm'; // Strong encryption algorithm
const ENCRYPTION_KEY = process.env.ENCRYPTION_KEY; // Must be 32 bytes
const KEY = Buffer.from(process.env.ENCRYPTION_KEY, 'hex'); // 32-byte key
const IV_LENGTH = 16; // AES-GCM standard IV length
console.log("Using Encryption Key:", ENCRYPTION_KEY);

// Encrypt password before storing

if (!ENCRYPTION_KEY) {
    throw new Error('❌ ENCRYPTION_KEY is missing from environment variables');
}

/**
 * Encrypts a given text using AES-256-GCM.
 * @param {string} text - The plain text password.
 * @returns {Object} - Encrypted data, IV, and authTag.
 */
const encryptPassword = (text) => {
    if (!text) throw new Error('❌ Missing password to encrypt');

    const iv = crypto.randomBytes(16); // Generate random IV
    const cipher = crypto.createCipheriv(ALGORITHM, Buffer.from(ENCRYPTION_KEY, 'hex'), iv);

    let encryptedData = cipher.update(text, 'utf-8', 'hex');
    encryptedData += cipher.final('hex');

    const authTag = cipher.getAuthTag().toString('hex'); // Get authentication tag

    return { encryptedData, iv: iv.toString('hex'), authTag };
};

// Decrypt stored passwords
function decryptPassword(encryptedData, iv, authTag) {
    try {
        console.log("🔹 Attempting Decryption:", { encryptedData, iv, authTag });

        const decipher = crypto.createDecipheriv(
            'aes-256-gcm',
            Buffer.from(process.env.ENCRYPTION_KEY, 'hex'),
            Buffer.from(iv, 'hex')
        );
        decipher.setAuthTag(Buffer.from(authTag, 'hex'));

        let decrypted = decipher.update(encryptedData, 'hex', 'utf8');
        decrypted += decipher.final('utf8');

        console.log("✅ Successfully Decrypted:", decrypted); // <-- ADD THIS LINE
        return decrypted;
    } catch (error) {
        console.error("❌ Decryption Failed:", error.message);
        return "ERROR: Unable to Decrypt";
    }
}

module.exports = { decryptPassword };

module.exports = { encryptPassword, decryptPassword };
