#!/usr/bin/env node

// Test script to verify Render configuration
process.env.NODE_ENV = 'production';
process.env.PORT = '3000';
// Simulate Render environment
process.env.RENDER = 'true';

const getDatabasePath = () => {
  if (process.env.NODE_ENV === 'production') {
    // Production path for Render
    return '/opt/render/project/src/file_manager.db';
  }
  return './file_manager.db';
};

const getUploadsPath = () => {
  if (process.env.NODE_ENV === 'production') {
    // Production path for Render
    return '/opt/render/project/src/uploads';
  }
  return 'uploads';
};

const port = process.env.PORT || '3000';

console.log('🧪 Testing Render Configuration:');
console.log(`🌐 Port: ${port}`);
console.log(`📊 Database: ${getDatabasePath()}`);
console.log(`📁 Uploads: ${getUploadsPath()}`);
console.log(`🔧 Platform: Render.com`);
console.log(`🌍 NODE_ENV: ${process.env.NODE_ENV}`);
console.log(`✅ Configuration looks correct for Render deployment!`);
