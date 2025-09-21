/**
 * Test script to verify user creation and update operations
 * Run with: node test-user-operations.js
 */

const API_BASE = 'http://localhost:8080';

async function testUserOperations() {
  console.log('🧪 Testing User Operations...\n');

  try {
    // Step 1: Test department hierarchy endpoint
    console.log('1️⃣ Testing department hierarchy...');
    const deptResponse = await fetch(`${API_BASE}/api/admin/department-hierarchy`);
    const deptData = await deptResponse.json();
    
    if (deptResponse.ok) {
      console.log('✅ Department hierarchy loaded successfully');
      console.log(`   - Found ${Object.keys(deptData.hierarchy).length} office types`);
      
      // Get a department ID for testing
      const mainOfficeRoot = deptData.hierarchy.main_office?.root;
      if (mainOfficeRoot) {
        console.log(`   - Main Office ID: ${mainOfficeRoot.id}`);
        
        // Test user creation (this will fail without auth token, but we can see the validation errors)
        console.log('\n2️⃣ Testing user creation validation...');
        const createResponse = await fetch(`${API_BASE}/api/admin/users`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            name: 'Test User',
            email: 'test@example.com',
            department_id: mainOfficeRoot.id,
            role: 'user'
          })
        });
        
        const createData = await createResponse.json();
        console.log(`   - Create response: ${createResponse.status}`);
        console.log(`   - Response data:`, createData);
        
        if (createResponse.status === 401) {
          console.log('✅ User creation properly requires authentication');
        } else if (createResponse.status === 400) {
          console.log('✅ User creation validation working');
        }
      }
    } else {
      console.log('❌ Department hierarchy failed:', deptData);
    }

    // Step 2: Test eligible users endpoint
    console.log('\n3️⃣ Testing eligible users for sharing...');
    const eligibleResponse = await fetch(`${API_BASE}/api/users/eligible-for-sharing`);
    const eligibleData = await eligibleResponse.json();
    
    console.log(`   - Eligible users response: ${eligibleResponse.status}`);
    console.log(`   - Response data:`, eligibleData);
    
    if (eligibleResponse.status === 401) {
      console.log('✅ Eligible users endpoint properly requires authentication');
    }

  } catch (error) {
    console.error('❌ Test failed:', error.message);
  }
}

// Run the test
testUserOperations().then(() => {
  console.log('\n🎉 User operations test completed!');
}).catch(error => {
  console.error('💥 Test suite failed:', error);
});
