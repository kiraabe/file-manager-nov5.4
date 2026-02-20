import { Request, Response, NextFunction } from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { models } from "../db/postgresql-init";
import { getClientIP, getUserAgent } from "../utils/activityLogger";
import GeolocationService from "../services/geolocationService";
import { v4 as uuidv4 } from "uuid";
import * as UAParserModule from "ua-parser-js";
const UAParser = (UAParserModule as any).UAParser || (UAParserModule as any).default;
import {
  LoginProtectionService,
  autoUnlockExpiredAccounts,
} from "../middleware/loginProtection";
import {
  isMaintenanceModeActive,
  getMaintenanceMessage,
} from "../middleware/maintenance";

interface AuthRequest extends Request {
  user?: any;
}

// Login handler with enhanced security
export const handleLogin = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const { email, password, rememberMe, remember_me, recaptcha_token } =
      req.body;

    // Handle both camelCase and snake_case field names for compatibility
    const shouldRemember = rememberMe || remember_me || false;

    // Generate session ID for security tracking
    const sessionId = uuidv4();

    // Skip recaptcha validation in development or if no token provided
    if (recaptcha_token && process.env.NODE_ENV !== "development") {
      // In production, you would validate the recaptcha token here
      console.log(
        "🔐 reCAPTCHA token received:",
        recaptcha_token?.substring(0, 10) + "...",
      );
    }

    if (!email || !password) {
      return res.status(400).json({ error: "Email and password are required" });
    }

    // Find user with department information
    const user = await models.User.findOne({
      where: { email: email.toLowerCase() },
      include: [
        {
          model: models.Department,
          as: "Department",
          attributes: ["id", "name", "path"],
        },
      ],
    });

    if (!user) {
      // Create security context for failed login attempt
      const securityContext = await GeolocationService.createSecurityContext(
        req,
        sessionId,
      );

      // Log failed login attempt for non-existent user
      console.log(
        `🚨 Failed login attempt for non-existent user: ${email} from ${securityContext.ip} (${securityContext.geolocation.city}, ${securityContext.geolocation.country})`,
      );

      // In production, log this in a separate security table or alert system
      if (securityContext.risk_assessment.is_suspicious) {
        console.warn(
          `🚨 HIGH RISK: Failed login for non-existent user from suspicious location:`,
          {
            email,
            ip: securityContext.ip,
            location: `${securityContext.geolocation.city}, ${securityContext.geolocation.country}`,
            risk_score: securityContext.risk_assessment.score,
            factors: securityContext.risk_assessment.factors,
          },
        );
      }

      return res.status(401).json({ error: "Invalid credentials" });
    }

    // Check maintenance mode - only allow admin users to log in
    const maintenanceActive = await isMaintenanceModeActive();
    if (maintenanceActive && user.role !== "admin") {
      const maintenanceMessage = await getMaintenanceMessage();
      console.log(
        `🔧 Maintenance mode active: Blocking non-admin login attempt for user ${email}`,
      );

      return res.status(503).json({
        error: "Service unavailable",
        message: maintenanceMessage,
        maintenance: true,
        details:
          "The system is currently under maintenance. Only administrators can access the system at this time.",
      });
    }

    // Check account lockout status (with admin exemption)
    const lockoutInfo = LoginProtectionService.getLockoutInfo(user);

    if (lockoutInfo.isLocked) {
      const remainingTime = Math.ceil(
        (lockoutInfo.lockoutDurationMs || 0) / 60000,
      );

      return res.status(423).json({
        error:
          "Account is temporarily locked due to multiple failed login attempts",
        accountLocked: true,
        lockoutDuration: lockoutInfo.lockoutDurationMs,
        lockoutExpiration: lockoutInfo.lockoutExpiration,
        remainingMinutes: remainingTime,
        message: `Account locked for ${remainingTime} more minute${remainingTime !== 1 ? "s" : ""}. Contact your administrator if you need immediate access.`,
      });
    }

    // Check password
    const isPasswordValid = await user.comparePassword(password);

    // Check if user is logging in with a default password (skip for admin users)
    let isDefaultPassword = false;
    if (isPasswordValid && user.role !== "admin") {
      // Define list of default passwords that should trigger force change
      const defaultPasswords = ["admin123", "password123", "P@ss11223344"];

      // Check if current password matches any default password
      for (const defaultPwd of defaultPasswords) {
        if (await user.comparePassword(defaultPwd)) {
          isDefaultPassword = true;
          break;
        }
      }

      // If it's a default password and force_password_change is not already set, set it
      if (isDefaultPassword && !user.force_password_change) {
        await user.update({ force_password_change: true });
        console.log(
          `🔐 Default password detected for user ${user.email}, force_password_change set to true`,
        );
      }
    }

    if (!isPasswordValid) {
      // Create security context for all failed login attempts
      const securityContext = await GeolocationService.createSecurityContext(
        req,
        sessionId,
      );

      // Use enhanced login protection service
      const attemptInfo =
        await LoginProtectionService.incrementFailedAttempts(user);

      // Log the failed attempt
      await LoginProtectionService.logFailedAttempt(user, req, attemptInfo);

      // Enhanced geolocation logging for failed attempts
      await GeolocationService.logSecurityEvent(
        user.id,
        attemptInfo.isLocked ? "account_locked" : "failed_login",
        securityContext,
        {
          email,
          attempts: attemptInfo.newAttemptCount,
          locked: attemptInfo.isLocked,
          lockout_expiration: attemptInfo.lockoutExpiration?.toISOString(),
          attempts_remaining: attemptInfo.attemptsRemaining,
          admin_exempt: LoginProtectionService.isExemptFromLockout(user),
          attempted_from: `${securityContext.geolocation.city}, ${securityContext.geolocation.country}`,
        },
      );

      // Enhanced error response with detailed information
      const response: any = {
        error: "Invalid credentials",
      };

      // Add lockout information if account was locked
      if (attemptInfo.isLocked) {
        response.accountLocked = true;
        response.lockoutDuration = attemptInfo.lockoutExpiration
          ? attemptInfo.lockoutExpiration.getTime() - Date.now()
          : 15 * 60 * 1000; // Default 15 minutes
        response.lockoutExpiration = attemptInfo.lockoutExpiration;
        response.message = `Account locked for 15 minutes due to ${attemptInfo.newAttemptCount} failed login attempts. Contact your administrator if you need immediate access.`;

        return res.status(423).json(response);
      }

      // Add attempts remaining warning (only for non-admin accounts)
      else if (
        !LoginProtectionService.isExemptFromLockout(user) &&
        attemptInfo.attemptsRemaining <= 2
      ) {
        response.attemptsRemaining = attemptInfo.attemptsRemaining;
        response.warning = `Warning: ${attemptInfo.attemptsRemaining} attempt${attemptInfo.attemptsRemaining !== 1 ? "s" : ""} remaining before account lockout.`;
      }

      return res.status(401).json(response);
    }

    // Check account status (admin accounts cannot be suspended)
    if (user.role !== "admin" && user.status === "suspended") {
      return res.status(403).json({ error: "Account is suspended" });
    }

    // Handle successful login with enhanced service
    await LoginProtectionService.logSuccessfulLogin(user, req);

    // Generate JWT token
    const tokenExpiry = shouldRemember ? "30d" : "8h";
    const token = jwt.sign(
      {
        id: user.id,
        email: user.email,
        role: user.role,
      },
      process.env.JWT_SECRET || "fallback-secret",
      { expiresIn: tokenExpiry },
    );

    // Create security context for successful login
    const previousIps = await models.FileActivity.findAll({
      where: {
        user_id: user.id,
        action: ["login", "successful_login"],
      },
      order: [["created_at", "DESC"]],
      limit: 10,
      attributes: ["ip_address"],
    }).then((records) => records.map((r) => r.ip_address));

    const securityContext = await GeolocationService.createSecurityContext(
      req,
      sessionId,
      previousIps,
    );

    // Log successful login with enhanced security tracking
    await GeolocationService.logSecurityEvent(
      user.id,
      "successful_login",
      securityContext,
      {
        email,
        rememberMe: shouldRemember,
        login_from: `${securityContext.geolocation.city}, ${securityContext.geolocation.country}`,
        user_agent_parsed: new UAParser(securityContext.user_agent).getResult(),
        was_locked: user.locked_until && new Date() < user.locked_until,
        force_password_change: user.force_password_change || isDefaultPassword,
      },
    );

    // Alert on suspicious successful logins
    if (securityContext.risk_assessment.is_suspicious) {
      console.warn(
        `🚨 SECURITY ALERT: Successful login from suspicious location for user ${email}:`,
        {
          ip: securityContext.ip,
          location: `${securityContext.geolocation.city}, ${securityContext.geolocation.country}`,
          risk_score: securityContext.risk_assessment.score,
          risk_factors: securityContext.risk_assessment.factors,
        },
      );
    }

    res.json({
      message: "Login successful",
      token,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        status: user.status,
        department: user.department,
        lastLoginAt: user.last_login_at,
        force_password_change: user.force_password_change || isDefaultPassword,
      },
      security: {
        session_id: sessionId,
        location: {
          city: securityContext.geolocation.city,
          country: securityContext.geolocation.country,
        },
        risk_score: securityContext.risk_assessment.score,
        is_suspicious: securityContext.risk_assessment.is_suspicious,
      },
    });
  } catch (error) {
    console.error("Login error:", error);
    next(error);
  }
};

// Register handler (admin only)
export const handleRegister = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    // Check maintenance mode - block registration if maintenance is active
    const maintenanceActive = await isMaintenanceModeActive();
    if (maintenanceActive) {
      const maintenanceMessage = await getMaintenanceMessage();
      console.log(`🔧 Maintenance mode active: Blocking registration attempt`);

      return res.status(503).json({
        error: "Service unavailable",
        message: maintenanceMessage,
        maintenance: true,
        details:
          "The system is currently under maintenance. User registration is temporarily disabled.",
      });
    }

    const { name, email, password, role = "user", departmentId } = req.body;

    if (!name || !email || !password || !departmentId) {
      return res.status(400).json({
        error: "Name, email, password, and department ID are required",
      });
    }

    // Check if user already exists
    const existingUser = await models.User.findOne({
      where: { email: email.toLowerCase() },
    });

    if (existingUser) {
      return res.status(409).json({ error: "User already exists" });
    }

    // Verify department exists
    const department = await models.Department.findByPk(departmentId);
    if (!department) {
      return res.status(400).json({ error: "Invalid department ID" });
    }

    // Create user
    const user = await models.User.create({
      name,
      email: email.toLowerCase(),
      password_hash: password, // Will be hashed by model hook
      role,
      department_id: departmentId,
      status: "active",
      force_password_change: true, // Force password change on first login for security
    });

    // Log user creation
    await models.FileActivity.create({
      user_id: user.id,
      action: "user_created",
      ip_address: getClientIP(req),
      user_agent: getUserAgent(req),
      details: JSON.stringify({
        createdUser: user.email,
        role,
        department: department.name,
      }),
    });

    res.status(201).json({
      message: "User created successfully",
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        status: user.status,
        department: department.name,
      },
    });
  } catch (error) {
    console.error("Registration error:", error);
    next(error);
  }
};

// Get current user
export const handleMe = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const user = await models.User.findByPk(req.user.id, {
      include: [
        {
          model: models.Department,
          as: "Department",
          attributes: ["id", "name", "path"],
        },
      ],
      attributes: { exclude: ["password_hash"] },
    });

    if (!user) {
      return res.status(404).json({ error: "User not found" });
    }

    // Convert to JSON and ensure Department is properly included
    const userJson = user.toJSON();

    res.json({ user: userJson });
  } catch (error) {
    next(error);
  }
};

// Logout handler
export const handleLogout = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    // Log logout activity
    await models.FileActivity.create({
      user_id: req.user.id,
      action: "logout",
      ip_address: getClientIP(req),
      user_agent: getUserAgent(req),
      details: JSON.stringify({ email: req.user.email }),
    });

    res.json({ message: "Logout successful" });
  } catch (error) {
    next(error);
  }
};

// Get departments
export const handleGetDepartments = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const departments = await models.Department.findAll({
      order: [["name", "ASC"]],
      attributes: ["id", "name", "path", "parent_id"],
    });

    res.json({ departments });
  } catch (error) {
    next(error);
  }
};

// Password reset request
export const handlePasswordResetRequest = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    // Check maintenance mode - block password reset requests if maintenance is active
    const maintenanceActive = await isMaintenanceModeActive();
    if (maintenanceActive) {
      const maintenanceMessage = await getMaintenanceMessage();
      console.log(
        `🔧 Maintenance mode active: Blocking password reset request`,
      );

      return res.status(503).json({
        error: "Service unavailable",
        message: maintenanceMessage,
        maintenance: true,
        details:
          "The system is currently under maintenance. Password reset is temporarily disabled.",
      });
    }

    const { email } = req.body;

    if (!email) {
      return res.status(400).json({ error: "Email is required" });
    }

    const user = await models.User.findOne({
      where: { email: email.toLowerCase() },
    });

    if (!user) {
      // Don't reveal if user exists or not
      return res.json({
        message: "If the email exists, a reset link has been sent",
      });
    }

    // Log password reset request
    await models.FileActivity.create({
      user_id: user.id,
      action: "password_reset_requested",
      ip_address: getClientIP(req),
      user_agent: getUserAgent(req),
      details: JSON.stringify({ email }),
    });

    // In a real implementation, you would send an email here
    res.json({ message: "If the email exists, a reset link has been sent" });
  } catch (error) {
    next(error);
  }
};

// Password reset
export const handlePasswordReset = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    // Check maintenance mode - block password reset if maintenance is active
    const maintenanceActive = await isMaintenanceModeActive();
    if (maintenanceActive) {
      const maintenanceMessage = await getMaintenanceMessage();
      console.log(
        `🔧 Maintenance mode active: Blocking password reset attempt`,
      );

      return res.status(503).json({
        error: "Service unavailable",
        message: maintenanceMessage,
        maintenance: true,
        details:
          "The system is currently under maintenance. Password reset is temporarily disabled.",
      });
    }

    const { token, newPassword } = req.body;

    if (!token || !newPassword) {
      return res
        .status(400)
        .json({ error: "Token and new password are required" });
    }

    // In a real implementation, you would verify the reset token here
    // For now, we'll just return success
    res.json({ message: "Password reset successful" });
  } catch (error) {
    next(error);
  }
};
