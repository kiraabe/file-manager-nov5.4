const { Sequelize, DataTypes } = require('sequelize');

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

async function checkUsers() {
  try {
    console.log('🔍 Checking existing users...');

    // Get all users
    const users = await sequelize.query(`
      SELECT id, name, email, role, status, 
             SUBSTRING(password_hash, 1, 10) as password_preview,
             failed_login_attempts, locked_until,
             created_at
      FROM users 
      ORDER BY created_at DESC
    `, { type: Sequelize.QueryTypes.SELECT });

    console.log(`Found ${users.length} users:`);
    users.forEach(user => {
      console.log(`- ${user.name} (${user.email}) - Role: ${user.role} - Hash: ${user.password_preview}... - Failed: ${user.failed_login_attempts || 0}`);
    });

    // Check if test users exist with proper passwords
    const testUsers = [
      { email: 'admin@example.com', expectedRole: 'admin' },
      { email: 'john@example.com', expectedRole: 'user' },
      { email: 'jane@example.com', expectedRole: 'user' }
    ];

    console.log('\n🧪 Checking test users:');
    for (const testUser of testUsers) {
      const user = users.find(u => u.email === testUser.email);
      if (user) {
        console.log(`✅ ${testUser.email} exists - Role: ${user.role} (expected: ${testUser.expectedRole})`);
      } else {
        console.log(`❌ ${testUser.email} not found`);
      }
    }

    // Check recent login activities
    console.log('\n📊 Recent login activities:');
    const activities = await sequelize.query(`
      SELECT fa.action, fa.created_at, u.email, fa.ip_address,
             fa.details
      FROM file_activities fa
      LEFT JOIN users u ON fa.user_id = u.id
      WHERE fa.action IN ('login', 'failed_login', 'logout', 'successful_login')
      ORDER BY fa.created_at DESC
      LIMIT 10
    `, { type: Sequelize.QueryTypes.SELECT });

    activities.forEach(activity => {
      console.log(`- ${activity.action} by ${activity.email || 'unknown'} at ${activity.created_at} from ${activity.ip_address || 'unknown'}`);
    });

  } catch (error) {
    console.error('❌ Error checking users:', error);
  } finally {
    await sequelize.close();
  }
}

if (require.main === module) {
  checkUsers();
}

module.exports = { checkUsers };
