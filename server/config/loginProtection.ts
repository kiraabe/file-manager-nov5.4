/**
 * Login Protection Configuration
 * 
 * This file contains configuration settings for the secure login protection system.
 * The system protects against brute force attacks by temporarily locking accounts
 * after multiple failed login attempts.
 */

export interface LoginProtectionConfig {
  // Maximum number of failed login attempts before account lockout
  maxFailedAttempts: number;
  
  // Duration of account lockout in minutes
  lockoutDurationMinutes: number;
  
  // Whether admin accounts are exempt from lockout (recommended: true)
  adminExemptFromLockout: boolean;
  
  // Whether to automatically unlock accounts when lockout period expires
  autoUnlockExpiredAccounts: boolean;
  
  // Interval for checking and unlocking expired accounts (in minutes)
  unlockCheckIntervalMinutes: number;
}

// Default configuration values
export const DEFAULT_CONFIG: LoginProtectionConfig = {
  maxFailedAttempts: 5,
  lockoutDurationMinutes: 15,
  adminExemptFromLockout: true,
  autoUnlockExpiredAccounts: true,
  unlockCheckIntervalMinutes: 5
};

/**
 * Get configuration from environment variables with fallbacks
 */
export function getLoginProtectionConfig(): LoginProtectionConfig {
  return {
    maxFailedAttempts: parseInt(process.env.MAX_FAILED_LOGINS || '5'),
    lockoutDurationMinutes: parseInt(process.env.LOCKOUT_DURATION || '15'),
    adminExemptFromLockout: process.env.ADMIN_LOCKOUT_EXEMPT !== 'false', // Default true
    autoUnlockExpiredAccounts: process.env.AUTO_UNLOCK_EXPIRED !== 'false', // Default true
    unlockCheckIntervalMinutes: parseInt(process.env.UNLOCK_CHECK_INTERVAL || '5')
  };
}

/**
 * Validate configuration values
 */
export function validateConfig(config: LoginProtectionConfig): string[] {
  const errors: string[] = [];

  if (config.maxFailedAttempts < 1 || config.maxFailedAttempts > 50) {
    errors.push('maxFailedAttempts must be between 1 and 50');
  }

  if (config.lockoutDurationMinutes < 1 || config.lockoutDurationMinutes > 1440) {
    errors.push('lockoutDurationMinutes must be between 1 and 1440 (24 hours)');
  }

  if (config.unlockCheckIntervalMinutes < 1 || config.unlockCheckIntervalMinutes > 60) {
    errors.push('unlockCheckIntervalMinutes must be between 1 and 60');
  }

  return errors;
}

/**
 * Initialize and validate configuration
 */
export function initializeLoginProtectionConfig(): LoginProtectionConfig {
  const config = getLoginProtectionConfig();
  const errors = validateConfig(config);

  if (errors.length > 0) {
    console.error('❌ Login Protection Configuration Errors:');
    errors.forEach(error => console.error(`   - ${error}`));
    console.error('   Using default values where possible...');
    
    // Return default config if validation fails
    return DEFAULT_CONFIG;
  }

  console.log('🔐 Login Protection Configuration:');
  console.log(`   Max Failed Attempts: ${config.maxFailedAttempts}`);
  console.log(`   Lockout Duration: ${config.lockoutDurationMinutes} minutes`);
  console.log(`   Admin Exemption: ${config.adminExemptFromLockout ? 'Enabled' : 'Disabled'}`);
  console.log(`   Auto Unlock: ${config.autoUnlockExpiredAccounts ? 'Enabled' : 'Disabled'}`);
  console.log(`   Check Interval: ${config.unlockCheckIntervalMinutes} minutes`);

  return config;
}

/**
 * Security recommendations
 */
export const SECURITY_RECOMMENDATIONS = {
  production: {
    maxFailedAttempts: 5,
    lockoutDurationMinutes: 15,
    adminExemptFromLockout: true,
    note: 'Recommended settings for production environments'
  },
  development: {
    maxFailedAttempts: 10,
    lockoutDurationMinutes: 5,
    adminExemptFromLockout: true,
    note: 'More lenient settings for development/testing'
  },
  highSecurity: {
    maxFailedAttempts: 3,
    lockoutDurationMinutes: 30,
    adminExemptFromLockout: true,
    note: 'Stricter settings for high-security environments'
  }
};

// Environment variables documentation
export const ENV_DOCUMENTATION = `
# Login Protection Environment Variables
# 
# MAX_FAILED_LOGINS=5          # Number of failed attempts before lockout (default: 5)
# LOCKOUT_DURATION=15          # Lockout duration in minutes (default: 15)
# ADMIN_LOCKOUT_EXEMPT=true    # Whether admins are exempt from lockout (default: true)
# AUTO_UNLOCK_EXPIRED=true     # Auto-unlock expired accounts (default: true)
# UNLOCK_CHECK_INTERVAL=5      # Check interval for expired locks in minutes (default: 5)
#
# Security Notes:
# - Admin exemption is recommended to prevent administrative lockout
# - Lockout duration should balance security with user experience
# - Consider your organization's security policies when setting values
`;

export default {
  getConfig: getLoginProtectionConfig,
  validateConfig,
  initializeConfig: initializeLoginProtectionConfig,
  DEFAULT_CONFIG,
  SECURITY_RECOMMENDATIONS,
  ENV_DOCUMENTATION
};
