#!/usr/bin/env node

import { existsSync } from 'fs';
import { join } from 'path';

const __dirname = import.meta.dirname;
const rootDir = join(__dirname, '..');

console.log('🔍 Checking deployment readiness...');

// Check if build files exist
const serverBuild = join(rootDir, 'dist', 'server', 'node-build.mjs');
const clientBuild = join(rootDir, 'dist', 'spa', 'index.html');

let ready = true;

if (!existsSync(serverBuild)) {
  console.error('❌ Server build missing: dist/server/node-build.mjs');
  ready = false;
} else {
  console.log('✅ Server build found');
}

if (!existsSync(clientBuild)) {
  console.error('❌ Client build missing: dist/spa/index.html');
  ready = false;
} else {
  console.log('✅ Client build found');
}

// Check package.json scripts
const packageJson = join(rootDir, 'package.json');
if (existsSync(packageJson)) {
  console.log('✅ Package.json found');
} else {
  console.error('❌ Package.json missing');
  ready = false;
}

if (ready) {
  console.log('🎉 Deployment ready!');
  console.log('');
  console.log('📋 Deployment Instructions for Render.com:');
  console.log('1. Push your code to GitHub');
  console.log('2. Connect your GitHub repo to Render');
  console.log('3. Set the build command: npm install && npm run build');
  console.log('4. Set the start command: npm start');
  console.log('5. Set environment variable: NODE_ENV=production');
  console.log('6. Deploy!');
  console.log('');
  console.log('🔧 Important Render.com settings:');
  console.log('- Environment: Node');
  console.log('- Auto-Deploy: Yes');
  console.log('- Port: Render will set PORT automatically (usually 10000)');
  console.log('- The app will bind to 0.0.0.0:$PORT automatically');
} else {
  console.error('❌ Deployment not ready - run "npm run build" first');
  process.exit(1);
}
