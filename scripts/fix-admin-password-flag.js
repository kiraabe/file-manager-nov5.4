// Fix admin user force_password_change flag
import { models } from '../server/db/connection.js';

async function fixAdminPasswordFlag() {
  try {
    console.log('🔧 Fixing admin user force_password_change flag...');
    
    // Find all admin users and set force_password_change to false
    const adminUsers = await models.User.findAll({
      where: { role: 'admin' }
    });

    if (adminUsers.length === 0) {
      console.log('❌ No admin users found');
      return;
    }

    for (const admin of adminUsers) {
      console.log(`📧 Updating admin user: ${admin.email}`);
      await admin.update({
        force_password_change: false
      });
      console.log(`✅ Updated ${admin.email} - force_password_change set to false`);
    }

    console.log(`✅ Successfully updated ${adminUsers.length} admin user(s)`);
    console.log("🌐 Admin users will no longer be forced to change passwords");
    
    process.exit(0);
  } catch (error) {
    console.error("❌ Error fixing admin password flag:", error);
    process.exit(1);
  }
}

fixAdminPasswordFlag();
