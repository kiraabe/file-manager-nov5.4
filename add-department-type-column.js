const { Pool } = require('pg');

async function addDepartmentTypeColumn() {
  const pool = new Pool({ 
    connectionString: process.env.DATABASE_URL || 'postgresql://postgres:password@localhost:5432/aacalria'
  });
  
  try {
    // First check if column exists
    const checkResult = await pool.query(`
      SELECT column_name 
      FROM information_schema.columns 
      WHERE table_name = 'departments' AND column_name = 'department_type'
    `);
    
    if (checkResult.rows.length === 0) {
      console.log('Adding department_type column...');
      
      // Add the column
      await pool.query(`
        ALTER TABLE departments 
        ADD COLUMN department_type VARCHAR(20) NOT NULL DEFAULT 'main_office'
      `);
      
      // Add check constraint
      await pool.query(`
        ALTER TABLE departments 
        ADD CONSTRAINT departments_department_type_check 
        CHECK (department_type IN ('main_office', 'branch_office', 'admin'))
      `);
      
      console.log('✅ department_type column added successfully');
      
      // Update existing departments based on their names
      await pool.query(`UPDATE departments SET department_type = 'admin' WHERE name ILIKE '%admin%' OR name ILIKE '%system%'`);
      await pool.query(`UPDATE departments SET department_type = 'branch_office' WHERE name ILIKE '%branch%'`);
      await pool.query(`UPDATE departments SET department_type = 'main_office' WHERE department_type = 'main_office'`);
      
      console.log('✅ Updated existing department types');
      
      // Show current departments
      const depts = await pool.query('SELECT id, name, department_type FROM departments ORDER BY id');
      console.log('📋 Current departments:');
      depts.rows.forEach(dept => {
        console.log(`  ${dept.id}: ${dept.name} (${dept.department_type})`);
      });
      
    } else {
      console.log('✅ department_type column already exists');
      
      // Show current departments
      const depts = await pool.query('SELECT id, name, department_type FROM departments ORDER BY id');
      console.log('📋 Current departments:');
      depts.rows.forEach(dept => {
        console.log(`  ${dept.id}: ${dept.name} (${dept.department_type})`);
      });
    }
  } catch (error) {
    console.error('❌ Error:', error.message);
    console.error('Full error:', error);
  } finally {
    await pool.end();
  }
}

// Run the function
addDepartmentTypeColumn().then(() => {
  console.log('✅ Script completed');
  process.exit(0);
}).catch(error => {
  console.error('❌ Script failed:', error);
  process.exit(1);
});
