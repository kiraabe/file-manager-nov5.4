const { SystemSettings } = require('./server/db/connection');

async function disableMaintenanceMode() {
  try {
    // Disable maintenance mode
    await SystemSettings.upsert({
      key: 'maintenance_mode',
      value: 'false',
      category: 'maintenance'
    });
    
    console.log('✅ Maintenance mode disabled successfully');
    process.exit(0);
  } catch (error) {
    console.error('❌ Failed to disable maintenance mode:', error);
    process.exit(1);
  }
}

disableMaintenanceMode();
