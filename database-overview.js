const { Sequelize, DataTypes } = require('sequelize');
const path = require('path');

// Database connection
const sequelize = new Sequelize(process.env.DATABASE_URL || {
  host: process.env.DB_HOST || 'localhost',
  port: process.env.DB_PORT || 5432,
  username: process.env.DB_USER || 'postgres',
  password: process.env.DB_PASSWORD || 'password',
  database: process.env.DB_NAME || 'file_manager',
  dialect: 'postgres',
  logging: false,
  dialectOptions: {
    ssl: process.env.DB_SSL === 'true' ? {
      require: true,
      rejectUnauthorized: false
    } : false
  }
});

// Define all models with simplified schema
const Department = sequelize.define('Department', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  name: { type: DataTypes.STRING },
  parent_id: { type: DataTypes.INTEGER },
  level: { type: DataTypes.INTEGER },
  department_type: { type: DataTypes.STRING },
  storage_limit: { type: DataTypes.BIGINT },
}, { tableName: 'departments', underscored: true });

const User = sequelize.define('User', {
  id: { type: DataTypes.UUID, primaryKey: true },
  name: { type: DataTypes.STRING },
  email: { type: DataTypes.STRING },
  role: { type: DataTypes.STRING },
  status: { type: DataTypes.STRING },
  department_id: { type: DataTypes.INTEGER },
  storage_limit: { type: DataTypes.BIGINT },
}, { tableName: 'users', underscored: true });

const File = sequelize.define('File', {
  id: { type: DataTypes.UUID, primaryKey: true },
  user_id: { type: DataTypes.UUID },
  folder_id: { type: DataTypes.UUID },
  name: { type: DataTypes.STRING },
  type: { type: DataTypes.STRING },
  size: { type: DataTypes.BIGINT },
  path: { type: DataTypes.STRING },
}, { tableName: 'files', underscored: true });

const Folder = sequelize.define('Folder', {
  id: { type: DataTypes.UUID, primaryKey: true },
  name: { type: DataTypes.STRING },
  parent_id: { type: DataTypes.UUID },
  user_id: { type: DataTypes.UUID },
  path: { type: DataTypes.STRING },
  full_path: { type: DataTypes.STRING },
}, { tableName: 'folders', underscored: true });

const SharedFile = sequelize.define('SharedFile', {
  id: { type: DataTypes.UUID, primaryKey: true },
  file_id: { type: DataTypes.UUID },
  from_user_id: { type: DataTypes.UUID },
  to_user_id: { type: DataTypes.UUID },
  shared_at: { type: DataTypes.DATE },
  message: { type: DataTypes.TEXT },
}, { tableName: 'shared_files', underscored: true, timestamps: false });

const FileActivity = sequelize.define('FileActivity', {
  id: { type: DataTypes.UUID, primaryKey: true },
  file_id: { type: DataTypes.UUID },
  user_id: { type: DataTypes.UUID },
  action: { type: DataTypes.STRING },
  ip_address: { type: DataTypes.STRING },
  user_agent: { type: DataTypes.TEXT },
  details: { type: DataTypes.TEXT },
}, { tableName: 'file_activities', underscored: true, updatedAt: false });

const Notification = sequelize.define('Notification', {
  id: { type: DataTypes.UUID, primaryKey: true },
  user_id: { type: DataTypes.UUID },
  title: { type: DataTypes.STRING },
  message: { type: DataTypes.TEXT },
  type: { type: DataTypes.STRING },
  is_read: { type: DataTypes.BOOLEAN },
  related_file_id: { type: DataTypes.UUID },
  related_user_id: { type: DataTypes.UUID },
}, { tableName: 'notifications', underscored: true });

const UserActivity = sequelize.define('UserActivity', {
  id: { type: DataTypes.UUID, primaryKey: true },
  target_user_id: { type: DataTypes.UUID },
  performed_by: { type: DataTypes.STRING },
  action: { type: DataTypes.STRING },
  details: { type: DataTypes.TEXT },
  changes: { type: DataTypes.TEXT },
  ip_address: { type: DataTypes.STRING },
  user_agent: { type: DataTypes.TEXT },
}, { tableName: 'user_activities', underscored: true, updatedAt: false });

const SystemSettings = sequelize.define('SystemSettings', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  key: { type: DataTypes.STRING },
  value: { type: DataTypes.TEXT },
  category: { type: DataTypes.STRING },
  description: { type: DataTypes.TEXT },
}, { tableName: 'system_settings', underscored: true });

const SecurityAudit = sequelize.define('SecurityAudit', {
  id: { type: DataTypes.STRING, primaryKey: true },
  user_id: { type: DataTypes.STRING },
  email: { type: DataTypes.STRING },
  event_type: { type: DataTypes.STRING },
  ip_address: { type: DataTypes.STRING },
  user_agent: { type: DataTypes.TEXT },
  details: { type: DataTypes.TEXT },
  severity: { type: DataTypes.STRING },
}, { tableName: 'security_audits', underscored: true, updatedAt: false });

function formatBytes(bytes, decimals = 2) {
  if (bytes === 0) return '0 Bytes';
  const k = 1024;
  const dm = decimals < 0 ? 0 : decimals;
  const sizes = ['Bytes', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(dm)) + ' ' + sizes[i];
}

async function getDatabaseOverview() {
  try {
    console.log('🔍 COMPREHENSIVE DATABASE OVERVIEW');
    console.log('═'.repeat(80));
    
    // Test connection
    await sequelize.authenticate();
    console.log('✅ Database connection successful\n');

    // Define all tables to analyze
    const tables = [
      { name: 'Departments', model: Department },
      { name: 'Users', model: User },
      { name: 'Files', model: File },
      { name: 'Folders', model: Folder },
      { name: 'SharedFiles', model: SharedFile },
      { name: 'FileActivities', model: FileActivity },
      { name: 'Notifications', model: Notification },
      { name: 'UserActivities', model: UserActivity },
      { name: 'SystemSettings', model: SystemSettings },
      { name: 'SecurityAudits', model: SecurityAudit },
    ];

    console.log('📋 TABLE OVERVIEW & SAMPLE DATA:');
    console.log('-'.repeat(80));

    // Analyze each table
    for (const table of tables) {
      try {
        console.log(`\n🗂️  ${table.name.toUpperCase()}`);
        console.log('-'.repeat(40));
        
        // Get row count
        const count = await table.model.count();
        console.log(`Total rows: ${count}`);
        
        // Get table schema (describe)
        const schema = await table.model.describe();
        console.log('Schema:');
        Object.entries(schema).forEach(([field, info]) => {
          console.log(`  - ${field}: ${info.type}${info.allowNull ? '' : ' NOT NULL'}${info.primaryKey ? ' PRIMARY KEY' : ''}`);
        });
        
        // Show sample data if records exist
        if (count > 0) {
          console.log('\nSample data (first 3 rows):');
          const sample = await table.model.findAll({ 
            limit: 3,
            raw: true 
          });
          
          sample.forEach((record, index) => {
            console.log(`  ${index + 1}. ${JSON.stringify(record, null, 4)}`);
          });
        } else {
          console.log('No data available');
        }
        
      } catch (error) {
        console.log(`❌ Error analyzing ${table.name}: ${error.message}`);
      }
    }

    // File storage analysis
    console.log('\n\n📁 FILE STORAGE ANALYSIS:');
    console.log('-'.repeat(80));
    
    try {
      const fileStats = await sequelize.query(`
        SELECT 
          COUNT(*) as total_files,
          COALESCE(SUM(size), 0) as total_size,
          AVG(size) as avg_size,
          MIN(size) as min_size,
          MAX(size) as max_size,
          COUNT(DISTINCT user_id) as unique_users
        FROM files
      `, { type: sequelize.QueryTypes.SELECT });
      
      if (fileStats[0]) {
        const stats = fileStats[0];
        console.log(`Total Files: ${stats.total_files}`);
        console.log(`Total Storage Used: ${formatBytes(stats.total_size)}`);
        console.log(`Average File Size: ${formatBytes(stats.avg_size || 0)}`);
        console.log(`Smallest File: ${formatBytes(stats.min_size || 0)}`);
        console.log(`Largest File: ${formatBytes(stats.max_size || 0)}`);
        console.log(`Users with Files: ${stats.unique_users}`);
      }
      
      // File type distribution
      const fileTypes = await sequelize.query(`
        SELECT type, COUNT(*) as count, SUM(size) as total_size
        FROM files 
        GROUP BY type 
        ORDER BY count DESC
      `, { type: sequelize.QueryTypes.SELECT });
      
      if (fileTypes.length > 0) {
        console.log('\nFile Type Distribution:');
        fileTypes.forEach(type => {
          console.log(`  ${type.type}: ${type.count} files (${formatBytes(type.total_size)})`);
        });
      }
      
    } catch (error) {
      console.log(`❌ Error analyzing file storage: ${error.message}`);
    }

    // User and department analysis
    console.log('\n\n👥 USER & DEPARTMENT ANALYSIS:');
    console.log('-'.repeat(80));
    
    try {
      const userStats = await sequelize.query(`
        SELECT 
          role,
          status,
          COUNT(*) as count
        FROM users 
        GROUP BY role, status
        ORDER BY role, status
      `, { type: sequelize.QueryTypes.SELECT });
      
      console.log('User Distribution:');
      userStats.forEach(stat => {
        console.log(`  ${stat.role} (${stat.status}): ${stat.count} users`);
      });
      
      const deptStats = await sequelize.query(`
        SELECT 
          department_type,
          level,
          COUNT(*) as count
        FROM departments 
        GROUP BY department_type, level
        ORDER BY level, department_type
      `, { type: sequelize.QueryTypes.SELECT });
      
      if (deptStats.length > 0) {
        console.log('\nDepartment Distribution:');
        deptStats.forEach(stat => {
          console.log(`  Level ${stat.level} ${stat.department_type}: ${stat.count} departments`);
        });
      }
      
    } catch (error) {
      console.log(`❌ Error analyzing users/departments: ${error.message}`);
    }

    // Activity analysis
    console.log('\n\n📊 ACTIVITY ANALYSIS:');
    console.log('-'.repeat(80));
    
    try {
      const activityStats = await sequelize.query(`
        SELECT 
          action,
          COUNT(*) as count,
          DATE(created_at) as date
        FROM file_activities 
        GROUP BY action, DATE(created_at)
        ORDER BY date DESC, count DESC
        LIMIT 10
      `, { type: sequelize.QueryTypes.SELECT });
      
      if (activityStats.length > 0) {
        console.log('Recent File Activities:');
        activityStats.forEach(stat => {
          console.log(`  ${stat.date}: ${stat.action} (${stat.count} times)`);
        });
      }
      
      const securityStats = await sequelize.query(`
        SELECT 
          event_type,
          severity,
          COUNT(*) as count
        FROM security_audits 
        GROUP BY event_type, severity
        ORDER BY count DESC
      `, { type: sequelize.QueryTypes.SELECT });
      
      if (securityStats.length > 0) {
        console.log('\nSecurity Events:');
        securityStats.forEach(stat => {
          console.log(`  ${stat.event_type} (${stat.severity}): ${stat.count} events`);
        });
      }
      
    } catch (error) {
      console.log(`❌ Error analyzing activities: ${error.message}`);
    }

    // System health check
    console.log('\n\n🔧 SYSTEM HEALTH CHECK:');
    console.log('-'.repeat(80));
    
    try {
      // Check for orphaned records
      const orphanedFiles = await sequelize.query(`
        SELECT COUNT(*) as count FROM files 
        WHERE user_id NOT IN (SELECT id FROM users)
      `, { type: sequelize.QueryTypes.SELECT });
      
      const orphanedFolders = await sequelize.query(`
        SELECT COUNT(*) as count FROM folders 
        WHERE user_id NOT IN (SELECT id FROM users)
      `, { type: sequelize.QueryTypes.SELECT });
      
      console.log(`Orphaned Files: ${orphanedFiles[0].count}`);
      console.log(`Orphaned Folders: ${orphanedFolders[0].count}`);
      
      // Check data integrity
      const usersWithoutDept = await sequelize.query(`
        SELECT COUNT(*) as count FROM users 
        WHERE department_id NOT IN (SELECT id FROM departments)
      `, { type: sequelize.QueryTypes.SELECT });
      
      console.log(`Users without valid department: ${usersWithoutDept[0].count}`);
      
    } catch (error) {
      console.log(`❌ Error in health check: ${error.message}`);
    }

    console.log('\n' + '═'.repeat(80));
    console.log('✅ Database overview completed successfully');
    
  } catch (error) {
    console.error('❌ Database overview failed:', error.message);
  } finally {
    await sequelize.close();
  }
}

// Run the analysis
getDatabaseOverview();
