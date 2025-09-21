import { User, SecurityAudit, Notification, sequelize } from "../db/connection";
import { Op } from "sequelize";
import crypto from "crypto";
import bcrypt from "bcryptjs";
import RedisSecurityService from "./redisSecurityService";
import { SecurityEvent } from "../models/SecurityEvent";

interface LoginAttempt {
  email: string;
  password: string;
  ip_address?: string;
  user_agent?: string;
}

interface LoginResult {
  success: boolean;
  user?: any;
  message: string;
  accountLocked?: boolean;
  attemptsRemaining?: number;
  lockoutDuration?: number;
  lockedUntil?: Date;
}

interface SecurityConfig {
  MAX_FAILED_ATTEMPTS: number;
  LOCKOUT_DURATION_MINUTES: number;
  IP_BLOCK_THRESHOLD: number;
  IP_BLOCK_DURATION_MINUTES: number;
}

class EnhancedSecureAuthService {
  private static redisService = RedisSecurityService.getInstance();
  
  // Production-ready security configuration
  private static readonly CONFIG: SecurityConfig = {
    MAX_FAILED_ATTEMPTS: 5,
    LOCKOUT_DURATION_MINUTES: 30,
    IP_BLOCK_THRESHOLD: 15,
    IP_BLOCK_DURATION_MINUTES: 60,
  };

  /**
   * Enhanced authentication with Redis-based daily counters and database lock status
   */
  static async authenticateUser(
    loginData: LoginAttempt,
    req?: Request,
  ): Promise<LoginResult> {
    const { email, password, ip_address, user_agent } = loginData;
    const userEmail = email.toLowerCase().trim();

    try {
      // Check if IP is blocked
      if (ip_address && await this.redisService.isIPBlocked(ip_address)) {
        await this.logSecurityEvent({
          email: userEmail,
          event_type: "failed_login",
          details: "Login attempt from blocked IP address",
          severity: "high",
          ip_address,
          user_agent,
        });

        return {
          success: false,
          message: "Access temporarily restricted. Please try again later.",
        };
      }

      // Check if IP is suspicious
      if (ip_address && await this.redisService.isIPSuspicious(ip_address)) {
        await this.logSecurityEvent({
          email: userEmail,
          event_type: "suspicious_activity",
          details: `Suspicious IP ${ip_address} attempting login`,
          severity: "high",
          ip_address,
          user_agent,
        });
      }

      // Find user by email
      const user = await User.findOne({
        where: { email: userEmail },
      });

      if (!user) {
        // Track failed attempt for non-existent user
        if (ip_address) {
          await this.redisService.incrementFailedAttempts('non-existent', ip_address);
        }

        await this.logSecurityEvent({
          email: userEmail,
          event_type: "failed_login",
          details: "Login attempt for non-existent user",
          severity: "medium",
          ip_address,
          user_agent,
        });

        // Enhanced login tracking
        if (req) {
          try {
            const { trackLogin } = await import("./loginTrackingService");
            await trackLogin({
              req,
              email: userEmail,
              eventType: "failed_login",
              details: "Login attempt for non-existent user",
            });
          } catch (error) {
            console.warn("Failed to track login attempt:", error);
          }
        }

        return {
          success: false,
          message: "Invalid email or password",
        };
      }

      // Check if account is disabled
      if (user.status === "disabled") {
        await this.logSecurityEvent({
          user_id: user.id,
          email: userEmail,
          event_type: "failed_login",
          details: "Login attempt on disabled account",
          severity: "medium",
          ip_address,
          user_agent,
        });

        return {
          success: false,
          message: "Account is disabled. Please contact administrator.",
        };
      }

      // CHECK ACCOUNT LOCK STATUS FROM DATABASE
      const lockResult = await this.checkAccountLock(user);
      if (!lockResult.canLogin) {
        return lockResult.result!;
      }

      // GET DAILY FAILED ATTEMPTS FROM REDIS
      const todayFailures = await this.redisService.getFailedAttempts(user.id);

      // Verify password
      const isPasswordValid = await user.comparePassword(password);

      if (!isPasswordValid) {
        return await this.handleFailedLogin(user, todayFailures, ip_address, user_agent, req);
      }

      // SUCCESSFUL LOGIN - RESET ALL COUNTERS
      await this.handleSuccessfulLogin(user, ip_address, user_agent, req);

      return {
        success: true,
        user,
        message: "Login successful",
      };

    } catch (error) {
      console.error("Authentication error:", error);
      await this.logSecurityEvent({
        email: userEmail,
        event_type: "system_error",
        details: `Authentication system error: ${error instanceof Error ? error.message : 'Unknown error'}`,
        severity: "critical",
        ip_address,
        user_agent,
      });

      return {
        success: false,
        message: "Authentication service temporarily unavailable. Please try again.",
      };
    }
  }

  /**
   * Check account lock status with timezone-aware datetime handling
   */
  private static async checkAccountLock(user: any): Promise<{
    canLogin: boolean;
    result?: LoginResult;
  }> {
    // Check database lock status (admin accounts exempt from lockout)
    if (user.role !== 'admin' && user.locked_until) {
      const now = new Date();
      const lockUntil = new Date(user.locked_until);

      if (lockUntil > now) {
        // Account is still locked
        const remainingMs = lockUntil.getTime() - now.getTime();
        const remainingMinutes = Math.ceil(remainingMs / 60000);

        await this.logSecurityEvent({
          user_id: user.id,
          email: user.email,
          event_type: "failed_login",
          details: `Login attempt on locked account. ${remainingMinutes} minutes remaining`,
          severity: "high",
        });

        return {
          canLogin: false,
          result: {
            success: false,
            message: `Account locked until ${lockUntil.toLocaleString('en-US', {
              timeZone: 'UTC',
              year: 'numeric',
              month: 'short',
              day: 'numeric',
              hour: '2-digit',
              minute: '2-digit',
              timeZoneName: 'short'
            })}`,
            accountLocked: true,
            lockoutDuration: remainingMs,
            lockedUntil: lockUntil,
          }
        };
      } else {
        // Lock has expired, auto-unlock
        await this.unlockAccount(user.id);
      }
    }

    return { canLogin: true };
  }

  /**
   * Handle failed login with Redis daily counter + database lock logic
   */
  private static async handleFailedLogin(
    user: any,
    currentTodayFailures: number,
    ip_address?: string,
    user_agent?: string,
    req?: Request
  ): Promise<LoginResult> {
    
    // INCREMENT REDIS DAILY COUNTER
    const newTodayFailures = await this.redisService.incrementFailedAttempts(user.id, ip_address);
    
    // UPDATE DATABASE FAILED ATTEMPTS (for backward compatibility)
    const newDbFailures = (user.failed_login_attempts || 0) + 1;
    await user.update({
      failed_login_attempts: newDbFailures,
      last_failed_login: new Date(),
    });

    // CALCULATE REMAINING ATTEMPTS
    const attemptsRemaining = Math.max(0, this.CONFIG.MAX_FAILED_ATTEMPTS - newTodayFailures);

    // CHECK IF ACCOUNT SHOULD BE LOCKED (admin accounts exempt)
    if (user.role !== 'admin' && newTodayFailures >= this.CONFIG.MAX_FAILED_ATTEMPTS) {
      await this.lockAccount(user, ip_address, user_agent);

      return {
        success: false,
        message: `Account locked due to too many failed attempts. Locked until ${this.calculateLockUntil().toLocaleString('en-US', {
          timeZone: 'UTC',
          year: 'numeric',
          month: 'short',
          day: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
          timeZoneName: 'short'
        })}`,
        accountLocked: true,
        lockoutDuration: this.CONFIG.LOCKOUT_DURATION_MINUTES * 60 * 1000,
        lockedUntil: this.calculateLockUntil(),
      };
    }

    // Log failed attempt
    await this.logSecurityEvent({
      user_id: user.id,
      email: user.email,
      event_type: "failed_login",
      details: `Failed login attempt. ${attemptsRemaining} attempts remaining today`,
      severity: attemptsRemaining <= 1 ? "high" : "medium",
      ip_address,
      user_agent,
    });

    // Enhanced security event logging with precise timestamps
    if (req) {
      await SecurityEvent.logFailedLogin({
        email: user.email,
        req,
        reason: "invalid_credentials",
        attemptCount: newTodayFailures
      });
    }

    // Enhanced tracking
    if (req) {
      try {
        const { trackLogin } = await import("./loginTrackingService");
        await trackLogin({
          req,
          userId: user.id,
          email: user.email,
          eventType: "failed_login",
          details: `Failed login attempt. ${attemptsRemaining} attempts remaining today`,
        });
      } catch (error) {
        console.warn("Failed to track failed login attempt:", error);
      }
    }

    // Block IP if too many failures
    if (ip_address) {
      const ipFailures = await this.redisService.getIPFailedAttempts(ip_address);
      if (ipFailures >= this.CONFIG.IP_BLOCK_THRESHOLD) {
        await this.redisService.blockIPTemporarily(ip_address, this.CONFIG.IP_BLOCK_DURATION_MINUTES);
        
        await this.logSecurityEvent({
          user_id: user.id,
          email: user.email,
          event_type: "suspicious_activity",
          details: `IP ${ip_address} blocked due to ${ipFailures} failed attempts`,
          severity: "critical",
          ip_address,
          user_agent,
        });
      }
    }

    return {
      success: false,
      message: `Invalid credentials (${attemptsRemaining} attempts remaining today)`,
      attemptsRemaining,
    };
  }

  /**
   * Handle successful login - reset all counters
   */
  private static async handleSuccessfulLogin(
    user: any,
    ip_address?: string,
    user_agent?: string,
    req?: Request
  ): Promise<void> {
    
    // RESET REDIS DAILY COUNTER
    await this.redisService.resetFailedAttempts(user.id);
    
    // RESET DATABASE COUNTERS
    await user.update({
      failed_login_attempts: 0,
      last_failed_login: null,
      last_login_at: new Date(),
    });

    // Log successful login to SecurityAudit
    await this.logSecurityEvent({
      user_id: user.id,
      email: user.email,
      event_type: "successful_login",
      details: "Successful login",
      severity: "low",
      ip_address,
      user_agent,
    });

    // Enhanced security event logging with precise timestamps
    if (req) {
      await SecurityEvent.logSuccessfulLogin({
        userId: user.id,
        email: user.email,
        req,
        sessionInfo: {
          resetCounters: true,
          previousFailures: user.failed_login_attempts || 0
        }
      });
    }

    // Enhanced tracking
    if (req) {
      try {
        const { trackLogin } = await import("./loginTrackingService");
        await trackLogin({
          req,
          userId: user.id,
          email: user.email,
          eventType: "successful_login",
          details: "Successful login",
        });
      } catch (error) {
        console.warn("Failed to track successful login:", error);
      }
    }
  }

  /**
   * Lock account in database with timezone-aware datetime
   * Admin accounts are exempt from lockout for system accessibility
   */
  private static async lockAccount(user: any, ip_address?: string, user_agent?: string): Promise<void> {
    // Admin accounts cannot be locked to ensure system accessibility
    if (user.role === 'admin') {
      console.warn(`Enhanced Security: Attempted to lock admin account ${user.email} - operation blocked for security`);
      return;
    }

    const lockUntil = this.calculateLockUntil();

    await user.update({
      status: "locked",
      locked_at: new Date(),
      locked_until: lockUntil,
    });

    // Track in Redis metrics
    await this.redisService.incrementLockedAccounts();

    // Log lockout event
    await this.logSecurityEvent({
      user_id: user.id,
      email: user.email,
      event_type: "account_lockout",
      details: `Account locked until ${lockUntil.toISOString()} due to failed login attempts`,
      severity: "high",
      ip_address,
      user_agent,
    });

    // Enhanced security event logging for account lockout
    await SecurityEvent.logAccountLocked({
      userId: user.id,
      email: user.email,
      req: {} as any, // We don't have req context in lockAccount method
      lockReason: "excessive_failed_login_attempts",
      lockDuration: this.CONFIG.LOCKOUT_DURATION_MINUTES
    });

    // Send admin notification for account lockout
    try {
      await this.sendAdminLockoutAlert(user, lockUntil);
    } catch (error) {
      console.warn("Failed to send admin lockout alert:", error);
    }
  }

  /**
   * Unlock account and reset counters
   */
  private static async unlockAccount(userId: string): Promise<void> {
    await User.update(
      {
        status: "active",
        locked_at: null,
        locked_until: null,
        failed_login_attempts: 0,
      },
      { where: { id: userId } }
    );

    // Track in Redis metrics
    await this.redisService.decrementLockedAccounts();

    // Log unlock event
    await this.logSecurityEvent({
      user_id: userId,
      event_type: "account_unlocked",
      details: "Account automatically unlocked after lockout period expired",
      severity: "low",
    });
  }

  /**
   * Calculate lock until time with timezone awareness
   */
  private static calculateLockUntil(): Date {
    const now = new Date();
    return new Date(now.getTime() + (this.CONFIG.LOCKOUT_DURATION_MINUTES * 60 * 1000));
  }

  /**
   * Get security metrics for admin dashboard
   */
  static async getSecurityMetrics(): Promise<any> {
    try {
      // Get Redis metrics
      const redisMetrics = await this.redisService.getTodaySecurityMetrics();
      
      // Get database metrics
      const totalLockedAccounts = await User.count({
        where: {
          status: "locked",
          locked_until: {
            [Op.gt]: new Date(),
          }
        }
      });

      const totalFailedAttemptsAllTime = await SecurityAudit.count({
        where: {
          event_type: "failed_login",
          created_at: {
            [Op.gte]: new Date(new Date().setHours(0, 0, 0, 0)),
          }
        }
      });

      return {
        failedAttemptsToday: redisMetrics.failedAttemptsToday || totalFailedAttemptsAllTime,
        lockedAccountsCount: totalLockedAccounts,
        suspiciousIPs: redisMetrics.suspiciousIPs,
        redisHealthy: await this.redisService.healthCheck(),
      };
    } catch (error) {
      console.error("Error getting security metrics:", error);
      return {
        failedAttemptsToday: 0,
        lockedAccountsCount: 0,
        suspiciousIPs: [],
        redisHealthy: false,
      };
    }
  }

  /**
   * Admin function to unlock account manually
   */
  static async adminUnlockAccount(userId: string, adminId: string): Promise<void> {
    await this.unlockAccount(userId);
    
    const user = await User.findByPk(userId);
    if (user) {
      await this.redisService.resetFailedAttempts(userId);
      
      await this.logSecurityEvent({
        user_id: userId,
        event_type: "account_unlocked",
        details: `Account manually unlocked by admin ${adminId}`,
        severity: "medium",
      });
    }
  }

  /**
   * Log security events to database
   */
  private static async logSecurityEvent(eventData: {
    user_id?: string;
    email?: string;
    event_type: string;
    details: string;
    severity: string;
    ip_address?: string;
    user_agent?: string;
  }): Promise<void> {
    try {
      let location: any = null;
      try {
        if (eventData.ip_address) {
          const geo = await (await import('./geolocationService')).default.getGeoLocationEnhanced(eventData.ip_address);
          location = {
            country: geo.country || null,
            region: geo.region || null,
            city: geo.city || null,
            timezone: geo.timezone || null,
            latitude: geo.latitude || null,
            longitude: geo.longitude || null,
            isp: geo.isp || null,
          };
        }
      } catch {}

      await SecurityAudit.create({
        user_id: eventData.user_id || null,
        email: eventData.email || null,
        event_type: eventData.event_type,
        details: eventData.details,
        severity: eventData.severity,
        ip_address: eventData.ip_address || null,
        user_agent: eventData.user_agent || null,
        location,
        created_at: new Date(),
      });
    } catch (error) {
      console.error("Failed to log security event:", error);
    }
  }

  /**
   * Send admin alert for account lockout
   */
  private static async sendAdminLockoutAlert(user: any, lockUntil: Date): Promise<void> {
    try {
      const adminUsers = await User.findAll({
        where: { role: "admin" },
        attributes: ["id"],
      });

      const alertPromises = adminUsers.map(async (admin) => {
        await Notification.create({
          user_id: admin.id,
          title: "Account Lockout Alert",
          message: `User ${user.email} has been locked due to multiple failed login attempts. Locked until ${lockUntil.toLocaleString()}.`,
          type: "security",
          is_read: false,
          related_user_id: user.id,
        });
      });

      await Promise.all(alertPromises);
    } catch (error) {
      console.error("Failed to send admin lockout alerts:", error);
    }
  }

  /**
   * Health check for the security service
   */
  static async healthCheck(): Promise<{
    redis: boolean;
    database: boolean;
    overall: boolean;
  }> {
    try {
      const redisHealthy = await this.redisService.healthCheck();
      
      // Test database connection
      await sequelize.authenticate();
      const databaseHealthy = true;

      return {
        redis: redisHealthy,
        database: databaseHealthy,
        overall: redisHealthy && databaseHealthy,
      };
    } catch (error) {
      return {
        redis: false,
        database: false,
        overall: false,
      };
    }
  }
}

export default EnhancedSecureAuthService;
