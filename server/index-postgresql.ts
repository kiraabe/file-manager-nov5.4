import express from "express";
import cors from "cors";
import { handleDemo } from "./routes/demo";
import { authenticateToken } from "./auth";
import { initializePostgreSQLDatabase, models, sequelize } from "./db/postgresql-init";
import { HybridFileStorage } from "./services/hybridFileStorageOptimized";
import { createFileRoutes } from "./routes/files";
import {
  checkMaintenanceMode,
  checkMaintenanceModeForAuth,
} from "./middleware/maintenance";

// PostgreSQL Auth routes
import {
  handleLogin,
  handleRegister,
  handleMe,
  handleLogout,
  handleGetDepartments,
  handlePasswordResetRequest,
  handlePasswordReset,
} from "./routes/auth-postgresql";

// Import other route handlers that we'll keep
import {
  handleSendOtp,
  handleVerifyOtp,
} from "./routes/otp-email";

import {
  handlePasswordResetRequest as handleSecurePasswordResetRequest,
  handleOtpVerification,
  handlePasswordUpdate,
  handleCleanupExpiredOtps,
  handleCleanupFailedEmail,
} from "./routes/secure-password-reset";

import { handleDemoNotifications } from "./routes/demo-notifications";

// Import admin routes
import {
  handleGetAllUsers,
  handleCreateUser,
  handleUpdateUser,
  handleDeleteUser,
  handleGetSystemStats,
  handleGetSecurityAudits,
  handleGetSettings,
  handleUpdateSettings,
  handleSystemHealth,
  handleCleanupSystem,
  handleExportAnalytics,
  handleGetAnalytics,
  handleGetSystemLogs,
  handleGetBackupLogs,
  handleRunDiagnostics,
  handleNetworkDiagnostics,
  handleCheckUserAccess,
  handleCreateTestUsers,
} from "./routes/admin";

import {
  backupScheduler,
  enhancedSecureAuthService,
  notificationService,
} from "./services";

const app = express();
// Trust proxy to get real client IPs behind reverse proxies (Nginx, etc.)
app.set("trust proxy", true);

// Normalize client IPs when behind reverse proxies or the platform proxy.
// This middleware prefers X-Forwarded-For / X-Real-IP and exposes a stable
// property `req.realIp`. It will also override `req.ip` when it detects
// the request came from localhost but the proxy provided a real client IP.
app.use((req, res, next) => {
  const header = (req.headers['x-forwarded-for'] || req.headers['x-real-ip'] || req.headers['true-client-ip'] || req.headers['cf-connecting-ip']) as string | undefined;
  if (header && typeof header === 'string') {
    const ip = header.split(',')[0].trim();
    (req as any).realIp = ip;
    try {
      // Always prefer forwarded header IP when provided by proxy/platform
      (req as any).ip = ip;
    } catch (e) {
      // ignore
    }
  }
  next();
});

const PORT = process.env.PORT || 8080;

// Enhanced CORS configuration
app.use(cors({
  origin: process.env.NODE_ENV === 'production' 
    ? [process.env.FRONTEND_URL, 'https://your-domain.com'].filter(Boolean)
    : true,
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With']
}));

// Request parsing middleware
app.use(express.json({ 
  limit: '100mb',
  verify: (req, res, buf) => {
    // Store raw body for file uploads if needed
    req.rawBody = buf;
  }
}));
app.use(express.urlencoded({ extended: true, limit: '100mb' }));

// Health check endpoint (before maintenance mode)
app.get("/api/ping", (req, res) => {
  res.json({ 
    message: "Server is running with PostgreSQL",
    timestamp: new Date().toISOString(),
    database: "PostgreSQL",
    version: "2.0.0"
  });
});

// Maintenance mode middleware (only for non-auth routes)
app.use("/api", (req, res, next) => {
  // Skip maintenance check for auth endpoints and health checks
  if (req.path.startsWith("/auth") || req.path === "/ping") {
    return next();
  }
  return checkMaintenanceMode(req, res, next);
});

// Initialize PostgreSQL and services
let fileStorage: HybridFileStorage;

// Initialize PostgreSQL database (async, don't block server start)
initializePostgreSQLDatabase()
  .then(async () => {
    // Initialize hybrid file storage service
    fileStorage = new HybridFileStorage(sequelize, models);
    console.log("✅ Hybrid file storage service initialized");
    
    // Initialize services that depend on database
    console.log("🔄 Initializing database-dependent services...");

    // Initialize Enhanced Secure Auth Service
    try {
      await enhancedSecureAuthService.initialize();
      console.log("✅ Enhanced Secure Auth Service initialized");
    } catch (error) {
      console.warn("⚠️ Enhanced Secure Auth Service initialization warning:", error);
    }

    // Initialize notification service
    try {
      await notificationService.initialize();
      console.log("✅ Notification service initialized");
    } catch (error) {
      console.warn("⚠️ Notification service initialization warning:", error);
    }

    // Initialize backup scheduler after database is ready
    console.log("🗂️ Setting up backup scheduler integration...");
    try {
      await backupScheduler.initialize();
      console.log("✅ Backup scheduler initialized");

      // Check database settings for automatic backups
      await backupScheduler.checkDatabaseSettingsAndStart();
      console.log("✅ Backup scheduler integration complete");
    } catch (error) {
      console.warn("⚠️ Backup scheduler initialization warning:", error);
    }
  })
  .catch((error) => {
    console.error("Failed to initialize PostgreSQL database:", error);
  });

// Demo endpoint
app.get("/api/demo", handleDemo);

// === AUTH ROUTES (PostgreSQL) ===
app.post("/api/auth/login", checkMaintenanceModeForAuth, handleLogin);
app.post("/api/auth/register", checkMaintenanceModeForAuth, handleRegister);
app.get("/api/auth/me", authenticateToken, handleMe);
app.post("/api/auth/logout", authenticateToken, handleLogout);
app.get("/api/auth/departments", handleGetDepartments);
app.post("/api/auth/request-password-reset", checkMaintenanceModeForAuth, handlePasswordResetRequest);
app.post("/api/auth/reset-password", checkMaintenanceModeForAuth, handlePasswordReset);

// === FILE ROUTES (PostgreSQL with Hybrid Storage) ===
app.use("/api/files", (req, res, next) => {
  if (!fileStorage) {
    return res.status(503).json({ error: "File storage service not initialized yet" });
  }
  const fileRouter = createFileRoutes(fileStorage);
  fileRouter(req, res, next);
});

// === OTP EMAIL ROUTES ===
app.post("/api/otp/send", handleSendOtp);
app.post("/api/otp/verify", handleVerifyOtp);

// === SECURE PASSWORD RESET ROUTES ===
app.post("/api/secure-auth/request-reset", handleSecurePasswordResetRequest);
app.post("/api/secure-auth/verify-otp", handleOtpVerification);
app.post("/api/secure-auth/update-password", handlePasswordUpdate);
app.post("/api/secure-auth/cleanup-expired", handleCleanupExpiredOtps);
app.post("/api/secure-auth/cleanup-failed-email", handleCleanupFailedEmail);

// === DEMO NOTIFICATIONS ===
app.get("/api/notifications/demo", authenticateToken, handleDemoNotifications);

// === ADMIN ROUTES ===
app.get("/api/admin/users", authenticateToken, handleGetAllUsers);
app.post("/api/admin/users", authenticateToken, handleCreateUser);
app.put("/api/admin/users/:id", authenticateToken, handleUpdateUser);
app.delete("/api/admin/users/:id", authenticateToken, handleDeleteUser);
app.get("/api/admin/stats", authenticateToken, handleGetSystemStats);
app.get("/api/admin/security/audits", authenticateToken, handleGetSecurityAudits);
app.get("/api/admin/settings", authenticateToken, handleGetSettings);
app.put("/api/admin/settings", authenticateToken, handleUpdateSettings);
app.get("/api/admin/health", authenticateToken, handleSystemHealth);
app.post("/api/admin/cleanup", authenticateToken, handleCleanupSystem);
app.get("/api/admin/analytics/export", authenticateToken, handleExportAnalytics);
app.get("/api/admin/analytics", authenticateToken, handleGetAnalytics);
app.get("/api/admin/logs", authenticateToken, handleGetSystemLogs);
app.get("/api/admin/backup-logs", authenticateToken, handleGetBackupLogs);
app.post("/api/admin/diagnostics", authenticateToken, handleRunDiagnostics);
app.post("/api/admin/network-diagnostics", authenticateToken, handleNetworkDiagnostics);
app.post("/api/admin/check-user-access", authenticateToken, handleCheckUserAccess);
app.post("/api/admin/create-test-users", authenticateToken, handleCreateTestUsers);

// Enhanced health check with database status
app.get("/api/health", async (req, res) => {
  try {
    // Test database connection
    await sequelize.authenticate();
    
    // Test file storage if initialized
    const storageStatus = fileStorage ? "initialized" : "pending";
    
    res.json({
      status: "healthy",
      database: "PostgreSQL connected",
      fileStorage: storageStatus,
      timestamp: new Date().toISOString(),
      services: {
        authService: "active",
        notificationService: "active",
        backupScheduler: "active"
      }
    });
  } catch (error) {
    res.status(503).json({
      status: "unhealthy",
      error: "PostgreSQL connection failed",
      timestamp: new Date().toISOString()
    });
  }
});

// Global error handler
app.use((error: any, req: express.Request, res: express.Response, next: express.NextFunction) => {
  console.error("Global error handler:", error);
  
  // PostgreSQL specific errors
  if (error.name === 'SequelizeConnectionError') {
    return res.status(503).json({
      error: "Database connection error",
      message: "PostgreSQL is temporarily unavailable"
    });
  }
  
  if (error.name === 'SequelizeValidationError') {
    return res.status(400).json({
      error: "Validation error",
      details: error.errors?.map((e: any) => ({
        field: e.path,
        message: e.message
      }))
    });
  }

  // File storage errors
  if (error.message?.includes('Storage limit exceeded')) {
    return res.status(413).json({
      error: "Storage limit exceeded",
      message: error.message
    });
  }

  // Generic error response
  res.status(error.status || 500).json({
    error: error.message || "Internal server error",
    timestamp: new Date().toISOString()
  });
});

// 404 handler
app.use("*", (req, res) => {
  res.status(404).json({
    error: "Route not found",
    path: req.originalUrl,
    method: req.method
  });
});

// Start server
app.listen(PORT, () => {
  console.log(`🚀 File Management Server (PostgreSQL) running on port ${PORT}`);
  console.log(`📊 Database: PostgreSQL with hybrid file storage`);
  console.log(`🌍 Environment: ${process.env.NODE_ENV || 'development'}`);
  console.log(`🔗 Health check: http://localhost:${PORT}/api/health`);
});

export default app;
