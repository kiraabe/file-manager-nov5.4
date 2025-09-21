#!/usr/bin/env node

/**
 * Explicit Render.com build script
 * Ensures all dependencies are available before building
 */

import { spawn } from 'child_process';
import { existsSync } from 'fs';
import { join } from 'path';

console.log('🏗️ Starting Render.com build process...');

// Check if node_modules and vite are available
const nodeModulesPath = './node_modules';
const vitePath = './node_modules/.bin/vite';

console.log('🔍 Checking build dependencies...');
console.log(`📁 node_modules exists: ${existsSync(nodeModulesPath)}`);
console.log(`⚡ vite binary exists: ${existsSync(vitePath)}`);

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
    // Use explicit path to vite if available, otherwise npx
    const viteCommand = existsSync(vitePath) ? vitePath : 'npx vite';
    
    console.log(`🔧 Using vite command: ${viteCommand}`);
    
    // Build client
    if (viteCommand === vitePath) {
      await runCommand('node', [vitePath, 'build'], 'Building client application');
    } else {
      await runCommand('npx', ['vite', 'build'], 'Building client application');
    }
    
    // Build server
    if (viteCommand === vitePath) {
      await runCommand('node', [vitePath, 'build', '--config', 'vite.config.server.ts'], 'Building server application');
    } else {
      await runCommand('npx', ['vite', 'build', '--config', 'vite.config.server.ts'], 'Building server application');
    }
    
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
    
    // Additional debugging information
    console.log('\n🔍 Debug Information:');
    console.log(`📁 Current directory: ${process.cwd()}`);
    console.log(`📦 NODE_ENV: ${process.env.NODE_ENV}`);
    console.log(`📋 Platform: ${process.env.RENDER ? 'Render' : 'Other'}`);
    
    process.exit(1);
  }
}

// Run the build process
buildApplication();
