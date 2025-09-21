#!/usr/bin/env node

import { spawn } from 'child_process';
import { existsSync } from 'fs';

console.log('🏗️ Starting Render.com build process...');

// Function to run a command and wait for it to complete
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
    // Install dependencies (already done by Render, but ensure dev deps if needed)
    console.log('📦 Installing dependencies...');
    
    // Build client using npx to ensure vite is available
    await runCommand('npx', ['vite', 'build'], 'Building client application');
    
    // Build server using npx
    await runCommand('npx', ['vite', 'build', '--config', 'vite.config.server.ts'], 'Building server application');
    
    // Verify build outputs
    console.log('🔍 Verifying build outputs...');
    
    const clientBuild = './dist/spa/index.html';
    const serverBuild = './dist/server/node-build.mjs';
    
    if (!existsSync(clientBuild)) {
      throw new Error('Client build failed - index.html not found');
    }
    
    if (!existsSync(serverBuild)) {
      throw new Error('Server build failed - node-build.mjs not found');
    }
    
    console.log('✅ Client build verified');
    console.log('✅ Server build verified');
    console.log('🎉 Build process completed successfully!');
    
    // Show build summary
    console.log('\n📊 Build Summary:');
    console.log(`📁 Client build: ${clientBuild}`);
    console.log(`⚙️ Server build: ${serverBuild}`);
    console.log('🚀 Ready for deployment!');
    
  } catch (error) {
    console.error('❌ Build process failed:', error.message);
    process.exit(1);
  }
}

// Run the build process
buildApplication();
