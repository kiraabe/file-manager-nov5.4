import { Request, Response } from 'express';
import { User, Department, sequelize } from '../db/connection';
import bcrypt from 'bcryptjs';

export const fixAdminLogin = async (req: Request, res: Response) => {
  try {
    console.log('🔧 Starting admin login fix...');

    // Ensure database is synced
    await sequelize.sync();
    console.log('✅ Database synced');

    // Ensure System Administrator department exists
    let systemAdminDept = await Department.findOne({
      where: { name: "System Administrator" },
    });

    if (!systemAdminDept) {
      systemAdminDept = await Department.create({
        name: "System Administrator",
        description: "System Administration Department",
        parent_id: null,
        created_at: new Date(),
        updated_at: new Date(),
      });
      console.log('✅ Created System Administrator department');
    }

    // Check if admin user exists
    let adminUser = await User.findOne({
      where: { email: "admin@example.com" },
    });

    const adminPassword = "admin123";
    const hashedPassword = await bcrypt.hash(adminPassword, 12);

    if (!adminUser) {
      // Create new admin user
      adminUser = await User.create({
        name: "Admin User",
        email: "admin@example.com",
        password: hashedPassword,
        plain_password: adminPassword,
        role: "admin",
        status: "active",
        department_id: systemAdminDept.id,
        failed_login_attempts: 0,
        locked_at: null,
        locked_until: null,
        created_at: new Date(),
        updated_at: new Date(),
      });
      console.log('✅ Created new admin user');
    } else {
      // Update existing admin user to ensure it's working
      await adminUser.update({
        password: hashedPassword,
        plain_password: adminPassword,
        role: "admin",
        status: "active",
        failed_login_attempts: 0,
        locked_at: null,
        locked_until: null,
        unlock_token: null,
        department_id: systemAdminDept.id,
        updated_at: new Date(),
      });
      console.log('✅ Updated existing admin user');
    }

    // Verify password works
    const passwordCheck = await bcrypt.compare(adminPassword, adminUser.password);
    console.log('🔐 Password verification:', passwordCheck ? 'SUCCESS' : 'FAILED');

    // Also create a test regular user
    let testUser = await User.findOne({
      where: { email: "alice@example.com" },
    });

    if (!testUser) {
      const testPassword = "alice123";
      const testHashedPassword = await bcrypt.hash(testPassword, 12);

      // Create Main Office department if it doesn't exist
      let mainOfficeDept = await Department.findOne({
        where: { name: "Main Office" },
      });

      if (!mainOfficeDept) {
        mainOfficeDept = await Department.create({
          name: "Main Office",
          description: "Main Office Department",
          parent_id: null,
          created_at: new Date(),
          updated_at: new Date(),
        });
        console.log('✅ Created Main Office department');
      }

      testUser = await User.create({
        name: "Alice Johnson",
        email: "alice@example.com",
        password: testHashedPassword,
        plain_password: testPassword,
        role: "user",
        status: "active",
        department_id: mainOfficeDept.id,
        failed_login_attempts: 0,
        locked_at: null,
        locked_until: null,
        created_at: new Date(),
        updated_at: new Date(),
      });
      console.log('✅ Created test user Alice');
    }

    const finalAdminCheck = await User.findOne({
      where: { email: "admin@example.com" },
    });

    res.json({
      success: true,
      message: "Admin login fixed successfully",
      admin_user: {
        id: finalAdminCheck?.id,
        name: finalAdminCheck?.name,
        email: finalAdminCheck?.email,
        role: finalAdminCheck?.role,
        status: finalAdminCheck?.status,
        department_id: finalAdminCheck?.department_id,
        failed_attempts: finalAdminCheck?.failed_login_attempts || 0,
        locked: finalAdminCheck?.locked_at ? true : false,
        password_check: passwordCheck,
      },
      credentials: {
        email: "admin@example.com",
        password: adminPassword,
      },
      test_credentials: {
        email: "alice@example.com", 
        password: "alice123",
      }
    });

  } catch (error) {
    console.error('❌ Error fixing admin login:', error);
    res.status(500).json({
      success: false,
      error: "Failed to fix admin login",
      details: error instanceof Error ? error.message : "Unknown error",
    });
  }
};
