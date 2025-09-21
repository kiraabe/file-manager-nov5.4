const axios = require('axios');

const BASE_URL = 'http://localhost:8080';

async function testMaintenanceMode() {
  console.log('🧪 Testing Maintenance Mode Login Behavior...\n');

  try {
    // Step 1: Login as admin and get token
    console.log('1. Getting admin token...');
    const adminLogin = await axios.post(`${BASE_URL}/api/auth/login`, {
      email: 'admin@example.com',
      password: 'admin123',
      recaptcha_token: 'test_token',
      remember_me: false
    });
    
    const adminToken = adminLogin.data.token;
    console.log('✅ Admin login successful');

    // Step 2: Create a test user
    console.log('\n2. Creating test user...');
    
    // Get departments first
    const deptResponse = await axios.get(`${BASE_URL}/api/admin/departments`, {
      headers: { Authorization: `Bearer ${adminToken}` }
    });
    const departmentId = deptResponse.data[0]?.id;
    
    if (!departmentId) {
      throw new Error('No departments found');
    }

    try {
      const createUser = await axios.post(`${BASE_URL}/api/admin/users`, {
        name: 'Maintenance Test User',
        email: 'maintenance.test@example.com',
        password: 'testpass123',
        role: 'user',
        departmentId: departmentId
      }, {
        headers: { Authorization: `Bearer ${adminToken}` }
      });
      console.log('✅ Test user created');
    } catch (createError) {
      if (createError.response?.data?.error?.includes('already exists')) {
        console.log('✅ Test user already exists');
      } else {
        throw createError;
      }
    }

    // Step 3: Verify maintenance mode is enabled
    console.log('\n3. Checking maintenance mode status...');
    const healthResponse = await axios.get(`${BASE_URL}/api/admin/health`, {
      headers: { Authorization: `Bearer ${adminToken}` }
    });
    console.log('Maintenance mode:', healthResponse.data.maintenance_mode);

    // Step 4: Test admin login during maintenance (should work)
    console.log('\n4. Testing admin login during maintenance...');
    const adminMaintenanceLogin = await axios.post(`${BASE_URL}/api/auth/login`, {
      email: 'admin@example.com',
      password: 'admin123',
      recaptcha_token: 'test_token',
      remember_me: false
    });
    console.log('✅ Admin can login during maintenance');

    // Step 5: Test regular user login during maintenance (should fail with 503)
    console.log('\n5. Testing regular user login during maintenance...');
    try {
      const userMaintenanceLogin = await axios.post(`${BASE_URL}/api/auth/login`, {
        email: 'maintenance.test@example.com',
        password: 'testpass123',
        recaptcha_token: 'test_token',
        remember_me: false
      });
      console.log('❌ ERROR: Regular user should NOT be able to login during maintenance');
      console.log('Response:', userMaintenanceLogin.data);
    } catch (error) {
      if (error.response?.status === 503) {
        console.log('✅ Regular user correctly blocked with 503 maintenance response');
        console.log('Response data:', error.response.data);
      } else {
        console.log('❌ ERROR: Expected 503, got status:', error.response?.status);
        console.log('Response data:', error.response?.data);
      }
    }

    console.log('\n🎉 Maintenance mode test completed!');

  } catch (error) {
    console.error('❌ Test failed:', error.response?.data || error.message);
  }
}

testMaintenanceMode();
