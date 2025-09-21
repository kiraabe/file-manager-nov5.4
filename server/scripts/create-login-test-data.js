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
    logging: console.log,
    pool: {
      max: 5,
      min: 0,
      acquire: 30000,
      idle: 10000
    }
  }
);

async function createTestLoginData() {
  try {
    console.log('🧪 Creating test login and security audit data...');

    // Get existing users
    const users = await sequelize.query(`
      SELECT id, email FROM users LIMIT 5
    `, { type: Sequelize.QueryTypes.SELECT });

    if (users.length === 0) {
      console.log('❌ No users found to create test data');
      return;
    }

    console.log(`Found ${users.length} users for test data`);

    // Create test login activities for the past week
    const loginActivities = [];
    const securityEvents = [];

    // Generate data for the past 7 days
    for (let day = 0; day < 7; day++) {
      const date = new Date();
      date.setDate(date.getDate() - day);

      for (const user of users) {
        // Successful logins (2-5 per day per user)
        const successfulLogins = Math.floor(Math.random() * 4) + 2;
        for (let i = 0; i < successfulLogins; i++) {
          const loginTime = new Date(date);
          loginTime.setHours(Math.floor(Math.random() * 24));
          loginTime.setMinutes(Math.floor(Math.random() * 60));

          loginActivities.push({
            user_id: user.id,
            action: Math.random() > 0.5 ? 'login' : 'successful_login',
            ip_address: `192.168.1.${Math.floor(Math.random() * 254) + 1}`,
            user_agent: getRandomUserAgent(),
            details: JSON.stringify({
              login_method: 'password',
              session_id: `sess_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
              browser_fingerprint: Math.random().toString(36).substr(2, 16)
            }),
            created_at: loginTime
          });
        }

        // Failed login attempts (0-3 per day per user)
        const failedAttempts = Math.floor(Math.random() * 4);
        for (let i = 0; i < failedAttempts; i++) {
          const failTime = new Date(date);
          failTime.setHours(Math.floor(Math.random() * 24));
          failTime.setMinutes(Math.floor(Math.random() * 60));

          loginActivities.push({
            user_id: user.id,
            action: 'failed_login',
            ip_address: `192.168.1.${Math.floor(Math.random() * 254) + 1}`,
            user_agent: getRandomUserAgent(),
            details: JSON.stringify({
              failure_reason: 'invalid_password',
              attempt_number: i + 1,
              browser_fingerprint: Math.random().toString(36).substr(2, 16)
            }),
            created_at: failTime
          });
        }

        // Logout events (1-2 per day per user)
        const logouts = Math.floor(Math.random() * 2) + 1;
        for (let i = 0; i < logouts; i++) {
          const logoutTime = new Date(date);
          logoutTime.setHours(Math.floor(Math.random() * 24));
          logoutTime.setMinutes(Math.floor(Math.random() * 60));

          loginActivities.push({
            user_id: user.id,
            action: 'logout',
            ip_address: `192.168.1.${Math.floor(Math.random() * 254) + 1}`,
            user_agent: getRandomUserAgent(),
            details: JSON.stringify({
              logout_type: 'manual',
              session_duration: Math.floor(Math.random() * 7200) + 300 // 5 minutes to 2 hours
            }),
            created_at: logoutTime
          });
        }

        // Security events (password changes, admin actions, etc.)
        if (Math.random() > 0.7) { // 30% chance per day per user
          const securityTime = new Date(date);
          securityTime.setHours(Math.floor(Math.random() * 24));
          securityTime.setMinutes(Math.floor(Math.random() * 60));

          const securityActions = ['password_changed', 'file_access', 'file_download', 'admin_action', 'suspicious_activity'];
          const action = securityActions[Math.floor(Math.random() * securityActions.length)];

          securityEvents.push({
            user_id: user.id,
            action: action,
            ip_address: `192.168.1.${Math.floor(Math.random() * 254) + 1}`,
            user_agent: getRandomUserAgent(),
            details: JSON.stringify({
              event_type: action,
              risk_level: action === 'suspicious_activity' ? 'high' : 'low',
              resource_accessed: action.includes('file') ? `file_${Math.random().toString(36).substr(2, 8)}.pdf` : null
            }),
            created_at: securityTime
          });
        }
      }
    }

    console.log(`📊 Generated ${loginActivities.length} login activities and ${securityEvents.length} security events`);

    // Insert login activities
    if (loginActivities.length > 0) {
      for (const activity of loginActivities) {
        await sequelize.query(`
          INSERT INTO file_activities (user_id, action, ip_address, user_agent, details, created_at)
          VALUES (?, ?, ?, ?, ?, ?)
        `, {
          replacements: [
            activity.user_id,
            activity.action,
            activity.ip_address,
            activity.user_agent,
            activity.details,
            activity.created_at
          ]
        });
      }
      console.log(`✅ Inserted ${loginActivities.length} login activities`);
    }

    // Insert security events
    if (securityEvents.length > 0) {
      for (const event of securityEvents) {
        await sequelize.query(`
          INSERT INTO file_activities (user_id, action, ip_address, user_agent, details, created_at)
          VALUES (?, ?, ?, ?, ?, ?)
        `, {
          replacements: [
            event.user_id,
            event.action,
            event.ip_address,
            event.user_agent,
            event.details,
            event.created_at
          ]
        });
      }
      console.log(`✅ Inserted ${securityEvents.length} security events`);
    }

    console.log('🎉 Test data creation completed successfully!');

  } catch (error) {
    console.error('❌ Error creating test data:', error);
  } finally {
    await sequelize.close();
  }
}

function getRandomUserAgent() {
  const userAgents = [
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36',
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36',
    'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36',
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:89.0) Gecko/20100101 Firefox/89.0',
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:89.0) Gecko/20100101 Firefox/89.0',
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/14.1.1 Safari/605.1.15',
    'Mozilla/5.0 (iPhone; CPU iPhone OS 14_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/14.0 Mobile/15E148 Safari/604.1',
    'Mozilla/5.0 (iPad; CPU OS 14_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/14.0 Mobile/15E148 Safari/604.1',
    'Mozilla/5.0 (Linux; Android 11; SM-G991B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.120 Mobile Safari/537.36'
  ];
  return userAgents[Math.floor(Math.random() * userAgents.length)];
}

if (require.main === module) {
  createTestLoginData();
}

module.exports = { createTestLoginData };
