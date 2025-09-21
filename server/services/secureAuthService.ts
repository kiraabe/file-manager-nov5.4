import { Request } from "express";
import { User, SecurityAudit, Notification, sequelize } from "../db/connection";
import { Op } from "sequelize";
import crypto from "crypto";
import bcrypt from "bcryptjs";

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
}

class SecureAuthService {
  private static readonly MAX_FAILED_ATTEMPTS = 3;
  private static readonly LOCKOUT_DURATION = 30 * 60 * 1000; // 30 minutes in milliseconds
  private static readonly ADMIN_ALERT_THRESHOLD = 1; // Alert admin after 1 lockout

  /**
   * Secure login with failed attempt tracking and automatic lockout
   */
  static async authenticateUser(
    loginData: LoginAttempt,
    req?: Request,
  ): Promise<LoginResult> {
    const { email, password, ip_address, user_agent } = loginData;

    try {
      // Find user by email
      const user = await User.findOne({
        where: { email: email.toLowerCase().trim() },
      });

      if (!user) {
        // Log failed attempt for non-existent user with enhanced tracking
        await this.logSecurityEvent({
          email,
          event_type: "failed_login",
          details: "Login attempt for non-existent user",
          severity: "medium",
          ip_address,
          user_agent,
        });

        // Also use enhanced login tracking
        if (req) {
          try {
            const { trackLogin } = await import("./loginTrackingService");
            await trackLogin({
              req,
              email,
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
          email,
          event_type: "failed_login",
          details: "Login attempt on disabled account",
          severity: "medium",
          ip_address,
          user_agent,
        });

        // Enhanced tracking for disabled account
        if (req) {
          try {
            const { trackLogin } = await import("./loginTrackingService");
            await trackLogin({
              req,
              userId: user.id,
              email,
              eventType: "failed_login",
              details: "Login attempt on disabled account",
            });
          } catch (error) {
            console.warn("Failed to track disabled account login attempt:", error);
          }
        }

        return {
          success: false,
          message: "Account is disabled. Please contact administrator.",
        };
      }

      // Check if account is currently locked
      if (await this.isAccountLocked(user)) {
        const lockoutRemaining = this.getRemainingLockoutTime(user);

        await this.logSecurityEvent({
          user_id: user.id,
          email,
          event_type: "failed_login",
          details: `Login attempt on locked account. ${Math.ceil(lockoutRemaining / 60000)} minutes remaining`,
          severity: "high",
          ip_address,
          user_agent,
        });

        return {
          success: false,
          message: `Account is temporarily locked. Try again in ${Math.ceil(lockoutRemaining / 60000)} minutes.`,
          accountLocked: true,
          lockoutDuration: lockoutRemaining,
        };
      }

      // Verify password
      const isPasswordValid = await user.comparePassword(password);

      if (!isPasswordValid) {
        return await this.handleFailedLogin(user, ip_address, user_agent, req);
      }

      // Successful login - reset failed attempts
      await this.resetFailedAttempts(user);

      // Update last login time
      await user.update({
        last_login_at: new Date(),
      });

      // Log successful login
      await this.logSecurityEvent({
        user_id: user.id,
        email,
        event_type: "successful_login",
        details: "Successful login",
        severity: "low",
        ip_address,
        user_agent,
      });

      return {
        success: true,
        user: {
          id: user.id,
          name: user.name,
          email: user.email,
          role: user.role,
          department_id: user.department_id,
          status: user.status,
          created_at: user.created_at,
          last_login_at: user.last_login_at,
          force_password_change: user.force_password_change,
        },
        message: "Login successful",
      };
    } catch (error) {
      console.error("Authentication error:", error);

      await this.logSecurityEvent({
        email,
        event_type: "suspicious_activity",
        details: `Authentication system error: ${error instanceof Error ? error.message : "Unknown error"}`,
        severity: "critical",
        ip_address,
        user_agent,
      });

      return {
        success: false,
        message: "Authentication system error. Please try again later.",
      };
    }
  }

  /**
   * Handle failed login attempt
   */
  private static async handleFailedLogin(
    user: any,
    ip_address?: string,
    user_agent?: string,
    req?: Request,
  ): Promise<LoginResult> {
    const currentAttempts = (user.failed_login_attempts || 0) + 1;

    // Admin accounts are exempt from lockout - track attempts for audit but never lock
    if (user.role === 'admin') {
      await user.update({
        failed_login_attempts: currentAttempts,
        last_failed_login: new Date(),
      });

      // Log failed attempt for admin (audit purposes)
      await this.logSecurityEvent({
        user_id: user.id,
        email: user.email,
        event_type: "failed_login",
        details: `Failed login attempt for admin account ${currentAttempts} (admin exempt from lockout)`,
        severity: "high", // Higher severity for admin failed attempts
        ip_address,
        user_agent,
      });

      console.warn(`Failed login attempt for admin account ${user.email} - admin accounts are exempt from lockout`);

      return {
        success: false,
        message: "Invalid email or password.",
        attemptsRemaining: Infinity, // Admin never gets locked
      };
    }

    const attemptsRemaining = this.MAX_FAILED_ATTEMPTS - currentAttempts;

    await user.update({
      failed_login_attempts: currentAttempts,
      last_failed_login: new Date(),
    });

    // Log failed attempt
    await this.logSecurityEvent({
      user_id: user.id,
      email: user.email,
      event_type: "failed_login",
      details: `Failed login attempt ${currentAttempts}/${this.MAX_FAILED_ATTEMPTS}`,
      severity: currentAttempts >= 2 ? "high" : "medium",
      ip_address,
      user_agent,
    });

    // Enhanced tracking for failed login
    if (req) {
      try {
        const { trackLogin } = await import("./loginTrackingService");
        await trackLogin({
          req,
          userId: user.id,
          email: user.email,
          eventType: "failed_login",
          details: `Invalid password attempt ${currentAttempts}/${this.MAX_FAILED_ATTEMPTS}`,
        });
      } catch (error) {
        console.warn("Failed to track failed login attempt:", error);
      }
    }

    // Check if we should lock the account (non-admin only)
    if (currentAttempts >= this.MAX_FAILED_ATTEMPTS) {
      return await this.lockAccount(user, ip_address, user_agent);
    }

    return {
      success: false,
      message: `Invalid email or password. ${attemptsRemaining} attempt${attemptsRemaining !== 1 ? "s" : ""} remaining.`,
      attemptsRemaining,
    };
  }

  /**
   * Lock user account and send admin alert
   */
  private static async lockAccount(
    user: any,
    ip_address?: string,
    user_agent?: string,
  ): Promise<LoginResult> {
    // Admin accounts are exempt from lockout - this should never be called for admins
    if (user.role === 'admin') {
      console.warn(`Attempted to lock admin account ${user.email} - operation blocked for security`);

      // Log the attempt but don't lock
      await this.logSecurityEvent({
        user_id: user.id,
        email: user.email,
        event_type: "lockout_attempt_blocked",
        details: `Attempted to lock admin account - operation blocked due to admin exemption`,
        severity: "critical",
        ip_address,
        user_agent,
      });

      return {
        success: false,
        message: "Invalid email or password.",
        attemptsRemaining: Infinity,
      };
    }

    const lockUntil = new Date(Date.now() + this.LOCKOUT_DURATION);
    const unlockToken = crypto.randomBytes(32).toString("hex");

    await user.update({
      status: "locked",
      locked_at: new Date(),
      locked_until: lockUntil,
      unlock_token: unlockToken,
    });

    // Log account lockout
    await this.logSecurityEvent({
      user_id: user.id,
      email: user.email,
      event_type: "account_locked",
      details: `Account locked due to ${this.MAX_FAILED_ATTEMPTS} failed login attempts. Locked until ${lockUntil.toISOString()}`,
      severity: "critical",
      ip_address,
      user_agent,
    });

    // Send immediate admin alert
    await this.sendAdminAlert(user, ip_address, user_agent);

    return {
      success: false,
      message: `Account has been temporarily locked due to multiple failed login attempts. Please contact your administrator or try again in ${this.LOCKOUT_DURATION / 60000} minutes.`,
      accountLocked: true,
      lockoutDuration: this.LOCKOUT_DURATION,
    };
  }

  /**
   * Send immediate alert to all administrators
   */
  private static async sendAdminAlert(
    user: any,
    ip_address?: string,
    user_agent?: string,
  ): Promise<void> {
    try {
      // Find all admin users
      const adminUsers = await User.findAll({
        where: { role: "admin", status: "active" },
      });

      // Create security alert notification for each admin
      const notifications = adminUsers.map((admin) => ({
        user_id: admin.id,
        title: "🚨 Security Alert: Account Locked",
        message: `User account ${user.email} (${user.name}) has been automatically locked due to multiple failed login attempts.\n\nDetails:\n- User: ${user.name} (${user.email})\n- IP Address: ${ip_address || "Unknown"}\n- Time: ${new Date().toLocaleString()}\n- Action Required: Review security logs and unlock account if legitimate user`,
        type: "security",
        severity: "critical",
        urgent: true,
        is_read: false,
        related_user_id: user.id,
      }));

      // Bulk create notifications
      await Notification.bulkCreate(notifications);

      console.log(
        `🚨 Security alert sent to ${adminUsers.length} administrators for locked account: ${user.email}`,
      );
    } catch (error) {
      console.error("Failed to send admin alert:", error);
    }
  }

  /**
   * Check if account is currently locked
   */
  private static async isAccountLocked(user: any): Promise<boolean> {
    if (user.status !== "locked") return false;
    if (!user.locked_until) return false;

    // Check if lockout period has expired
    if (new Date() >= new Date(user.locked_until)) {
      // Auto-unlock the account
      await this.unlockAccount(user, "automatic");
      return false;
    }

    return true;
  }

  /**
   * Get remaining lockout time in milliseconds
   */
  private static getRemainingLockoutTime(user: any): number {
    if (!user.locked_until) return 0;
    const remaining = new Date(user.locked_until).getTime() - Date.now();
    return Math.max(0, remaining);
  }

  /**
   * Reset failed login attempts after successful login
   */
  private static async resetFailedAttempts(user: any): Promise<void> {
    if (user.failed_login_attempts > 0) {
      await user.update({
        failed_login_attempts: 0,
        last_failed_login: null,
      });
    }
  }

  /**
   * Manually unlock account (admin action)
   */
  static async unlockAccount(
    user: any,
    unlockReason: string = "manual",
    adminUser?: any,
  ): Promise<void> {
    await user.update({
      status: "active",
      failed_login_attempts: 0,
      locked_at: null,
      locked_until: null,
      unlock_token: null,
      last_failed_login: null,
    });

    // Log unlock event
    await this.logSecurityEvent({
      user_id: user.id,
      email: user.email,
      event_type: "account_unlocked",
      details: `Account unlocked (${unlockReason})${adminUser ? ` by admin ${adminUser.name} (${adminUser.email})` : ""}`,
      severity: "medium",
    });

    console.log(`✅ Account unlocked: ${user.email} (${unlockReason})`);
  }

  /**
   * Log security events to audit trail
   */
  private static async logSecurityEvent(eventData: {
    user_id?: string;
    email: string;
    event_type:
      | "failed_login"
      | "successful_login"
      | "account_locked"
      | "account_unlocked"
      | "suspicious_activity";
    details?: string;
    severity: "low" | "medium" | "high" | "critical";
    ip_address?: string;
    user_agent?: string;
  }): Promise<void> {
    try {
      await SecurityAudit.create(eventData);
    } catch (error) {
      console.error("Failed to log security event:", error);
    }
  }

  /**
   * Get security audit logs (admin only)
   */
  static async getSecurityAuditLogs(
    page: number = 1,
    limit: number = 50,
    filters?: {
      event_type?: string;
      severity?: string;
      email?: string;
      startDate?: Date;
      endDate?: Date;
    },
  ) {
    try {
      const where: any = {};

      if (filters?.event_type) where.event_type = filters.event_type;
      if (filters?.severity) where.severity = filters.severity;
      if (filters?.email) where.email = { [Op.like]: `%${filters.email}%` };
      if (filters?.startDate && filters?.endDate) {
        where.created_at = {
          [Op.between]: [filters.startDate, filters.endDate],
        };
      }

      const offset = (page - 1) * limit;

      const { count, rows } = await SecurityAudit.findAndCountAll({
        where,
        order: [["created_at", "DESC"]],
        limit,
        offset,
      });

      return {
        logs: rows,
        pagination: {
          currentPage: page,
          totalPages: Math.ceil(count / limit),
          totalItems: count,
          itemsPerPage: limit,
        },
      };
    } catch (error) {
      console.error("Failed to get security audit logs:", error);
      throw error;
    }
  }

  /**
   * Get security audit summary statistics (admin only)
   */
  static async getSecurityAuditSummary() {
    try {
      const today = new Date();
      today.setHours(0, 0, 0, 0);

      // Total events
      const totalEvents = await SecurityAudit.count();

      // Events today
      const eventsToday = await SecurityAudit.count({
        where: {
          created_at: {
            [Op.gte]: today,
          },
        },
      });

      // High and critical events
      const highSeverityEvents = await SecurityAudit.count({
        where: {
          severity: {
            [Op.in]: ["high", "critical"],
          },
        },
      });

      const criticalEvents = await SecurityAudit.count({
        where: {
          severity: "critical",
        },
      });

      // Unique users and IPs
      const uniqueUsers = await SecurityAudit.count({
        distinct: true,
        col: "email",
      });

      const uniqueIps = await SecurityAudit.count({
        distinct: true,
        col: "ip_address",
        where: {
          ip_address: {
            [Op.not]: null,
          },
        },
      });

      // Events requiring review (high and critical severity)
      const pendingReviews = await SecurityAudit.count({
        where: {
          severity: {
            [Op.in]: ["high", "critical"],
          },
        },
      });

      // Event type breakdown
      const eventTypeBreakdown = await SecurityAudit.findAll({
        attributes: [
          "event_type",
          [sequelize.fn("COUNT", sequelize.col("event_type")), "count"],
        ],
        group: ["event_type"],
        raw: true,
      });

      const eventTypes: { [key: string]: number } = {};
      eventTypeBreakdown.forEach((item: any) => {
        eventTypes[item.event_type] = parseInt(item.count);
      });

      // Severity breakdown
      const severityBreakdown = await SecurityAudit.findAll({
        attributes: [
          "severity",
          [sequelize.fn("COUNT", sequelize.col("severity")), "count"],
        ],
        group: ["severity"],
        raw: true,
      });

      const severityBreakdownMap: { [key: string]: number } = {};
      severityBreakdown.forEach((item: any) => {
        severityBreakdownMap[item.severity] = parseInt(item.count);
      });

      // Calculate average risk score (mapping severity to scores)
      const severityScores = { low: 25, medium: 50, high: 75, critical: 90 };
      let totalScore = 0;
      let totalScoredEvents = 0;

      Object.entries(severityBreakdownMap).forEach(([severity, count]) => {
        const score =
          severityScores[severity as keyof typeof severityScores] || 50;
        totalScore += score * count;
        totalScoredEvents += count;
      });

      const avgRiskScore =
        totalScoredEvents > 0 ? Math.round(totalScore / totalScoredEvents) : 0;

      return {
        total_events: totalEvents,
        events_today: eventsToday,
        high_severity_events: highSeverityEvents,
        critical_events: criticalEvents,
        unique_users: uniqueUsers,
        unique_ips: uniqueIps,
        pending_reviews: pendingReviews,
        avg_risk_score: avgRiskScore,
        event_types: eventTypes,
        severity_breakdown: severityBreakdownMap,
      };
    } catch (error) {
      console.error("Failed to get security audit summary:", error);
      throw error;
    }
  }
}

export default SecureAuthService;
