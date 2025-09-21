import { Request, Response } from "express";
import { sequelize } from "../db/connection";
import { QueryTypes } from "sequelize";

// Get storage analytics by departments
export const getStorageByDepartments = async (req: Request, res: Response) => {
  try {
    console.log("📊 Fetching storage analytics by departments...");

    // Get storage usage by departments
    const departmentStorage = await sequelize.query(`
      SELECT
        d.id,
        d.name,
        COUNT(DISTINCT u.id) as user_count,
        COUNT(DISTINCT f.id) as file_count,
        COALESCE(SUM(f.size), 0) as total_storage,
        COALESCE(AVG(f.size), 0) as avg_file_size,
        COALESCE(SUM(u.storage_limit), 0) as storage_limit,
        CASE
          WHEN COALESCE(SUM(u.storage_limit), 0) > 0 THEN
            ROUND((COALESCE(SUM(f.size), 0) * 100.0 / COALESCE(SUM(u.storage_limit), 0)), 2)
          ELSE 0
        END as usage_percentage
      FROM departments d
      LEFT JOIN users u ON d.id = u.department_id
      LEFT JOIN files f ON u.id = f.user_id
      GROUP BY d.id, d.name
      ORDER BY total_storage DESC
    `, { type: QueryTypes.SELECT });

    const formattedData = departmentStorage.map((dept: any) => ({
      id: dept.id,
      name: dept.name,
      department_type: 'main_office', // Default value since column doesn't exist
      user_count: parseInt(dept.user_count) || 0,
      file_count: parseInt(dept.file_count) || 0,
      total_storage: parseInt(dept.total_storage) || 0,
      avg_file_size: parseInt(dept.avg_file_size) || 0,
      storage_limit: dept.storage_limit === null || typeof dept.storage_limit === 'undefined'
        ? null
        : (parseInt(dept.storage_limit) || 0),
      usage_percentage: parseFloat(dept.usage_percentage) || 0,
      status: parseFloat(dept.usage_percentage) > 90 ? 'critical' :
              parseFloat(dept.usage_percentage) > 75 ? 'warning' : 'normal'
    }));

    console.log(`✅ Storage analytics calculated for ${formattedData.length} departments`);
    res.json(formattedData);

  } catch (error) {
    console.error("Error fetching storage analytics:", error);
    res.status(500).json({ 
      error: "Failed to fetch storage analytics",
      departments: []
    });
  }
};

// Get storage analytics by users
export const getStorageByUsers = async (req: Request, res: Response) => {
  try {
    console.log("👥 Fetching storage analytics by users...");

    const userStorage = await sequelize.query(`
      SELECT 
        u.id,
        u.name,
        u.email,
        d.name as department_name,
        u.storage_limit,
        COUNT(f.id) as file_count,
        COALESCE(SUM(f.size), 0) as total_storage,
        CASE 
          WHEN u.storage_limit > 0 THEN 
            ROUND((COALESCE(SUM(f.size), 0) * 100.0 / u.storage_limit), 2)
          ELSE 0 
        END as usage_percentage
      FROM users u
      LEFT JOIN departments d ON u.department_id = d.id
      LEFT JOIN files f ON u.id = f.user_id
      GROUP BY u.id, u.name, u.email, d.name, u.storage_limit
      ORDER BY total_storage DESC
      LIMIT 100
    `, { type: QueryTypes.SELECT });

    const formattedData = userStorage.map((user: any) => ({
      id: user.id,
      name: user.name,
      email: user.email,
      department: user.department_name || 'No Department',
      file_count: parseInt(user.file_count) || 0,
      total_storage: parseInt(user.total_storage) || 0,
      storage_limit: parseInt(user.storage_limit) || 10737418240,
      usage_percentage: parseFloat(user.usage_percentage) || 0,
      status: parseFloat(user.usage_percentage) > 90 ? 'critical' : 
              parseFloat(user.usage_percentage) > 75 ? 'warning' : 'normal'
    }));

    console.log(`✅ User storage analytics calculated for ${formattedData.length} users`);
    res.json(formattedData);

  } catch (error) {
    console.error("Error fetching user storage analytics:", error);
    res.status(500).json({ 
      error: "Failed to fetch user storage analytics",
      users: []
    });
  }
};

// Get storage settings
export const getStorageSettings = async (req: Request, res: Response) => {
  try {
    console.log("⚙️ Fetching storage settings...");

    // Get storage-related system settings
    const settings = await sequelize.query(`
      SELECT key, value, description
      FROM system_settings
      WHERE category = 'storage'
      ORDER BY key
    `, { type: QueryTypes.SELECT });

    const formattedSettings = {
      storage_database_threshold: 104857600, // 100MB
      max_file_size: 1073741824, // 1GB
      default_user_storage_limit: 10737418240, // 10GB
      enable_file_compression: true,
      cleanup_old_files: false,
      file_retention_days: 365
    };

    // Override with actual settings from database
    settings.forEach((setting: any) => {
      const value = setting.value;
      switch (setting.key) {
        case 'storage_database_threshold':
        case 'max_file_size':
        case 'default_user_storage_limit':
        case 'file_retention_days':
          formattedSettings[setting.key] = parseInt(value) || formattedSettings[setting.key];
          break;
        case 'enable_file_compression':
        case 'cleanup_old_files':
          formattedSettings[setting.key] = value === 'true';
          break;
      }
    });

    console.log("✅ Storage settings retrieved");
    res.json(formattedSettings);

  } catch (error) {
    console.error("Error fetching storage settings:", error);
    res.status(500).json({ 
      error: "Failed to fetch storage settings"
    });
  }
};

// Update storage settings
export const updateStorageSettings = async (req: Request, res: Response) => {
  try {
    console.log("⚙️ Updating storage settings...");
    const settings = req.body;

    // Update each setting in the database
    for (const [key, value] of Object.entries(settings)) {
      await sequelize.query(`
        INSERT INTO system_settings (key, value, category, description, created_at, updated_at)
        VALUES (?, ?, 'storage', ?, NOW(), NOW())
        ON CONFLICT (key) DO UPDATE SET 
          value = EXCLUDED.value,
          updated_at = NOW()
      `, {
        replacements: [key, String(value), `Storage setting: ${key}`],
        type: QueryTypes.UPSERT
      });
    }

    console.log("✅ Storage settings updated");
    res.json({ success: true, message: "Storage settings updated successfully" });

  } catch (error) {
    console.error("Error updating storage settings:", error);
    res.status(500).json({ 
      error: "Failed to update storage settings"
    });
  }
};

// Get analytics storage data  
export const getAnalyticsStorage = async (req: Request, res: Response) => {
  try {
    console.log("📈 Fetching analytics storage data...");

    // Get storage trends over time
    const storageHistory = await sequelize.query(`
      SELECT 
        DATE(created_at) as date,
        COUNT(*) as files_created,
        COALESCE(SUM(size), 0) as storage_used
      FROM files
      WHERE created_at >= NOW() - INTERVAL '30 days'
      GROUP BY DATE(created_at)
      ORDER BY date DESC
      LIMIT 30
    `, { type: QueryTypes.SELECT });

    // Get file type distribution
    const fileTypes = await sequelize.query(`
      SELECT 
        CASE 
          WHEN mime_type LIKE 'image/%' THEN 'Images'
          WHEN mime_type LIKE 'video/%' THEN 'Videos'
          WHEN mime_type LIKE 'audio/%' THEN 'Audio'
          WHEN mime_type LIKE 'application/pdf' THEN 'PDFs'
          WHEN mime_type LIKE 'text/%' THEN 'Documents'
          ELSE 'Other'
        END as file_type,
        COUNT(*) as count,
        COALESCE(SUM(size), 0) as total_size
      FROM files
      GROUP BY file_type
      ORDER BY total_size DESC
    `, { type: QueryTypes.SELECT });

    const analytics = {
      storage_history: storageHistory.map((item: any) => ({
        date: item.date,
        files_created: parseInt(item.files_created) || 0,
        storage_used: parseInt(item.storage_used) || 0
      })),
      file_types: fileTypes.map((item: any) => ({
        type: item.file_type,
        count: parseInt(item.count) || 0,
        size: parseInt(item.total_size) || 0
      })),
      summary: {
        total_files: fileTypes.reduce((sum: number, item: any) => sum + (parseInt(item.count) || 0), 0),
        total_storage: fileTypes.reduce((sum: number, item: any) => sum + (parseInt(item.total_size) || 0), 0)
      }
    };

    console.log("�� Analytics storage data retrieved");
    res.json(analytics);

  } catch (error) {
    console.error("Error fetching analytics storage data:", error);
    res.status(500).json({ 
      error: "Failed to fetch analytics storage data",
      storage_history: [],
      file_types: [],
      summary: { total_files: 0, total_storage: 0 }
    });
  }
};
