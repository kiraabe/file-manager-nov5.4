import { User, UserActivity } from "../db/connection";
import {
  generateSecurePassword,
  validatePasswordStrength,
  hashPassword,
  generatePasswordResetToken,
  generateVerificationCode,
  PASSWORD_CONFIG,
} from "../utils/passwordSecurity";
import { Request } from "express";
import bcrypt from "bcryptjs";

interface CreateUserSecureOptions {
  name: string;
  email: string;
  department_id: string;
  role: "admin" | "user";
  send_email?: boolean;
  force_password_change?: boolean;
  custom_password?: string;
  created_by: string;
  ip_address?: string;
  user_agent?: string;
}

interface PasswordResetOptions {
  user_id: string;
  initiated_by: string;
  send_email?: boolean;
  require_old_password?: boolean;
  ip_address?: string;
  user_agent?: string;
}

interface UserSecurityLog {
  user_id: string;
  action: string;
  details: string;
  ip_address?: string;
  user_agent?: string;
  initiated_by: string;
  success: boolean;
  metadata?: Record<string, any>;
}

export class UserSecurityService {
  /**
   * Create a new user with enhanced security
   */
  static async createUserSecure(options: CreateUserSecureOptions): Promise<{
    success: boolean;
    user?: any;
    password?: string;
    errors?: string[];
    security_log?: UserSecurityLog;
  }> {
    const errors: string[] = [];

    try {
      // Input validation
      if (!options.name?.trim()) {
        errors.push("Name is required");
      }

      if (!options.email?.trim()) {
        errors.push("Email is required");
      } else {
        // Enhanced email validation
        const emailRegex =
          /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)*$/;
        if (!emailRegex.test(options.email)) {
          errors.push("Invalid email format");
        }

        // Check for email already exists
        const existingUser = await User.findOne({
          where: { email: options.email.toLowerCase().trim() },
        });
        if (existingUser) {
          errors.push("Email address is already registered");
        }
      }

      if (!options.department_id) {
        errors.push("Department is required");
      }

      // Role validation with enhanced security
      const allowedRoles = ["user", "dept_manager", "admin"];
      if (!allowedRoles.includes(options.role)) {
        errors.push("Invalid role specified");
      }

      if (errors.length > 0) {
        return { success: false, errors };
      }

      // Generate or validate password
      let password: string;
      let passwordValidation;

      if (options.custom_password) {
        password = options.custom_password;
        passwordValidation = validatePasswordStrength(password);

        if (!passwordValidation.isValid) {
          errors.push("Custom password does not meet security requirements:");
          errors.push(...passwordValidation.errors);
          return { success: false, errors };
        }
      } else {
        // Generate secure password
        password = generateSecurePassword(14, {
          excludeAmbiguous: true,
        });
        passwordValidation = validatePasswordStrength(password);

        // Ensure generated password meets requirements
        if (!passwordValidation.isValid) {
          // Try again with different parameters
          password = generateSecurePassword(16, {
            excludeAmbiguous: false,
          });
          passwordValidation = validatePasswordStrength(password);
        }
      }

      // Don't hash password here - let User model hooks handle it
      // The User model has beforeCreate hooks that will hash the password

      // Hash the password before creating the user
      const saltRounds = 12;
      const password_hash = await bcrypt.hash(password, saltRounds);

      // Create user with security metadata
      const userData = {
        name: options.name.trim(),
        email: options.email.toLowerCase().trim(),
        password_hash: password_hash,
        department_id: parseInt(options.department_id),
        role: options.role,
        status: "active" as const,
        storage_limit: 10737418240, // 10GB default
        failed_login_attempts: 0,
        last_failed_login: null,
        locked_at: null,
        locked_until: null,
        unlock_token: null,
        force_password_change: true, // Force new users to change password on first login
      };

      const user = await User.create(userData);

      // Log security event
      const securityLog: UserSecurityLog = {
        user_id: user.id,
        action: "user_created",
        details: `User account created by ${options.created_by}`,
        ip_address: options.ip_address,
        user_agent: options.user_agent,
        initiated_by: options.created_by,
        success: true,
        metadata: {
          email: user.email,
          role: user.role,
          department_id: user.department_id,
          password_strength_score: passwordValidation.score,
          email_sent: options.send_email,
        },
      };

      await this.logSecurityEvent(securityLog);

      // Log user activity
      await this.logUserActivity({
        target_user_id: user.id,
        performed_by: options.created_by,
        action: "created",
        details: `User account created with ${user.role} role`,
        changes: {
          name: user.name,
          email: user.email,
          role: user.role,
          department_id: user.department_id,
        },
        ip_address: options.ip_address,
        user_agent: options.user_agent,
      });

      return {
        success: true,
        user: {
          id: user.id,
          name: user.name,
          email: user.email,
          role: user.role,
          status: user.status,
          department_id: user.department_id,
          created_at: user.created_at,
        },
        password: password,
        security_log: securityLog,
      };
    } catch (error) {
      console.error("Error in createUserSecure:", error);
      console.error("Error details:", {
        message: error.message,
        stack: error.stack,
        name: error.name,
        options: {
          name: options.name,
          email: options.email,
          department_id: options.department_id,
          role: options.role
        }
      });

      // Determine more specific error messages
      let userFriendlyError = "Failed to create user due to internal error";
      if (error.message?.includes("department_id")) {
        userFriendlyError = "Invalid department selected";
      } else if (error.message?.includes("email")) {
        userFriendlyError = "Email validation failed";
      } else if (error.message?.includes("validation")) {
        userFriendlyError = "User data validation failed";
      }

      const securityLog: UserSecurityLog = {
        user_id: "unknown",
        action: "user_creation_failed",
        details: `Failed to create user: ${error.message}`,
        ip_address: options.ip_address,
        user_agent: options.user_agent,
        initiated_by: options.created_by,
        success: false,
        metadata: {
          email: options.email,
          error: error.message,
          error_type: error.name,
        },
      };

      await this.logSecurityEvent(securityLog);

      return {
        success: false,
        errors: [userFriendlyError],
        security_log: securityLog,
      };
    }
  }

  /**
   * Secure password reset
   */
  static async resetPasswordSecure(options: PasswordResetOptions): Promise<{
    success: boolean;
    password?: string;
    errors?: string[];
    security_log?: UserSecurityLog;
  }> {
    try {
      const user = await User.findByPk(options.user_id);
      if (!user) {
        const securityLog: UserSecurityLog = {
          user_id: options.user_id,
          action: "password_reset_failed",
          details: "User not found",
          ip_address: options.ip_address,
          user_agent: options.user_agent,
          initiated_by: options.initiated_by,
          success: false,
        };

        await this.logSecurityEvent(securityLog);
        return { success: false, errors: ["User not found"] };
      }

      // Generate new secure password
      const newPassword = generateSecurePassword(14, {
        excludeAmbiguous: true,
      });

      const passwordValidation = validatePasswordStrength(newPassword);

      // Hash the password manually since the model might not have hooks
      const saltRounds = 12;
      const hashedPassword = await bcrypt.hash(newPassword, saltRounds);

      // Update user password with proper field name
      await user.update({
        password_hash: hashedPassword, // Use correct field name from model
        force_password_change: true, // Force user to change password on next login
        failed_login_attempts: 0, // Reset failed login attempts
        locked_at: null, // Clear any locks
        locked_until: null,
        unlock_token: null
      });

      // Log security event
      const securityLog: UserSecurityLog = {
        user_id: user.id,
        action: "password_reset",
        details: `Password reset by ${options.initiated_by}`,
        ip_address: options.ip_address,
        user_agent: options.user_agent,
        initiated_by: options.initiated_by,
        success: true,
        metadata: {
          user_email: user.email,
          password_strength_score: passwordValidation.score,
          email_sent: options.send_email,
        },
      };

      await this.logSecurityEvent(securityLog);

      // Log user activity
      await this.logUserActivity({
        target_user_id: user.id,
        performed_by: options.initiated_by,
        action: "password_reset",
        details: `Password reset initiated by ${options.initiated_by}`,
        changes: {
          password_strength_score: passwordValidation.score,
          force_password_change: true,
        },
        ip_address: options.ip_address,
        user_agent: options.user_agent,
      });

      return {
        success: true,
        password: newPassword,
        security_log: securityLog,
      };
    } catch (error) {
      console.error("Error in resetPasswordSecure:", error);

      const securityLog: UserSecurityLog = {
        user_id: options.user_id,
        action: "password_reset_failed",
        details: `Password reset failed: ${error.message}`,
        ip_address: options.ip_address,
        user_agent: options.user_agent,
        initiated_by: options.initiated_by,
        success: false,
      };

      await this.logSecurityEvent(securityLog);

      return {
        success: false,
        errors: ["Failed to reset password due to internal error"],
        security_log: securityLog,
      };
    }
  }

  /**
   * Log security events (in production, this would go to a security audit log)
   */
  static async logSecurityEvent(log: UserSecurityLog): Promise<void> {
    try {
      console.log("🔒 SECURITY EVENT:", {
        timestamp: new Date().toISOString(),
        user_id: log.user_id,
        action: log.action,
        success: log.success,
        initiated_by: log.initiated_by,
        ip_address: log.ip_address,
        details: log.details,
        metadata: log.metadata,
      });

      // In production, send to security audit service
      // await SecurityAuditService.log(log);
    } catch (error) {
      console.error("Failed to log security event:", error);
    }
  }

  /**
   * Log user activity
   */
  static async logUserActivity(activity: {
    target_user_id: string;
    performed_by: string;
    action: string;
    details: string;
    changes?: any;
    ip_address?: string;
    user_agent?: string;
  }): Promise<void> {
    try {
      await UserActivity.create({
        target_user_id: activity.target_user_id,
        performed_by: activity.performed_by,
        action: activity.action,
        details: activity.details,
        changes: activity.changes ? JSON.stringify(activity.changes) : null,
        ip_address: activity.ip_address,
        user_agent: activity.user_agent,
      });
    } catch (error) {
      console.error("Failed to log user activity:", error);
    }
  }

  /**
   * Validate user access and security status
   */
  static async validateUserSecurity(userId: string): Promise<{
    isValid: boolean;
    issues: string[];
    recommendations: string[];
  }> {
    try {
      const user = await User.findByPk(userId);
      if (!user) {
        return {
          isValid: false,
          issues: ["User not found"],
          recommendations: [],
        };
      }

      const issues: string[] = [];
      const recommendations: string[] = [];

      // Check account status
      if (user.status === "disabled") {
        issues.push("Account is disabled");
      }

      // Check password age (if we have the field)
      if (user.last_password_change) {
        const daysSinceChange = Math.floor(
          (Date.now() - new Date(user.last_password_change).getTime()) /
            (1000 * 60 * 60 * 24),
        );

        if (daysSinceChange > PASSWORD_CONFIG.MAX_PASSWORD_AGE_DAYS) {
          issues.push("Password is expired and must be changed");
        } else if (
          daysSinceChange >
          PASSWORD_CONFIG.MAX_PASSWORD_AGE_DAYS - 14
        ) {
          recommendations.push(
            "Password will expire soon, consider changing it",
          );
        }
      }

      // Check failed login attempts
      if (user.failed_login_attempts >= PASSWORD_CONFIG.LOCKOUT_ATTEMPTS) {
        issues.push("Account is locked due to too many failed login attempts");
      }

      return {
        isValid: issues.length === 0,
        issues,
        recommendations,
      };
    } catch (error) {
      console.error("Error validating user security:", error);
      return {
        isValid: false,
        issues: ["Failed to validate user security"],
        recommendations: [],
      };
    }
  }

  /**
   * Generate multiple secure password options for user selection
   */
  static generatePasswordOptions(): Array<{
    password: string;
    strength: number;
    description: string;
  }> {
    const options = [];

    // Option 1: Balanced (14 chars)
    const balanced = generateSecurePassword(14);
    const balancedStrength = validatePasswordStrength(balanced);
    options.push({
      password: balanced,
      strength: balancedStrength.score,
      description: "Balanced security (14 characters)",
    });

    // Option 2: High security (16 chars)
    const secure = generateSecurePassword(16);
    const secureStrength = validatePasswordStrength(secure);
    options.push({
      password: secure,
      strength: secureStrength.score,
      description: "High security (16 characters)",
    });

    // Option 3: Maximum security (20 chars)
    const maximum = generateSecurePassword(20);
    const maximumStrength = validatePasswordStrength(maximum);
    options.push({
      password: maximum,
      strength: maximumStrength.score,
      description: "Maximum security (20 characters)",
    });

    return options.sort((a, b) => b.strength - a.strength);
  }
}

export default UserSecurityService;
