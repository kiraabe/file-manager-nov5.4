import { Request, Response } from "express";
import { sequelize } from "../db/connection";

export const fixAdminData = async (req: Request, res: Response) => {
  try {
    console.log('🔍 Checking admin user data...');
    
    // Check current admin user data
    const [adminUsers] = await sequelize.query(`
      SELECT id, name, email, created_at, last_login_at, role
      FROM users 
      WHERE role = 'admin'
      ORDER BY created_at ASC NULLS FIRST
      LIMIT 5
    `);
    
    console.log('Current admin users:', adminUsers);
    
    if (!Array.isArray(adminUsers) || adminUsers.length === 0) {
      return res.json({ 
        success: false, 
        message: 'No admin users found',
        data: { adminUsers: [] }
      });
    }
    
    const fixedUsers = [];
    
    // Fix admin users with null timestamps
    for (const user of adminUsers as any[]) {
      const updates = [];
      const values = [];
      let paramIndex = 1;
      
      const userNeedsUpdate = !user.created_at || !user.last_login_at;
      
      if (!user.created_at) {
        updates.push(`created_at = $${paramIndex++}`);
        values.push(new Date('2024-01-01T00:00:00Z')); // Set a reasonable creation date
      }
      
      if (!user.last_login_at) {
        updates.push(`last_login_at = $${paramIndex++}`);
        values.push(new Date()); // Set current date as last login
      }
      
      if (userNeedsUpdate && updates.length > 0) {
        const updateQuery = `
          UPDATE users 
          SET ${updates.join(', ')}, updated_at = NOW()
          WHERE id = $${paramIndex}
        `;
        values.push(user.id);
        
        console.log(`🔧 Updating user ${user.email}...`);
        console.log(`Query: ${updateQuery}`);
        console.log(`Values:`, values);
        
        await sequelize.query(updateQuery, {
          replacements: values
        });
        
        fixedUsers.push({
          id: user.id,
          email: user.email,
          fixed: true,
          previousData: {
            created_at: user.created_at,
            last_login_at: user.last_login_at
          }
        });
      } else {
        fixedUsers.push({
          id: user.id,
          email: user.email,
          fixed: false,
          message: 'No updates needed'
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
    
    res.json({
      success: true,
      message: 'Admin user dates fixed successfully!',
      data: {
        fixedUsers,
        originalAdminUsers: adminUsers,
        updatedAdminUsers: updatedUsers
      }
    });
    
  } catch (error) {
    console.error('❌ Error fixing admin dates:', error);
    res.status(500).json({
      success: false,
      message: 'Error fixing admin dates',
      error: error instanceof Error ? error.message : 'Unknown error'
    });
  }
};
