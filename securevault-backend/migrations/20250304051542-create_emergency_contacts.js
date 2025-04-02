module.exports = {
  up: async (queryInterface, Sequelize) => {
      await queryInterface.createTable("emergency_contacts", {
          id: {
              type: Sequelize.INTEGER,
              primaryKey: true,
              autoIncrement: true,
              allowNull: false,
          },
          user_id: {
              type: Sequelize.INTEGER,
              allowNull: false,
              references: { model: "users", key: "id" }, // Foreign key
              onDelete: "CASCADE",
          },
          contact_email: {
              type: Sequelize.STRING,
              allowNull: false,
          },
          status: {
              type: Sequelize.ENUM("pending", "accepted", "rejected"),
              defaultValue: "pending",
          },
          created_at: {
              type: Sequelize.DATE,
              allowNull: false,
              defaultValue: Sequelize.literal("CURRENT_TIMESTAMP"),
          },
          updated_at: {
              type: Sequelize.DATE,
              allowNull: false,
              defaultValue: Sequelize.literal("CURRENT_TIMESTAMP"),
          },
      });
  },

  down: async (queryInterface, Sequelize) => {
      await queryInterface.dropTable("emergency_contacts");
  },
};
