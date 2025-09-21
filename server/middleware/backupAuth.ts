import { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";
import { backupLogger } from "../services/backupLogger";
import { User } from "../db/connection";
import { getClientIP } from "../utils/activityLogger";

interface BackupAuthRequest extends Request {
  user?: {
    id: string;
    email: string;
    role: string;
    name: string;
  };
  backupOperation?: {
    type: string;
    jobId?: string;
    sensitive: boolean;
  };
}

// Enhanced authentication specifically for backup operations
export const requireBackupAccess = async (
  req: BackupAuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const token = req.header("Authorization")?.replace("Bearer ", "");

    if (!token) {
      await backupLogger.log({
        level: "warn",
        category: "backup",
        action: "auth_failed",
        message: "Backup access denied - no token provided",
        ipAddress: getClientIP(req),
      });
      return res
        .status(401)
        .json({ error: "Access denied - no token provided" });
    }

    // Verify JWT token
    const decoded = jwt.verify(
      token,
      process.env.JWT_SECRET || "your-secret-key",
    ) as any;

    // Get user from database
    const user = await User.findByPk(decoded.id);
    if (!user) {
      await backupLogger.log({
        level: "warn",
        category: "backup",
        action: "auth_failed",
        message: "Backup access denied - user not found",
        userId: decoded.id,
        ipAddress: getClientIP(req),
      });
      return res.status(401).json({ error: "Access denied - user not found" });
    }

    // Check if user is admin
    if (user.role !== "admin") {
      await backupLogger.log({
        level: "warn",
        category: "backup",
        action: "auth_failed",
        message: "Backup access denied - insufficient privileges",
        userId: user.id,
        ipAddress: getClientIP(req),
        details: { userRole: user.role, requiredRole: "admin" },
      });
      return res
        .status(403)
        .json({ error: "Access denied - admin privileges required" });
    }

    // Check if user account is active and not locked
    if (user.status === "disabled" || user.status === "locked") {
      await backupLogger.log({
        level: "warn",
        category: "backup",
        action: "auth_failed",
        message: "Backup access denied - account disabled/locked",
        userId: user.id,
        ipAddress: getClientIP(req),
        details: { accountStatus: user.status },
      });
      return res
        .status(403)
        .json({ error: "Access denied - account disabled" });
    }

    // Add user info to request
    req.user = {
      id: user.id,
      email: user.email,
      role: user.role,
      name: user.name,
    };

    // Determine backup operation type from route
    const operationType = getBackupOperationType(req.path, req.method);
    req.backupOperation = {
      type: operationType,
      sensitive: isSensitiveOperation(operationType),
    };

    // Log successful authentication for backup operations
    await backupLogger.log({
      level: "info",
      category: "backup",
      action: "auth_success",
      message: `Backup access granted for ${operationType}`,
      userId: user.id,
      ipAddress: req.ip,
      details: { operation: operationType, userRole: user.role },
    });

    next();
  } catch (error) {
    await backupLogger.log({
      level: "error",
      category: "backup",
      action: "auth_error",
      message: `Backup authentication error: ${error instanceof Error ? error.message : "Unknown error"}`,
      ipAddress: req.ip,
    });
    return res.status(401).json({ error: "Invalid token" });
  }
};

// Rate limiting for sensitive backup operations
export const rateLimitBackupOperations = async (
  req: BackupAuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const userId = req.user?.id;
    const operationType = req.backupOperation?.type;

    if (!userId || !operationType) {
      return next();
    }

    // Check if this is a sensitive operation
    if (req.backupOperation?.sensitive) {
      const rateLimitKey = `backup_rate_${userId}_${operationType}`;

      // For demo purposes, we'll use a simple in-memory rate limiter
      // In production, use Redis or similar
      const now = Date.now();
      const windowMs = 5 * 60 * 1000; // 5 minutes
      const maxRequests = getSensitiveOperationLimit(operationType);

      // This is a simplified rate limiter - in production use proper Redis-based solution
      if (!global.backupRateLimit) {
        global.backupRateLimit = new Map();
      }

      const userRequests = global.backupRateLimit.get(rateLimitKey) || [];
      const recentRequests = userRequests.filter(
        (timestamp: number) => now - timestamp < windowMs,
      );

      if (recentRequests.length >= maxRequests) {
        await backupLogger.log({
          level: "warn",
          category: "backup",
          action: "rate_limit_exceeded",
          message: `Rate limit exceeded for ${operationType}`,
          userId,
          ipAddress: getClientIP(req),
          details: {
            operation: operationType,
            requestCount: recentRequests.length,
            limit: maxRequests,
          },
        });

        return res.status(429).json({
          error: "Rate limit exceeded for sensitive backup operations",
          retryAfter: Math.ceil(windowMs / 1000),
        });
      }

      // Add current request timestamp
      recentRequests.push(now);
      global.backupRateLimit.set(rateLimitKey, recentRequests);
    }

    next();
  } catch (error) {
    console.error("Rate limiting error:", error);
    next(); // Don't block request on rate limiter errors
  }
};

// Audit trail for backup operations
export const auditBackupOperation = async (
  req: BackupAuthRequest,
  res: Response,
  next: NextFunction,
) => {
  // Store original response methods to capture response
  const originalSend = res.send;
  const originalJson = res.json;

  let responseBody: any;
  let statusCode = 200;

  // Intercept response
  res.send = function (body) {
    responseBody = body;
    statusCode = res.statusCode;
    return originalSend.call(this, body);
  };

  res.json = function (body) {
    responseBody = body;
    statusCode = res.statusCode;
    return originalJson.call(this, body);
  };

  // Log the operation when response is finished
  res.on("finish", async () => {
    try {
      const operation = req.backupOperation;
      const user = req.user;

      if (operation && user) {
        const success = statusCode >= 200 && statusCode < 400;

        await backupLogger.log({
          level: success ? "info" : "warn",
          category: "backup",
          action: `operation_${success ? "completed" : "failed"}`,
          message: `Backup operation ${operation.type} ${success ? "completed" : "failed"}`,
          userId: user.id,
          ipAddress: getClientIP(req),
          details: {
            operation: operation.type,
            method: req.method,
            path: req.path,
            statusCode,
            sensitive: operation.sensitive,
            userAgent: req.get("User-Agent"),
          },
        });
      }
    } catch (error) {
      console.error("Audit logging error:", error);
    }
  });

  next();
};

// Helper functions
function getBackupOperationType(path: string, method: string): string {
  if (path.includes("/backups") && method === "POST") {
    if (path.includes("/run")) return "manual_backup";
    return "create_job";
  }
  if (path.includes("/backups") && method === "GET") {
    if (path.includes("/download")) return "download_backup";
    return "view_backups";
  }
  if (path.includes("/backups") && method === "DELETE") return "delete_backup";
  if (path.includes("cloud-backup-config")) return "config_cloud";
  if (path.includes("email-config")) return "config_email";
  if (path.includes("backup-logs")) return "view_logs";
  if (path.includes("security-audit")) return "security_audit";
  if (path.includes("security-scan")) return "security_scan";

  return "backup_operation";
}

function isSensitiveOperation(operationType: string): boolean {
  const sensitiveOps = [
    "delete_backup",
    "config_cloud",
    "config_email",
    "download_backup",
    "security_scan",
    "manual_backup",
  ];
  return sensitiveOps.includes(operationType);
}

function getSensitiveOperationLimit(operationType: string): number {
  const limits: { [key: string]: number } = {
    delete_backup: 5, // 5 deletions per 5 minutes
    config_cloud: 3, // 3 config changes per 5 minutes
    config_email: 3, // 3 config changes per 5 minutes
    download_backup: 10, // 10 downloads per 5 minutes
    security_scan: 2, // 2 scans per 5 minutes
    manual_backup: 5, // 5 manual backups per 5 minutes
  };

  return limits[operationType] || 10;
}

// Session validation for backup operations
export const validateBackupSession = async (
  req: BackupAuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const user = req.user;
    if (!user) {
      return next();
    }

    // Check for suspicious activity patterns
    const recentLogs = backupLogger.getLogs({
      userId: user.id,
      startDate: new Date(Date.now() - 30 * 60 * 1000).toISOString(), // Last 30 minutes
      limit: 50,
    });

    const failedAttempts = recentLogs.filter(
      (log) => log.level === "warn" && log.action.includes("auth_failed"),
    ).length;

    const suspiciousActivity = recentLogs.filter(
      (log) => log.level === "warn" || log.level === "error",
    ).length;

    // Block if too many failed attempts
    if (failedAttempts > 5) {
      await backupLogger.log({
        level: "error",
        category: "backup",
        action: "session_blocked",
        message: "Session blocked due to multiple failed attempts",
        userId: user.id,
        ipAddress: getClientIP(req),
        details: { failedAttempts, suspiciousActivity },
      });

      return res.status(403).json({
        error: "Session blocked due to suspicious activity",
        retryAfter: 1800, // 30 minutes
      });
    }

    // Log warning for elevated suspicious activity
    if (suspiciousActivity > 10) {
      await backupLogger.log({
        level: "warn",
        category: "backup",
        action: "suspicious_activity",
        message: "Elevated suspicious activity detected",
        userId: user.id,
        ipAddress: getClientIP(req),
        details: { suspiciousActivity },
      });
    }

    next();
  } catch (error) {
    console.error("Session validation error:", error);
    next(); // Don't block on validation errors
  }
};

// Combine all backup security middleware
export const secureBackupMiddleware = [
  requireBackupAccess,
  validateBackupSession,
  rateLimitBackupOperations,
  auditBackupOperation,
];

// Declare global type for TypeScript
declare global {
  var backupRateLimit: Map<string, number[]>;
}
