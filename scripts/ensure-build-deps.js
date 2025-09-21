#!/usr/bin/env node

/**
 * Ensure build dependencies are available for Render
 */

import { execSync } from 'child_process';
import { existsSync } from 'fs';

console.log('🔍 Checking build dependencies...');

// Check if vite is accessible
try {
  const viteVersion = execSync('npx vite --version', { encoding: 'utf8', stdio: 'pipe' });
  console.log(`✅ Vite available: ${viteVersion.trim()}`);
} catch (error) {
  console.log('❌ Vite not found, installing...');
  try {
    execSync('npm install vite@^6.2.2 @vitejs/plugin-react-swc@^3.5.0', { stdio: 'inherit' });
    console.log('✅ Build dependencies installed');
  } catch (installError) {
    console.error('❌ Failed to install build dependencies:', installError.message);
    process.exit(1);
  }
}

// Verify node_modules structure
const nodeModulesExists = existsSync('./node_modules');
const viteExists = existsSync('./node_modules/vite');
const reactPluginExists = existsSync('./node_modules/@vitejs/plugin-react-swc');

console.log(`📁 node_modules: ${nodeModulesExists ? '✅' : '❌'}`);
console.log(`⚡ vite package: ${viteExists ? '✅' : '❌'}`);
console.log(`⚛️ react plugin: ${reactPluginExists ? '✅' : '❌'}`);

if (!nodeModulesExists || !viteExists || !reactPluginExists) {
  console.error('❌ Required build dependencies are missing');
  process.exit(1);
}

console.log('🎉 All build dependencies are available!');
