import { Request, Response } from "express";
import bcrypt from "bcryptjs";
import { User, Department, File, FileActivity } from "../db/connection";

export const createAdminUser = async (req: Request, res: Response) => {
  try {
    // Check for both potential admin emails
    const existingAdmin1 = await User.findOne({
      where: { email: "admin@aa.gov.et" },
    });

    const existingAdmin2 = await User.findOne({
      where: { email: "admin@example.com" },
    });

    if (existingAdmin1) {
      return res.json({
        message: "Admin user already exists",
        email: "admin@aa.gov.et",
        password: "admin123",
        role: existingAdmin1.role,
      });
    }

    if (existingAdmin2) {
      return res.json({
        message: "Admin user already exists",
        email: "admin@example.com",
        password: "password",
        role: existingAdmin2.role,
      });
    }

    // Check if default department exists, create if not
    let defaultDepartment = await Department.findOne({
      where: { name: "Administration" },
    });

    if (!defaultDepartment) {
      defaultDepartment = await Department.create({
        name: "Administration",
      });
    }

    // Hash password
    const hashedPassword = await bcrypt.hash("admin123", 10);

    // Create admin user
    const adminUser = await User.create({
      name: "System Administrator",
      email: "admin@aa.gov.et",
      password: hashedPassword,
      department_id: defaultDepartment.id,
      role: "admin",
    });

    res.json({
      message: "Admin user created successfully",
      email: "admin@aa.gov.et",
      password: "admin123",
      userId: adminUser.id,
    });
  } catch (error) {
    console.error("Error creating admin user:", error);
    res.status(500).json({ error: "Failed to create admin user" });
  }
};

export const promoteUserToAdmin = async (req: Request, res: Response) => {
  try {
    const { email } = req.body;

    if (!email) {
      return res.status(400).json({ error: "Email is required" });
    }

    // Find user by email
    const user = await User.findOne({ where: { email } });

    if (!user) {
      return res.status(404).json({ error: "User not found" });
    }

    // Update user role to admin
    await user.update({ role: "admin" });

    res.json({
      message: "User promoted to admin successfully",
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
      },
    });
  } catch (error) {
    console.error("Error promoting user to admin:", error);
    res.status(500).json({ error: "Failed to promote user to admin" });
  }
};

export const debugUsers = async (req: Request, res: Response) => {
  try {
    // Get all users (excluding sensitive password field)
    const users = await User.findAll({
      attributes: [
        "id",
        "name",
        "email",
        "role",
        "department_id",
        "created_at",
      ],
      include: [
        {
          model: Department,
          as: "department",
          attributes: ["id", "name"],
        },
      ],
    });

    // Get all departments
    const departments = await Department.findAll({
      attributes: ["id", "name", "created_at"],
    });

    res.json({
      message: "Debug information",
      userCount: users.length,
      users: users.map((user: any) => ({
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        department_id: user.department_id,
        department_name: user.Department?.name || "No Department",
        created_at: user.created_at,
      })),
      departmentCount: departments.length,
      departments: departments.map((dept) => ({
        id: dept.id,
        name: dept.name,
        created_at: dept.created_at,
      })),
    });
  } catch (error) {
    console.error("Error in debug users:", error);
    res.status(500).json({ error: "Failed to debug users" });
  }
};

export const createTestUsers = async (req: Request, res: Response) => {
  try {
    // Create departments if they don't exist
    const departments = [
      "Administration",
      "Human Resources",
      "Finance",
      "IT Department",
      "Operations",
    ];

    const createdDepartments = [];
    for (const deptName of departments) {
      let dept = await Department.findOne({ where: { name: deptName } });
      if (!dept) {
        dept = await Department.create({ name: deptName });
      }
      createdDepartments.push(dept);
    }

    // Create test users
    const testUsers = [
      {
        name: "System Administrator",
        email: "admin@aa.gov.et",
        password: "admin123",
        role: "admin",
        department: "Administration",
      },
      {
        name: "John Manager",
        email: "john.manager@aa.gov.et",
        password: "manager123",
        role: "user",
        department: "Human Resources",
      },
      {
        name: "Jane User",
        email: "jane.user@aa.gov.et",
        password: "user123",
        role: "user",
        department: "Finance",
      },
    ];

    const createdUsers = [];
    for (const userData of testUsers) {
      // Check if user exists
      const existingUser = await User.findOne({
        where: { email: userData.email },
      });

      if (!existingUser) {
        const department = createdDepartments.find(
          (d) => d.name === userData.department,
        );
        const hashedPassword = await bcrypt.hash(userData.password, 10);

        const user = await User.create({
          name: userData.name,
          email: userData.email,
          password: hashedPassword,
          department_id: department?.id || createdDepartments[0].id,
          role: userData.role as "admin" | "user",
          force_password_change: userData.role !== "admin", // Force password change for non-admin users
        });

        createdUsers.push({
          id: user.id,
          name: user.name,
          email: user.email,
          role: user.role,
          password: userData.password, // Return plaintext for testing
        });
      } else {
        createdUsers.push({
          id: existingUser.id,
          name: existingUser.name,
          email: existingUser.email,
          role: existingUser.role,
          password: userData.password, // Return plaintext for testing
        });
      }
    }

    res.json({
      message: "Test users created/verified successfully",
      users: createdUsers,
      departments: createdDepartments.map((d) => ({
        id: d.id,
        name: d.name,
      })),
    });
  } catch (error) {
    console.error("Error creating test users:", error);
    res.status(500).json({ error: "Failed to create test users" });
  }
};

export const createTestData = async (req: Request, res: Response) => {
  try {
    // Check if we already have files
    const fileCount = await File.count();
    if (fileCount > 0) {
      return res.json({
        message: "Test data already exists",
        fileCount,
      });
    }

    // Get all users
    const users = await User.findAll();
    if (users.length === 0) {
      return res.status(400).json({
        error: "No users found. Create users first.",
      });
    }

    // Create some test files and activities
    const fileTypes = [
      { ext: "pdf", mime: "application/pdf" },
      {
        ext: "docx",
        mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      },
      {
        ext: "xlsx",
        mime: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      },
      { ext: "jpg", mime: "image/jpeg" },
      { ext: "png", mime: "image/png" },
    ];

    const createdFiles = [];
    for (let i = 0; i < 12; i++) {
      const fileType = fileTypes[i % fileTypes.length];
      const user = users[i % users.length];

      const file = await File.create({
        name: `Sample Document ${i + 1}.${fileType.ext}`,
        type: fileType.mime,
        size: Math.floor(Math.random() * 5000000) + 100000, // 100KB to 5MB
        path: `/uploads/sample-document-${i + 1}.${fileType.ext}`,
        user_id: user.id,
      });

      // Log upload activity with proper timestamp and user agent (demo mode)
      const { logActivity } = await import("../utils/activityLogger");
      await logActivity({
        req,
        fileId: file.id,
        userId: user.id,
        action: "uploaded",
        details: `Demo upload: ${file.name}`,
      });

      createdFiles.push(file);
    }

    // Create some additional activities (shares, downloads)
    for (let i = 0; i < 5; i++) {
      const file = createdFiles[i];
      const randomUser = users[Math.floor(Math.random() * users.length)];

      // Log demo activity with proper timestamp and user agent
      const { logActivity } = await import("../utils/activityLogger");
      const action = Math.random() > 0.5 ? "shared" : "downloaded";
      await logActivity({
        req,
        fileId: file.id,
        userId: randomUser.id,
        action: action,
        details: `Demo ${action}: ${file.name}`,
      });
    }

    res.json({
      message: "Test data created successfully",
      created: {
        files: createdFiles.length,
        activities: createdFiles.length + 5,
      },
    });
  } catch (error) {
    console.error("Create test data error:", error);
    res.status(500).json({ error: "Failed to create test data" });
  }
};
