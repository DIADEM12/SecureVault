// userModel.js (continued)
const { pool } = require('../config/db');
const { encryptPassword, decryptPassword } = require('../utils/encryption');

// Function to calculate password strength
const calculatePasswordStrength = (password) => {
  if (!password) return "Weak";
  let score = 0;
  if (password.length >= 8) score++;
  if (password.length >= 12) score++;
  if (/[A-Z]/.test(password)) score++;
  if (/[a-z]/.test(password)) score++;
  if (/[0-9]/.test(password)) score++;
  if (/[!@#$%^&*]/.test(password)) score++;

  if (score <= 2) return "Weak";
  if (score <= 4) return "Medium";
  return "Secure";
};

// Function to create a user
const createUser = async (username, email, hashedPassword) => {
  if (!username || !email || !hashedPassword) {
    throw new Error("Username, email, and hashed password are required");
  }

  const query = `
    INSERT INTO users (username, email, password, created_at, last_login)
    VALUES ($1, $2, $3, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP) 
    RETURNING id, username, email, created_at;
  `;
  const values = [username, email, hashedPassword];
  const result = await pool.query(query, values);
  if (result.rows.length === 0) {
    throw new Error("Failed to create user");
  }
  return result.rows[0];
};

// Function to find a user by email
const findUserByEmail = async (email) => {
  if (!email) {
    throw new Error("Email is required");
  }

  const query = 'SELECT * FROM users WHERE email = $1';
  const result = await pool.query(query, [email]);
  return result.rows[0] || null;
};

// Function to update user email
const updateUserEmail = async (userId, newEmail) => {
  if (!userId || !newEmail) {
    throw new Error("User ID and new email are required");
  }

  const query = `
    UPDATE users 
    SET email = $1, updated_at = CURRENT_TIMESTAMP 
    WHERE id = $2 
    RETURNING id, email;
  `;
  const result = await pool.query(query, [newEmail, userId]);
  if (result.rows.length === 0) {
    throw new Error("User not found");
  }
  return result.rows[0];
};

// Function to update user username
const updateUserUsername = async (userId, newUsername) => {
  if (!userId || !newUsername) {
    throw new Error("User ID and new username are required");
  }

  const query = `
    UPDATE users 
    SET username = $1, updated_at = CURRENT_TIMESTAMP 
    WHERE id = $2 
    RETURNING id, username;
  `;
  const result = await pool.query(query, [newUsername, userId]);
  if (result.rows.length === 0) {
    throw new Error("User not found");
  }
  return result.rows[0];
};

// Function to update user password
const updateUserPassword = async (userId, hashedPassword) => {
  if (!userId || !hashedPassword) {
    throw new Error("User ID and hashed password are required");
  }

  const query = `
    UPDATE users 
    SET password = $1, updated_at = CURRENT_TIMESTAMP 
    WHERE id = $2 
    RETURNING id;
  `;
  const result = await pool.query(query, [hashedPassword, userId]);
  if (result.rows.length === 0) {
    throw new Error("User not found");
  }
  return result.rows[0];
};

// Function to update user profile picture
const updateUserProfilePicture = async (userId, profilePictureUrl) => {
  if (!userId || !profilePictureUrl) {
    throw new Error("User ID and profile picture URL are required");
  }

  const query = `
    UPDATE users 
    SET profile_picture = $1, updated_at = CURRENT_TIMESTAMP 
    WHERE id = $2 
    RETURNING id, profile_picture;
  `;
  const result = await pool.query(query, [profilePictureUrl, userId]);
  if (result.rows.length === 0) {
    throw new Error("User not found");
  }
  return result.rows[0];
};

// Function to delete a user
const deleteUser = async (userId) => {
  if (!userId) {
    throw new Error("User ID is required");
  }

  const query = 'DELETE FROM users WHERE id = $1 RETURNING id';
  const result = await pool.query(query, [userId]);
  if (result.rows.length === 0) {
    throw new Error("User not found");
  }
  return result.rows[0];
};

// Add a new password (Encrypted)
const addPassword = async (userId, siteName, siteUrl, username, encryptedData, iv, authTag, iconUrl) => {
  if (!userId || !siteName || !siteUrl || !username || !encryptedData || !iv || !authTag) {
    throw new Error("All password fields are required");
  }

  const strength = calculatePasswordStrength(decryptPassword(encryptedData, iv, authTag));
  const query = `
    INSERT INTO passwords (user_id, site_name, site_url, username, encrypted_password, iv, auth_tag, icon_url, strength, created_at, updated_at)
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
    RETURNING *;
  `;
  const values = [userId, siteName, siteUrl, username, encryptedData, iv, authTag, iconUrl || null, strength];
  const result = await pool.query(query, values);
  if (result.rows.length === 0) {
    throw new Error("Failed to add password");
  }
  return result.rows[0];
};

// Retrieve passwords by user ID
const getPasswordsByUserId = async (userId) => {
  if (!userId) {
    throw new Error("User ID is required");
  }

  const query = `
    SELECT id, site_name, site_url, username, encrypted_password, iv, auth_tag, icon_url, strength, created_at, updated_at 
    FROM passwords 
    WHERE user_id = $1;
  `;
  const result = await pool.query(query, [userId]);
  return result.rows;
};

// Update a password
const updatePassword = async (id, siteName, siteUrl, username, password, iconUrl) => {
  if (!id || !siteName || !siteUrl || !username || !password) {
    throw new Error("All fields are required for updating password");
  }

  const { encryptedData, iv, authTag } = encryptPassword(password);
  const strength = calculatePasswordStrength(password);

  const query = `
    UPDATE passwords 
    SET site_name = $1, site_url = $2, username = $3, encrypted_password = $4, iv = $5, auth_tag = $6, icon_url = $7, strength = $8, updated_at = CURRENT_TIMESTAMP
    WHERE id = $9
    RETURNING *;
  `;
  const values = [siteName, siteUrl, username, encryptedData, iv, authTag, iconUrl || null, strength, id];
  const result = await pool.query(query, values);
  if (result.rows.length === 0) {
    return null; // Password not found
  }
  return result.rows[0];
};

// Delete a password
const deletePassword = async (id) => {
  if (!id) {
    throw new Error("Password ID is required");
  }

  const query = 'DELETE FROM passwords WHERE id = $1 RETURNING id';
  const result = await pool.query(query, [id]);
  if (result.rows.length === 0) {
    return null; // Password not found
  }
  return result.rows[0];
};

// Log a security event
const logSecurityEvent = async (userId, eventType, description) => {
  if (!userId || !eventType || !description) {
    throw new Error("User ID, event type, and description are required");
  }

  const query = `
    INSERT INTO security_logs (user_id, event_type, description, created_at)
    VALUES ($1, $2, $3, CURRENT_TIMESTAMP)
    RETURNING *;
  `;
  const values = [userId, eventType, description];
  const result = await pool.query(query, values);
  if (result.rows.length === 0) {
    throw new Error("Failed to log security event");
  }
  return result.rows[0];
};

// Get security data for a user
const getSecurityData = async (userId) => {
  if (!userId) {
    throw new Error("User ID is required");
  }

  const passwordsQuery = `
    SELECT strength 
    FROM passwords 
    WHERE user_id = $1;
  `;
  const passwordsResult = await pool.query(passwordsQuery, [userId]);
  const passwords = passwordsResult.rows;

  const userQuery = `
    SELECT last_login 
    FROM users 
    WHERE id = $1;
  `;
  const userResult = await pool.query(userQuery, [userId]);
  if (userResult.rows.length === 0) {
    throw new Error("User not found");
  }
  const user = userResult.rows[0];

  const weakPasswords = passwords.filter((p) => p.strength === "Weak").length;
  const totalPasswords = passwords.length;
  const securityScore = totalPasswords === 0 ? 100 : Math.round(((totalPasswords - weakPasswords) / totalPasswords) * 100);

  return {
    securityScore,
    weakPasswords,
    lastLogin: user.last_login,
  };
};

// Add an emergency contact
const addEmergencyContact = async (userId, name, contactEmail, accessDelay) => {
  if (!userId || !name || !contactEmail || !accessDelay) {
    throw new Error("User ID, name, contact email, and access delay are required");
  }

  const query = `
    INSERT INTO emergency_contacts (user_id, name, contact_email, access_delay, status, created_at)
    VALUES ($1, $2, $3, $4, 'PENDING', CURRENT_TIMESTAMP)
    RETURNING *;
  `;
  const values = [userId, name, contactEmail, accessDelay];
  const result = await pool.query(query, values);
  if (result.rows.length === 0) {
    throw new Error("Failed to add emergency contact");
  }
  return result.rows[0];
};

// Get emergency contacts for a user
const getEmergencyContacts = async (userId) => {
  if (!userId) {
    throw new Error("User ID is required");
  }

  const query = `
    SELECT id, name, contact_email, access_delay, status, created_at 
    FROM emergency_contacts 
    WHERE user_id = $1;
  `;
  const result = await pool.query(query, [userId]);
  return result.rows;
};

// Delete an emergency contact
const deleteEmergencyContact = async (id, userId) => {
  if (!id || !userId) {
    throw new Error("Contact ID and user ID are required");
  }

  const query = `
    DELETE FROM emergency_contacts 
    WHERE id = $1 AND user_id = $2 
    RETURNING *;
  `;
  const result = await pool.query(query, [id, userId]);
  if (result.rows.length === 0) {
    return null; // Contact not found or user doesn't have permission
  }
  return result.rows[0];
};

module.exports = {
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
  getSecurityData,
  addEmergencyContact,
  getEmergencyContacts,
  deleteEmergencyContact,
};