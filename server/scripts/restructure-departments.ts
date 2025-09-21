import { Department, User, sequelize } from '../db/connection.js';

export async function restructureDepartments() {
  console.log('🔄 Starting department restructure...');
  
  try {
    // Start a transaction
    const transaction = await sequelize.transaction();
    
    try {
      // First, get all users and temporarily assign them to a special department
      const users = await User.findAll({ transaction });
      console.log(`📊 Found ${users.length} users to reassign`);
      
      // Create temporary system admin department if it doesn't exist
      const tempDept = await Department.create({
        name: 'System Administrator',
        level: 0,
        department_type: 'admin',
        storage_limit: null
      }, { transaction });
      
      // Assign all users to temp department
      await User.update(
        { department_id: tempDept.id },
        { where: {}, transaction }
      );
      
      // Remove all existing departments except the temp one
      await Department.destroy({
        where: {
          id: { [sequelize.Sequelize.Op.ne]: tempDept.id }
        },
        transaction
      });
      
      console.log('🗑️ Cleared existing departments');
      
      // Create new hierarchical structure
      console.log('🏗️ Creating new department structure...');
      
      // Main Office (Level 1)
      const mainOffice = await Department.create({
        name: 'Main Office',
        parent_id: null,
        level: 1,
        department_type: 'main_office',
        storage_limit: null
      }, { transaction });
      
      // Branch Office (Level 1)
      const branchOffice = await Department.create({
        name: 'Branch Office',
        parent_id: null,
        level: 1,
        department_type: 'branch_office',
        storage_limit: null
      }, { transaction });
      
      // Main Office Sub-departments
      const landholdiingDev = await Department.create({
        name: 'Landholding Development Management Officer',
        parent_id: mainOffice.id,
        level: 2,
        department_type: 'main_office',
        storage_limit: null
      }, { transaction });
      
      const landholdiingAdjustment = await Department.create({
        name: 'Landholding Adjustment Team (ይዞታ ማስተካከል ቡድን)',
        parent_id: landholdiingDev.id,
        level: 3,
        department_type: 'main_office',
        storage_limit: null
      }, { transaction });
      
      // Create multiple professional teams under adjustment team
      const professionalTeams = [
        'Landholding Professional Team 1',
        'Landholding Professional Team 2',
        'Landholding Professional Team 3'
      ];
      
      for (const teamName of professionalTeams) {
        await Department.create({
          name: teamName,
          parent_id: landholdiingAdjustment.id,
          level: 4,
          department_type: 'main_office',
          storage_limit: null
        }, { transaction });
      }
      
      // Branch Office Sub-departments
      const branchManagement = await Department.create({
        name: 'Branch Office Management',
        parent_id: branchOffice.id,
        level: 2,
        department_type: 'branch_office',
        storage_limit: null
      }, { transaction });
      
      const verificationOfficer = await Department.create({
        name: 'Landholding Verification Officer',
        parent_id: branchManagement.id,
        level: 3,
        department_type: 'branch_office',
        storage_limit: null
      }, { transaction });
      
      // Create multiple branch professional teams
      const branchProfessionalTeams = [
        'Branch Landholding Professional Team 1',
        'Branch Landholding Professional Team 2',
        'Branch Landholding Professional Team 3'
      ];
      
      for (const teamName of branchProfessionalTeams) {
        await Department.create({
          name: teamName,
          parent_id: verificationOfficer.id,
          level: 4,
          department_type: 'branch_office',
          storage_limit: null
        }, { transaction });
      }
      
      console.log('✅ Created hierarchical department structure');
      
      // Commit the transaction
      await transaction.commit();
      console.log('🎉 Department restructure completed successfully!');
      
      return true;
    } catch (error) {
      await transaction.rollback();
      throw error;
    }
  } catch (error) {
    console.error('❌ Error during department restructure:', error);
    throw error;
  }
}
