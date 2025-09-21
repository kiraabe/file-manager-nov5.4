const { SecurityAudit } = require('../server/db/connection');

async function createTestFailedLogins() {
  console.log('🔄 Creating test failed login attempts...');
  
  try {
    // Create test failed login attempts with various timestamps
    const testFailedLogins = [
      {
        event_type: 'failed_login',
        email: 'test.user@example.com',
        ip_address: '192.168.1.100',
        user_agent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        details: 'Invalid password',
        severity: 'medium',
        created_at: new Date(), // Current time
      },
      {
        event_type: 'failed_login', 
        email: 'admin@test.com',
        ip_address: '192.168.1.101',
        user_agent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36',
        details: 'Account not found',
        severity: 'medium',
        created_at: new Date(Date.now() - 60 * 60 * 1000), // 1 hour ago
      },
      {
        event_type: 'failed_login',
        email: 'hacker@suspicious.com',
        ip_address: '10.0.0.1',
        user_agent: 'curl/7.68.0',
        details: 'Brute force attempt detected',
        severity: 'high',
        created_at: new Date(Date.now() - 30 * 60 * 1000), // 30 minutes ago
      }
    ];

    // Insert the test records
    for (const login of testFailedLogins) {
      await SecurityAudit.create(login);
      console.log(`✅ Created failed login for ${login.email} at ${login.created_at}`);
    }

    console.log('✅ Test failed login attempts created successfully');
    process.exit(0);
  } catch (error) {
    console.error('❌ Error creating test failed logins:', error);
    process.exit(1);
  }
}

createTestFailedLogins();
