import { models } from "./server/db/postgresql-init.js";
import bcrypt from "bcryptjs";

async function checkUser() {
  try {
    const user = await models.User.findOne({
      where: { email: "admin@example.com" }
    });

    if (!user) {
      console.log("❌ User admin@example.com not found!");
      return;
    }

    console.log("✅ User found:");
    console.log("Email:", user.email);
    console.log("Role:", user.role);
    console.log("Status:", user.status);
    console.log("Password Hash:", user.password_hash);

    const isMatch = await bcrypt.compare("admin123", user.password_hash);
    console.log("Password 'admin123' matches hash:", isMatch);

  } catch (error) {
    console.error("❌ Error checking user:", error);
  } finally {
    process.exit();
  }
}

checkUser();
