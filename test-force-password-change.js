#!/usr/bin/env node

const { Sequelize } = require('sequelize');

// Use the same connection config as the app
const sequelize = new Sequelize({
  host: process.env.DB_HOST || 'ep-plain-cherry-aelipv5e-pooler.c-2.us-east-2.aws.neon.tech',
  port: parseInt(process.env.DB_PORT || '5432'),
  username: process.env.DB_USER || 'neondb_owner',
  password: process.env.DB_PASSWORD || 'npg_n6oDk3zYMILX',
  database: process.env.DB_NAME || 'neondb',
  dialect: 'postgres',
  logging: false,
  dialectOptions: {
    ssl: process.env.DB_SSL === 'true' ? {
      require: true,
      rejectUnauthorized: false
    } : false
  }
});

async function setForcePasswordChange() {
  try {
    console.log('🔄 Connecting to PostgreSQL database...');
    
    // Test connection
    await sequelize.authenticate();
    console.log('✅ Connected to database successfully');
    
    // Update admin user to force password change
    const [results] = await sequelize.query(`
      UPDATE users 
      SET force_password_change = true 
      WHERE email = 'admin@example.com'
      RETURNING id, name, email, force_password_change;
    `);
    
    if (results.length > 0) {
      const user = results[0];
      console.log('✅ Updated admin user:');
      console.log(`   Name: ${user.name}`);
      console.log(`   Email: ${user.email}`);
      console.log(`   Force Password Change: ${user.force_password_change}`);
      console.log('');
      console.log('🧪 Test Setup Complete!');
      console.log('');
      console.log('📋 To test the force password change functionality:');
      console.log('1. Go to the application login page');
      console.log('2. Login with credentials:');
      console.log('   Email: admin@example.com');
      console.log('   Password: admin123');
      console.log('3. You should immediately see the Force Password Change dialog');
      console.log('4. Change the password and verify the flow works correctly');
      console.log('');
      console.log('ℹ️  The PasswordChangeController should intercept the login and show the dialog.');
    } else {
      console.log('❌ Admin user with email admin@example.com not found');
      console.log('💡 Make sure the database has been initialized with test users');
    }
    
  } catch (error) {
    console.error('❌ Error:', error.message);
    console.log('');
    console.log('💡 Make sure:');
    console.log('1. Database connection details are correct');
    console.log('2. Admin user exists in the database');
    console.log('3. Database has been properly initialized');
  } finally {
    await sequelize.close();
    console.log('📴 Database connection closed');
  }
}

// Run the script
if (require.main === module) {
  setForcePasswordChange();
}

module.exports = { setForcePasswordChange };
