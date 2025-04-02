const { DataTypes } = require("sequelize");
const { sequelize } = require("../config/db"); // ✅ Import Sequelize instance

const EmergencyContact = sequelize.define(
    "EmergencyContact",
    {
        user_id: {
            type: DataTypes.INTEGER,
            allowNull: false,
        },
        contact_email: {
            type: DataTypes.STRING,
            allowNull: false,
        },
        status: {
            type: DataTypes.ENUM("pending", "accepted", "rejected"),
            defaultValue: "pending",
        },
    },
    {
        timestamps: true,
        tableName: "emergency_contacts",
    }
);

module.exports = EmergencyContact;
