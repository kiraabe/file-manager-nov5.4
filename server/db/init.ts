import {
  sequelize,
  User,
  Department,
  Folder,
  File,
  SharedFile,
  FileActivity,
  Notification,
  UserActivity,
} from "./connection";
import bcrypt from "bcryptjs";
import fs from "fs";
import path from "path";
import { initializeRedis } from "../utils/redisInit";

export async function initializeDatabase() {
  try {
    console.log("🔄 Initializing database...");

    // Test the connection
    await sequelize.authenticate();
    console.log("✅ Database connection established successfully.");

    // Create uploads directory if it doesn't exist
    const getUploadsDir = () => {
      if (process.env.NODE_ENV === "production") {
        // Production path for Render - use relative path from project root
        return path.join(process.cwd(), "uploads");
      }
      // Development path
      return path.join(process.cwd(), "uploads");
    };

    const uploadsDir = getUploadsDir();
    try {
      if (!fs.existsSync(uploadsDir)) {
        fs.mkdirSync(uploadsDir, { recursive: true });
        console.log("📁 Created uploads directory");
      }
    } catch (error) {
      console.warn(`⚠️ Could not create uploads directory ${uploadsDir}:`, error.message);
      // Continue without failing - uploads directory might be created by external process
    }

    // Sync all models (create tables)
    await sequelize.sync({ force: false }); // Normal sync mode
    console.log("�����️ Database tables synchronized successfully.");

    // Manually create system_settings table if it doesn't exist (PostgreSQL)
    try {
      await sequelize.query(`
        CREATE TABLE IF NOT EXISTS system_settings (
          id SERIAL PRIMARY KEY,
          key VARCHAR(255) NOT NULL UNIQUE,
          value TEXT NOT NULL,
          category VARCHAR(255) NOT NULL DEFAULT 'general',
          description TEXT,
          created_at TIMESTAMPTZ DEFAULT NOW(),
          updated_at TIMESTAMPTZ DEFAULT NOW()
        );
      `);
      console.log("✅ SystemSettings table ensured");
    } catch (error: any) {
      console.log(
        "📝 SystemSettings table already exists or error:",
        error.message,
      );
    }

    // Manually create security_audits table if it doesn't exist (PostgreSQL)
    try {
      await sequelize.query(`
        CREATE TABLE IF NOT EXISTS security_audits (
          id VARCHAR(255) PRIMARY KEY,
          user_id VARCHAR(255),
          email VARCHAR(255) NOT NULL,
          event_type VARCHAR(50) NOT NULL,
          ip_address VARCHAR(255),
          user_agent TEXT,
          details TEXT,
          severity VARCHAR(20) NOT NULL DEFAULT 'medium',
          created_at TIMESTAMPTZ DEFAULT NOW()
        );
      `);
      console.log("✅ SecurityAudit table ensured");
    } catch (error: any) {
      console.log(
        "📝 SecurityAudit table already exists or error:",
        error.message,
      );
    }

    // Add plain_password column if it doesn't exist (PostgreSQL)
    try {
      await sequelize.query(`
        ALTER TABLE users ADD COLUMN IF NOT EXISTS plain_password TEXT;
      `);
      console.log("✅ Added plain_password column to users table");
    } catch (error: any) {
      if (error.message.includes("already exists") || error.message.includes("duplicate column")) {
        console.log("📝 plain_password column already exists");
      } else {
        console.warn("⚠️ Could not add plain_password column:", error.message);
      }
    }

    // Add force_password_change column if it doesn't exist (PostgreSQL)
    try {
      await sequelize.query(`
        ALTER TABLE users ADD COLUMN IF NOT EXISTS force_password_change BOOLEAN DEFAULT FALSE;
      `);
      console.log("✅ Added force_password_change column to users table");
    } catch (error: any) {
      if (error.message.includes("already exists") || error.message.includes("duplicate column")) {
        console.log("📝 force_password_change column already exists");
      } else {
        console.warn(
          "⚠️ Could not add force_password_change column:",
          error.message,
        );
      }
    }

    // Add security fields to users table (PostgreSQL)
    const securityFields = [
      "failed_login_attempts INTEGER DEFAULT 0",
      "last_failed_login TIMESTAMPTZ",
      "locked_at TIMESTAMPTZ",
      "locked_until TIMESTAMPTZ",
      "unlock_token TEXT",
    ];

    for (const field of securityFields) {
      try {
        await sequelize.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS ${field};`);
        console.log(`✅ Added ${field.split(" ")[0]} column to users table`);
      } catch (error: any) {
        if (error.message.includes("already exists") || error.message.includes("duplicate column")) {
          console.log(`📝 ${field.split(" ")[0]} column already exists`);
        } else {
          console.warn(
            `⚠️ Could not add ${field.split(" ")[0]} column:`,
            error.message,
          );
        }
      }
    }

    // Add details column to file_activities table if it doesn't exist (PostgreSQL)
    try {
      await sequelize.query(`
        ALTER TABLE file_activities ADD COLUMN IF NOT EXISTS details TEXT;
      `);
      console.log("✅ Added details column to file_activities table");
    } catch (error: any) {
      if (error.message.includes("already exists") || error.message.includes("duplicate column")) {
        console.log("📝 details column already exists in file_activities");
      } else {
        console.warn("⚠️ Could not add details column:", error.message);
      }
    }

    // Add created_at and updated_at columns if they don't exist (PostgreSQL)
    try {
      await sequelize.query(`
        ALTER TABLE users ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ DEFAULT NOW();
      `);
      console.log("✅ Added created_at column to users table");
    } catch (error: any) {
      if (error.message.includes("already exists") || error.message.includes("duplicate column")) {
        console.log("📝 created_at column already exists");
      } else {
        console.warn("⚠️ Could not add created_at column:", error.message);
      }
    }

    try {
      await sequelize.query(`
        ALTER TABLE users ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW();
      `);
      console.log("✅ Added updated_at column to users table");
    } catch (error: any) {
      if (error.message.includes("already exists") || error.message.includes("duplicate column")) {
        console.log("📝 updated_at column already exists");
      } else {
        console.warn("⚠️ Could not add updated_at column:", error.message);
      }
    }

    // Add message column to shared_files table if it doesn't exist (PostgreSQL)
    try {
      await sequelize.query(`
        ALTER TABLE shared_files ADD COLUMN IF NOT EXISTS message TEXT;
      `);
      console.log("✅ Added message column to shared_files table");
    } catch (error: any) {
      if (error.message.includes("already exists") || error.message.includes("duplicate column")) {
        console.log("📝 message column already exists in shared_files");
      } else {
        console.warn("⚠️ Could not add message column:", error.message);
      }
    }

    // Update existing users without created_at timestamps (PostgreSQL)
    try {
      await sequelize.query(`
        UPDATE users
        SET created_at = NOW(),
            updated_at = NOW()
        WHERE created_at IS NULL;
      `);
      console.log("✅ Updated null created_at timestamps for existing users");
    } catch (error: any) {
      console.warn("⚠️ Could not update created_at timestamps:", error.message);
    }

    // Update users status enum to include 'locked'
    try {
      await sequelize.query(`
        UPDATE users SET status = 'active' WHERE status NOT IN ('active', 'disabled', 'locked');
      `);
      console.log("✅ Updated user status values");
    } catch (error: any) {
      console.warn("⚠️ Could not update user status values:", error.message);
    }

    // Update FileActivity table to support new activity types and fields
    try {
      // Add ip_address column if it doesn't exist (PostgreSQL)
      await sequelize.query(`
        ALTER TABLE file_activities ADD COLUMN IF NOT EXISTS ip_address VARCHAR(255);
      `);
      console.log("✅ Added ip_address column to file_activities table");
    } catch (error: any) {
      if (error.message.includes("already exists") || error.message.includes("duplicate column")) {
        console.log("📝 ip_address column already exists in file_activities");
      } else {
        console.warn("⚠️ Could not add ip_address column:", error.message);
      }
    }

    try {
      // Add user_agent column if it doesn't exist (PostgreSQL)
      await sequelize.query(`
        ALTER TABLE file_activities ADD COLUMN IF NOT EXISTS user_agent TEXT;
      `);
      console.log("✅ Added user_agent column to file_activities table");
    } catch (error: any) {
      if (error.message.includes("already exists") || error.message.includes("duplicate column")) {
        console.log("📝 user_agent column already exists in file_activities");
      } else {
        console.warn("⚠️ Could not add user_agent column:", error.message);
      }
    }

    try {
      // Make file_id nullable to support non-file activities (PostgreSQL)
      await sequelize.query(`
        ALTER TABLE file_activities ALTER COLUMN file_id DROP NOT NULL;
      `);
      console.log("✅ Made file_id nullable in file_activities table");
    } catch (error: any) {
      console.warn("⚠️ Could not modify file_id column (might already be nullable):", error.message);
    }

    // Check if we need to seed departments
    const deptCount = await Department.count();
    if (deptCount === 0) {
      await seedDepartmentsOnly();
      console.log("📊 Database ready for new user registration.");
    } else {
      console.log("📊 Database ready - departments exist.");
    }

    // Ensure test users exist for easy login
    await ensureTestUsers();

    // Create comprehensive timestamp triggers for all event tables
    await createTimestampTriggers();

    console.log("✅ Database initialization complete!");

    // Initialize Redis for enhanced security
    console.log("🔄 Initializing Redis security service...");
    const redisInitialized = await initializeRedis();
    if (redisInitialized) {
      console.log("✅ Redis security service ready - daily failure counters active");
    } else {
      console.log("⚠️ Redis not available - using database fallback for security metrics");
    }

    return true;
  } catch (error) {
    console.error("❌ Database initialization failed:", error);
    throw error;
  }
}

// Create only departments - no users, let them register themselves
async function seedDepartmentsOnly() {
  try {
    console.log("🏗️ Creating new hierarchical department structure...");

    // System Administrator (Level 0)
    const systemAdmin = await Department.create({
      name: 'System Administrator',
      parent_id: null,
      level: 0,
      department_type: 'admin',
      storage_limit: null
    });

    // Main Office (Level 1)
    const mainOffice = await Department.create({
      name: 'Main Office',
      parent_id: null,
      level: 1,
      department_type: 'main_office',
      storage_limit: null
    });

    // Branch Office (Level 1)
    const branchOffice = await Department.create({
      name: 'Branch Office',
      parent_id: null,
      level: 1,
      department_type: 'branch_office',
      storage_limit: null
    });

    // Main Office Sub-departments
    const landholdiingDev = await Department.create({
      name: 'Landholding Development Management Officer',
      parent_id: mainOffice.id,
      level: 2,
      department_type: 'main_office',
      storage_limit: null
    });

    const landholdiingAdjustment = await Department.create({
      name: 'Landholding Adjustment Team (ይዞታ ማስተካከል ቡድን)',
      parent_id: landholdiingDev.id,
      level: 3,
      department_type: 'main_office',
      storage_limit: null
    });

    // Create multiple professional teams under adjustment team
    const professionalTeams = [
      'Landholding Professional Team 1',
      'Landholding Professional Team 2',
      'Landholding Professional Team 3'
    ];

    for (const teamName of professionalTeams) {
      await Department.create({
        name: teamName,
        parent_id: landholdiingAdjustment.id,
        level: 4,
        department_type: 'main_office',
        storage_limit: null
      });
    }

    // Branch Office Sub-departments
    const branchManagement = await Department.create({
      name: 'Branch Office Management',
      parent_id: branchOffice.id,
      level: 2,
      department_type: 'branch_office',
      storage_limit: null
    });

    const verificationOfficer = await Department.create({
      name: 'Landholding Verification Officer',
      parent_id: branchManagement.id,
      level: 3,
      department_type: 'branch_office',
      storage_limit: null
    });

    // Create multiple branch professional teams
    const branchProfessionalTeams = [
      'Branch Landholding Professional Team 1',
      'Branch Landholding Professional Team 2',
      'Branch Landholding Professional Team 3'
    ];

    for (const teamName of branchProfessionalTeams) {
      await Department.create({
        name: teamName,
        parent_id: verificationOfficer.id,
        level: 4,
        department_type: 'branch_office',
        storage_limit: null
      });
    }

    console.log("✅ Created hierarchical department structure - users can now register");
  } catch (error) {
    console.error("❌ Department creation failed:", error);
    throw error;
  }
}

// Ensure test users exist for easy login
export async function ensureTestUsers() {
  try {
    // Check if admin user exists
    const adminExists = await User.findOne({
      where: { email: "admin@example.com" },
    });
    if (!adminExists) {
      const systemAdminDept = await Department.findOne({
        where: { name: "System Administrator" },
      });

      await User.create({
        name: "Admin User",
        email: "admin@example.com",
        password: "admin123", // Plain password - Sequelize hooks will hash it
        plain_password: "admin123", // Store plain password for admin access
        role: "admin",
        status: "active",
        department_id: systemAdminDept?.id || 1,
        force_password_change: false, // Admin users don't need to change password
      });
      console.log("✅ Created admin test user");
    } else {
      // Ensure existing admin user has active status and plain_password
      const updates: any = {};
      if (adminExists.status !== "active") {
        updates.status = "active";
      }
      if (!adminExists.plain_password) {
        updates.plain_password = "admin123";
      }
      if (Object.keys(updates).length > 0) {
        await adminExists.update(updates);
        console.log("✅ Updated admin user status and plain_password");
      }
    }

    // Double-check: ensure ALL admin users have active status
    const allAdminUsers = await User.findAll({
      where: { role: "admin" },
    });

    for (const admin of allAdminUsers) {
      const updates: any = {};
      if (admin.status !== "active") {
        updates.status = "active";
      }
      if (!admin.plain_password && admin.email === "admin@example.com") {
        updates.plain_password = "admin123";
      }
      if (Object.keys(updates).length > 0) {
        await admin.update(updates);
        console.log(`✅ Fixed admin user ${admin.email} status and credentials`);
      }
    }

    // Check if alice user exists
    const aliceExists = await User.findOne({
      where: { email: "alice@example.com" },
    });
    if (!aliceExists) {
      const mainOfficeDept = await Department.findOne({
        where: { name: "Main Office" },
      });

      await User.create({
        name: "Alice Johnson",
        email: "alice@example.com",
        password: "alice123", // Plain password - Sequelize hooks will hash it
        plain_password: "alice123", // Store plain password for admin access
        role: "user",
        status: "active",
        department_id: mainOfficeDept?.id || 2,
        force_password_change: true, // Force regular users to change password
      });
      console.log("✅ Created alice test user");
    } else {
      // Ensure existing alice user has active status and plain_password
      const updates: any = {};
      if (aliceExists.status !== "active") {
        updates.status = "active";
      }
      if (!aliceExists.plain_password) {
        updates.plain_password = "alice123";
      }
      if (Object.keys(updates).length > 0) {
        await aliceExists.update(updates);
        console.log("✅ Updated alice user status and plain_password");
      }
    }

    console.log("✅ Test users verified");

    // Create sample security audit logs for testing
    try {
      const existingLogs = await sequelize.query(
        "SELECT COUNT(*) as count FROM security_audits",
        { type: sequelize.QueryTypes.SELECT },
      );

      const logCount = (existingLogs[0] as any).count;

      if (logCount < 10) {
        // Add sample security audit logs with proper dates
        const sampleLogs = [
          {
            email: "admin@example.com",
            event_type: "successful_login",
            ip_address: "192.168.1.100",
            user_agent:
              "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
            details: "Admin login successful",
            severity: "low",
            created_at: new Date(Date.now() - 1000 * 60 * 30), // 30 minutes ago
          },
          {
            email: "alice@example.com",
            event_type: "failed_login",
            ip_address: "192.168.1.101",
            user_agent:
              "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36",
            details: "Invalid password",
            severity: "medium",
            created_at: new Date(Date.now() - 1000 * 60 * 60 * 2), // 2 hours ago
          },
          {
            email: "unknown@hackemail.com",
            event_type: "failed_login",
            ip_address: "10.0.0.1",
            user_agent: "curl/7.68.0",
            details: "Repeated failed login attempts from suspicious IP",
            severity: "high",
            created_at: new Date(Date.now() - 1000 * 60 * 60 * 6), // 6 hours ago
          },
          {
            email: "alice@example.com",
            event_type: "successful_login",
            ip_address: "192.168.1.101",
            user_agent:
              "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36",
            details: "User login successful after password reset",
            severity: "low",
            created_at: new Date(Date.now() - 1000 * 60 * 60 * 24), // 1 day ago
          },
          {
            email: "admin@example.com",
            event_type: "suspicious_activity",
            ip_address: "203.0.113.1",
            user_agent: "Python-requests/2.25.1",
            details: "Admin account accessed from unusual location",
            severity: "critical",
            created_at: new Date(Date.now() - 1000 * 60 * 60 * 24 * 2), // 2 days ago
          },
        ];

        for (const log of sampleLogs) {
          await sequelize.query(
            `
            INSERT INTO security_audits (id, email, event_type, ip_address, user_agent, details, severity, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
          `,
            {
              replacements: [
                `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
                log.email,
                log.event_type,
                log.ip_address,
                log.user_agent,
                log.details,
                log.severity,
                log.created_at,
              ],
            },
          );
        }

        console.log("✅ Created sample security audit logs");
      } else {
        console.log("📝 Security audit logs already exist");
      }
    } catch (error) {
      console.error("Error creating sample security audit logs:", error);
    }
  } catch (error) {
    console.error("Error ensuring test users:", error);
    // Don't throw - this is not critical for system operation
  }
}

async function seedDatabase() {
  try {
    // Create departments and users in a simpler way
    const engineeringDept = await Department.create({ name: "Engineering" });
    const marketingDept = await Department.create({ name: "Marketing" });
    const salesDept = await Department.create({ name: "Sales" });

    console.log("✅ Created departments");
    console.log("Engineering ID:", engineeringDept.id);
    console.log("Marketing ID:", marketingDept.id);
    console.log("Sales ID:", salesDept.id);

    // Create users with plain passwords - Sequelize hooks will hash them
    const johnUser = await User.create({
      name: "John Doe",
      email: "john@example.com",
      password: "password123", // Plain password
      role: "admin",
      department_id: engineeringDept.id,
      force_password_change: false, // Admin users don't need to change password
    });

    const janeUser = await User.create({
      name: "Jane Smith",
      email: "jane@example.com",
      password: "password123", // Plain password
      role: "user",
      department_id: marketingDept.id,
      force_password_change: true, // Force regular users to change password
    });

    const mikeUser = await User.create({
      name: "Mike Johnson",
      email: "mike@example.com",
      password: "password123", // Plain password
      role: "user",
      department_id: engineeringDept.id,
      force_password_change: true, // Force regular users to change password
    });

    const sarahUser = await User.create({
      name: "Sarah Wilson",
      email: "sarah@example.com",
      password: "password123", // Plain password
      role: "user",
      department_id: salesDept.id,
      force_password_change: true, // Force regular users to change password
    });

    // Create test credentials for easy login
    const adminUser = await User.create({
      name: "Admin User",
      email: "admin@example.com",
      password: "admin123", // Plain password
      role: "admin",
      department_id: engineeringDept.id,
      force_password_change: false, // Admin users don't need to change password
    });

    const aliceUser = await User.create({
      name: "Alice Johnson",
      email: "alice@example.com",
      password: "alice123", // Plain password
      role: "user",
      department_id: marketingDept.id,
      force_password_change: true, // Force regular users to change password
    });

    const users = [
      johnUser,
      janeUser,
      mikeUser,
      sarahUser,
      adminUser,
      aliceUser,
    ];

    console.log("✅ Created users");

    // Skip folder, file and activity creation for now to focus on login
    console.log("📁 Skipping folder, file and activity creation for now");

    // Sample notifications temporarily disabled for timestamp testing
    console.log("📝 Sample notifications disabled for timestamp debugging");
    console.log("🎉 Database seeding completed successfully!");
  } catch (error) {
    console.error("❌ Database seeding failed:", error);
    throw error;
  }
}

/**
 * Create comprehensive PostgreSQL timestamp functions and triggers
 * Ensures proper timestamp handling for PostgreSQL
 */
async function createTimestampTriggers() {
  console.log("🕒 Creating PostgreSQL timestamp functions and triggers...");

  try {
    // Create a general timestamp update function for PostgreSQL
    await sequelize.query(`
      CREATE OR REPLACE FUNCTION update_updated_at_column()
      RETURNS TRIGGER AS $$
      BEGIN
        NEW.updated_at = NOW();
        RETURN NEW;
      END;
      $$ language 'plpgsql';
    `);
    console.log("✅ Created PostgreSQL timestamp update function");

    // List of tables that need updated_at triggers
    const tablesWithUpdatedAt = [
      'users',
      'departments',
      'files',
      'folders',
      'shared_files',
      'system_settings'
    ];

    // Create triggers for each table
    for (const tableName of tablesWithUpdatedAt) {
      try {
        await sequelize.query(`
          DROP TRIGGER IF EXISTS update_${tableName}_updated_at ON ${tableName};
          CREATE TRIGGER update_${tableName}_updated_at
            BEFORE UPDATE ON ${tableName}
            FOR EACH ROW
            EXECUTE FUNCTION update_updated_at_column();
        `);
        console.log(`✅ Created updated_at trigger for ${tableName} table`);
      } catch (error: any) {
        console.warn(`⚠�� Could not create trigger for ${tableName}:`, error.message);
      }
    }

    // Create an events table for general purpose event logging (PostgreSQL)
    await sequelize.query(`
      CREATE TABLE IF NOT EXISTS events (
        id SERIAL PRIMARY KEY,
        event_name TEXT NOT NULL,
        event_data TEXT,
        user_id VARCHAR(255),
        ip_address VARCHAR(255),
        user_agent TEXT,
        severity VARCHAR(20) DEFAULT 'low',
        category VARCHAR(100) DEFAULT 'general',
        created_at TIMESTAMPTZ DEFAULT NOW(),
        updated_at TIMESTAMPTZ DEFAULT NOW()
      );
    `);
    console.log("✅ Created general events table with PostgreSQL timestamps");

    // Add trigger for events table
    try {
      await sequelize.query(`
        DROP TRIGGER IF EXISTS update_events_updated_at ON events;
        CREATE TRIGGER update_events_updated_at
          BEFORE UPDATE ON events
          FOR EACH ROW
          EXECUTE FUNCTION update_updated_at_column();
      `);
      console.log("✅ Created updated_at trigger for events table");
    } catch (error: any) {
      console.warn("⚠️ Could not create trigger for events table:", error.message);
    }

    // Create event statistics view for quick analytics (PostgreSQL)
    await sequelize.query(`
      CREATE OR REPLACE VIEW event_statistics AS
      SELECT
        DATE(created_at) as event_date,
        event_name,
        category,
        severity,
        COUNT(*) as event_count,
        MIN(created_at) as first_occurrence,
        MAX(created_at) as last_occurrence
      FROM events
      GROUP BY DATE(created_at), event_name, category, severity
      ORDER BY event_date DESC, event_count DESC;
    `);
    console.log("��� Created event_statistics view");

    console.log("🕒 All PostgreSQL timestamp functions and triggers created successfully!");

  } catch (error) {
    console.error("❌ Error creating PostgreSQL timestamp functions:", error);
    // Don't throw error to prevent initialization failure
  }
}

// Helper function to reset database (useful for development)
export async function resetDatabase() {
  try {
    console.log("🔄 Resetting database...");
    await sequelize.sync({ force: true });
    await seedDatabase();
    console.log("✅ Database reset complete!");
  } catch (error) {
    console.error("❌ Database reset failed:", error);
    throw error;
  }
}
