const { User, Department, File } = require("../server/db/connection");
const bcrypt = require("bcryptjs");

async function seedDepartmentTestData() {
  try {
    console.log("🌱 Seeding test data for departments...");

    // Get existing departments
    const departments = await Department.findAll();
    if (departments.length === 0) {
      console.log("❌ No departments found. Run database initialization first.");
      return;
    }

    console.log(`📊 Found ${departments.length} departments`);

    // Create test users for each department
    const testUsers = [];
    for (let i = 0; i < departments.length; i++) {
      const dept = departments[i];
      const usersInDept = Math.floor(Math.random() * 5) + 2; // 2-6 users per department
      
      for (let j = 0; j < usersInDept; j++) {
        const userEmail = `user${i}-${j}@${dept.name.toLowerCase().replace(/\s+/g, '')}.com`;
        
        // Check if user already exists
        const existingUser = await User.findOne({ where: { email: userEmail } });
        if (existingUser) {
          console.log(`⏭️ User ${userEmail} already exists, skipping`);
          continue;
        }

        const hashedPassword = await bcrypt.hash("user123", 10);
        const user = await User.create({
          name: `${dept.name} User ${j + 1}`,
          email: userEmail,
          password_hash: hashedPassword,
          plain_password: "user123",
          role: "user",
          status: "active", 
          department_id: dept.id,
          storage_limit: 10 * 1024 * 1024 * 1024, // 10GB
          force_password_change: false
        });
        
        testUsers.push(user);
        console.log(`✅ Created user: ${user.name} (${userEmail}) in ${dept.name}`);
      }
    }

    console.log(`👥 Created ${testUsers.length} test users`);

    // Create test files for some users to simulate storage usage
    let totalFiles = 0;
    for (const user of testUsers) {
      const numFiles = Math.floor(Math.random() * 10) + 1; // 1-10 files per user
      
      for (let i = 0; i < numFiles; i++) {
        const fileSizes = [
          100 * 1024,        // 100KB
          500 * 1024,        // 500KB  
          1024 * 1024,       // 1MB
          5 * 1024 * 1024,   // 5MB
          10 * 1024 * 1024,  // 10MB
          50 * 1024 * 1024   // 50MB
        ];
        const randomSize = fileSizes[Math.floor(Math.random() * fileSizes.length)];
        
        const fileTypes = ['pdf', 'docx', 'xlsx', 'jpg', 'png', 'txt', 'zip'];
        const randomType = fileTypes[Math.floor(Math.random() * fileTypes.length)];
        
        await File.create({
          user_id: user.id,
          folder_id: null,
          name: `test-file-${i + 1}.${randomType}`,
          mime_type: `application/${randomType}`,
          size: randomSize,
          storage_type: 'database',
          storage_path: null,
          lo_oid: null,
          checksum: Math.random().toString(36).substring(7),
          is_public: false
        });
        
        totalFiles++;
      }
    }

    console.log(`📁 Created ${totalFiles} test files`);

    // Display summary
    console.log("\n📊 Department Data Summary:");
    console.log("=" * 50);
    
    for (const dept of departments) {
      const userCount = await User.count({ where: { department_id: dept.id } });
      const storageResult = await File.sum('size', {
        include: [{
          model: User,
          as: 'user',
          where: { department_id: dept.id },
          attributes: []
        }]
      });
      
      const storageUsed = storageResult || 0;
      const storageGB = (storageUsed / (1024 * 1024 * 1024)).toFixed(3);
      
      console.log(`${dept.name}:`);
      console.log(`  👥 Users: ${userCount}`);
      console.log(`  💾 Storage: ${storageGB} GB (${storageUsed} bytes)`);
      console.log("");
    }

    console.log("✅ Test data seeding complete! Department Management page will now show actual database data.");
    
  } catch (error) {
    console.error("❌ Error seeding department test data:", error);
    throw error;
  }
}

// Run if called directly
if (require.main === module) {
  seedDepartmentTestData().then(() => {
    console.log("🎉 Seeding completed successfully!");
    process.exit(0);
  }).catch(error => {
    console.error("💥 Seeding failed:", error);
    process.exit(1);
  });
}

module.exports = { seedDepartmentTestData };
