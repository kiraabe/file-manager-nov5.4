#!/usr/bin/env node

/**
 * Render-optimized production startup script
 * Ensures proper port binding and environment setup for Render.com deployment
 */

import { spawn } from 'child_process';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { existsSync, mkdirSync } from 'fs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const rootDir = join(__dirname, '..');

console.log('🚀 Starting Addis Ababa City Admin on Render...');

// Ensure required directories exist for Render
const requiredDirs = [
  join(rootDir, 'dist'),
  '/opt/render/project/src',
  '/opt/render/project/src/uploads',
  '/opt/render/project/src/data'
];

requiredDirs.forEach(dir => {
  if (!existsSync(dir)) {
    try {
      mkdirSync(dir, { recursive: true });
      console.log(`✅ Created directory: ${dir}`);
    } catch (error) {
      console.warn(`⚠️ Could not create directory ${dir}:`, error.message);
    }
  }
});

// Set Render-specific environment variables
process.env.NODE_ENV = 'production';

// Render automatically sets PORT, but ensure it's available
const port = process.env.PORT || '3000';
process.env.PORT = port;

console.log(`🌐 Render PORT: ${port}`);
console.log(`🌍 NODE_ENV: ${process.env.NODE_ENV}`);

// Verify server build exists
const serverPath = join(rootDir, 'dist', 'server', 'node-build.mjs');

if (!existsSync(serverPath)) {
  console.error('❌ Server build not found! Run "npm run build" first.');
  process.exit(1);
}

console.log(`🌟 Starting server from: ${serverPath}`);
console.log(`📊 Database: /opt/render/project/src/file_manager.db`);
console.log(`📁 Uploads: /opt/render/project/src/uploads`);

// Start the server with explicit binding to 0.0.0.0
const serverProcess = spawn('node', [serverPath], {
  stdio: 'inherit',
  env: {
    ...process.env,
    HOST: '0.0.0.0', // Ensure binding to all interfaces
    PORT: port
  }
});

serverProcess.on('error', (error) => {
  console.error('❌ Failed to start server:', error);
  process.exit(1);
});

serverProcess.on('exit', (code) => {
  console.log(`🛑 Server exited with code ${code}`);
  process.exit(code || 0);
});

// Handle graceful shutdown for Render
process.on('SIGTERM', () => {
  console.log('🛑 Received SIGTERM, shutting down gracefully');
  if (serverProcess) {
    serverProcess.kill('SIGTERM');
  }
  setTimeout(() => process.exit(0), 5000);
});

process.on('SIGINT', () => {
  console.log('🛑 Received SIGINT, shutting down gracefully');
  if (serverProcess) {
    serverProcess.kill('SIGINT');
  }
  setTimeout(() => process.exit(0), 5000);
});

console.log('✅ Render startup script initialized');
