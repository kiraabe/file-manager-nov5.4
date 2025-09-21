/**
 * Environment Configuration
 * Centralized environment variable configuration with defaults and validation
 */

const envConfig = {
  // Core Environment Settings
  NODE_ENV: process.env.NODE_ENV || 'development',
  PORT: process.env.PORT || 8080,
  
  // Security & Authentication
  JWT_SECRET: process.env.JWT_SECRET || 'your-secret-key-change-this',
  RECAPTCHA_SECRET_KEY: process.env.RECAPTCHA_SECRET_KEY || '',
  ADMIN_FIX_KEY: process.env.ADMIN_FIX_KEY || '',
  
  // Database Configuration
  DB_NAME: process.env.DB_NAME || 'file_manager',
  DB_USER: process.env.DB_USER || 'file_manager_user',
  DB_PASSWORD: process.env.DB_PASSWORD || 'secure_password_123',
  DB_HOST: process.env.DB_HOST || 'localhost',
  DB_PORT: process.env.DB_PORT || 5432,
  DB_DIALECT: 'postgres',
  
  // External Services
  REDIS_URL: process.env.REDIS_URL || 'redis://localhost:6379',
  FRONTEND_URL: process.env.FRONTEND_URL || 'https://your-domain.com',
  
  // Platform Specific
  RENDER: process.env.RENDER || '',
  
  // Email Configuration (stored in database but can be overridden)
  EMAIL_PASSWORD: process.env.EMAIL_PASSWORD || '',
  
  // Cloud Storage
  S3_SECRET_KEY: process.env.S3_SECRET_KEY || '',
  
  // Utility functions
  isDevelopment: () => envConfig.NODE_ENV === 'development',
  isProduction: () => envConfig.NODE_ENV === 'production',
  
  // Validation function
  validate: () => {
    const required = [];
    
    if (envConfig.isProduction()) {
      if (!envConfig.JWT_SECRET || envConfig.JWT_SECRET === 'your-secret-key-change-this') {
        required.push('JWT_SECRET must be set in production');
      }
    }
    
    return {
      isValid: required.length === 0,
      errors: required
    };
  },
  
  // Get all environment variables as object
  getAll: () => {
    const { validate, isDevelopment, isProduction, getAll, ...vars } = envConfig;
    return vars;
  }
};

module.exports = envConfig;
