import { Request, Response } from 'express';
import { sequelize } from '../db/connection';

export const setupLandholdingDepartments = async (req: Request, res: Response) => {
  try {
    console.log('🚀 Starting Landholding Department Setup...');
    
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
    const [mainOfficeResult] = await sequelize.query(`
      INSERT INTO departments (name, parent_id, path, storage_limit, created_at, updated_at)
      VALUES ('Main Office', NULL, '/main-office', NULL, NOW(), NOW())
      RETURNING id;
    `);
    const mainOfficeId = (mainOfficeResult as any)[0].id;

    const [branchOfficeResult] = await sequelize.query(`
      INSERT INTO departments (name, parent_id, path, storage_limit, created_at, updated_at)
      VALUES ('Branch Office', NULL, '/branch-office', NULL, NOW(), NOW())
      RETURNING id;
    `);
    const branchOfficeId = (branchOfficeResult as any)[0].id;

    console.log(`✅ Created Main Office (ID: ${mainOfficeId}) and Branch Office (ID: ${branchOfficeId})`);

    // Level 1: Main Office sub-departments
    const [mainDeptMgmtResult] = await sequelize.query(`
      INSERT INTO departments (name, parent_id, path, storage_limit, created_at, updated_at)
      VALUES ('Landholding Development Management Officer', ${mainOfficeId}, '/main-office/development-management', NULL, NOW(), NOW())
      RETURNING id;
    `);
    const mainDeptMgmtId = (mainDeptMgmtResult as any)[0].id;

    // Level 2: Main Office teams under management
    const [mainAdjustmentTeamResult] = await sequelize.query(`
      INSERT INTO departments (name, parent_id, path, storage_limit, created_at, updated_at)
      VALUES ('Landholding Adjustment Team (ይዞታ ማስተካከል ቡድን)', ${mainDeptMgmtId}, '/main-office/development-management/adjustment-team', NULL, NOW(), NOW())
      RETURNING id;
    `);
    const mainAdjustmentTeamId = (mainAdjustmentTeamResult as any)[0].id;

    // Level 3: Main Office professional teams
    await sequelize.query(`
      INSERT INTO departments (name, parent_id, path, storage_limit, created_at, updated_at)
      VALUES ('Landholding Professional Team A', ${mainAdjustmentTeamId}, '/main-office/development-management/adjustment-team/professional-team-a', NULL, NOW(), NOW())
    `);

    await sequelize.query(`
      INSERT INTO departments (name, parent_id, path, storage_limit, created_at, updated_at)
      VALUES ('Landholding Professional Team B', ${mainAdjustmentTeamId}, '/main-office/development-management/adjustment-team/professional-team-b', NULL, NOW(), NOW())
    `);

    console.log('✅ Created Main Office department hierarchy');

    // Level 1: Branch Office sub-departments
    const [branchDeptMgmtResult] = await sequelize.query(`
      INSERT INTO departments (name, parent_id, path, storage_limit, created_at, updated_at)
      VALUES ('Branch Office Management', ${branchOfficeId}, '/branch-office/management', NULL, NOW(), NOW())
      RETURNING id;
    `);
    const branchDeptMgmtId = (branchDeptMgmtResult as any)[0].id;

    // Level 2: Branch Office verification officer under management
    const [branchVerificationResult] = await sequelize.query(`
      INSERT INTO departments (name, parent_id, path, storage_limit, created_at, updated_at)
      VALUES ('Landholding Verification Officer', ${branchDeptMgmtId}, '/branch-office/management/verification-officer', NULL, NOW(), NOW())
      RETURNING id;
    `);
    const branchVerificationId = (branchVerificationResult as any)[0].id;

    // Level 3: Branch Office professional teams
    await sequelize.query(`
      INSERT INTO departments (name, parent_id, path, storage_limit, created_at, updated_at)
      VALUES ('Branch Landholding Professional Team A', ${branchVerificationId}, '/branch-office/management/verification-officer/professional-team-a', NULL, NOW(), NOW())
    `);

    await sequelize.query(`
      INSERT INTO departments (name, parent_id, path, storage_limit, created_at, updated_at)
      VALUES ('Branch Landholding Professional Team B', ${branchVerificationId}, '/branch-office/management/verification-officer/professional-team-b', NULL, NOW(), NOW())
    `);

    console.log('✅ Created Branch Office department hierarchy');

    // 4. Create system admin department (not tied to main/branch)
    const [systemAdminResult] = await sequelize.query(`
      INSERT INTO departments (name, parent_id, path, storage_limit, created_at, updated_at)
      VALUES ('System Administration', NULL, '/system-admin', NULL, NOW(), NOW())
      RETURNING id;
    `);
    const systemAdminId = (systemAdminResult as any)[0].id;

    console.log(`✅ Created System Administration department (ID: ${systemAdminId})`);

    // 5. Get final structure
    const [allDepartments] = await sequelize.query(`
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

    console.log('\n🎉 Landholding Department Setup Complete!');
    
    res.json({
      success: true,
      message: 'Landholding department structure created successfully',
      departments: allDepartments,
      structure: {
        mainOfficeId,
        branchOfficeId,
        systemAdminId
      }
    });

  } catch (error) {
    console.error('❌ Error setting up departments:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to setup department structure',
      details: error.message
    });
  }
};
