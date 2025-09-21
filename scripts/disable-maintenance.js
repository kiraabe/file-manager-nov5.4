const { SystemSettings } = require("../server/db/connection.js");

async function disableMaintenanceMode() {
  try {
    // Disable maintenance mode
    await SystemSettings.upsert({
      key: "maintenance_mode",
      value: "false",
      category: "maintenance",
    });

    console.log("✅ Maintenance mode disabled successfully");
    console.log("🌐 All users can now access the system normally");
    process.exit(0);
  } catch (error) {
    console.error("❌ Error disabling maintenance mode:", error);
    process.exit(1);
  }
}

disableMaintenanceMode();
