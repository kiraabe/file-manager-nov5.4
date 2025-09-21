/**
 * Script to clear force_password_change flag for admin users
 * Admin users should be exempt from forced password changes
 */

const { Sequelize } = require('sequelize');

// Database configuration
const sequelize = new Sequelize({
  host: process.env.DB_HOST || 'ep-plain-cherry-aelipv5e-pooler.c-2.us-east-2.aws.neon.tech',
  port: parseInt(process.env.DB_PORT || '5432'),
  username: process.env.DB_USER || 'neondb_owner',
  password: process.env.DB_PASSWORD || 'npg_n6oDk3zYMILX',
  database: process.env.DB_NAME || 'neondb',
  dialect: 'postgres',
  logging: console.log,
  dialectOptions: {
    ssl: {
      require: true,
      rejectUnauthorized: false
    }
  }
});

async function clearAdminForcePasswordChange() {
  try {
    console.log('🔄 Connecting to database...');
    await sequelize.authenticate();
    console.log('✅ Database connection established successfully.');

    console.log('🔄 Clearing force_password_change for admin users...');
    
    const [results, metadata] = await sequelize.query(`
      UPDATE users 
      SET force_password_change = false 
      WHERE role = 'admin' AND force_password_change = true
      RETURNING id, name, email, role, force_password_change;
    `);

    if (results.length > 0) {
      console.log('✅ Updated admin users:');
      results.forEach(user => {
        console.log(`   - ${user.name} (${user.email}) - force_password_change: ${user.force_password_change}`);
      });
    } else {
      console.log('ℹ️ No admin users needed updating');
    }

    console.log('🎉 Admin force_password_change cleanup completed successfully!');
    
  } catch (error) {
    console.error('❌ Error updating admin users:', error.message);
    throw error;
  } finally {
    await sequelize.close();
    console.log('📴 Database connection closed');
  }
}

// Run if called directly
if (require.main === module) {
  clearAdminForcePasswordChange().catch(error => {
    console.error('Script failed:', error);
    process.exit(1);
  });
}

module.exports = clearAdminForcePasswordChange;
