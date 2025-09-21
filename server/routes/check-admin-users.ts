import { Request, Response } from "express";
import { sequelize } from "../db/connection";

export const checkAdminUsers = async (req: Request, res: Response) => {
  try {
    console.log('🔍 Checking admin users in database...');
    
    // Check all users with admin role
    const [adminUsers] = await sequelize.query(`
      SELECT id, name, email, role, created_at, last_login_at, updated_at
      FROM users 
      WHERE role = 'admin'
      ORDER BY created_at ASC NULLS FIRST
      LIMIT 10
    `);
    
    console.log('Admin users found:', adminUsers);
    
    // Also check total user count
    const [totalUsers] = await sequelize.query(`
      SELECT COUNT(*) as total_count FROM users
    `);
    
    const [usersByRole] = await sequelize.query(`
      SELECT role, COUNT(*) as count 
      FROM users 
      GROUP BY role
    `);
    
    res.json({
      success: true,
      data: {
        adminUsers,
        totalUsers: totalUsers[0],
        usersByRole
      }
    });
    
  } catch (error) {
    console.error('❌ Error checking admin users:', error);
    res.status(500).json({
      success: false,
      message: 'Error checking admin users',
      error: error instanceof Error ? error.message : 'Unknown error'
    });
  }
};
