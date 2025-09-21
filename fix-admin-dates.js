import { Sequelize } from 'sequelize';

const DATABASE_URL = process.env.DATABASE_URL;

if (!DATABASE_URL) {
  console.error('DATABASE_URL environment variable is required');
  process.exit(1);
}

const sequelize = new Sequelize(DATABASE_URL, {
  dialect: 'postgres',
  logging: false,
  dialectOptions: {
    ssl: {
      require: true,
      rejectUnauthorized: false
    }
  }
});

async function fixAdminDates() {
  try {
    console.log('🔍 Checking admin user data...');
    
    // Check current admin user data
    const [adminUsers] = await sequelize.query(`
      SELECT id, name, email, created_at, last_login_at, role
      FROM users 
      WHERE role = 'admin'
      ORDER BY created_at ASC
      LIMIT 5
    `);
    
    console.log('Current admin users:', adminUsers);
    
    if (adminUsers.length === 0) {
      console.log('❌ No admin users found');
      return;
    }
    
    // Fix admin users with null timestamps
    for (const user of adminUsers) {
      const updates = [];
      const values = [];
      let paramIndex = 1;
      
      if (!user.created_at) {
        updates.push(`created_at = $${paramIndex++}`);
        values.push(new Date('2024-01-01T00:00:00Z')); // Set a reasonable creation date
      }
      
      if (!user.last_login_at) {
        updates.push(`last_login_at = $${paramIndex++}`);
        values.push(new Date()); // Set current date as last login
      }
      
      if (updates.length > 0) {
        const updateQuery = `
          UPDATE users 
          SET ${updates.join(', ')}, updated_at = NOW()
          WHERE id = $${paramIndex}
        `;
        values.push(user.id);
        
        console.log(`🔧 Updating user ${user.email}...`);
        await sequelize.query(updateQuery, {
          replacements: values
        });
      }
    }
    
    // Verify the fix
    console.log('✅ Verifying fixes...');
    const [updatedUsers] = await sequelize.query(`
      SELECT id, name, email, created_at, last_login_at, role
      FROM users 
      WHERE role = 'admin'
      ORDER BY created_at ASC
      LIMIT 5
    `);
    
    console.log('Updated admin users:', updatedUsers);
    console.log('✅ Admin user dates fixed successfully!');
    
  } catch (error) {
    console.error('❌ Error fixing admin dates:', error);
    throw error;
  } finally {
    await sequelize.close();
  }
}

fixAdminDates().catch(console.error);
