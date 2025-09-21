import { Request, Response, NextFunction } from 'express';
import { Op } from 'sequelize';
import { models } from '../db/connection';
import { getClientIP, getUserAgent } from '../utils/activityLogger';

// Configuration constants with defaults
const MAX_FAILED_ATTEMPTS = parseInt(process.env.MAX_FAILED_LOGINS || '5');
const LOCKOUT_DURATION_MINUTES = parseInt(process.env.LOCKOUT_DURATION || '15');
const LOCKOUT_DURATION_MS = LOCKOUT_DURATION_MINUTES * 60 * 1000;

export interface LoginProtectionConfig {
  maxFailedAttempts: number;
  lockoutDurationMinutes: number;
  adminExempt: boolean;
}

export const defaultConfig: LoginProtectionConfig = {
  maxFailedAttempts: MAX_FAILED_ATTEMPTS,
  lockoutDurationMinutes: LOCKOUT_DURATION_MINUTES,
  adminExempt: true
};

/**
 * Enhanced User Model Methods for Login Protection
 */
export class LoginProtectionService {
  
  /**
   * Check if user account is currently locked
   */
  static isAccountLocked(user: any): boolean {
    return user.locked_until && new Date() < new Date(user.locked_until);
  }

  /**
   * Check if user should be exempt from lockout (admins)
   */
  static isExemptFromLockout(user: any): boolean {
    return user.role === 'admin';
  }

  /**
   * Calculate remaining attempts before lockout
   */
  static getRemainingAttempts(user: any, config: LoginProtectionConfig = defaultConfig): number {
    const currentAttempts = user.failed_login_attempts || 0;
    return Math.max(0, config.maxFailedAttempts - currentAttempts);
  }

  /**
   * Calculate lockout expiration time
   */
  static calculateLockoutExpiration(config: LoginProtectionConfig = defaultConfig): Date {
    return new Date(Date.now() + (config.lockoutDurationMinutes * 60 * 1000));
  }

  /**
   * Reset failed login attempts for a user
   */
  static async resetFailedAttempts(user: any): Promise<void> {
    await user.update({
      failed_login_attempts: 0,
      last_failed_login: null,
      locked_at: null,
      locked_until: null
    });
  }

  /**
   * Increment failed login attempts and apply lockout if necessary
   */
  static async incrementFailedAttempts(
    user: any, 
    config: LoginProtectionConfig = defaultConfig
  ): Promise<{
    newAttemptCount: number;
    isLocked: boolean;
    lockoutExpiration?: Date;
    attemptsRemaining: number;
  }> {
    // Admin accounts are exempt from lockout
    if (this.isExemptFromLockout(user)) {
      // Still log the failed attempt for security purposes, but don't lock
      await user.update({
        failed_login_attempts: (user.failed_login_attempts || 0) + 1,
        last_failed_login: new Date()
      });

      return {
        newAttemptCount: user.failed_login_attempts + 1,
        isLocked: false,
        attemptsRemaining: Infinity // Admins have unlimited attempts
      };
    }

    const newAttemptCount = (user.failed_login_attempts || 0) + 1;
    const updateData: any = {
      failed_login_attempts: newAttemptCount,
      last_failed_login: new Date()
    };

    let isLocked = false;
    let lockoutExpiration: Date | undefined;

    // Apply lockout if max attempts reached
    if (newAttemptCount >= config.maxFailedAttempts) {
      isLocked = true;
      lockoutExpiration = this.calculateLockoutExpiration(config);
      updateData.locked_at = new Date();
      updateData.locked_until = lockoutExpiration;
    }

    await user.update(updateData);

    return {
      newAttemptCount,
      isLocked,
      lockoutExpiration,
      attemptsRemaining: Math.max(0, config.maxFailedAttempts - newAttemptCount)
    };
  }

  /**
   * Unlock account if lockout period has expired
   */
  static async unlockExpiredAccounts(): Promise<number> {
    const expiredLockouts = await models.User.findAll({
      where: {
        locked_until: {
          [Op.lt]: new Date()
        }
      }
    });

    let unlockedCount = 0;
    for (const user of expiredLockouts) {
      await this.resetFailedAttempts(user);
      unlockedCount++;
      console.log(`🔓 Auto-unlocked expired account: ${user.email}`);
    }

    return unlockedCount;
  }

  /**
   * Get lockout status information for a user
   */
  static getLockoutInfo(user: any, config: LoginProtectionConfig = defaultConfig): {
    isLocked: boolean;
    attemptsRemaining: number;
    lockoutExpiration?: Date;
    lockoutDurationMs?: number;
    isExempt: boolean;
  } {
    const isExempt = this.isExemptFromLockout(user);
    const isLocked = !isExempt && this.isAccountLocked(user);
    
    let lockoutDurationMs: number | undefined;
    if (isLocked && user.locked_until) {
      lockoutDurationMs = new Date(user.locked_until).getTime() - Date.now();
    }

    return {
      isLocked,
      attemptsRemaining: isExempt ? Infinity : this.getRemainingAttempts(user, config),
      lockoutExpiration: user.locked_until ? new Date(user.locked_until) : undefined,
      lockoutDurationMs,
      isExempt
    };
  }

  /**
   * Log security event for failed login attempt
   */
  static async logFailedAttempt(
    user: any, 
    req: Request, 
    attemptInfo: { newAttemptCount: number; isLocked: boolean; lockoutExpiration?: Date }
  ): Promise<void> {
    const ip = getClientIP(req);
    const userAgent = getUserAgent(req);

    // Log to file activities for tracking
    try {
      await models.FileActivity.create({
        user_id: user.id,
        action: attemptInfo.isLocked ? 'account_locked' : 'failed_login',
        ip_address: ip,
        user_agent: userAgent,
        details: JSON.stringify({
          email: user.email,
          attempt_count: attemptInfo.newAttemptCount,
          locked: attemptInfo.isLocked,
          lockout_expiration: attemptInfo.lockoutExpiration?.toISOString(),
          admin_exempt: this.isExemptFromLockout(user),
          timestamp: new Date().toISOString()
        })
      });
    } catch (error) {
      console.error('Failed to log security event:', error);
    }

    // Console logging for immediate monitoring
    if (attemptInfo.isLocked) {
      console.warn(`🔒 ACCOUNT LOCKED: ${user.email} after ${attemptInfo.newAttemptCount} failed attempts from ${ip}`);
    } else if (attemptInfo.newAttemptCount > 2) {
      console.warn(`⚠️ MULTIPLE FAILED ATTEMPTS: ${user.email} (${attemptInfo.newAttemptCount}/${MAX_FAILED_ATTEMPTS}) from ${ip}`);
    }
  }

  /**
   * Log successful login and reset attempts
   */
  static async logSuccessfulLogin(user: any, req: Request): Promise<void> {
    const ip = getClientIP(req);
    const userAgent = getUserAgent(req);

    // Reset failed attempts on successful login
    await this.resetFailedAttempts(user);

    // Update last login time
    await user.update({
      last_login_at: new Date()
    });

    // Log successful login
    try {
      await models.FileActivity.create({
        user_id: user.id,
        action: 'successful_login',
        ip_address: ip,
        user_agent: userAgent,
        details: JSON.stringify({
          email: user.email,
          login_time: new Date().toISOString(),
          reset_failed_attempts: true
        })
      });
    } catch (error) {
      console.error('Failed to log successful login:', error);
    }

    console.log(`✅ Successful login: ${user.email} from ${ip}`);
  }
}

/**
 * Middleware to automatically unlock expired accounts
 */
export const autoUnlockExpiredAccounts = async (
  req: Request, 
  res: Response, 
  next: NextFunction
): Promise<void> => {
  try {
    // Only run this check on login attempts to avoid unnecessary database queries
    if (req.path.includes('/login') || req.path.includes('/auth')) {
      await LoginProtectionService.unlockExpiredAccounts();
    }
    next();
  } catch (error) {
    console.error('Auto-unlock middleware error:', error);
    next(); // Continue even if unlock fails
  }
};

/**
 * Validation middleware for login protection configuration
 */
export const validateLoginProtectionConfig = (): void => {
  const maxAttempts = MAX_FAILED_ATTEMPTS;
  const lockoutDuration = LOCKOUT_DURATION_MINUTES;

  if (maxAttempts < 1 || maxAttempts > 20) {
    console.warn(`⚠️ MAX_FAILED_LOGINS should be between 1-20, current value: ${maxAttempts}`);
  }

  if (lockoutDuration < 1 || lockoutDuration > 1440) { // Max 24 hours
    console.warn(`⚠️ LOCKOUT_DURATION should be between 1-1440 minutes, current value: ${lockoutDuration}`);
  }

  console.log(`🔐 Login Protection Config: ${maxAttempts} max attempts, ${lockoutDuration} minute lockout`);
};

// Initialize configuration validation
validateLoginProtectionConfig();

export default LoginProtectionService;
