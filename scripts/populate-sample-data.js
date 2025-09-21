/**
 * Script to populate the database with sample data for analytics testing
 */

const { Sequelize } = require('sequelize');

// Database configuration
const sequelize = new Sequelize({
  host: process.env.DB_HOST || 'ep-plain-cherry-aelipv5e-pooler.c-2.us-east-2.aws.neon.tech',
  port: parseInt(process.env.DB_PORT || '5432'),
  username: process.env.DB_USER || 'neondb_owner',
  password: process.env.DB_PASSWORD || 'npg_n6oDk3zYMILX',
  database: process.env.DB_NAME || 'neondb',
  dialect: 'postgres',
  logging: false, // Reduce noise
  dialectOptions: {
    ssl: {
      require: true,
      rejectUnauthorized: false
    }
  }
});

async function populateSampleData() {
  try {
    console.log('🔄 Connecting to database...');
    await sequelize.authenticate();
    console.log('✅ Database connection established successfully.');

    // Get existing users and departments
    console.log('📊 Fetching existing users and departments...');
    
    const users = await sequelize.query(
      'SELECT id, name, email, department_id FROM users ORDER BY created_at',
      { type: sequelize.QueryTypes.SELECT }
    );

    const departments = await sequelize.query(
      'SELECT id, name FROM departments ORDER BY created_at',
      { type: sequelize.QueryTypes.SELECT }
    );

    console.log(`Found ${users.length} users and ${departments.length} departments`);

    if (users.length === 0) {
      console.log('❌ No users found. Please ensure the database is initialized.');
      return;
    }

    // Sample file types and sizes
    const fileTypes = [
      { ext: 'pdf', mime: 'application/pdf', size: [100000, 5000000] },
      { ext: 'docx', mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', size: [50000, 2000000] },
      { ext: 'xlsx', mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', size: [30000, 1500000] },
      { ext: 'pptx', mime: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', size: [500000, 10000000] },
      { ext: 'jpg', mime: 'image/jpeg', size: [200000, 8000000] },
      { ext: 'png', mime: 'image/png', size: [100000, 5000000] },
      { ext: 'mp4', mime: 'video/mp4', size: [10000000, 100000000] },
      { ext: 'zip', mime: 'application/zip', size: [1000000, 50000000] },
      { ext: 'txt', mime: 'text/plain', size: [1000, 100000] },
      { ext: 'csv', mime: 'text/csv', size: [10000, 500000] }
    ];

    // Create sample files
    console.log('📁 Creating sample files...');
    const sampleFiles = [];
    
    for (let i = 0; i < 200; i++) {
      const user = users[Math.floor(Math.random() * users.length)];
      const fileType = fileTypes[Math.floor(Math.random() * fileTypes.length)];
      const size = Math.floor(Math.random() * (fileType.size[1] - fileType.size[0])) + fileType.size[0];
      
      const file = {
        id: `file-${Date.now()}-${i}`,
        user_id: user.id,
        folder_id: null,
        name: `sample-file-${i}.${fileType.ext}`,
        mime_type: fileType.mime,
        size: size,
        storage_type: size > 50000000 ? 'filesystem' : 'database',
        storage_path: size > 50000000 ? `/uploads/file-${Date.now()}-${i}.${fileType.ext}` : null,
        lo_oid: size <= 50000000 ? Math.floor(Math.random() * 100000) + 1000 : null,
        checksum: Math.random().toString(36).substring(2, 15),
        is_public: Math.random() > 0.8,
        created_at: new Date(Date.now() - Math.random() * 365 * 24 * 60 * 60 * 1000), // Random date within last year
        updated_at: new Date()
      };
      
      sampleFiles.push(file);
    }

    // Insert files in batches
    console.log('💾 Inserting sample files...');
    for (let i = 0; i < sampleFiles.length; i += 50) {
      const batch = sampleFiles.slice(i, i + 50);
      const values = batch.map(f => 
        `('${f.id}', '${f.user_id}', ${f.folder_id ? `'${f.folder_id}'` : 'NULL'}, '${f.name}', '${f.mime_type}', ${f.size}, '${f.storage_type}', ${f.storage_path ? `'${f.storage_path}'` : 'NULL'}, ${f.lo_oid || 'NULL'}, '${f.checksum}', ${f.is_public}, '${f.created_at.toISOString()}', '${f.updated_at.toISOString()}')`
      ).join(',');

      await sequelize.query(`
        INSERT INTO files (id, user_id, folder_id, name, mime_type, size, storage_type, storage_path, lo_oid, checksum, is_public, created_at, updated_at)
        VALUES ${values}
        ON CONFLICT (id) DO NOTHING
      `);
    }

    // Create sample file activities
    console.log('📈 Creating sample file activities...');
    const activities = ['upload', 'download', 'delete', 'share', 'rename', 'move'];
    const sampleActivities = [];

    for (let i = 0; i < 500; i++) {
      const user = users[Math.floor(Math.random() * users.length)];
      const file = sampleFiles[Math.floor(Math.random() * sampleFiles.length)];
      const action = activities[Math.floor(Math.random() * activities.length)];
      
      const activity = {
        id: `activity-${Date.now()}-${i}`,
        file_id: Math.random() > 0.1 ? file.id : null, // 10% chance of null file_id for system activities
        user_id: user.id,
        action: action,
        ip_address: `192.168.1.${Math.floor(Math.random() * 254) + 1}`,
        user_agent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        details: JSON.stringify({ 
          file_name: file.name, 
          file_size: file.size,
          success: Math.random() > 0.05 // 95% success rate
        }),
        created_at: new Date(Date.now() - Math.random() * 365 * 24 * 60 * 60 * 1000) // Random date within last year
      };
      
      sampleActivities.push(activity);
    }

    // Insert activities in batches
    console.log('💾 Inserting sample activities...');
    for (let i = 0; i < sampleActivities.length; i += 50) {
      const batch = sampleActivities.slice(i, i + 50);
      const values = batch.map(a => 
        `('${a.id}', ${a.file_id ? `'${a.file_id}'` : 'NULL'}, '${a.user_id}', '${a.action}', '${a.ip_address}', '${a.user_agent}', '${a.details}', '${a.created_at.toISOString()}')`
      ).join(',');

      await sequelize.query(`
        INSERT INTO file_activities (id, file_id, user_id, action, ip_address, user_agent, details, created_at)
        VALUES ${values}
        ON CONFLICT (id) DO NOTHING
      `);
    }

    // Verify data was inserted
    const [fileCount] = await sequelize.query('SELECT COUNT(*) as count FROM files');
    const [activityCount] = await sequelize.query('SELECT COUNT(*) as count FROM file_activities');

    console.log('✅ Sample data creation completed!');
    console.log(`📁 Total files: ${fileCount[0].count}`);
    console.log(`📈 Total activities: ${activityCount[0].count}`);
    console.log('🎉 Analytics should now show real data!');

  } catch (error) {
    console.error('❌ Error populating sample data:', error.message);
    throw error;
  } finally {
    await sequelize.close();
    console.log('📴 Database connection closed');
  }
}

// Run if called directly
if (require.main === module) {
  populateSampleData().catch(error => {
    console.error('Script failed:', error);
    process.exit(1);
  });
}

module.exports = populateSampleData;
