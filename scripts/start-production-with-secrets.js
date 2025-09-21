#!/usr/bin/env node

/**
 * Production Start Script with Secret Loading
 * Enhanced version that loads secrets before starting the application
 */

const fs = require('fs');
const path = require('path');
const { loadSecrets } = require('./load-secrets');

console.log('🚀 Starting Addis Ababa City Admin in production mode...');

// Load secrets first
loadSecrets();

// Create necessary directories
const directories = ['dist', 'uploads', 'data'];
directories.forEach(dir => {
  const dirPath = path.join(process.cwd(), dir);
  if (!fs.existsSync(dirPath)) {
    fs.mkdirSync(dirPath, { recursive: true });
    console.log(`✅ Created directory: ${dir}`);
  }
});

// Check if server build exists
const serverBuildPath = path.join(process.cwd(), 'dist', 'server', 'index.js');
if (!fs.existsSync(serverBuildPath)) {
  console.error('❌ Server build not found! Run "npm run build" first.');
  process.exit(1);
}

console.log('✅ All checks passed. Starting server...');

// Set NODE_ENV if not already set
if (!process.env.NODE_ENV) {
  process.env.NODE_ENV = 'production';
}

// Start the server
try {
  require(serverBuildPath);
  console.log('🎉 Server started successfully!');
} catch (error) {
  console.error('❌ Failed to start server:', error.message);
  console.error(error.stack);
  process.exit(1);
}
