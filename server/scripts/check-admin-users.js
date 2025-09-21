const { Sequelize } = require('sequelize');

// Database connection
const sequelize = new Sequelize(
  process.env.DB_NAME || 'codegenius',
  process.env.DB_USER || 'codegenius_user',
  process.env.DB_PASSWORD || 'codegenius_password',
  {
    host: process.env.DB_HOST || 'localhost',
    port: parseInt(process.env.DB_PORT) || 5432,
    dialect: 'postgres',
    logging: false
  }
);

async function checkAdminUsers() {
  try {
    console.log('🔍 Checking admin users...');

    // Get all users with their roles
    const users = await sequelize.query(`
      SELECT id, name, email, role, status, 
             failed_login_attempts, locked_until,
             created_at
      FROM users 
      ORDER BY role DESC, created_at DESC
    `, { type: Sequelize.QueryTypes.SELECT });

    console.log(`\nFound ${users.length} total users:`);
    
    // Group by role
    const roleGroups = {};
    users.forEach(user => {
      if (!roleGroups[user.role]) {
        roleGroups[user.role] = [];
      }
      roleGroups[user.role].push(user);
    });

    Object.keys(roleGroups).forEach(role => {
      console.log(`\n📊 ${role.toUpperCase()} USERS (${roleGroups[role].length}):`);
      roleGroups[role].forEach(user => {
        const lockStatus = user.locked_until ? '🔒 LOCKED' : '🔓 Active';
        const failedAttempts = user.failed_login_attempts > 0 ? ` (${user.failed_login_attempts} failed attempts)` : '';
        console.log(`  - ${user.name} (${user.email}) - Status: ${user.status} ${lockStatus}${failedAttempts}`);
      });
    });

    // Check if there are any admin users
    const adminUsers = users.filter(u => u.role === 'admin');
    
    if (adminUsers.length === 0) {
      console.log('\n❌ WARNING: No admin users found!');
      console.log('💡 SOLUTION: You need to either:');
      console.log('   1. Login with a user account and upgrade it to admin');
      console.log('   2. Create a new admin user');
      console.log('   3. Change an existing user role to admin');
    } else {
      console.log(`\n✅ Found ${adminUsers.length} admin user(s):`);
      adminUsers.forEach(admin => {
        console.log(`   👑 ${admin.name} (${admin.email})`);
      });
    }

  } catch (error) {
    console.error('❌ Error checking admin users:', error);
  } finally {
    await sequelize.close();
  }
}

if (require.main === module) {
  checkAdminUsers();
}

module.exports = { checkAdminUsers };
