import { Request, Response } from 'express';
import { sequelize } from '../db/connection';

export const setupLandholdingDepartmentStructure = async (req: Request, res: Response) => {
  try {
    console.log('🚀 Setting up Landholding Department Structure...');
    
    // 1. Clear ALL existing departments first
    console.log('🧹 Clearing ALL existing departments...');
    await sequelize.query('DELETE FROM departments CASCADE;');
    console.log('✅ All existing departments cleared.');

    // 2. Reset auto-increment sequence
    await sequelize.query('ALTER SEQUENCE departments_id_seq RESTART WITH 1;');
    console.log('✅ Department ID sequence reset.');

    // 3. Create the new hierarchical structure according to requirements
    console.log('🏗️ Creating new department hierarchy...');

    // Level 1: Main Office (Top Level Department)
    const [mainOfficeResult] = await sequelize.query(`
      INSERT INTO departments (name, parent_id, path, storage_limit, created_at, updated_at)
      VALUES ('Main Office', NULL, '/main-office', NULL, NOW(), NOW())
      RETURNING id;
    `);
    const mainOfficeId = (mainOfficeResult as any)[0].id;

    // Level 1: Branch Office (Top Level Department)
    const [branchOfficeResult] = await sequelize.query(`
      INSERT INTO departments (name, parent_id, path, storage_limit, created_at, updated_at)
      VALUES ('Branch Office', NULL, '/branch-office', NULL, NOW(), NOW())
      RETURNING id;
    `);
    const branchOfficeId = (branchOfficeResult as any)[0].id;

    console.log(`✅ Created Main Office (ID: ${mainOfficeId}) and Branch Office (ID: ${branchOfficeId})`);

    // Level 2: Main Office - Landholding Development Management Officer
    const [mainManagementResult] = await sequelize.query(`
      INSERT INTO departments (name, parent_id, path, storage_limit, created_at, updated_at)
      VALUES ('Landholding Development Management Officer', ${mainOfficeId}, '/main-office/development-management', NULL, NOW(), NOW())
      RETURNING id;
    `);
    const mainManagementId = (mainManagementResult as any)[0].id;

    // Level 3: Main Office - Landholding Adjustment Team
    const [mainAdjustmentResult] = await sequelize.query(`
      INSERT INTO departments (name, parent_id, path, storage_limit, created_at, updated_at)
      VALUES ('Landholding Adjustment Team (ይዞታ ማስተካከል ቡድን)', ${mainManagementId}, '/main-office/development-management/adjustment-team', NULL, NOW(), NOW())
      RETURNING id;
    `);
    const mainAdjustmentId = (mainAdjustmentResult as any)[0].id;

    // Level 4: Main Office - Professional Teams (can be multiple)
    await sequelize.query(`
      INSERT INTO departments (name, parent_id, path, storage_limit, created_at, updated_at)
      VALUES ('Landholding Professional Team A', ${mainAdjustmentId}, '/main-office/development-management/adjustment-team/professional-a', NULL, NOW(), NOW())
    `);

    await sequelize.query(`
      INSERT INTO departments (name, parent_id, path, storage_limit, created_at, updated_at)
      VALUES ('Landholding Professional Team B', ${mainAdjustmentId}, '/main-office/development-management/adjustment-team/professional-b', NULL, NOW(), NOW())
    `);

    console.log('✅ Created Main Office department hierarchy (4 levels)');

    // Level 2: Branch Office - Branch Office Management
    const [branchManagementResult] = await sequelize.query(`
      INSERT INTO departments (name, parent_id, path, storage_limit, created_at, updated_at)
      VALUES ('Branch Office Management', ${branchOfficeId}, '/branch-office/management', NULL, NOW(), NOW())
      RETURNING id;
    `);
    const branchManagementId = (branchManagementResult as any)[0].id;

    // Level 3: Branch Office - Landholding Verification Officer
    const [branchVerificationResult] = await sequelize.query(`
      INSERT INTO departments (name, parent_id, path, storage_limit, created_at, updated_at)
      VALUES ('Landholding Verification Officer', ${branchManagementId}, '/branch-office/management/verification-officer', NULL, NOW(), NOW())
      RETURNING id;
    `);
    const branchVerificationId = (branchVerificationResult as any)[0].id;

    // Level 4: Branch Office - Professional Teams (can be multiple)
    await sequelize.query(`
      INSERT INTO departments (name, parent_id, path, storage_limit, created_at, updated_at)
      VALUES ('Branch Landholding Professional Team A', ${branchVerificationId}, '/branch-office/management/verification-officer/professional-a', NULL, NOW(), NOW())
    `);

    await sequelize.query(`
      INSERT INTO departments (name, parent_id, path, storage_limit, created_at, updated_at)
      VALUES ('Branch Landholding Professional Team B', ${branchVerificationId}, '/branch-office/management/verification-officer/professional-b', NULL, NOW(), NOW())
    `);

    console.log('✅ Created Branch Office department hierarchy (4 levels)');

    // Level 0: System Administration (Centralized, not assigned to any branch)
    await sequelize.query(`
      INSERT INTO departments (name, parent_id, path, storage_limit, created_at, updated_at)
      VALUES ('System Administration', NULL, '/system-admin', NULL, NOW(), NOW())
    `);

    console.log('✅ Created System Administration department');

    // 4. Verify the structure by querying the created departments
    const [verificationQuery] = await sequelize.query(`
      SELECT id, name, parent_id, path
      FROM departments
      ORDER BY parent_id NULLS FIRST, id
    `);

    console.log('✅ Department structure verification:');
    console.table(verificationQuery);

    res.json({
      message: 'Landholding department structure has been successfully created',
      success: true,
      departments: verificationQuery,
      summary: {
        totalDepartments: (verificationQuery as any[]).length,
        structure: {
          systemAdmin: 1,
          mainOffice: {
            total: 4,
            hierarchy: "Main Office -> Development Management -> Adjustment Team -> Professional Teams"
          },
          branchOffice: {
            total: 4,
            hierarchy: "Branch Office -> Management -> Verification Officer -> Professional Teams"
          }
        }
      }
    });

  } catch (error) {
    console.error('❌ Error setting up landholding departments:', error);
    res.status(500).json({
      error: 'Failed to setup landholding department structure',
      details: error.message
    });
  }
};

// Helper function to get department hierarchy for admin dropdowns
export const getDepartmentHierarchyForAdmin = async (req: Request, res: Response) => {
  try {
    const [departments] = await sequelize.query(`
      SELECT id, name, parent_id, path
      FROM departments
      WHERE name IN ('Main Office', 'Branch Office') OR parent_id IS NOT NULL
      ORDER BY parent_id NULLS FIRST, id
    `);

    // Structure the data for cascading dropdowns
    const mainOfficeRoot = (departments as any[]).find(d => d.name === 'Main Office');
    const branchOfficeRoot = (departments as any[]).find(d => d.name === 'Branch Office');

    const mainOffice = mainOfficeRoot ? [mainOfficeRoot, ...(departments as any[]).filter(d => d.path && d.path.startsWith('/main-office') && d.id !== mainOfficeRoot.id)] : [];
    const branchOffice = branchOfficeRoot ? [branchOfficeRoot, ...(departments as any[]).filter(d => d.path && d.path.startsWith('/branch-office') && d.id !== branchOfficeRoot.id)] : [];

    const hierarchicalStructure = {
      main_office: {
        root: mainOfficeRoot,
        children: buildHierarchy(mainOffice.filter(d => d.id !== mainOfficeRoot?.id))
      },
      branch_office: {
        root: branchOfficeRoot,
        children: buildHierarchy(branchOffice.filter(d => d.id !== branchOfficeRoot?.id))
      }
    };

    res.json({
      success: true,
      hierarchy: hierarchicalStructure,
      flatList: departments
    });

  } catch (error) {
    console.error('Error fetching department hierarchy:', error);
    res.status(500).json({
      error: 'Failed to fetch department hierarchy'
    });
  }
};

// Helper function to build hierarchical structure
function buildHierarchy(departments: any[]): any[] {
  const map = new Map();
  const roots: any[] = [];

  // Create map for quick lookup
  departments.forEach(dept => {
    dept.children = [];
    map.set(dept.id, dept);
  });

  // Build hierarchy
  departments.forEach(dept => {
    if (dept.parent_id && map.has(dept.parent_id)) {
      map.get(dept.parent_id).children.push(dept);
    } else {
      roots.push(dept);
    }
  });

  return roots;
}
