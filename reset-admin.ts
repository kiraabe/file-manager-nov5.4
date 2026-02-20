import { models } from "./server/db/postgresql-init.js";
import bcrypt from "bcryptjs";

async function resetPassword() {
  try {
    const user = await models.User.findOne({
      where: { email: "admin@example.com" }
    });

    if (!user) {
      console.log("❌ User admin@example.com not found!");
      return;
    }

    const salt = await bcrypt.genSalt(12);
    const hash = await bcrypt.hash("admin123", salt);
    
    await user.update({
      password_hash: hash,
      failed_login_attempts: 0,
      locked_until: null
    });

    console.log("✅ Password reset for admin@example.com to 'admin123'");
    
    const isMatch = await bcrypt.compare("admin123", hash);
    console.log("Verification: Password 'admin123' matches new hash:", isMatch);

  } catch (error) {
    console.error("❌ Error resetting password:", error);
  } finally {
    process.exit();
  }
}

resetPassword();
