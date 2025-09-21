#!/usr/bin/env node

/**
 * Migration script to add geolocation and security tracking columns to file_activities table
 * Run this script to update your database schema with enhanced security features
 */

const { Sequelize } = require('sequelize');
require('dotenv').config();

async function runMigration() {
  let sequelize;
  
  try {
    // Initialize database connection
    if (process.env.DATABASE_URL) {
      console.log('🔗 Connecting to PostgreSQL database...');
      sequelize = new Sequelize(process.env.DATABASE_URL, {
        dialect: 'postgres',
        logging: console.log,
        pool: {
          max: 5,
          min: 0,
          acquire: 30000,
          idle: 10000
        }
      });
    } else {
      throw new Error('DATABASE_URL environment variable is required');
    }

    // Test connection
    await sequelize.authenticate();
    console.log('✅ Database connection established successfully.');

    // Check if columns already exist
    const [results] = await sequelize.query(`
      SELECT column_name 
      FROM information_schema.columns 
      WHERE table_name = 'file_activities' 
      AND column_name IN ('session_id', 'country', 'region', 'city', 'timezone', 'isp');
    `);

    const existingColumns = results.map(row => row.column_name);
    console.log('📋 Existing geolocation columns:', existingColumns);

    // Add missing columns
    const columnsToAdd = [
      { name: 'session_id', type: 'VARCHAR(255)', description: 'Session identifier for tracking user sessions' },
      { name: 'country', type: 'VARCHAR(100)', description: 'User country from IP geolocation' },
      { name: 'region', type: 'VARCHAR(100)', description: 'User region/state from IP geolocation' },
      { name: 'city', type: 'VARCHAR(100)', description: 'User city from IP geolocation' },
      { name: 'timezone', type: 'VARCHAR(50)', description: 'User timezone from IP geolocation' },
      { name: 'isp', type: 'VARCHAR(255)', description: 'Internet Service Provider from IP geolocation' }
    ];

    let addedColumns = 0;

    for (const column of columnsToAdd) {
      if (!existingColumns.includes(column.name)) {
        console.log(`➕ Adding column: ${column.name} (${column.type})`);
        
        await sequelize.query(`
          ALTER TABLE file_activities 
          ADD COLUMN ${column.name} ${column.type} NULL;
        `);
        
        // Add comment for documentation
        await sequelize.query(`
          COMMENT ON COLUMN file_activities.${column.name} IS '${column.description}';
        `);
        
        addedColumns++;
        console.log(`✅ Added column: ${column.name}`);
      } else {
        console.log(`⏭️  Column ${column.name} already exists, skipping`);
      }
    }

    // Create indexes for better query performance
    console.log('📊 Creating indexes for performance...');
    
    const indexesToCreate = [
      {
        name: 'idx_file_activities_session_id',
        column: 'session_id',
        description: 'Index for session-based queries'
      },
      {
        name: 'idx_file_activities_country',
        column: 'country',
        description: 'Index for country-based security queries'
      },
      {
        name: 'idx_file_activities_ip_country',
        columns: 'ip_address, country',
        description: 'Composite index for IP and country analysis'
      }
    ];

    for (const index of indexesToCreate) {
      try {
        if (index.columns) {
          await sequelize.query(`
            CREATE INDEX IF NOT EXISTS ${index.name} 
            ON file_activities (${index.columns});
          `);
        } else {
          await sequelize.query(`
            CREATE INDEX IF NOT EXISTS ${index.name} 
            ON file_activities (${index.column});
          `);
        }
        console.log(`✅ Created index: ${index.name}`);
      } catch (error) {
        if (error.message.includes('already exists')) {
          console.log(`⏭️  Index ${index.name} already exists, skipping`);
        } else {
          console.warn(`⚠️  Warning creating index ${index.name}:`, error.message);
        }
      }
    }

    // Update statistics for better query planning
    console.log('📈 Updating table statistics...');
    await sequelize.query('ANALYZE file_activities;');

    console.log(`\n🎉 Migration completed successfully!`);
    console.log(`   📊 Added ${addedColumns} new columns`);
    console.log(`   🔍 Created indexes for performance`);
    console.log(`   ✅ Database is ready for enhanced security tracking\n`);

    // Show sample query for verification
    console.log('🔍 Verifying migration with sample query...');
    const [sampleResults] = await sequelize.query(`
      SELECT 
        action,
        ip_address,
        country,
        city,
        created_at
      FROM file_activities 
      WHERE action IN ('login', 'failed_login', 'successful_login')
      ORDER BY created_at DESC 
      LIMIT 5;
    `);

    if (sampleResults.length > 0) {
      console.log('📋 Recent login activities:');
      sampleResults.forEach((row, index) => {
        console.log(`   ${index + 1}. ${row.action} from ${row.ip_address} (${row.city}, ${row.country}) at ${row.created_at}`);
      });
    } else {
      console.log('📋 No recent login activities found (this is normal for new installations)');
    }

  } catch (error) {
    console.error('❌ Migration failed:', error);
    process.exit(1);
  } finally {
    if (sequelize) {
      await sequelize.close();
      console.log('📴 Database connection closed.');
    }
  }
}

// Run migration if called directly
if (require.main === module) {
  console.log('🚀 Starting database migration for enhanced security features...\n');
  runMigration();
}

module.exports = { runMigration };
