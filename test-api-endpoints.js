// Simple test script to verify API endpoints
console.log('Testing API endpoints...');

// Create a simple fetch test
const testEndpoints = async () => {
  try {
    // Test login history endpoint
    console.log('Testing /api/admin/login-history...');
    const loginResponse = await fetch('http://localhost:8080/api/admin/login-history?limit=5', {
      headers: {
        'Authorization': 'Bearer test-token',
        'Content-Type': 'application/json'
      }
    });
    
    console.log('Login History Status:', loginResponse.status);
    
    // Test security audit logs endpoint
    console.log('Testing /api/admin/security-audit-logs...');
    const auditResponse = await fetch('http://localhost:8080/api/admin/security-audit-logs?limit=5', {
      headers: {
        'Authorization': 'Bearer test-token',
        'Content-Type': 'application/json'
      }
    });
    
    console.log('Security Audit Status:', auditResponse.status);
    
  } catch (error) {
    console.error('Test error:', error);
  }
};

console.log('Endpoints should be available at:');
console.log('- /api/admin/login-history');
console.log('- /api/admin/security-audit-logs');
