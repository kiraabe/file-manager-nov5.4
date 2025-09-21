#!/usr/bin/env node

/**
 * Direct build script for Render.com
 * Bypasses vite config file imports by using CLI options
 */

import { spawn } from 'child_process';
import { existsSync } from 'fs';

console.log('🏗️ Starting direct build process for Render...');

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
    // Build client with minimal config
    await runCommand('npx', [
      'vite', 
      'build',
      '--outDir', 'dist/spa',
      '--emptyOutDir'
    ], 'Building client application (direct)');
    
    // Build server 
    await runCommand('npx', [
      'vite', 
      'build',
      '--config', 'vite.config.server.ts'
    ], 'Building server application');
    
    // Verify outputs
    const clientBuild = './dist/spa/index.html';
    const serverBuild = './dist/server/node-build.mjs';
    
    if (!existsSync(clientBuild)) {
      throw new Error('Client build failed - index.html not found');
    }
    
    if (!existsSync(serverBuild)) {
      throw new Error('Server build failed - node-build.mjs not found');
    }
    
    console.log('✅ Direct build completed successfully!');
    
  } catch (error) {
    console.error('❌ Direct build failed:', error.message);
    process.exit(1);
  }
}

buildApplication();
