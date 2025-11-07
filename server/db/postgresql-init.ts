import { sequelize } from "../config/postgresql";
import { createPostgreSQLModels } from "../models/postgresql-optimized";
import bcrypt from "bcryptjs";
import fs from "fs";
import path from "path";

// Initialize models
const models = createPostgreSQLModels(sequelize);

export async function initializePostgreSQLDatabase() {
  try {
    console.log("🔄 Initializing PostgreSQL database...");

    // Test the connection
    await sequelize.authenticate();
    console.log("✅ PostgreSQL database connection established successfully.");

    // Create uploads directory if it doesn't exist
    const getUploadsDir = () => {
      if (process.env.NODE_ENV === "production") {
        return path.join(process.cwd(), "uploads");
      }
      return path.join(process.cwd(), "uploads");
    };

    const uploadsDir = getUploadsDir();
    try {
      if (!fs.existsSync(uploadsDir)) {
        fs.mkdirSync(uploadsDir, { recursive: true });
        console.log("📁 Created uploads directory");
      }
    } catch (error) {
      console.warn(
        `⚠️ Could not create uploads directory ${uploadsDir}:`,
        (error as Error).message,
      );
    }

    // Sync all models (create tables)
    await sequelize.sync({
      force: false,
      alter: process.env.NODE_ENV === "development",
    });
    console.log("✅ PostgreSQL database tables synchronized successfully.");

    // Create PostgreSQL extensions and functions
    await createPostgreSQLExtensionsAndFunctions();

    // Seed initial data
    await seedInitialData();

    // Initialize default settings
    await initializeDefaultSettings();

    console.log("✅ PostgreSQL database initialization complete!");
    return true;
  } catch (error) {
    console.error("❌ PostgreSQL database initialization failed:", error);
    throw error;
  }
}

async function createPostgreSQLExtensionsAndFunctions() {
  try {
    // Ensure required extensions are installed
    await sequelize.query('CREATE EXTENSION IF NOT EXISTS "uuid-ossp"');
    await sequelize.query('CREATE EXTENSION IF NOT EXISTS "pgcrypto"');
    console.log("✅ PostgreSQL extensions created");

    // Create custom functions for file management
    await sequelize.query(`
      CREATE OR REPLACE FUNCTION calculate_folder_size(folder_uuid UUID)
      RETURNS BIGINT AS $$
      DECLARE
          total_size BIGINT := 0;
      BEGIN
          WITH RECURSIVE folder_tree AS (
              SELECT id FROM folders WHERE id = folder_uuid
              UNION ALL
              SELECT f.id FROM folders f
              JOIN folder_tree ft ON f.parent_id = ft.id
          )
          SELECT COALESCE(SUM(size), 0) INTO total_size
          FROM files f
          JOIN folder_tree ft ON f.folder_id = ft.id;
          
          RETURN total_size;
      END;
      $$ LANGUAGE plpgsql;
    `);

    await sequelize.query(`
      CREATE OR REPLACE FUNCTION get_user_storage_usage(user_uuid UUID)
      RETURNS TABLE(
          total_files BIGINT,
          total_size BIGINT,
          database_files BIGINT,
          filesystem_files BIGINT,
          database_size BIGINT,
          filesystem_size BIGINT
      ) AS $$
      BEGIN
          RETURN QUERY
          SELECT 
              COUNT(*)::BIGINT as total_files,
              COALESCE(SUM(f.size), 0)::BIGINT as total_size,
              COUNT(*) FILTER (WHERE f.storage_type = 'database')::BIGINT as database_files,
              COUNT(*) FILTER (WHERE f.storage_type = 'filesystem')::BIGINT as filesystem_files,
              COALESCE(SUM(f.size) FILTER (WHERE f.storage_type = 'database'), 0)::BIGINT as database_size,
              COALESCE(SUM(f.size) FILTER (WHERE f.storage_type = 'filesystem'), 0)::BIGINT as filesystem_size
          FROM files f
          WHERE f.user_id = user_uuid;
      END;
      $$ LANGUAGE plpgsql;
    `);

    await sequelize.query(`
      CREATE OR REPLACE FUNCTION secure_delete_file(file_uuid UUID, deleter_uuid UUID)
      RETURNS BOOLEAN AS $$
      DECLARE
          file_record RECORD;
          success BOOLEAN := FALSE;
      BEGIN
          -- Get file record
          SELECT * INTO file_record FROM files WHERE id = file_uuid;
          
          IF NOT FOUND THEN
              RETURN FALSE;
          END IF;
          
          -- Check permissions (user owns file or is admin)
          IF file_record.user_id = deleter_uuid OR 
             EXISTS(SELECT 1 FROM users WHERE id = deleter_uuid AND role = 'admin') THEN
              
              -- Clean up large object if exists
              IF file_record.lo_oid IS NOT NULL THEN
                  PERFORM lo_unlink(file_record.lo_oid);
              END IF;
              
              -- Delete file record
              DELETE FROM files WHERE id = file_uuid;
              
              -- Log deletion activity
              INSERT INTO file_activities (file_id, user_id, action, details)
              VALUES (NULL, deleter_uuid, 'delete', 
                     json_build_object('deleted_file_id', file_uuid, 'file_name', file_record.name, 'file_size', file_record.size)::text);
              
              success := TRUE;
          END IF;
          
          RETURN success;
      END;
      $$ LANGUAGE plpgsql;
    `);

    console.log("✅ PostgreSQL custom functions created");
  } catch (error) {
    console.warn(
      "⚠️ Some PostgreSQL features could not be initialized:",
      (error as Error).message,
    );
  }
}

async function seedInitialData() {
  try {
    // Check if departments exist
    const deptCount = await models.Department.count();
    if (deptCount === 0) {
      // Create hierarchical department structure
      console.log("🏗️ Creating department structure...");

      const systemAdmin = await models.Department.create({
        name: "System Administrator",
        parent_id: null,
        path: "/system",
        storage_limit: null,
      });

      const mainOffice = await models.Department.create({
        name: "Main Office",
        parent_id: null,
        path: "/main",
        storage_limit: null,
      });

      const branchOffice = await models.Department.create({
        name: "Branch Office",
        parent_id: null,
        path: "/branch",
        storage_limit: null,
      });

      const engineering = await models.Department.create({
        name: "Engineering",
        parent_id: mainOffice.id,
        path: "/main/engineering",
        storage_limit: 107374182400, // 100GB
      });

      const marketing = await models.Department.create({
        name: "Marketing",
        parent_id: mainOffice.id,
        path: "/main/marketing",
        storage_limit: 53687091200, // 50GB
      });

      console.log("✅ Created department structure");

      // Create test users
      await createTestUsers(systemAdmin.id, engineering.id, marketing.id);
    } else {
      console.log("📊 Departments already exist");
      await ensureTestUsers();
    }
  } catch (error) {
    console.error("Error seeding initial data:", error);
  }
}

async function createTestUsers(
  systemAdminDeptId: number,
  engineeringDeptId: number,
  marketingDeptId: number,
) {
  try {
    // Create admin user
    const adminUser = await models.User.create({
      name: "System Administrator",
      email: "admin@example.com",
      password_hash: "admin123", // Will be hashed by the model hook
      role: "admin",
      status: "active",
      storage_limit: 10737418240, // 10GB
      department_id: systemAdminDeptId,
      force_password_change: false, // Admin users are exempt from forced password change
    });

    // Create regular users
    const engineerUser = await models.User.create({
      name: "John Engineer",
      email: "john@example.com",
      password_hash: "password123",
      role: "user",
      status: "active",
      storage_limit: 10737418240, // 10GB
      department_id: engineeringDeptId,
      force_password_change: true, // Force password change for default password
    });

    const marketerUser = await models.User.create({
      name: "Jane Marketer",
      email: "jane@example.com",
      password_hash: "password123",
      role: "user",
      status: "active",
      storage_limit: 10737418240, // 10GB
      department_id: marketingDeptId,
      force_password_change: true, // Force password change for default password
    });

    console.log("✅ Created test users");
    console.log("👤 Admin: admin@example.com / admin123");
    console.log("👤 User: john@example.com / password123");
    console.log("👤 User: jane@example.com / password123");
  } catch (error) {
    console.error("Error creating test users:", error);
  }
}

async function ensureTestUsers() {
  try {
    // Get all departments
    const systemAdminDept = await models.Department.findOne({
      where: { name: "System Administrator" },
    });
    const engineeringDept = await models.Department.findOne({
      where: { name: "Engineering" },
    });
    const marketingDept = await models.Department.findOne({
      where: { name: "Marketing" },
    });

    // Check if admin user exists
    const adminUser = await models.User.findOne({
      where: { email: "admin@example.com" },
    });

    if (!adminUser) {
      if (systemAdminDept) {
        await models.User.create({
          name: "System Administrator",
          email: "admin@example.com",
          password_hash: "admin123",
          role: "admin",
          status: "active",
          storage_limit: 10737418240,
          department_id: systemAdminDept.id,
          force_password_change: false,
        });
        console.log("✅ Created admin test user");
      }
    } else if (systemAdminDept && !adminUser.department_id) {
      // Update existing admin user to assign department if not already assigned
      await adminUser.update({ department_id: systemAdminDept.id });
      console.log("✅ Updated admin user with System Administrator department");
    }

    // Check and update or create engineer user
    const engineerUser = await models.User.findOne({
      where: { email: "john@example.com" },
    });

    if (!engineerUser) {
      if (engineeringDept) {
        await models.User.create({
          name: "John Engineer",
          email: "john@example.com",
          password_hash: "password123",
          role: "user",
          status: "active",
          storage_limit: 10737418240,
          department_id: engineeringDept.id,
          force_password_change: true,
        });
        console.log("✅ Created engineer test user");
      }
    } else if (engineeringDept && !engineerUser.department_id) {
      await engineerUser.update({ department_id: engineeringDept.id });
      console.log("✅ Updated engineer user with Engineering department");
    }

    // Check and update or create marketer user
    const marketerUser = await models.User.findOne({
      where: { email: "jane@example.com" },
    });

    if (!marketerUser) {
      if (marketingDept) {
        await models.User.create({
          name: "Jane Marketer",
          email: "jane@example.com",
          password_hash: "password123",
          role: "user",
          status: "active",
          storage_limit: 10737418240,
          department_id: marketingDept.id,
          force_password_change: true,
        });
        console.log("✅ Created marketer test user");
      }
    } else if (marketingDept && !marketerUser.department_id) {
      await marketerUser.update({ department_id: marketingDept.id });
      console.log("✅ Updated marketer user with Marketing department");
    }

    console.log("✅ Test users verified and departments assigned");
  } catch (error) {
    console.error("Error ensuring test users:", error);
  }
}

async function initializeDefaultSettings() {
  try {
    const defaultSettings = [
      {
        key: "storage_database_threshold",
        value: "104857600",
        category: "storage",
        description:
          "Files smaller than this size (bytes) are stored in database",
      },
      {
        key: "max_file_size",
        value: "1073741824",
        category: "storage",
        description: "Maximum file size allowed (bytes)",
      },
      {
        key: "default_user_storage_limit",
        value: "10737418240",
        category: "storage",
        description: "Default storage limit per user (bytes)",
      },
      {
        key: "enable_file_compression",
        value: "true",
        category: "storage",
        description: "Enable automatic file compression",
      },
      {
        key: "enable_thumbnails",
        value: "true",
        category: "features",
        description: "Generate thumbnails for supported file types",
      },
      {
        key: "thumbnail_max_size",
        value: "200",
        category: "features",
        description: "Maximum thumbnail size in pixels",
      },
      {
        key: "session_timeout",
        value: "3600",
        category: "security",
        description: "Session timeout in seconds",
      },
      {
        key: "max_failed_logins",
        value: "5",
        category: "security",
        description: "Maximum failed login attempts before lockout",
      },
      {
        key: "lockout_duration",
        value: "900",
        category: "security",
        description: "Account lockout duration in seconds",
      },
      {
        key: "enable_activity_logging",
        value: "true",
        category: "security",
        description: "Enable detailed activity logging",
      },
      {
        key: "cleanup_old_activities",
        value: "true",
        category: "maintenance",
        description: "Automatically clean up old activity logs",
      },
      {
        key: "activity_retention_days",
        value: "365",
        category: "maintenance",
        description: "Days to keep activity logs",
      },
    ];

    for (const setting of defaultSettings) {
      await models.SystemSettings.setSetting(
        setting.key,
        setting.value,
        setting.category,
        setting.description,
      );
    }

    console.log("✅ Default system settings initialized");
  } catch (error) {
    console.error("Error initializing default settings:", error);
  }
}

// Helper function to reset database (useful for development)
export async function resetPostgreSQLDatabase() {
  try {
    console.log("🔄 Resetting PostgreSQL database...");
    await sequelize.sync({ force: true });
    await seedInitialData();
    await initializeDefaultSettings();
    console.log("✅ PostgreSQL database reset complete!");
  } catch (error) {
    console.error("❌ PostgreSQL database reset failed:", error);
    throw error;
  }
}

export { models, sequelize };
