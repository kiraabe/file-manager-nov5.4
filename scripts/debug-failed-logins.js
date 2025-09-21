const { FileActivity, User, sequelize } = require('../server/db/connection');
const { Op } = require('sequelize');

async function debugFailedLogins() {
  console.log('🔍 Debugging failed login data in database...');
  
  try {
    // Check if we have any failed_login actions at all
    const totalFailedLogins = await FileActivity.count({
      where: { action: 'failed_login' }
    });
    console.log(`📊 Total failed_login records in database: ${totalFailedLogins}`);

    // Get recent failed logins (last 7 days)
    const recentFailedLogins = await FileActivity.findAll({
      where: {
        action: 'failed_login',
        created_at: {
          [Op.gte]: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000) // Last 7 days
        }
      },
      include: [
        {
          model: User,
          as: "user",
          attributes: ["id", "name", "email"],
          required: false,
        }
      ],
      order: [["created_at", "DESC"]],
      limit: 5,
      raw: false
    });

    console.log(`📊 Recent failed logins (last 7 days): ${recentFailedLogins.length}`);
    
    if (recentFailedLogins.length > 0) {
      console.log('🔍 Sample failed login records:');
      recentFailedLogins.forEach((login, index) => {
        console.log(`  ${index + 1}. ID: ${login.id}`);
        console.log(`     Created: ${login.created_at} (${typeof login.created_at})`);
        console.log(`     User ID: ${login.user_id}`);
        console.log(`     Email: ${login.user?.email || 'N/A'}`);
        console.log(`     IP: ${login.ip_address}`);
        console.log(`     User Agent: ${login.user_agent}`);
        console.log(`     Details: ${login.details}`);
        console.log('     ---');
      });
    }

    // Check today's failed logins specifically
    const today = new Date();
    const startOfDay = new Date(today);
    startOfDay.setHours(0, 0, 0, 0);
    const endOfDay = new Date(today);
    endOfDay.setHours(23, 59, 59, 999);

    const todayFailedLogins = await FileActivity.findAll({
      where: {
        action: 'failed_login',
        created_at: {
          [Op.gte]: startOfDay,
          [Op.lte]: endOfDay,
        }
      },
      include: [
        {
          model: User,
          as: "user",
          attributes: ["id", "name", "email"],
          required: false,
        }
      ],
      order: [["created_at", "DESC"]],
      raw: false
    });

    console.log(`📊 Today's failed logins: ${todayFailedLogins.length}`);
    
    if (todayFailedLogins.length > 0) {
      console.log('🔍 Today\'s failed login records:');
      todayFailedLogins.forEach((login, index) => {
        console.log(`  ${index + 1}. ID: ${login.id}`);
        console.log(`     Created: ${login.created_at} (${typeof login.created_at})`);
        console.log(`     ISO String: ${login.created_at?.toISOString?.()}`);
        console.log(`     User: ${login.user?.email || 'Unknown'}`);
        console.log(`     IP: ${login.ip_address}`);
        console.log('     ---');
      });
    }

    // Check if there are any actions similar to failed_login
    const similarActions = await sequelize.query(
      `SELECT DISTINCT action, COUNT(*) as count 
       FROM file_activities 
       WHERE action LIKE '%fail%' OR action LIKE '%login%' 
       GROUP BY action 
       ORDER BY count DESC`,
      { type: sequelize.QueryTypes.SELECT }
    );

    console.log('📊 Actions containing "fail" or "login":');
    similarActions.forEach(action => {
      console.log(`  ${action.action}: ${action.count} records`);
    });

    process.exit(0);
  } catch (error) {
    console.error('❌ Error debugging failed logins:', error);
    process.exit(1);
  }
}

debugFailedLogins();
