import { Request, Response, NextFunction } from "express";
import { models } from "../db/postgresql-init";
import jwtUtils from "../auth";
import { User } from "../db/connection";

// Cache maintenance mode status to avoid database queries on every request
let maintenanceCache = {
  mode: false,
  message:
    "Database connection temporarily unavailable. Admin access available.",
  lastCheck: 0,
  cacheDuration: 30000, // 30 seconds cache
  backoffUntil: 0,
  cacheCleared: 0, // Track when cache was last cleared to avoid backoff immediately after clear
};

/**
 * Safely extract user from JWT token without failing
 * Returns null if no valid token found
 */
const extractUserFromToken = async (req: Request): Promise<any | null> => {
  try {
    const authHeader = req.headers["authorization"];
    const token = authHeader && authHeader.split(" ")[1];

    if (!token) {
      return null;
    }

    const payload = jwtUtils.verify(token);
    if (!payload) {
      return null;
    }

    const user = await User.findByPk(payload.id, {
      attributes: ["id", "email", "role", "status"],
    });

    return user;
  } catch (error) {
    // Silently fail - token is invalid or user not found
    return null;
  }
};

// Helper function to get maintenance status from database
const getMaintenanceStatus = async () => {
  const now = Date.now();

  // If DB init is intentionally skipped, force maintenance without DB queries
  if (process.env.SKIP_DB_INIT === "true") {
    maintenanceCache.mode = true;
    maintenanceCache.message =
      "PostgreSQL is temporarily unavailable. Please try again later. Admin access available.";
    maintenanceCache.lastCheck = now;
    return { mode: true, message: maintenanceCache.message };
  }

  // Use cached value if still valid
  if (now - maintenanceCache.lastCheck < maintenanceCache.cacheDuration) {
    return {
      mode: maintenanceCache.mode,
      message: maintenanceCache.message,
    };
  }

  // If we're in error backoff, avoid hitting DB repeatedly
  if (maintenanceCache.backoffUntil && now < maintenanceCache.backoffUntil) {
    maintenanceCache.lastCheck = now; // refresh cache timer during backoff
    return {
      mode: true,
      message:
        maintenanceCache.message ||
        "PostgreSQL is temporarily unavailable. Please try again later. Admin access available.",
    };
  }

  try {
    // Fetch both settings in one query
    const settings = await models.SystemSettings.findAll({
      where: { key: ["maintenance_mode", "maintenance_message"] },
      attributes: ["key", "value"],
    });

    const map = new Map(settings.map((s: any) => [s.key, s.value]));

    const maintenanceModeValue = map.get("maintenance_mode");
    maintenanceCache.mode = maintenanceModeValue === "true";
    maintenanceCache.message =
      map.get("maintenance_message") ||
      "System is currently under maintenance. Please check back later.";
    maintenanceCache.lastCheck = now;
    maintenanceCache.backoffUntil = 0;

    // Log the retrieved value for debugging
    console.log(`[Maintenance Status] Mode: ${maintenanceCache.mode} (DB value: "${maintenanceModeValue}")`);

    return {
      mode: maintenanceCache.mode,
      message: maintenanceCache.message,
    };
  } catch (error) {
    console.error("Error checking maintenance status:", error);

    // If cache was just cleared, don't enter backoff immediately
    // Give a few requests to succeed before triggering backoff
    const timeSinceLastClear = now - maintenanceCache.cacheCleared;
    const shouldSkipBackoff = timeSinceLastClear < 5000; // 5 second grace period after clear

    if (!shouldSkipBackoff) {
      // Enter backoff to prevent DB hammering when unavailable
      maintenanceCache.lastCheck = now;
      maintenanceCache.backoffUntil = now + 120000; // 2 minutes
    }

    // When DB is unavailable, treat as maintenance ON to avoid broken UI
    maintenanceCache.mode = true;
    maintenanceCache.message =
      "PostgreSQL is temporarily unavailable. Please try again later. Admin access available.";
    return {
      mode: true,
      message: maintenanceCache.message,
    };
  }
};

// Clear maintenance cache (call this when maintenance settings are updated)
export const clearMaintenanceCache = () => {
  const now = Date.now();
  // Force a complete cache invalidation by resetting all cache values
  maintenanceCache.lastCheck = 0;  // Forces next request to query DB
  maintenanceCache.mode = false;   // Reset to safe default
  maintenanceCache.message = "Database connection temporarily unavailable. Admin access available.";
  maintenanceCache.backoffUntil = 0;  // Clear any backoff state
  maintenanceCache.cacheCleared = now;  // Mark when cache was cleared
  console.log("🧹 Maintenance cache cleared: forced DB refresh on next request");
};

// Middleware to check maintenance mode for web requests
export const checkMaintenanceMode = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    // In development, let the SPA load even if DB is down
    if (process.env.NODE_ENV !== "production" && !req.path.startsWith("/api")) {
      return next();
    }
    const { mode, message } = await getMaintenanceStatus();

    // Skip maintenance check for:
    // 1. Admin API routes (so admins can disable maintenance mode)
    // 2. Static files
    // 3. Authentication routes (login/register) - but these will handle user blocking separately
    // 4. Setup and health routes
    if (
      req.path.startsWith("/api/admin") ||
      req.path.startsWith("/uploads") ||
      req.path.startsWith("/assets") ||
      req.path.startsWith("/api/auth") ||
      req.path.startsWith("/api/setup") ||
      req.path.startsWith("/api/health") ||
      req.path.startsWith("/api/ping") ||
      req.path.startsWith("/@") || // Vite dev assets
      req.path.startsWith("/src/") || // Vite dev assets
      req.path.startsWith("/node_modules/") || // Vite dev modules
      req.path.includes(".js") ||
      req.path.includes(".css") ||
      req.path.includes(".ts") ||
      req.path.includes(".tsx")
    ) {
      return next();
    }

    // If maintenance mode is active
    if (mode) {
      // For API requests, check if user is authenticated and is admin
      if (req.path.startsWith("/api")) {
        // Extract user from JWT token
        const user = await extractUserFromToken(req);

        // Allow all API requests for authenticated admin users during maintenance
        if (user && user.role === "admin") {
          console.log(
            `✅ Admin user ${user.email} allowed during maintenance mode`,
          );
          return next();
        }

        // Not authenticated - will be handled by auth routes (login, register, etc.)
        if (!user) {
          return next();
        }

        // Authenticated but not admin - block access to protected APIs
        console.log(
          `⛔ Non-admin user blocked from API during maintenance mode`,
        );
        return res.status(503).json({
          error: "Service temporarily unavailable",
          message: message,
          maintenance: true,
          details:
            "The system is currently under maintenance. Only administrators can access the system at this time.",
        });
      }

      // For web requests, allow only admin paths
      if (
        req.path === "/admin" ||
        req.path.startsWith("/admin/") ||
        req.path === "/admin-login" ||
        req.path === "/admin-access"
      ) {
        return next();
      }

      // For all other non-API web requests, return maintenance page
      if (!req.path.startsWith("/api")) {
        return res.status(200).send(`
          <!DOCTYPE html>
          <html lang="en">
          <head>
            <meta charset="UTF-8">
            <meta name="viewport" content="width=device-width, initial-scale=1.0">
            <title>System Under Maintenance</title>
            <style>
              body {
                font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
                margin: 0;
                padding: 0;
                background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
                min-height: 100vh;
                display: flex;
                align-items: center;
                justify-content: center;
              }
              .maintenance-container {
                background: white;
                border-radius: 12px;
                box-shadow: 0 10px 25px rgba(0,0,0,0.2);
                padding: 2rem;
                max-width: 500px;
                text-align: center;
                margin: 1rem;
              }
              .maintenance-icon {
                font-size: 4rem;
                margin-bottom: 1rem;
              }
              .maintenance-title {
                color: #333;
                font-size: 1.5rem;
                font-weight: 600;
                margin-bottom: 1rem;
              }
              .maintenance-message {
                color: #666;
                line-height: 1.6;
                margin-bottom: 1.5rem;
              }
              .maintenance-footer {
                color: #999;
                font-size: 0.875rem;
                border-top: 1px solid #eee;
                padding-top: 1rem;
                margin-top: 1.5rem;
              }
              .admin-notice {
                background: #f0f9ff;
                border: 1px solid #0ea5e9;
                border-radius: 8px;
                padding: 1rem;
                margin-top: 1rem;
                color: #0369a1;
                font-size: 0.875rem;
              }
              .admin-link {
                color: #0369a1;
                text-decoration: none;
                font-weight: 600;
              }
              .admin-link:hover {
                text-decoration: underline;
              }
            </style>
          </head>
          <body>
            <div class="maintenance-container">
              <div class="maintenance-icon">🔧</div>
              <h1 class="maintenance-title">System Under Maintenance</h1>
              <p class="maintenance-message">${message}</p>
              <div class="maintenance-footer">
                We apologize for any inconvenience and appreciate your patience.
              </div>
              <div class="admin-notice">
                <strong>System Administrator?</strong><br>
                <a href="/admin-access" class="admin-link">Click here for admin access</a>
              </div>
            </div>
          </body>
          </html>
        `);
      }
    }

    // Continue normally for API requests or when maintenance is off
    next();
  } catch (error) {
    console.error("Error in maintenance mode middleware:", error);
    // On error, allow request to continue (fail open)
    next();
  }
};

// Helper function to check if maintenance mode is active (for other parts of the application)
export const isMaintenanceModeActive = async (): Promise<boolean> => {
  const { mode } = await getMaintenanceStatus();
  return mode;
};

// Helper function to get maintenance message
export const getMaintenanceMessage = async (): Promise<string> => {
  const { message } = await getMaintenanceStatus();
  return message;
};

// Middleware to check maintenance mode for authenticated routes
export const checkMaintenanceModeForAuth = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const { mode, message } = await getMaintenanceStatus();

    // Skip maintenance check for admin API routes
    if (req.path.startsWith("/api/admin")) {
      return next();
    }

    // Allow login attempts - the login handler will enforce admin-only access
    if (req.path === "/api/auth/login" && req.method === "POST") {
      return next();
    }

    // Block non-admin users from all other auth routes during maintenance
    if (
      mode &&
      (req.path.startsWith("/api/auth/") || req.path.startsWith("/api/"))
    ) {
      // Get user if authenticated
      const user = (req as any).user;

      // For protected routes (those with authentication), check if user is admin
      if (user && user.role !== "admin") {
        return res.status(503).json({
          error: "Service temporarily unavailable",
          message: message,
          maintenance: true,
          details:
            "The system is currently under maintenance. Only administrators can access the system at this time.",
        });
      }

      // For unprotected auth routes (register, password reset, etc.), block them
      if (
        !user &&
        (req.path === "/api/auth/register" ||
          req.path === "/api/auth/request-password-reset" ||
          req.path === "/api/auth/reset-password" ||
          req.path === "/api/auth/forgot-password" ||
          req.path === "/api/auth/verify-reset-otp" ||
          req.path === "/api/auth/secure-reset-password")
      ) {
        return res.status(503).json({
          error: "Service temporarily unavailable",
          message: message,
          maintenance: true,
          details:
            "The system is currently under maintenance. User registration and password reset are temporarily disabled.",
        });
      }
    }

    // Maintenance mode is off or request is allowed, continue normally
    next();
  } catch (error) {
    console.error("Error in authenticated maintenance mode middleware:", error);
    // On error, allow request to continue (fail open)
    next();
  }
};
