// Quick script to disable maintenance mode using ES modules
import { models } from '../server/db/connection.js';

async function disableMaintenanceMode() {
  try {
    console.log('🔧 Disabling maintenance mode...');
    
    // Disable maintenance mode
    await models.SystemSettings.upsert({
      key: "maintenance_mode",
      value: "false",
      category: "maintenance",
      description: "Enable/disable system maintenance mode"
    });

    console.log("✅ Maintenance mode disabled successfully");
    console.log("🌐 All users can now access the system normally");
    
    // Clear the maintenance cache
    const { clearMaintenanceCache } = await import('../server/middleware/maintenance.js');
    clearMaintenanceCache();
    console.log("🗑️  Maintenance cache cleared");
    
    process.exit(0);
  } catch (error) {
    console.error("❌ Error disabling maintenance mode:", error);
    process.exit(1);
  }
}

disableMaintenanceMode();
