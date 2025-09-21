const { Sequelize } = require('sequelize');

// Database configuration
const sequelize = new Sequelize({
  host: process.env.DB_HOST || 'ep-plain-cherry-aelipv5e-pooler.c-2.us-east-2.aws.neon.tech',
  port: parseInt(process.env.DB_PORT || '5432'),
  username: process.env.DB_USER || 'neondb_owner',
  password: process.env.DB_PASSWORD || 'npg_n6oDk3zYMILX',
  database: process.env.DB_NAME || 'neondb',
  dialect: 'postgres',
  logging: console.log,
  dialectOptions: {
    ssl: {
      require: true,
      rejectUnauthorized: false
    }
  }
});

async function setupLandholdingDepartments() {
  try {
    console.log('🚀 Starting Landholding Department Setup...');
    
    // Test connection
    await sequelize.authenticate();
    console.log('✅ Database connection established successfully.');

    // 1. Clear existing departments (cascade will handle related data)
    console.log('🧹 Clearing existing departments...');
    await sequelize.query('DELETE FROM departments;');
    console.log('✅ Existing departments cleared.');

    // 2. Reset auto-increment sequence
    await sequelize.query('ALTER SEQUENCE departments_id_seq RESTART WITH 1;');
    console.log('✅ Department ID sequence reset.');

    // 3. Create the new hierarchical structure
    console.log('🏗️ Creating new department hierarchy...');

    // Level 0: Root departments
    const mainOffice = await sequelize.query(`
      INSERT INTO departments (name, parent_id, path, storage_limit, created_at, updated_at)
      VALUES ('Main Office', NULL, '/main-office', NULL, NOW(), NOW())
      RETURNING id;
    `);
    const mainOfficeId = mainOffice[0][0].id;

    const branchOffice = await sequelize.query(`
      INSERT INTO departments (name, parent_id, path, storage_limit, created_at, updated_at)
      VALUES ('Branch Office', NULL, '/branch-office', NULL, NOW(), NOW())
      RETURNING id;
    `);
    const branchOfficeId = branchOffice[0][0].id;

    console.log(`✅ Created Main Office (ID: ${mainOfficeId}) and Branch Office (ID: ${branchOfficeId})`);

    // Level 1: Main Office sub-departments
    const mainDeptMgmt = await sequelize.query(`
      INSERT INTO departments (name, parent_id, path, storage_limit, created_at, updated_at)
      VALUES ('Landholding Development Management Officer', ${mainOfficeId}, '/main-office/development-management', NULL, NOW(), NOW())
      RETURNING id;
    `);
    const mainDeptMgmtId = mainDeptMgmt[0][0].id;

    // Level 2: Main Office teams under management
    const mainAdjustmentTeam = await sequelize.query(`
      INSERT INTO departments (name, parent_id, path, storage_limit, created_at, updated_at)
      VALUES ('Landholding Adjustment Team (ይዞታ ማስተካከል ቡድን)', ${mainDeptMgmtId}, '/main-office/development-management/adjustment-team', NULL, NOW(), NOW())
      RETURNING id;
    `);
    const mainAdjustmentTeamId = mainAdjustmentTeam[0][0].id;

    // Level 3: Main Office professional teams
    const mainProfTeam1 = await sequelize.query(`
      INSERT INTO departments (name, parent_id, path, storage_limit, created_at, updated_at)
      VALUES ('Landholding Professional Team A', ${mainAdjustmentTeamId}, '/main-office/development-management/adjustment-team/professional-team-a', NULL, NOW(), NOW())
      RETURNING id;
    `);

    const mainProfTeam2 = await sequelize.query(`
      INSERT INTO departments (name, parent_id, path, storage_limit, created_at, updated_at)
      VALUES ('Landholding Professional Team B', ${mainAdjustmentTeamId}, '/main-office/development-management/adjustment-team/professional-team-b', NULL, NOW(), NOW())
      RETURNING id;
    `);

    console.log('✅ Created Main Office department hierarchy');

    // Level 1: Branch Office sub-departments
    const branchDeptMgmt = await sequelize.query(`
      INSERT INTO departments (name, parent_id, path, storage_limit, created_at, updated_at)
      VALUES ('Branch Office Management', ${branchOfficeId}, '/branch-office/management', NULL, NOW(), NOW())
      RETURNING id;
    `);
    const branchDeptMgmtId = branchDeptMgmt[0][0].id;

    // Level 2: Branch Office verification officer under management
    const branchVerification = await sequelize.query(`
      INSERT INTO departments (name, parent_id, path, storage_limit, created_at, updated_at)
      VALUES ('Landholding Verification Officer', ${branchDeptMgmtId}, '/branch-office/management/verification-officer', NULL, NOW(), NOW())
      RETURNING id;
    `);
    const branchVerificationId = branchVerification[0][0].id;

    // Level 3: Branch Office professional teams
    const branchProfTeam1 = await sequelize.query(`
      INSERT INTO departments (name, parent_id, path, storage_limit, created_at, updated_at)
      VALUES ('Branch Landholding Professional Team A', ${branchVerificationId}, '/branch-office/management/verification-officer/professional-team-a', NULL, NOW(), NOW())
      RETURNING id;
    `);

    const branchProfTeam2 = await sequelize.query(`
      INSERT INTO departments (name, parent_id, path, storage_limit, created_at, updated_at)
      VALUES ('Branch Landholding Professional Team B', ${branchVerificationId}, '/branch-office/management/verification-officer/professional-team-b', NULL, NOW(), NOW())
      RETURNING id;
    `);

    console.log('✅ Created Branch Office department hierarchy');

    // 4. Create system admin department (not tied to main/branch)
    const systemAdmin = await sequelize.query(`
      INSERT INTO departments (name, parent_id, path, storage_limit, created_at, updated_at)
      VALUES ('System Administration', NULL, '/system-admin', NULL, NOW(), NOW())
      RETURNING id;
    `);
    const systemAdminId = systemAdmin[0][0].id;

    console.log(`✅ Created System Administration department (ID: ${systemAdminId})`);

    // 5. Display final structure
    console.log('\n📋 Final Department Structure:');
    const allDepartments = await sequelize.query(`
      WITH RECURSIVE dept_tree AS (
        SELECT id, name, parent_id, path, 0 as level, 
               CAST(name AS TEXT) as hierarchy
        FROM departments 
        WHERE parent_id IS NULL
        
        UNION ALL
        
        SELECT d.id, d.name, d.parent_id, d.path, dt.level + 1,
               CAST(dt.hierarchy || ' > ' || d.name AS TEXT) as hierarchy
        FROM departments d
        INNER JOIN dept_tree dt ON d.parent_id = dt.id
      )
      SELECT id, name, parent_id, level, hierarchy, path
      FROM dept_tree 
      ORDER BY hierarchy;
    `);

    console.log('\nDepartment Hierarchy:');
    allDepartments[0].forEach(dept => {
      const indent = '  '.repeat(dept.level);
      console.log(`${indent}${dept.level === 0 ? '📁' : dept.level === 1 ? '📂' : dept.level === 2 ? '📄' : '🔹'} [${dept.id}] ${dept.name}`);
      console.log(`${indent}   Path: ${dept.path}`);
    });

    console.log('\n🎉 Landholding Department Setup Complete!');
    
    return {
      success: true,
      departments: allDepartments[0],
      structure: {
        mainOfficeId,
        branchOfficeId,
        systemAdminId
      }
    };

  } catch (error) {
    console.error('❌ Error setting up departments:', error);
    throw error;
  } finally {
    await sequelize.close();
  }
}

// Run if called directly
if (require.main === module) {
  setupLandholdingDepartments()
    .then(() => {
      console.log('✅ Setup completed successfully!');
      process.exit(0);
    })
    .catch(error => {
      console.error('❌ Setup failed:', error);
      process.exit(1);
    });
}

module.exports = setupLandholdingDepartments;
