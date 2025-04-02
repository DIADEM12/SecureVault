const { Pool } = require("pg"); // ✅ Correct import from "pg"
const { Sequelize } = require("sequelize");
require("dotenv").config(); // Load environment variables

// ✅ PostgreSQL Pool (for raw SQL queries)
const pool = new Pool({
  user: process.env.DB_USER,
  host: process.env.DB_HOST,
  database: process.env.DB_NAME,
  password: process.env.DB_PASSWORD,
  port: process.env.DB_PORT,
  idleTimeoutMillis: 30000, // Close idle connections after 30s
});

pool.on("connect", () => console.log("✅ PostgreSQL Pool Connected!"));
pool.on("error", (err) => console.error("❌ PostgreSQL Pool Error:", err));

// ✅ Test Pool Connection
const testPoolConnection = async () => {
  try {
    const res = await pool.query("SELECT NOW()"); // ✅ Test query
    console.log("✅ PostgreSQL Pool Query Successful:", res.rows[0]);
  } catch (err) {
    console.error("❌ PostgreSQL Pool Connection Error:", err);
  }
};
testPoolConnection();

// ✅ Sequelize Instance (for ORM operations)
const sequelize = new Sequelize(process.env.DB_NAME, process.env.DB_USER, process.env.DB_PASSWORD, {
  host: process.env.DB_HOST,
  dialect: "postgres",
  logging: false, // Disable logging to keep console clean
  pool: {
    max: 10, // Maximum connections
    min: 0,  // Minimum connections
    acquire: 30000, // Max time (ms) for getting connection
    idle: 10000, // Idle timeout before closing connection
  },
});

// ✅ Test Sequelize Connection
const testSequelizeConnection = async () => {
  try {
    await sequelize.authenticate();
    console.log("✅ Sequelize connected to PostgreSQL");
  } catch (err) {
    console.error("❌ Sequelize connection error:", err);
  }
};
testSequelizeConnection();

// ✅ Graceful Shutdown (Close connections on exit)
process.on("SIGINT", async () => {
  console.log("⏳ Closing database connections...");
  await pool.end(); // Close PostgreSQL Pool
  await sequelize.close(); // Close Sequelize ORM
  console.log("✅ Database connections closed.");
  process.exit(0);
});

// ✅ Export both database connections
module.exports = { pool, sequelize };
