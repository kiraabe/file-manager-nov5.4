#!/usr/bin/env node

/**
 * Load Secrets Script for Render Deployment
 * This script loads secret files from /etc/secrets/ and makes them available to the application
 */

const fs = require('fs');
const path = require('path');

const SECRETS_DIR = '/etc/secrets';
const FALLBACK_SECRETS_DIR = './secrets';

function loadSecrets() {
  console.log('🔐 Loading application secrets...');
  
  // Determine secrets directory (Render or local fallback)
  const secretsDir = fs.existsSync(SECRETS_DIR) ? SECRETS_DIR : FALLBACK_SECRETS_DIR;
  console.log(`📁 Using secrets directory: ${secretsDir}`);
  
  try {
    // Load .env file if it exists
    const envPath = path.join(secretsDir, '.env');
    if (fs.existsSync(envPath)) {
      const envContent = fs.readFileSync(envPath, 'utf8');
      const envLines = envContent.split('\n');
      
      envLines.forEach(line => {
        line = line.trim();
        if (line && !line.startsWith('#')) {
          const [key, ...valueParts] = line.split('=');
          const value = valueParts.join('=');
          if (key && value) {
            process.env[key] = value;
          }
        }
      });
      
      console.log('✅ Environment variables loaded from .env');
    }
    
    // Load JSON configuration files
    const configFiles = ['database.config.json', 'email.config.json', 'app.secrets.json'];
    
    configFiles.forEach(filename => {
      const filePath = path.join(secretsDir, filename);
      if (fs.existsSync(filePath)) {
        try {
          const content = fs.readFileSync(filePath, 'utf8');
          const config = JSON.parse(content);
          
          // Store config in global for access by other modules
          const configName = filename.replace('.json', '').replace('.', '_');
          global[configName] = config;
          
          console.log(`✅ Configuration loaded: ${filename}`);
        } catch (error) {
          console.warn(`⚠️  Failed to load ${filename}:`, error.message);
        }
      }
    });
    
    console.log('🔐 Secrets loading completed');
    
  } catch (error) {
    console.error('❌ Error loading secrets:', error.message);
    
    // In production, we might want to fail hard if secrets can't be loaded
    if (process.env.NODE_ENV === 'production') {
      console.error('🚨 CRITICAL: Failed to load secrets in production');
      process.exit(1);
    }
  }
}

// Export for use in other modules
module.exports = { loadSecrets };

// Auto-load if this script is run directly
if (require.main === module) {
  loadSecrets();
}
