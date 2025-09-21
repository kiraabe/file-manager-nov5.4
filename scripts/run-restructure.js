import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Set up path for ES modules
process.chdir(join(__dirname, '..'));

async function runRestructure() {
  try {
    // Import from the server directory
    const { restructureDepartments } = await import('../server/scripts/restructure-departments.js');
    
    console.log('🚀 Starting department restructure...');
    await restructureDepartments();
    console.log('✅ Department restructure completed successfully!');
    
    process.exit(0);
  } catch (error) {
    console.error('❌ Error:', error);
    process.exit(1);
  }
}

runRestructure();
