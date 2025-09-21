#!/usr/bin/env node

/**
 * Add Database Performance Indexes
 * 
 * This script adds crucial database indexes to improve query performance
 * and prevent timeout errors in admin analytics and dashboard endpoints.
 */

import { sequelize } from '../server/config/postgresql.ts';

const indexes = [
  // File Activities table indexes (most critical for analytics)
  {
    name: 'idx_file_activities_created_at',
    table: 'file_activities',
    sql: 'CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_file_activities_created_at ON file_activities(created_at);'
  },
  {
    name: 'idx_file_activities_user_id',
    table: 'file_activities', 
    sql: 'CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_file_activities_user_id ON file_activities(user_id);'
  },
  {
    name: 'idx_file_activities_action',
    table: 'file_activities',
    sql: 'CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_file_activities_action ON file_activities(action);'
  },
  {
    name: 'idx_file_activities_file_id',
    table: 'file_activities',
    sql: 'CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_file_activities_file_id ON file_activities(file_id);'
  },
  {
    name: 'idx_file_activities_user_created_composite',
    table: 'file_activities',
    sql: 'CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_file_activities_user_created_composite ON file_activities(user_id, created_at);'
  },
  {
    name: 'idx_file_activities_action_created_composite',
    table: 'file_activities',
    sql: 'CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_file_activities_action_created_composite ON file_activities(action, created_at);'
  },
  
  // Files table indexes
  {
    name: 'idx_files_user_id',
    table: 'files',
    sql: 'CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_files_user_id ON files(user_id);'
  },
  {
    name: 'idx_files_created_at',
    table: 'files',
    sql: 'CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_files_created_at ON files(created_at);'
  },
  {
    name: 'idx_files_user_created_composite',
    table: 'files',
    sql: 'CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_files_user_created_composite ON files(user_id, created_at);'
  },
  {
    name: 'idx_files_size',
    table: 'files',
    sql: 'CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_files_size ON files(size);'
  },
  {
    name: 'idx_files_folder_id',
    table: 'files',
    sql: 'CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_files_folder_id ON files(folder_id);'
  },
  
  // Users table indexes
  {
    name: 'idx_users_department_id',
    table: 'users',
    sql: 'CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_users_department_id ON users(department_id);'
  },
  {
    name: 'idx_users_created_at',
    table: 'users',
    sql: 'CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_users_created_at ON users(created_at);'
  },
  {
    name: 'idx_users_last_login_at',
    table: 'users',
    sql: 'CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_users_last_login_at ON users(last_login_at);'
  },
  {
    name: 'idx_users_locked_until',
    table: 'users',
    sql: 'CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_users_locked_until ON users(locked_until) WHERE locked_until IS NOT NULL;'
  },
  
  // Folders table indexes
  {
    name: 'idx_folders_user_id',
    table: 'folders',
    sql: 'CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_folders_user_id ON folders(user_id);'
  },
  {
    name: 'idx_folders_parent_id',
    table: 'folders',
    sql: 'CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_folders_parent_id ON folders(parent_id);'
  },
  
  // Notifications table indexes  
  {
    name: 'idx_notifications_user_id',
    table: 'notifications',
    sql: 'CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_notifications_user_id ON notifications(user_id);'
  },
  {
    name: 'idx_notifications_created_at',
    table: 'notifications',
    sql: 'CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_notifications_created_at ON notifications(created_at);'
  },
  {
    name: 'idx_notifications_is_read',
    table: 'notifications',
    sql: 'CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_notifications_is_read ON notifications(is_read);'
  },
  
  // Text search indexes for better LIKE performance
  {
    name: 'idx_users_name_trgm',
    table: 'users',
    sql: 'CREATE EXTENSION IF NOT EXISTS pg_trgm; CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_users_name_trgm ON users USING gin (name gin_trgm_ops);'
  },
  {
    name: 'idx_users_email_trgm',
    table: 'users',
    sql: 'CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_users_email_trgm ON users USING gin (email gin_trgm_ops);'
  },
  {
    name: 'idx_files_name_trgm',
    table: 'files',
    sql: 'CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_files_name_trgm ON files USING gin (name gin_trgm_ops);'
  }
];

async function addIndexes() {
  try {
    console.log('🔄 Starting database performance optimization...');
    
    // Test database connection
    await sequelize.authenticate();
    console.log('✅ Database connection established');
    
    let successCount = 0;
    let skipCount = 0;
    let errorCount = 0;
    
    for (const index of indexes) {
      try {
        console.log(`📊 Adding index: ${index.name} on table ${index.table}...`);
        
        // Execute the index creation
        await sequelize.query(index.sql);
        
        console.log(`✅ Successfully added index: ${index.name}`);
        successCount++;
        
        // Small delay to prevent overwhelming the database
        await new Promise(resolve => setTimeout(resolve, 100));
        
      } catch (error) {
        if (error.message.includes('already exists')) {
          console.log(`⚠️ Index ${index.name} already exists, skipping...`);
          skipCount++;
        } else {
          console.error(`❌ Error adding index ${index.name}:`, error.message);
          errorCount++;
        }
      }
    }
    
    console.log('\n📈 Database Performance Optimization Summary:');
    console.log(`✅ Successfully added: ${successCount} indexes`);
    console.log(`⚠️ Already existed: ${skipCount} indexes`);
    console.log(`❌ Failed: ${errorCount} indexes`);
    console.log(`📊 Total processed: ${indexes.length} indexes`);
    
    if (errorCount === 0) {
      console.log('\n🎉 Database optimization completed successfully!');
      console.log('💡 These indexes should significantly improve query performance and reduce timeouts.');
    } else {
      console.log('\n⚠️ Database optimization completed with some errors.');
      console.log('💡 Check the error messages above and ensure PostgreSQL has sufficient permissions.');
    }
    
  } catch (error) {
    console.error('❌ Failed to optimize database:', error);
    console.error('💡 Make sure the database is running and accessible.');
    process.exit(1);
  } finally {
    await sequelize.close();
    console.log('📴 Database connection closed.');
  }
}

// Run if called directly
if (import.meta.url === `file://${process.argv[1]}`) {
  addIndexes()
    .then(() => {
      console.log('🏁 Script completed successfully');
      process.exit(0);
    })
    .catch((error) => {
      console.error('💥 Script failed:', error);
      process.exit(1);
    });
}

export { addIndexes, indexes };
