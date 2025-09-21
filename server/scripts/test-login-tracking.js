#!/usr/bin/env node

/**
 * Demo script to test the enhanced login tracking functionality
 * This simulates various login scenarios to show the browser detection in action
 */

const { trackLogin, extractBrowserInfo } = require('../services/loginTrackingService');

// Mock request objects with different user agents
const mockRequests = [
  {
    name: "Chrome on Windows",
    headers: {
      'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
      'x-forwarded-for': '203.0.113.1',
      'accept-language': 'en-US,en;q=0.9',
      'accept-encoding': 'gzip, deflate, br'
    },
    get: (header) => mockRequests[0].headers[header.toLowerCase()],
    ip: '203.0.113.1'
  },
  {
    name: "Safari on iPhone",
    headers: {
      'user-agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
      'x-forwarded-for': '198.51.100.5',
      'accept-language': 'en-US,en;q=0.9',
      'accept-encoding': 'gzip, deflate'
    },
    get: (header) => mockRequests[1].headers[header.toLowerCase()],
    ip: '198.51.100.5'
  },
  {
    name: "Firefox on Linux",
    headers: {
      'user-agent': 'Mozilla/5.0 (X11; Linux x86_64; rv:109.0) Gecko/20100101 Firefox/119.0',
      'x-forwarded-for': '192.0.2.42',
      'accept-language': 'en-US,en;q=0.5',
      'accept-encoding': 'gzip, deflate'
    },
    get: (header) => mockRequests[2].headers[header.toLowerCase()],
    ip: '192.0.2.42'
  },
  {
    name: "Edge on Windows",
    headers: {
      'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/119.0.0.0 Safari/537.36 Edg/119.0.0.0',
      'x-forwarded-for': '203.0.113.100',
      'accept-language': 'en-US,en;q=0.9',
      'accept-encoding': 'gzip, deflate, br'
    },
    get: (header) => mockRequests[3].headers[header.toLowerCase()],
    ip: '203.0.113.100'
  }
];

async function testBrowserDetection() {
  console.log('🔍 Testing Browser Detection Capabilities');
  console.log('==========================================\\n');

  for (const [index, mockReq] of mockRequests.entries()) {
    console.log(`📱 Test ${index + 1}: ${mockReq.name}`);
    console.log(`User-Agent: ${mockReq.headers['user-agent']}`);
    
    try {
      const browserInfo = extractBrowserInfo(mockReq.headers['user-agent']);
      
      console.log(`✅ Detected:`);
      console.log(`   Browser: ${browserInfo.browser} ${browserInfo.browserVersion}`);
      console.log(`   OS: ${browserInfo.os} ${browserInfo.osVersion}`);
      console.log(`   Device: ${browserInfo.deviceType} (${browserInfo.deviceModel})`);
      console.log(`   Engine: ${browserInfo.engine} ${browserInfo.engineVersion}`);
      
    } catch (error) {
      console.log(`❌ Error: ${error.message}`);
    }
    
    console.log('');
  }
}

async function simulateLoginScenarios() {
  console.log('🔐 Simulating Login Scenarios');
  console.log('==============================\\n');

  const testUsers = [
    { email: 'admin@aacalria.gov.et', userId: 'admin-123' },
    { email: 'user@aacalria.gov.et', userId: 'user-456' },
    { email: 'test@example.com', userId: null } // Non-existent user
  ];

  for (const [userIndex, user] of testUsers.entries()) {
    for (const [reqIndex, mockReq] of mockRequests.slice(0, 2).entries()) { // Test with first 2 browsers only
      console.log(`🌐 Login Test: ${user.email} via ${mockReq.name}`);
      
      try {
        // Simulate successful login
        if (user.userId) {
          await trackLogin({
            req: mockReq,
            userId: user.userId,
            email: user.email,
            eventType: 'successful_login',
            details: `Test login simulation from ${mockReq.name}`,
          });
          
          console.log(`✅ Successful login tracked for ${user.email}`);
          
          // Simulate logout after 1 second
          setTimeout(async () => {
            await trackLogin({
              req: mockReq,
              userId: user.userId,
              email: user.email,
              eventType: 'logout',
              details: `Test logout simulation from ${mockReq.name}`,
            });
            console.log(`🚪 Logout tracked for ${user.email}`);
          }, 1000);
          
        } else {
          // Simulate failed login
          await trackLogin({
            req: mockReq,
            email: user.email,
            eventType: 'failed_login',
            details: `Test failed login simulation - user not found`,
          });
          
          console.log(`❌ Failed login tracked for ${user.email}`);
        }
        
      } catch (error) {
        console.log(`💥 Error tracking login: ${error.message}`);
      }
      
      console.log('');
    }
  }
}

async function main() {
  console.log('🚀 Enhanced Login Tracking Demo');
  console.log('================================\\n');
  
  // Test browser detection
  await testBrowserDetection();
  
  // Wait a moment
  await new Promise(resolve => setTimeout(resolve, 1000));
  
  // Test login scenarios
  await simulateLoginScenarios();
  
  console.log('✨ Demo completed! Check your SecurityAudit and FileActivity tables for results.');
  console.log('🔍 You can also check the admin login history endpoints:');
  console.log('   • GET /api/admin/login-history');
  console.log('   • GET /api/admin/login-history/:email');
}

// Run the demo
if (require.main === module) {
  main().catch(console.error);
}

module.exports = {
  testBrowserDetection,
  simulateLoginScenarios,
  main
};
