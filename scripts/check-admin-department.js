import { models, sequelize } from "../server/db/postgresql-init.js";

async function checkAndUpdateAdminDepartment() {
  try {
    // Find the admin user
    const adminUser = await models.User.findOne({
      where: { email: "admin@example.com" },
      include: [
        {
          model: models.Department,
          as: "Department",
          attributes: ["id", "name", "path"],
        },
      ],
    });

    if (!adminUser) {
      console.log("❌ Admin user not found");
      return;
    }

    console.log("📋 Current Admin User:");
    console.log(`  Name: ${adminUser.name}`);
    console.log(`  Email: ${adminUser.email}`);
    console.log(`  Department ID: ${adminUser.department_id}`);
    console.log(`  Department Name: ${adminUser.Department?.name || "NULL"}`);

    // If department_id is NULL, find the System Administrator department and assign it
    if (!adminUser.department_id) {
      const systemAdminDept = await models.Department.findOne({
        where: { name: "System Administrator" },
      });

      if (systemAdminDept) {
        console.log(
          `\n🔄 Assigning System Administrator department (ID: ${systemAdminDept.id})...`,
        );
        adminUser.department_id = systemAdminDept.id;
        await adminUser.save();
        console.log("✅ Admin user department updated successfully");

        // Fetch again to confirm
        const updatedUser = await models.User.findOne({
          where: { email: "admin@example.com" },
          include: [
            {
              model: models.Department,
              as: "Department",
              attributes: ["id", "name", "path"],
            },
          ],
        });

        console.log("\n📋 Updated Admin User:");
        console.log(`  Name: ${updatedUser.name}`);
        console.log(`  Email: ${updatedUser.email}`);
        console.log(`  Department ID: ${updatedUser.department_id}`);
        console.log(
          `  Department Name: ${updatedUser.Department?.name || "NULL"}`,
        );
      } else {
        console.log("❌ System Administrator department not found");
      }
    } else {
      console.log("✅ Admin user already has a department assigned");
    }
  } catch (error) {
    console.error("❌ Error:", error);
  } finally {
    await sequelize.close();
    process.exit(0);
  }
}

checkAndUpdateAdminDepartment();
