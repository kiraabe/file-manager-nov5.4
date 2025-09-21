import { Request, Response } from "express";
import { User, Department } from "../db/connection";
import bcrypt from "bcryptjs";

export const recreateTestUsers = async (req: Request, res: Response) => {
  try {
    console.log("🔄 Fixing test user passwords...");

    // Ensure departments exist first
    let engineeringDept = await Department.findOne({
      where: { name: "Engineering" },
    });
    let marketingDept = await Department.findOne({
      where: { name: "Marketing" },
    });

    if (!engineeringDept) {
      engineeringDept = await Department.create({ name: "Engineering" });
    }
    if (!marketingDept) {
      marketingDept = await Department.create({ name: "Marketing" });
    }

    const results = [];

    // Fix admin user password
    let adminUser = await User.findOne({
      where: { email: "admin@example.com" },
    });
    if (adminUser) {
      // Directly set the hashed password to avoid double hashing
      const adminPassword = await bcrypt.hash("admin123", 10);
      await adminUser.update({ password: adminPassword }, { hooks: false });
      console.log("✅ Fixed admin user password");
      results.push({ email: "admin@example.com", status: "password_fixed" });
    } else {
      // Create admin user if doesn't exist
      adminUser = await User.create({
        name: "Admin User",
        email: "admin@example.com",
        password: "admin123", // Will be hashed by hooks
        role: "admin",
        status: "active",
        department_id: engineeringDept.id,
      });
      console.log("✅ Created admin user");
      results.push({ email: "admin@example.com", status: "created" });
    }

    // Fix alice user password
    let aliceUser = await User.findOne({
      where: { email: "alice@example.com" },
    });
    if (aliceUser) {
      // Directly set the hashed password to avoid double hashing
      const alicePassword = await bcrypt.hash("alice123", 10);
      await aliceUser.update({ password: alicePassword }, { hooks: false });
      console.log("✅ Fixed alice user password");
      results.push({ email: "alice@example.com", status: "password_fixed" });
    } else {
      // Create alice user if doesn't exist
      aliceUser = await User.create({
        name: "Alice Johnson",
        email: "alice@example.com",
        password: "alice123", // Will be hashed by hooks
        role: "user",
        status: "active",
        department_id: marketingDept.id,
      });
      console.log("✅ Created alice user");
      results.push({ email: "alice@example.com", status: "created" });
    }

    console.log("✅ Test user passwords fixed successfully");

    res.json({
      message: "Test user passwords fixed successfully",
      results: results,
    });
  } catch (error) {
    console.error("❌ Error fixing test users:", error);
    res
      .status(500)
      .json({ error: "Failed to fix test users", details: error.message });
  }
};

export const fixAllUsersPasswords = async (req: Request, res: Response) => {
  try {
    console.log("🔄 Fixing ALL user passwords...");

    // Get all users from database
    const allUsers = await User.findAll();
    console.log(`Found ${allUsers.length} users to fix`);

    const results = [];

    for (const user of allUsers) {
      try {
        let passwordToUse = "P@ss11223344"; // Default temp password from system

        // Check if it's a test user with known password
        if (user.email === "admin@example.com") {
          passwordToUse = "admin123";
        } else if (user.email === "alice@example.com") {
          passwordToUse = "alice123";
        }

        // Hash the password properly and update without triggering hooks
        const hashedPassword = await bcrypt.hash(passwordToUse, 10);
        await user.update({ password: hashedPassword }, { hooks: false });

        console.log(`✅ Fixed password for ${user.email}`);
        results.push({
          email: user.email,
          status: "password_fixed",
          password: passwordToUse,
        });
      } catch (error) {
        console.error(`❌ Failed to fix password for ${user.email}:`, error);
        results.push({
          email: user.email,
          status: "error",
          error: error.message,
        });
      }
    }

    console.log("✅ All user passwords fixed successfully");

    res.json({
      message: `Fixed passwords for ${allUsers.length} users`,
      results: results,
      summary: {
        total: allUsers.length,
        fixed: results.filter((r) => r.status === "password_fixed").length,
        errors: results.filter((r) => r.status === "error").length,
      },
    });
  } catch (error) {
    console.error("❌ Error fixing all users:", error);
    res
      .status(500)
      .json({ error: "Failed to fix all users", details: error.message });
  }
};
