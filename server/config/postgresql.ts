import { Sequelize } from 'sequelize';
import dotenv from 'dotenv';

dotenv.config();

interface DatabaseConfig {
  host: string;
  port: number;
  username: string;
  password: string;
  database: string;
  dialect: 'postgres';
  logging: boolean | ((msg: string) => void);
  pool: {
    max: number;
    min: number;
    acquire: number;
    idle: number;
  };
  dialectOptions: {
    ssl: boolean | {
      require: boolean;
      rejectUnauthorized: boolean;
    };
  };
  retry?: {
    max: number;
    timeout: number;
    match: RegExp[];
  };
}

// Database configuration for different environments
const config: Record<string, DatabaseConfig> = {
  development: {
    host: process.env.DB_HOST || 'localhost',
    port: parseInt(process.env.DB_PORT || '5432'),
    username: process.env.DB_USER || 'fm_admin',
    password: process.env.DB_PASSWORD || 'securepassword123',
    database: process.env.DB_NAME || 'file_manager',
    dialect: 'postgres',
    logging: process.env.NODE_ENV === 'development' ? console.log : false,
    pool: {
      max: 15,
      min: 3,
      acquire: 60000,
      idle: 30000,
      evict: 15000
    },
    dialectOptions: {
      ssl: process.env.DB_SSL === 'true' ? {
        require: true,
        rejectUnauthorized: false
      } : false
    }
  },
  
  production: {
    host: process.env.DB_HOST || 'localhost',
    port: parseInt(process.env.DB_PORT || '5432'),
    username: process.env.DB_USER || 'fm_admin',
    password: process.env.DB_PASSWORD || 'securepassword123',
    database: process.env.DB_NAME || 'file_manager',
    dialect: 'postgres',
    logging: false,
    pool: {
      max: 20,
      min: 5,
      acquire: 60000,
      idle: 10000
    },
    dialectOptions: {
      ssl: process.env.DB_SSL === 'true' ? {
        require: true,
        rejectUnauthorized: false
      } : false
    }
  },
  
  test: {
    host: process.env.DB_HOST || 'localhost',
    port: parseInt(process.env.DB_PORT || '5432'),
    username: process.env.DB_USER || 'fm_admin',
    password: process.env.DB_PASSWORD || 'securepassword123',
    database: process.env.DB_NAME_TEST || 'file_manager_test',
    dialect: 'postgres',
    logging: false,
    pool: {
      max: 5,
      min: 1,
      acquire: 30000,
      idle: 10000
    },
    dialectOptions: {
      ssl: false
    }
  }
};

// Create Sequelize instance
const env = process.env.NODE_ENV || 'development';

let sequelize: Sequelize;

// Check if DATABASE_URL is provided (for cloud databases like Neon)
if (process.env.DATABASE_URL) {
  console.log('🔗 Using DATABASE_URL for PostgreSQL connection');
  const __dbUrl = process.env.DATABASE_URL || '';
  const __sslDisabled = __dbUrl.includes('sslmode=disable') || process.env.DB_SSL === 'false';
  sequelize = new Sequelize(process.env.DATABASE_URL, {
    dialect: 'postgres',
    logging: env === 'development' ? console.log : false,
    pool: {
      max: 5,
      min: 0,
      acquire: 60000,
      idle: 20000
    },
    dialectOptions: {
      ssl: __sslDisabled ? false : {
        require: true,
        rejectUnauthorized: false
      }
    },
    define: {
      timestamps: true,
      underscored: true,
      freezeTableName: true
    },
    retry: {
      max: 3,
      timeout: 90000,
      match: [
        /ConnectionError/,
        /ConnectionRefusedError/,
        /ConnectionTimedOutError/,
        /TimeoutError/,
        /SequelizeConnectionError/,
        /SequelizeConnectionRefusedError/,
        /SequelizeHostNotFoundError/,
        /SequelizeHostNotReachableError/,
        /SequelizeInvalidConnectionError/,
        /SequelizeConnectionTimedOutError/
      ]
    }
  });
} else {
  // Use traditional config for local development
  console.log('🔗 Using config-based PostgreSQL connection');
  const dbConfig = config[env];
  sequelize = new Sequelize(dbConfig.database, dbConfig.username, dbConfig.password, {
    host: dbConfig.host,
    port: dbConfig.port,
    dialect: dbConfig.dialect,
    logging: dbConfig.logging,
    pool: dbConfig.pool,
    dialectOptions: dbConfig.dialectOptions,

    // PostgreSQL-specific options
    define: {
      timestamps: true,
      underscored: true,
      freezeTableName: true
    },

    // Connection retry options
    retry: {
      max: 5,
      timeout: 30000,
      match: [
        /ConnectionError/,
        /ConnectionRefusedError/,
        /ConnectionTimedOutError/,
        /TimeoutError/,
        /SequelizeConnectionError/,
        /SequelizeConnectionRefusedError/,
        /SequelizeHostNotFoundError/,
        /SequelizeHostNotReachableError/,
        /SequelizeInvalidConnectionError/,
        /SequelizeConnectionTimedOutError/
      ]
    }
  });
}

// Test database connection
export const testConnection = async (): Promise<boolean> => {
  try {
    await sequelize.authenticate();
    console.log('✅ PostgreSQL connection established successfully.');
    
    // Test query to ensure large objects are supported
    try {
      const [results] = await sequelize.query('SELECT lo_create(0) AS test_oid');
      if (results && results[0] && (results[0] as any).test_oid) {
        await sequelize.query('SELECT lo_unlink(?)', {
          replacements: [(results[0] as any).test_oid]
        });
        console.log('✅ PostgreSQL Large Objects support confirmed.');
      }
    } catch (error) {
      console.warn('⚠️ Large Objects might not be available:', (error as Error).message);
    }
    
    return true;
  } catch (error) {
    console.error('❌ PostgreSQL connection failed:', (error as Error).message);
    
    // Provide helpful error messages
    const errorMessage = (error as Error).message;
    if (errorMessage.includes('ECONNREFUSED')) {
      console.error('💡 Hint: Make sure PostgreSQL is running and accepting connections.');
    } else if (errorMessage.includes('authentication failed')) {
      console.error('💡 Hint: Check your database credentials in environment variables.');
    } else if (errorMessage.includes('database') && errorMessage.includes('does not exist')) {
      console.error('💡 Hint: Create the database first or run the setup script.');
    }
    
    return false;
  }
};

// Initialize database with schema
export const initializeDatabase = async (): Promise<boolean> => {
  try {
    console.log('🔄 Initializing PostgreSQL database...');
    
    // Test connection first
    const connected = await testConnection();
    if (!connected) {
      throw new Error('Database connection failed');
    }
    
    // Sync models (this will create tables if they don't exist)
    await sequelize.sync({ alter: env === 'development' });
    console.log('✅ Database schema synchronized.');
    
    // Run any custom initialization
    await runCustomInitialization();
    
    console.log('🎉 Database initialization completed successfully!');
    return true;
    
  } catch (error) {
    console.error('❌ Database initialization failed:', error);
    throw error;
  }
};

// Custom initialization for PostgreSQL-specific features
const runCustomInitialization = async (): Promise<void> => {
  try {
    // Ensure required extensions are installed
    await sequelize.query('CREATE EXTENSION IF NOT EXISTS "uuid-ossp"');
    await sequelize.query('CREATE EXTENSION IF NOT EXISTS "pgcrypto"');
    
    // Create custom functions if they don't exist
    await createCustomFunctions();
    
    // Initialize default settings if not present
    await initializeDefaultSettings();
    
    console.log('✅ Custom PostgreSQL features initialized.');
  } catch (error) {
    console.warn('⚠️ Some custom features could not be initialized:', (error as Error).message);
  }
};

// Create custom PostgreSQL functions
const createCustomFunctions = async (): Promise<void> => {
  // Function to calculate directory size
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
  
  // Function to get user storage usage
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
  
  // Function for secure file deletion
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
};

// Initialize default system settings
const initializeDefaultSettings = async (): Promise<void> => {
  const defaultSettings = [
    { key: 'storage_database_threshold', value: '104857600', category: 'storage', description: 'Files smaller than this size (bytes) are stored in database' },
    { key: 'max_file_size', value: '1073741824', category: 'storage', description: 'Maximum file size allowed (bytes)' },
    { key: 'default_user_storage_limit', value: '10737418240', category: 'storage', description: 'Default storage limit per user (bytes)' },
    { key: 'enable_file_compression', value: 'true', category: 'storage', description: 'Enable automatic file compression' },
    { key: 'enable_thumbnails', value: 'true', category: 'features', description: 'Generate thumbnails for supported file types' },
    { key: 'thumbnail_max_size', value: '200', category: 'features', description: 'Maximum thumbnail size in pixels' },
    { key: 'session_timeout', value: '3600', category: 'security', description: 'Session timeout in seconds' },
    { key: 'max_failed_logins', value: '5', category: 'security', description: 'Maximum failed login attempts before lockout' },
    { key: 'lockout_duration', value: '900', category: 'security', description: 'Account lockout duration in seconds' },
    { key: 'enable_activity_logging', value: 'true', category: 'security', description: 'Enable detailed activity logging' },
    { key: 'cleanup_old_activities', value: 'true', category: 'maintenance', description: 'Automatically clean up old activity logs' },
    { key: 'activity_retention_days', value: '365', category: 'maintenance', description: 'Days to keep activity logs' }
  ];
  
  for (const setting of defaultSettings) {
    await sequelize.query(`
      INSERT INTO system_settings (key, value, category, description, data_type)
      VALUES (?, ?, ?, ?, ?)
      ON CONFLICT (key) DO NOTHING
    `, {
      replacements: [setting.key, setting.value, setting.category, setting.description, 'string']
    });
  }
};

// Graceful shutdown
export const closeConnection = async (): Promise<void> => {
  try {
    await sequelize.close();
    console.log('📴 PostgreSQL connection closed.');
  } catch (error) {
    console.error('❌ Error closing PostgreSQL connection:', error);
  }
};

// Handle process termination
process.on('SIGINT', closeConnection);
process.on('SIGTERM', closeConnection);

export { sequelize, config };
export default sequelize;
