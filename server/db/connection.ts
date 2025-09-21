import { Sequelize } from 'sequelize';
import { createPostgreSQLModels } from '../models/postgresql-optimized';

// PostgreSQL Database connection
let sequelize: Sequelize;

// Check if DATABASE_URL is provided (for cloud databases like Neon)
if (process.env.DATABASE_URL) {
  console.log('🔗 Auth routes using DATABASE_URL for PostgreSQL connection');
  sequelize = new Sequelize(process.env.DATABASE_URL, {
    dialect: 'postgres',
    logging: process.env.NODE_ENV === 'development' ? console.log : false,
    pool: {
      max: 20,
      min: 3,
      acquire: 60000,
      idle: 30000
    },
    dialectOptions: {
      ssl: {
        require: true,
        rejectUnauthorized: false
      }
    },
    define: {
      timestamps: true,
      underscored: true,
      freezeTableName: true
    }
  });
} else {
  // Use traditional config for local development
  console.log('🔗 Auth routes using config-based PostgreSQL connection');
  const isProduction = process.env.NODE_ENV === 'production';

  const getConnectionConfig = () => ({
    host: process.env.DB_HOST || 'localhost',
    port: parseInt(process.env.DB_PORT || '5432'),
    username: process.env.DB_USER || 'fm_admin',
    password: process.env.DB_PASSWORD || 'securepassword123',
    database: process.env.DB_NAME || 'file_manager',
    dialect: 'postgres' as const,
    logging: isProduction ? false : console.log,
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
    },
    define: {
      timestamps: true,
      underscored: true,
      freezeTableName: true
    }
  });

  sequelize = new Sequelize(getConnectionConfig());
}

// Initialize PostgreSQL models
const models = createPostgreSQLModels(sequelize);

// Test connection
export const testConnection = async (): Promise<boolean> => {
  try {
    await sequelize.authenticate();
    console.log('✅ PostgreSQL connection established successfully.');
    
    // Test PostgreSQL Large Objects support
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
    return false;
  }
};

export {
  sequelize,
  models
};

export const {
  User,
  Department,
  Folder,
  File,
  SharedFile,
  FileActivity,
  SystemSettings
} = models;

// Add missing exports for compatibility
export const Notification = models.Notification || models.SystemSettings;
export const SecurityAudit = models.SecurityAudit || models.SystemSettings;
export const UserActivity = models.UserActivity || models.FileActivity;

export default sequelize;
