import { Request, Response, NextFunction } from "express";
import { PermissionChecker, SECURITY_POLICIES } from "../../shared/permissions";
import { getClientIP } from "../utils/activityLogger";

// Extend Request interface to include user and permissions
declare global {
  namespace Express {
    interface Request {
      user?: {
        id: string;
        name: string;
        email: string;
        role: string;
        department_id: string;
      };
      permissions?: PermissionChecker;
    }
  }
}

// Middleware to validate user status and initialize permissions
export const initializePermissions = (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  if (req.user) {
    // Validate user status if policy is enabled
    if (SECURITY_POLICIES.ENFORCE_USER_STATUS_VALIDATION) {
      const userStatus = (req.user as any).status;

      if (
        SECURITY_POLICIES.PREVENT_DISABLED_USER_ACCESS &&
        userStatus === "disabled"
      ) {
        logUnauthorizedAccess(req, "Disabled user attempted access");
        return res.status(403).json({
          error: "Account is disabled. Please contact administrator.",
          code: "ACCOUNT_DISABLED",
          user_status: userStatus,
        });
      }

      if (
        SECURITY_POLICIES.REQUIRE_ACTIVE_STATUS_FOR_ADMIN_ACTIONS &&
        req.originalUrl.includes("/api/admin") &&
        userStatus !== "active"
      ) {
        logUnauthorizedAccess(req, "Non-active user attempted admin access");
        return res.status(403).json({
          error: "Active account status required for administrative actions",
          code: "INACTIVE_ACCOUNT_ADMIN_ACCESS",
          user_status: userStatus,
        });
      }
    }

    req.permissions = new PermissionChecker(req.user.role);
  }
  next();
};

// Middleware to enforce secure admin role validation
export const requireSecureAdminAccess = (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  if (!req.user) {
    return res.status(401).json({
      error: "Authentication required",
      code: "AUTH_REQUIRED",
    });
  }

  // Validate admin role
  if (SECURITY_POLICIES.REQUIRE_ADMIN_ROLE_FOR_USER_MANAGEMENT) {
    const userRole = req.user.role;
    const userStatus = (req.user as any).status;

    if (!["admin", "super_admin"].includes(userRole)) {
      logUnauthorizedAccess(
        req,
        `Non-admin user attempted admin access with role: ${userRole}`,
      );
      return res.status(403).json({
        error: "Administrator role required",
        code: "ADMIN_ROLE_REQUIRED",
        user_role: userRole,
      });
    }

    // Validate user status for admin actions
    if (
      SECURITY_POLICIES.REQUIRE_ACTIVE_STATUS_FOR_ADMIN_ACTIONS &&
      userStatus !== "active"
    ) {
      logUnauthorizedAccess(
        req,
        `Inactive admin attempted access with status: ${userStatus}`,
      );
      return res.status(403).json({
        error: "Active account status required for administrative actions",
        code: "ADMIN_ACCOUNT_INACTIVE",
        user_status: userStatus,
      });
    }
  }

  next();
};

// Generic permission checker middleware
export const requirePermission = (permissionId: string) => {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.user) {
      return res.status(401).json({
        error: "Authentication required",
        code: "AUTH_REQUIRED",
      });
    }

    if (!req.permissions) {
      req.permissions = new PermissionChecker(req.user.role);
    }

    if (!req.permissions.hasPermission(permissionId)) {
      logUnauthorizedAccess(req, permissionId);
      return res.status(403).json({
        error: "Insufficient permissions",
        code: "PERMISSION_DENIED",
        required_permission: permissionId,
        user_role: req.user.role,
      });
    }

    next();
  };
};

// Middleware to require any of multiple permissions
export const requireAnyPermission = (permissionIds: string[]) => {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.user) {
      return res.status(401).json({
        error: "Authentication required",
        code: "AUTH_REQUIRED",
      });
    }

    if (!req.permissions) {
      req.permissions = new PermissionChecker(req.user.role);
    }

    if (!req.permissions.hasAnyPermission(permissionIds)) {
      logUnauthorizedAccess(req, permissionIds.join(" OR "));
      return res.status(403).json({
        error: "Insufficient permissions",
        code: "PERMISSION_DENIED",
        required_permissions: permissionIds,
        user_role: req.user.role,
      });
    }

    next();
  };
};

// Middleware to prevent unauthorized data deletion
export const preventUnauthorizedDeletion = (resourceType: string) => {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.user) {
      return res.status(401).json({
        error: "Authentication required",
        code: "AUTH_REQUIRED",
      });
    }

    // Check security policies
    if (resourceType === "users" && SECURITY_POLICIES.PREVENT_USER_DELETION) {
      // Only super_admin can delete users
      if (req.user.role !== "super_admin") {
        logUnauthorizedAccess(req, `Attempted to delete ${resourceType}`);
        return res.status(403).json({
          error: "User deletion is restricted by security policy",
          code: "DELETION_FORBIDDEN",
          resource: resourceType,
        });
      }
    }

    if (resourceType === "admin" && SECURITY_POLICIES.PREVENT_ADMIN_DELETION) {
      // Prevent deletion of admin accounts entirely
      logUnauthorizedAccess(req, "Attempted to delete admin account");
      return res.status(403).json({
        error: "Admin account deletion is forbidden",
        code: "ADMIN_DELETION_FORBIDDEN",
      });
    }

    next();
  };
};

// Middleware to enforce own-data access (users can only access their own data)
export const enforceOwnDataAccess = (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  if (!req.user) {
    return res.status(401).json({
      error: "Authentication required",
      code: "AUTH_REQUIRED",
    });
  }

  const targetUserId = req.params.id || req.params.userId;
  const isAdmin = req.user.role === "admin" || req.user.role === "super_admin";

  // Admins can access any user's data
  if (isAdmin) {
    return next();
  }

  // Users can only access their own data
  if (targetUserId && targetUserId !== req.user.id) {
    logUnauthorizedAccess(req, `Attempted to access user ${targetUserId} data`);
    return res.status(403).json({
      error: "Access denied: You can only access your own data",
      code: "OWN_DATA_ONLY",
    });
  }

  next();
};

// Middleware to enforce department-based access
export const enforceDepartmentAccess = (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  if (!req.user) {
    return res.status(401).json({
      error: "Authentication required",
      code: "AUTH_REQUIRED",
    });
  }

  const isAdmin = req.user.role === "admin" || req.user.role === "super_admin";

  // Admins and super admins can access all departments
  if (isAdmin) {
    return next();
  }

  // Department managers can only access their own department
  const targetDepartmentId = req.params.departmentId || req.body.department_id;

  if (
    req.user.role === "dept_manager" &&
    targetDepartmentId &&
    targetDepartmentId !== req.user.department_id
  ) {
    logUnauthorizedAccess(
      req,
      `Attempted to access department ${targetDepartmentId}`,
    );
    return res.status(403).json({
      error: "Access denied: You can only manage your own department",
      code: "DEPARTMENT_ACCESS_DENIED",
    });
  }

  next();
};

// Middleware to log and audit sensitive actions
export const auditSensitiveAction = (actionType: string) => {
  return async (req: Request, res: Response, next: NextFunction) => {
    if (SECURITY_POLICIES.LOG_ALL_ADMIN_ACTIONS && req.user) {
      try {
        // Store audit info in res.locals to be logged after response
        res.locals.auditInfo = {
          user_id: req.user.id,
          action: actionType,
          resource: req.originalUrl,
          method: req.method,
          ip_address: getClientIP(req),
          user_agent: req.get("User-Agent"),
          timestamp: new Date(),
          params: req.params,
          body: sanitizeLogData(req.body),
        };
      } catch (error) {
        console.error("Failed to prepare audit log:", error);
      }
    }

    next();
  };
};

// Middleware to validate request data integrity
export const validateDataIntegrity = (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  // Prevent certain critical fields from being modified
  const protectedFields = ["id", "created_at", "password_hash"];

  if (req.body) {
    for (const field of protectedFields) {
      if (req.body.hasOwnProperty(field) && req.originalUrl.includes("/api/")) {
        return res.status(400).json({
          error: `Field '${field}' cannot be modified`,
          code: "PROTECTED_FIELD",
        });
      }
    }
  }

  next();
};

// Rate limiting for sensitive operations
const rateLimitStore = new Map();

export const rateLimitSensitiveOperations = (
  maxAttempts: number,
  windowMs: number,
) => {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.user) {
      return res.status(401).json({
        error: "Authentication required",
        code: "AUTH_REQUIRED",
      });
    }

    const key = `${req.user.id}:${req.originalUrl}`;
    const now = Date.now();
    const windowStart = now - windowMs;

    // Clean old entries
    const userAttempts = rateLimitStore.get(key) || [];
    const validAttempts = userAttempts.filter(
      (timestamp: number) => timestamp > windowStart,
    );

    if (validAttempts.length >= maxAttempts) {
      logUnauthorizedAccess(req, "Rate limit exceeded");
      return res.status(429).json({
        error: "Too many attempts. Please try again later.",
        code: "RATE_LIMIT_EXCEEDED",
        retry_after: Math.ceil(windowMs / 1000),
      });
    }

    // Add current attempt
    validAttempts.push(now);
    rateLimitStore.set(key, validAttempts);

    next();
  };
};

// Helper function to log unauthorized access attempts
const logUnauthorizedAccess = async (req: Request, details: string) => {
  try {
    console.warn(`🚨 UNAUTHORIZED ACCESS ATTEMPT:`, {
      user: req.user?.email || "anonymous",
      role: req.user?.role || "none",
      url: req.originalUrl,
      method: req.method,
      ip: getClientIP(req),
      userAgent: req.get("User-Agent"),
      details,
      timestamp: new Date().toISOString(),
    });

    // Store in database if user activity logging is available
    if (req.user) {
      // Note: This would need to import UserActivity model properly
      // For now, just console logging
    }
  } catch (error) {
    console.error("Failed to log unauthorized access:", error);
  }
};

// Middleware to sanitize user data in responses
export const sanitizeUserDataResponse = (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  if (SECURITY_POLICIES.PREVENT_USER_DATA_EXPOSURE) {
    const originalJson = res.json;

    res.json = function (body: any) {
      if (body && typeof body === "object") {
        // Sanitize sensitive fields from user objects
        const sanitized = sanitizeUserResponseData(body, req.user);
        return originalJson.call(this, sanitized);
      }
      return originalJson.call(this, body);
    };
  }

  next();
};

// Helper function to sanitize user response data
const sanitizeUserResponseData = (data: any, currentUser: any): any => {
  if (!data) return data;

  // Fields to always remove from responses
  const alwaysRemoveFields = [
    "password",
    "password_hash",
    "salt",
    "reset_token",
  ];

  // Fields to remove unless user is admin
  const adminOnlyFields = ["ip_address", "user_agent", "session_data"];

  // Fields to remove unless accessing own data
  const ownDataOnlyFields = [
    "last_login_at",
    "login_count",
    "failed_login_attempts",
  ];

  const sanitizeObject = (obj: any): any => {
    if (Array.isArray(obj)) {
      return obj.map((item) => sanitizeObject(item));
    }

    if (obj && typeof obj === "object") {
      const sanitized = { ...obj };

      // Always remove sensitive fields
      alwaysRemoveFields.forEach((field) => {
        delete sanitized[field];
      });

      // Remove admin-only fields for non-admins
      if (
        !currentUser ||
        !["admin", "super_admin"].includes(currentUser.role)
      ) {
        adminOnlyFields.forEach((field) => {
          delete sanitized[field];
        });
      }

      // Remove own-data-only fields when accessing other users' data
      if (
        currentUser &&
        sanitized.id &&
        sanitized.id !== currentUser.id &&
        !["admin", "super_admin"].includes(currentUser.role)
      ) {
        ownDataOnlyFields.forEach((field) => {
          delete sanitized[field];
        });
      }

      // Recursively sanitize nested objects
      Object.keys(sanitized).forEach((key) => {
        if (sanitized[key] && typeof sanitized[key] === "object") {
          sanitized[key] = sanitizeObject(sanitized[key]);
        }
      });

      return sanitized;
    }

    return obj;
  };

  return sanitizeObject(data);
};

// Helper function to sanitize sensitive data from logs
const sanitizeLogData = (data: any): any => {
  if (!data) return data;

  const sensitiveFields = ["password", "token", "secret", "key", "auth"];
  const sanitized = { ...data };

  for (const field in sanitized) {
    if (
      sensitiveFields.some((sensitive) =>
        field.toLowerCase().includes(sensitive),
      )
    ) {
      sanitized[field] = "[REDACTED]";
    }
  }

  return sanitized;
};

export default {
  initializePermissions,
  requirePermission,
  requireAnyPermission,
  preventUnauthorizedDeletion,
  enforceOwnDataAccess,
  enforceDepartmentAccess,
  auditSensitiveAction,
  validateDataIntegrity,
  rateLimitSensitiveOperations,
  requireSecureAdminAccess,
  sanitizeUserDataResponse,
};
