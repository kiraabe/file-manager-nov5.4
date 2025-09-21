import { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";
import { User } from "./db/connection";

// JWT secret (in production, use environment variable)
const JWT_SECRET = process.env.JWT_SECRET || "fallback-secret";

interface TokenPayload {
  id: string;
  email: string;
  role: string;
  iat?: number;
  exp?: number;
}

// JWT functions using proper jsonwebtoken library
export const jwtUtils = {
  sign: (payload: { id: string; email: string; role: string }): string => {
    return jwt.sign(payload, JWT_SECRET, { expiresIn: "7d" });
  },
  verify: (token: string): TokenPayload | null => {
    try {
      const decoded = jwt.verify(token, JWT_SECRET) as TokenPayload;
      return decoded;
    } catch (error) {
      console.log("JWT verification failed:", error.message);
      return null;
    }
  },
};

// reCAPTCHA verification
export const verifyRecaptcha = async (token: string): Promise<boolean> => {
  // Always allow dummy token in development
  if (
    token === "dummy_recaptcha_token" &&
    process.env.NODE_ENV === "development"
  ) {
    console.log("⚠️ Development mode: dummy reCAPTCHA token accepted");
    return true;
  }

  // Check for secret key
  const recaptchaSecret = process.env.RECAPTCHA_SECRET_KEY;

  // If no secret key in development, bypass verification
  if (!recaptchaSecret && process.env.NODE_ENV === "development") {
    console.log(
      "⚠️ Development mode: No reCAPTCHA secret configured, bypassing verification",
    );
    return true;
  }

  // If no secret key in production, fail
  if (!recaptchaSecret) {
    console.error("❌ RECAPTCHA_SECRET_KEY not configured");
    return false;
  }

  try {
    console.log("🔐 Verifying reCAPTCHA token with Google...");
    const response = await fetch(
      "https://www.google.com/recaptcha/api/siteverify",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: new URLSearchParams({
          secret: recaptchaSecret,
          response: token,
        }),
      },
    );

    if (!response.ok) {
      console.error("❌ reCAPTCHA API request failed:", response.status);
      return process.env.NODE_ENV === "development"; // Allow in dev, fail in prod
    }

    const data = await response.json();

    if (data.success) {
      console.log("✅ reCAPTCHA verification successful");
      return true;
    } else {
      console.log(
        "❌ reCAPTCHA verification failed:",
        data["error-codes"] || "Unknown error",
      );

      // In development, be more lenient with certain errors
      if (process.env.NODE_ENV === "development") {
        console.log(
          "⚠️ Development mode: Allowing login despite reCAPTCHA failure",
        );
        return true;
      }

      return false;
    }
  } catch (error) {
    console.error("❌ reCAPTCHA verification error:", error);

    // In development, allow on network errors
    if (process.env.NODE_ENV === "development") {
      console.log("⚠️ Development mode: Network error, allowing login");
      return true;
    }

    return false;
  }
};

// Authentication middleware with enhanced security
export const authenticateToken = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const authHeader = req.headers["authorization"];
    const token = authHeader && authHeader.split(" ")[1];

    if (!token) {
      return res.status(401).json({
        error: "Access token required",
        code: "AUTH_TOKEN_MISSING",
      });
    }

    const payload = jwtUtils.verify(token);
    if (!payload) {
      return res.status(403).json({
        error: "Invalid or expired token",
        code: "AUTH_TOKEN_INVALID",
      });
    }

    const user = await User.findByPk(payload.id, {
      include: [{ association: "Department" }],
      attributes: { exclude: ["password"] }, // Never include password in requests
    });

    if (!user) {
      return res.status(403).json({
        error: "User not found",
        code: "AUTH_USER_NOT_FOUND",
      });
    }

    // Enhanced user status validation
    const userStatus = (user as any).status;

    // Special handling for admin users - automatically fix disabled admin users
    // This prevents admin lockout scenarios where admin users get accidentally disabled
    if (userStatus === "disabled" && user.role === "admin") {
      console.log(
        `⚠️ Admin user ${user.email} found disabled, auto-fixing to active...`,
      );
      try {
        await user.update({ status: "active" });
        console.log(`✅ Auto-fixed admin user ${user.email} status to active`);
        // Continue with the request as the user is now active
      } catch (error) {
        console.error(`❌ Failed to auto-fix admin user ${user.email}:`, error);
        return res.status(403).json({
          error: "Account is disabled. Please contact administrator.",
          code: "ACCOUNT_DISABLED",
          user_status: userStatus,
        });
      }
    } else if (userStatus === "disabled") {
      // For non-admin users, still block disabled accounts
      return res.status(403).json({
        error: "Account is disabled. Please contact administrator.",
        code: "ACCOUNT_DISABLED",
        user_status: userStatus,
      });
    }

    // Check if user account is suspended or in any other non-active state
    if (userStatus && userStatus !== "active") {
      return res.status(403).json({
        error: `Account status '${userStatus}' does not permit access.`,
        code: "ACCOUNT_INACTIVE",
        user_status: userStatus,
      });
    }

    // Validate role exists and is valid
    const validRoles = [
      "user",
      "admin",
      "super_admin",
      "dept_manager",
      "read_only",
    ];
    if (!validRoles.includes(user.role)) {
      console.error(
        `Invalid user role detected: ${user.role} for user ${user.email}`,
      );
      return res.status(403).json({
        error: "Invalid user role. Please contact administrator.",
        code: "INVALID_USER_ROLE",
      });
    }


    // Add user to request object with sanitized data
    (req as any).user = {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      department_id: user.department_id,
      status: userStatus || "active",
      department: (user as any).Department?.name,
      Department: (user as any).Department, // Include full Department object
      created_at: user.created_at || (user as any).createdAt, // Use snake_case field first, fallback to camelCase
      last_login_at: user.last_login_at,
    };

    next();
  } catch (error) {
    console.error("Authentication error:", error);
    return res.status(403).json({
      error: "Authentication failed",
      code: "AUTH_ERROR",
    });
  }
};

// Get current user from request
export const getCurrentUser = (req: Request): User | null => {
  return (req as any).user || null;
};

// Check if user has admin role
export const requireAdmin = (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  const user = getCurrentUser(req);
  if (!user || user.role !== "admin") {
    return res.status(403).json({ error: "Admin access required" });
  }
  next();
};
