#!/usr/bin/env node

/**
 * Call Security Reset API
 * This script calls the security reset endpoint as an admin
 */

const axios = require('axios');

const BASE_URL = process.env.API_BASE_URL || 'http://localhost:8080';

// Admin credentials (you can modify these)
const ADMIN_CREDENTIALS = {
  email: 'admin@example.com',
  password: 'admin123'
};

async function resetSecurityData() {
  try {
    console.log('🔄 Starting security data reset via API...');

    // 1. Login as admin to get token
    console.log('🔐 Logging in as admin...');
    const loginResponse = await axios.post(`${BASE_URL}/api/auth/login`, ADMIN_CREDENTIALS);
    
    if (!loginResponse.data.success) {
      throw new Error('Failed to login as admin');
    }

    const token = loginResponse.data.token;
    console.log('✅ Admin login successful');

    // 2. Call security reset endpoint
    console.log('🗑️ Calling security reset endpoint...');
    const resetResponse = await axios.post(
      `${BASE_URL}/api/admin/security/reset-for-deployment`,
      {},
      {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        }
      }
    );

    if (!resetResponse.data.success) {
      throw new Error('Security reset failed: ' + resetResponse.data.error);
    }

    const results = resetResponse.data.results;
    const summary = resetResponse.data.summary;

    console.log('\n✅ Security data reset completed successfully!');
    console.log('==========================================');
    console.log(`🗑️ Security Audit Logs Cleared: ${summary.clearedAuditLogs}`);
    console.log(`👥 Users Reset: ${summary.resetUsers}`);
    console.log(`📋 Security Activities Cleared: ${summary.clearedActivities}`);
    console.log(`📢 Security Notifications Cleared: ${summary.clearedNotifications}`);
    
    if (summary.hasErrors) {
      console.log('\n⚠️ Some errors occurred:');
      summary.errors.forEach(error => console.log(`  - ${error}`));
    } else {
      console.log('\n🎉 No errors encountered!');
    }

    console.log('\n🚀 Application is ready for deployment with clean security state.');

  } catch (error) {
    console.error('❌ Error resetting security data:', error.message);
    
    if (error.response) {
      console.error('Response status:', error.response.status);
      console.error('Response data:', error.response.data);
    }
    
    process.exit(1);
  }
}

// Run the script
if (require.main === module) {
  resetSecurityData()
    .then(() => {
      console.log('🎉 Script completed successfully!');
      process.exit(0);
    })
    .catch((error) => {
      console.error('💥 Script failed:', error);
      process.exit(1);
    });
}

module.exports = { resetSecurityData };
