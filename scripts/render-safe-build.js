#!/usr/bin/env node

/**
 * Safe build script for Render.com
 * Ensures all React dependencies are properly installed and available
 */

import { spawn, execSync } from 'child_process';
import { existsSync } from 'fs';

console.log('🏗️ Starting safe build for Render...');

// Critical dependencies for React builds
const criticalDeps = [
  'react',
  'react-dom', 
  'vite',
  '@vitejs/plugin-react-swc'
];

console.log('🔍 Verifying critical dependencies...');

// Check if all critical dependencies are available
for (const dep of criticalDeps) {
  try {
    const depPath = `./node_modules/${dep}`;
    const exists = existsSync(depPath);
    console.log(`📦 ${dep}: ${exists ? '✅' : '❌'}`);
    
    if (!exists) {
      console.log(`⚠️  Installing missing dependency: ${dep}`);
      execSync(`npm install ${dep} --save`, { stdio: 'inherit' });
    }
  } catch (error) {
    console.error(`❌ Error checking ${dep}:`, error.message);
  }
}

// Verify React version compatibility
try {
  const reactVersion = execSync('npm list react --depth=0', { encoding: 'utf8', stdio: 'pipe' });
  console.log(`⚛️  React version: ${reactVersion.match(/react@([\d.]+)/)?.[1] || 'unknown'}`);
} catch (error) {
  console.warn('⚠️  Could not determine React version');
}

function runCommand(command, args, description) {
  return new Promise((resolve, reject) => {
    console.log(`🔄 ${description}...`);
    console.log(`📝 Running: ${command} ${args.join(' ')}`);
    
    const process = spawn(command, args, {
      stdio: 'inherit',
      shell: true
    });

    process.on('close', (code) => {
      if (code === 0) {
        console.log(`✅ ${description} completed successfully`);
        resolve();
      } else {
        console.error(`❌ ${description} failed with code ${code}`);
        reject(new Error(`${description} failed`));
      }
    });

    process.on('error', (error) => {
      console.error(`❌ Error running ${description}:`, error);
      reject(error);
    });
  });
}

async function buildApplication() {
  try {
    // Build with production config that has explicit React settings
    await runCommand('npx', [
      'vite', 
      'build',
      '--config', 'vite.config.production.ts'
    ], 'Building client with React dependencies');
    
    // Verify build output
    const indexPath = './dist/spa/index.html';
    if (!existsSync(indexPath)) {
      throw new Error('Build verification failed - index.html not found');
    }
    
    console.log('✅ Build completed and verified!');
    console.log(`📁 Output: ${indexPath}`);
    
  } catch (error) {
    console.error('❌ Safe build failed:', error.message);
    
    // Debug information
    console.log('\n🔍 Debug Information:');
    console.log(`📂 Working directory: ${process.cwd()}`);
    console.log(`🌍 NODE_ENV: ${process.env.NODE_ENV || 'unset'}`);
    console.log(`🔧 Platform: ${process.env.RENDER ? 'Render' : 'Other'}`);
    
    process.exit(1);
  }
}

buildApplication();
