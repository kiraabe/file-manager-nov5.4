import { Request, Response, NextFunction } from "express";
import { User, Department } from "../db/connection";
import bcrypt from "bcryptjs";

// Middleware to ensure admin user exists before admin operations
export const ensureAdminExists = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    // Check if admin user exists
    const adminUser = await User.findOne({
      where: { email: "admin@example.com" },
    });

    if (!adminUser) {
      console.log("🔧 Admin user missing, recreating...");

      // Ensure engineering department exists
      let engineeringDept = await Department.findOne({
        where: { name: "Engineering" },
      });
      if (!engineeringDept) {
        engineeringDept = await Department.create({ name: "Engineering" });
      }

      // Create admin user
      const adminPassword = await bcrypt.hash("admin123", 10);
      await User.create({
        name: "Admin User",
        email: "admin@example.com",
        password: adminPassword,
        role: "admin",
        department_id: engineeringDept.id,
      });

      console.log("✅ Admin user recreated successfully");
    }

    next();
  } catch (error) {
    console.error("❌ Error in admin health check:", error);
    // Continue anyway - don't block the request
    next();
  }
};
