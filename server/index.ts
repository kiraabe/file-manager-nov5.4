import express from "express";
import cors from "cors";
import { createServer } from "http";
import { handleDemo } from "./routes/demo";
import { authenticateToken, requireAdmin } from "./auth";
import {
  initializePostgreSQLDatabase,
  models,
  sequelize,
} from "./db/postgresql-init";
import { HybridFileStorage } from "./services/hybridFileStorageOptimized";
import { socketService } from "./services/socketService";
import { notificationTriggerService } from "./services/notificationTriggerService";
import { createFileRoutes } from "./routes/files";
import {
  handleGetFolders,
  handleCreateFolder,
  handleDeleteFolder,
  handleGetFolder,
  handleUpdateFolder,
  handleGetFolderTree,
  handleGetFolderPath,
} from "./routes/folders-simple";
import { autoUnlockExpiredAccounts } from "./middleware/loginProtection";
import loginProtectionScheduler from "./services/loginProtectionScheduler";
import { initializeLoginProtectionConfig } from "./config/loginProtection";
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
import { handleSendOtp, handleVerifyOtp } from "./routes/otp-email";

import {
  handlePasswordResetRequest as handleSecurePasswordResetRequest,
  handleOtpVerification,
  handlePasswordUpdate,
  handleCleanupExpiredOtps,
  handleCleanupFailedEmail,
} from "./routes/secure-password-reset";

// Import new secure forgot password routes
import {
  handleForgotPasswordRequest,
  handleVerifyResetOtp,
  handlePasswordReset as handleSecurePasswordReset,
  handleForgotPasswordHealth,
  handleForgotPasswordCleanup,
} from "./routes/secure-forgot-password";

// Import email testing routes
import {
  handleEmailTest,
  handleEmailProviderInfo,
  handleSendTestOtp,
} from "./routes/email-test";

// Import landholding department setup
import {
  setupLandholdingDepartmentStructure,
  getDepartmentHierarchyForAdmin,
} from "./routes/setup-landholding-departments";

// Import admin routes
import {
  getUsers,
  checkUser,
  createUser,
  updateUser,
  deleteUser,
  getStatistics,
  getSecurityAuditLogs as getSecurityAuditLogsAdmin,
  getGlobalSettings,
  updateGlobalSettings,
  getSystemHealth,
  resetSecurityForDeployment,
  getActivityLogs,
  getDepartments,
  createDepartment,
  updateDepartment,
  deleteDepartment,
  getHierarchicalDepartments,
  seedDepartmentTestData,
  getNetworkDiagnostics,
  getStorageByDepartments as getStorageByDepartmentsAdmin,
  getFileTypesAnalytics,
  getDepartmentUsersAnalytics,
  getUsersAnalytics,
  getMonthlyActivityAnalytics,
  getStorageAnalytics,
  toggleMaintenanceMode,
} from "./routes/admin";

// Import analytics export routes
import {
  handleAnalyticsExport,
  handleGetExportStatus,
  handleDownloadExport,
} from "./routes/analytics-export";

// Import dashboard routes
import { getDashboardStats } from "./routes/dashboard";
import { getRealtimeAnalytics } from "./routes/real-time-analytics";
import {
  getFileTypesDistribution,
  getDepartmentStorageAnalysis,
  getUserActivityLeaderboard,
  getActivityTemporalTrends,
  getStorageOverview,
} from "./routes/file-management-analytics";

// Import notification routes
import {
  getNotifications,
  markNotificationRead,
  markNotificationsRead,
  markAllNotificationsRead,
  clearAllNotifications,
  getUnreadCount,
  sendDemoNotification,
  sendUrgentNotification,
  testRealtimeNotification,
  getNotificationStats,
  getNotificationById,
  cleanupOldNotifications,
} from "./routes/notifications";

// Import notification test routes
import {
  testCreateNotification,
  testFileUploadNotification,
  testFileShareNotification,
  testStorageNotifications,
} from "./routes/notification-test";

// Import urgent notification test routes
import {
  testFileUploadNotification as testUrgentFileUpload,
  testFileReceivedNotification as testUrgentFileReceived,
  testStorageFullNotification as testUrgentStorageFull,
  testStorageWarningNotification as testUrgentStorageWarning,
} from "./routes/urgent-notification-test";

// Import comprehensive notification test routes
import {
  testAllNotificationTypes,
  testFileUploadNotification as testUploadNotif,
  testFileCreateNotification,
  testFileReceivedNotification,
  testStorageFullNotification,
  testResetNotification,
  testReadonlyNotification,
  clearAllTestNotifications,
} from "./routes/notification-comprehensive-test";

// Import storage routes
import {
  getStorageByDepartments,
  getStorageByUsers,
  getStorageSettings,
  updateStorageSettings,
  getAnalyticsStorage,
} from "./routes/storage";

// Import profile routes
import {
  handleUpdateProfile,
  handleChangePassword,
  handleGetSettings,
  handleUpdateSettings,
} from "./routes/profile";

// Import admin password reset routes
import {
  resetPasswordWithCredentials,
  downloadCredentials,
} from "./routes/password-reset-admin";

// Import security routes
import {
  getEnhancedSecurityMetrics,
  getLockedAccounts,
  getFailedAttempts,
  getSecurityAlerts,
  unlockUserAccount,
  resetFailedAttempts,
  getLoginHistory,
  getSecurityAuditLogs,
} from "./routes/security";

// Import geolocation routes
import {
  getGeolocation,
  getBulkGeolocation,
  getGeolocationHealth,
} from "./routes/geolocation";

// Import setup departments route
import { setupLandholdingDepartments } from "./routes/setup-departments";

// Import IP info route for IP detection diagnostics
import { handleGetIPInfo } from "./routes/ip-info";
import {
  handleIPDiagnostics,
  handleIPDiagnosticsAdminOnly,
  handleTestLoginIPLogging,
} from "./routes/ip-diagnostics";

// Import test routes (development only)
import {
  setTestForcePasswordChange,
  resetTestForcePasswordChange,
} from "./routes/test-force-password";
import { testFileValidation } from "./routes/test-file-validation";
import { recreateTestUsers } from "./routes/fix-users";
import { debugIpDetection } from "./routes/debug-ip";
import { fixAdminData } from "./routes/fix-admin-data";
import { checkAdminUsers } from "./routes/check-admin-users";

// Import email verification routes
import {
  sendVerificationEmail,
  verifyEmailCode,
  getVerificationStatus,
  resendVerificationCode,
  testSendGridConnection,
} from "./routes/email-verification";

// Import user routes
import {
  handleSearchUsers,
  handleGetEligibleUsersForSharing,
} from "./routes/users-simple";

// Import file update handler for renaming
import { handleUpdateFile } from "./routes/files-simple";
import { exportDatabase } from "./routes/db-export";

const app = express();
// Trust proxy to get real client IPs behind reverse proxies (Nginx, etc.)
app.set("trust proxy", true);

// Normalize client IPs when behind reverse proxies or the platform proxy.
// This middleware prefers X-Forwarded-For / X-Real-IP and exposes a stable
// property `req.realIp`. It will also override `req.ip` when it detects
// the request came from localhost but the proxy provided a real client IP.
app.use((req, res, next) => {
  const header = (req.headers["x-forwarded-for"] ||
    req.headers["x-real-ip"] ||
    req.headers["true-client-ip"] ||
    req.headers["cf-connecting-ip"]) as string | undefined;
  if (header && typeof header === "string") {
    const ip = header.split(",")[0].trim();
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

// Create HTTP server for Socket.IO integration
const httpServer = createServer(app);

// Initialize Socket.IO for real-time notifications (production only)
let io = null;
if (process.env.NODE_ENV === "production") {
  try {
    io = socketService.initialize(httpServer);
    app.set("io", io);
    console.log("✅ Socket.IO initialized for real-time notifications");
  } catch (error) {
    console.warn("⚠️ Socket.IO initialization failed:", error.message);
    console.log("📝 Running without real-time notifications (REST API only)");
  }
} else {
  console.log("🔧 Development mode: Socket.IO handled by Vite plugin");
}

// Enhanced CORS configuration
app.use(
  cors({
    origin:
      process.env.NODE_ENV === "production"
        ? [process.env.FRONTEND_URL, "https://your-domain.com"].filter(Boolean)
        : true,
    credentials: true,
    methods: ["GET", "POST", "PUT", "DELETE", "PATCH", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization", "X-Requested-With"],
  }),
);

// Request parsing middleware
app.use(
  express.json({
    limit: "100mb",
    verify: (req, res, buf) => {
      // Store raw body for file uploads if needed
      (req as any).rawBody = buf;
    },
  }),
);
app.use(express.urlencoded({ extended: true, limit: "100mb" }));

// Health check endpoint (before maintenance mode)
app.get("/api/ping", (req, res) => {
  res.json({
    message: "Server is running with PostgreSQL",
    timestamp: new Date().toISOString(),
    database: "PostgreSQL",
    version: "2.0.0",
  });
});

// Temporary endpoint to disable maintenance mode (for debugging)
app.post("/api/disable-maintenance", async (req, res) => {
  try {
    await models.SystemSettings.upsert({
      key: "maintenance_mode",
      value: "false",
      category: "maintenance",
      description: "Enable/disable system maintenance mode",
    });

    // Clear the maintenance cache
    const { clearMaintenanceCache } = await import("./middleware/maintenance");
    clearMaintenanceCache();

    res.json({
      success: true,
      message: "Maintenance mode disabled successfully",
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: "Failed to disable maintenance mode",
      details: error.message,
    });
  }
});

// Temporary endpoint to fix admin force password change flag
app.post("/api/fix-admin-password", async (req, res) => {
  try {
    // Find all admin users and set force_password_change to false
    const adminUsers = await models.User.findAll({
      where: { role: "admin" },
    });

    if (adminUsers.length === 0) {
      return res.json({
        success: false,
        message: "No admin users found",
        timestamp: new Date().toISOString(),
      });
    }

    const updates = [];
    for (const admin of adminUsers) {
      await admin.update({
        force_password_change: false,
      });
      updates.push(admin.email);
    }

    res.json({
      success: true,
      message: `Fixed force_password_change flag for ${updates.length} admin user(s)`,
      updated_admins: updates,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: "Failed to fix admin password flag",
      details: error.message,
    });
  }
});

// Global maintenance mode middleware (for all routes)
app.use(checkMaintenanceMode);

// API-specific maintenance mode middleware (legacy - keeping for backwards compatibility)
app.use("/api", (req, res, next) => {
  // Skip maintenance check for auth endpoints and health checks
  if (req.path.startsWith("/auth") || req.path === "/ping") {
    return next();
  }
  return next(); // Global middleware already handled this
});

// Initialize PostgreSQL and services
let fileStorage: HybridFileStorage;

// Initialize PostgreSQL database (async, don't block server start)
if (process.env.SKIP_DB_INIT === "true") {
  console.warn(
    "⏭️ SKIP_DB_INIT enabled - skipping PostgreSQL initialization. Running in maintenance mode.",
  );
} else {
  initializePostgreSQLDatabase()
    .then(async () => {
      // Initialize hybrid file storage service
      fileStorage = new HybridFileStorage(sequelize, models);
      console.log("��� Hybrid file storage service initialized");

      // Initialize services that depend on database
      console.log("🔄 Initializing database-dependent services...");

      // Initialize login protection configuration
      console.log("🔐 Initializing login protection system...");
      initializeLoginProtectionConfig();

      // Initialize login protection scheduler in production only (reduce DB pressure in dev)
      if (process.env.NODE_ENV === "production") {
        setTimeout(() => {
          loginProtectionScheduler.initialize();
        }, 2000);
      }

      console.log("�� Basic services ready");
    })
    .catch((error) => {
      console.error("Failed to initialize PostgreSQL database:", error);
    });
}

// Demo endpoint
app.get("/api/demo", handleDemo);

// === AUTH ROUTES (PostgreSQL) ===
app.post(
  "/api/auth/login",
  autoUnlockExpiredAccounts,
  // checkMaintenanceModeForAuth, // Temporarily disabled to allow admin access during database issues
  handleLogin,
);
app.post("/api/auth/register", checkMaintenanceModeForAuth, handleRegister);
app.get("/api/auth/me", authenticateToken, handleMe);
app.post("/api/auth/logout", authenticateToken, handleLogout);
app.get("/api/auth/departments", handleGetDepartments);
app.post(
  "/api/auth/request-password-reset",
  checkMaintenanceModeForAuth,
  handlePasswordResetRequest,
);
app.post(
  "/api/auth/reset-password",
  checkMaintenanceModeForAuth,
  handlePasswordReset,
);

// === SECURE FORGOT PASSWORD ROUTES ===
app.post(
  "/api/auth/forgot-password",
  checkMaintenanceModeForAuth,
  handleForgotPasswordRequest,
);
app.post(
  "/api/auth/verify-reset-otp",
  checkMaintenanceModeForAuth,
  handleVerifyResetOtp,
);
app.post(
  "/api/auth/secure-reset-password",
  checkMaintenanceModeForAuth,
  handleSecurePasswordReset,
);
app.get("/api/auth/forgot-password/health", handleForgotPasswordHealth);
app.post(
  "/api/auth/forgot-password/cleanup",
  authenticateToken,
  requireAdmin,
  handleForgotPasswordCleanup,
);

// === EMAIL TESTING ROUTES (for debugging) ===
app.get("/api/email/test", handleEmailTest);
app.get("/api/email/provider-info", handleEmailProviderInfo);
app.post(
  "/api/email/send-test-otp",
  authenticateToken,
  requireAdmin,
  handleSendTestOtp,
);

// === FILE ROUTES (PostgreSQL with Hybrid Storage) ===
app.use("/api/files", async (req, res, next) => {
  if (!fileStorage) {
    // Wait up to 10 seconds for file storage to initialize
    let retries = 20; // 20 * 500ms = 10 seconds
    while (!fileStorage && retries > 0) {
      await new Promise((resolve) => setTimeout(resolve, 500));
      retries--;
    }

    if (!fileStorage) {
      return res.status(503).json({
        error: "File storage service is still initializing",
        retryAfter: 2,
        message: "Please wait a moment and try again",
      });
    }
  }
  const fileRouter = createFileRoutes(fileStorage);
  fileRouter(req, res, next);
});

// === FOLDER ROUTES ===
app.get("/api/folders", authenticateToken, handleGetFolders);
app.post("/api/folders", authenticateToken, handleCreateFolder);
app.get("/api/folders/tree", authenticateToken, handleGetFolderTree);
app.get("/api/folders/:id/path", authenticateToken, handleGetFolderPath);
app.get("/api/folders/:id", authenticateToken, handleGetFolder);
app.put("/api/folders/:id", authenticateToken, handleUpdateFolder);
app.delete("/api/folders/:id", authenticateToken, handleDeleteFolder);

// === FILE UPDATE ROUTE (for renaming files) ===
app.put("/api/files/:id", authenticateToken, handleUpdateFile);

// === OTP EMAIL ROUTES ===
app.post("/api/otp/send", handleSendOtp);
app.post("/api/otp/verify", handleVerifyOtp);

// === SECURE PASSWORD RESET ROUTES ===
app.post("/api/secure-auth/request-reset", handleSecurePasswordResetRequest);
app.post("/api/secure-auth/verify-otp", handleOtpVerification);
app.post("/api/secure-auth/update-password", handlePasswordUpdate);
app.post("/api/secure-auth/cleanup-expired", handleCleanupExpiredOtps);
app.post("/api/secure-auth/cleanup-failed-email", handleCleanupFailedEmail);

// === DASHBOARD ROUTES ===
app.get("/api/dashboard/stats", authenticateToken, getDashboardStats);
app.get(
  "/api/admin/analytics/realtime",
  authenticateToken,
  requireAdmin,
  getRealtimeAnalytics,
);

// === FILE MANAGEMENT ANALYTICS ROUTES ===
app.get(
  "/api/admin/analytics/file-types-distribution",
  authenticateToken,
  requireAdmin,
  getFileTypesDistribution,
);
app.get(
  "/api/admin/analytics/department-storage",
  authenticateToken,
  requireAdmin,
  getDepartmentStorageAnalysis,
);
app.get(
  "/api/admin/analytics/user-activity-leaderboard",
  authenticateToken,
  requireAdmin,
  getUserActivityLeaderboard,
);
app.get(
  "/api/admin/analytics/activity-trends",
  authenticateToken,
  requireAdmin,
  getActivityTemporalTrends,
);
app.get(
  "/api/admin/analytics/storage-overview",
  authenticateToken,
  requireAdmin,
  getStorageOverview,
);

// === NOTIFICATION ROUTES ===
app.get("/api/notifications", authenticateToken, getNotifications);
app.get("/api/notifications/stats", authenticateToken, getNotificationStats);
app.get("/api/notifications/unread-count", authenticateToken, getUnreadCount);
app.get(
  "/api/notifications/:notificationId",
  authenticateToken,
  getNotificationById,
);
app.post(
  "/api/notifications/mark-read",
  authenticateToken,
  markNotificationRead,
);
app.post(
  "/api/notifications/mark-multiple-read",
  authenticateToken,
  markNotificationsRead,
);
app.post(
  "/api/notifications/mark-all-read",
  authenticateToken,
  markAllNotificationsRead,
);
app.delete(
  "/api/notifications/clear-all",
  authenticateToken,
  clearAllNotifications,
);
app.post(
  "/api/notifications/cleanup",
  authenticateToken,
  requireAdmin,
  cleanupOldNotifications,
);
app.post("/api/notifications/demo", authenticateToken, sendDemoNotification);
app.post(
  "/api/notifications/urgent",
  authenticateToken,
  sendUrgentNotification,
);
app.post(
  "/api/notifications/test-realtime",
  authenticateToken,
  testRealtimeNotification,
);

// === NOTIFICATION TEST ROUTES ===
app.post(
  "/api/notifications/test/create",
  authenticateToken,
  testCreateNotification,
);
app.post(
  "/api/notifications/test/upload",
  authenticateToken,
  testFileUploadNotification,
);
app.post(
  "/api/notifications/test/share",
  authenticateToken,
  testFileShareNotification,
);
app.post(
  "/api/notifications/test/storage",
  authenticateToken,
  testStorageNotifications,
);

// === COMPREHENSIVE NOTIFICATION TEST ROUTES ===
app.post(
  "/api/notifications/test/all",
  authenticateToken,
  testAllNotificationTypes,
);
app.post(
  "/api/notifications/test/file-upload",
  authenticateToken,
  testUploadNotif,
);
app.post(
  "/api/notifications/test/file-create",
  authenticateToken,
  testFileCreateNotification,
);
app.post(
  "/api/notifications/test/file-received",
  authenticateToken,
  testFileReceivedNotification,
);
app.post(
  "/api/notifications/test/storage-full",
  authenticateToken,
  testStorageFullNotification,
);
app.post(
  "/api/notifications/test/reset",
  authenticateToken,
  testResetNotification,
);
app.post(
  "/api/notifications/test/readonly",
  authenticateToken,
  testReadonlyNotification,
);
app.delete(
  "/api/notifications/test/clear",
  authenticateToken,
  clearAllTestNotifications,
);

// === URGENT NOTIFICATION TEST ROUTES ===
app.post(
  "/api/notifications/test-file-upload",
  authenticateToken,
  testUrgentFileUpload,
);
app.post(
  "/api/notifications/test-file-received",
  authenticateToken,
  testUrgentFileReceived,
);
app.post(
  "/api/notifications/test-storage-full",
  authenticateToken,
  testUrgentStorageFull,
);
app.post(
  "/api/notifications/test-storage-warning",
  authenticateToken,
  testUrgentStorageWarning,
);

// === PROFILE ROUTES ===
app.get("/api/profile/settings", authenticateToken, handleGetSettings);
app.put("/api/profile", authenticateToken, handleUpdateProfile);
app.put(
  "/api/profile/change-password",
  authenticateToken,
  handleChangePassword,
);
app.put("/api/profile/settings", authenticateToken, handleUpdateSettings);

// === STORAGE ROUTES ===
app.get(
  "/api/admin/storage/departments",
  authenticateToken,
  requireAdmin,
  getStorageByDepartments,
);
app.get(
  "/api/admin/storage/users",
  authenticateToken,
  requireAdmin,
  getStorageByUsers,
);
app.get(
  "/api/admin/storage/settings",
  authenticateToken,
  requireAdmin,
  getStorageSettings,
);
app.put(
  "/api/admin/storage/settings",
  authenticateToken,
  requireAdmin,
  updateStorageSettings,
);

// === SECURITY ROUTES ===
app.get(
  "/api/admin/enhanced-security-metrics",
  authenticateToken,
  requireAdmin,
  getEnhancedSecurityMetrics,
);
app.get(
  "/api/admin/security/locked-accounts",
  authenticateToken,
  requireAdmin,
  getLockedAccounts,
);
app.get(
  "/api/admin/security/failed-attempts",
  authenticateToken,
  requireAdmin,
  getFailedAttempts,
);
app.get(
  "/api/admin/security/alerts",
  authenticateToken,
  requireAdmin,
  getSecurityAlerts,
);
app.post(
  "/api/admin/security/unlock-account/:id",
  authenticateToken,
  requireAdmin,
  unlockUserAccount,
);
app.post(
  "/api/admin/security/reset-attempts/:id",
  authenticateToken,
  requireAdmin,
  resetFailedAttempts,
);
app.get(
  "/api/admin/login-history",
  authenticateToken,
  requireAdmin,
  getLoginHistory,
);
app.get(
  "/api/admin/security-audit-logs",
  authenticateToken,
  requireAdmin,
  getSecurityAuditLogs,
);

// === GEOLOCATION ROUTES ===
app.get("/api/geolocation/health", getGeolocationHealth);
app.get("/api/geolocation/:ip", authenticateToken, getGeolocation);
app.post("/api/geolocation/bulk", authenticateToken, getBulkGeolocation);

// === IP INFO ROUTE (Admin) ===
app.get("/api/ip/info", authenticateToken, requireAdmin, handleGetIPInfo);
app.get(
  "/api/admin/ip-diagnostics",
  authenticateToken,
  requireAdmin,
  handleIPDiagnosticsAdminOnly,
);

// === EMAIL VERIFICATION ROUTES ===
app.post("/api/email-verification/send", sendVerificationEmail);
app.post("/api/email-verification/verify", verifyEmailCode);
app.get("/api/email-verification/status/:email", getVerificationStatus);
app.post("/api/email-verification/resend", resendVerificationCode);
app.post(
  "/api/email-verification/test",
  authenticateToken,
  requireAdmin,
  testSendGridConnection,
);

// === USER ROUTES ===
app.get("/api/users/search", authenticateToken, handleSearchUsers);
app.get(
  "/api/users/eligible-for-sharing",
  authenticateToken,
  handleGetEligibleUsersForSharing,
);

// === SETUP ROUTES ===
app.post(
  "/api/admin/setup-departments",
  authenticateToken,
  requireAdmin,
  setupLandholdingDepartments,
);

// === TEST ROUTES (Development only) ===
if (process.env.NODE_ENV !== "production") {
  app.post("/api/test/set-force-password-change", setTestForcePasswordChange);
  app.post(
    "/api/test/reset-force-password-change",
    resetTestForcePasswordChange,
  );
  app.post("/api/test/file-validation", testFileValidation);
  app.post("/api/test/fix-users", recreateTestUsers);

  // Debug IP detection
  app.get("/api/debug/ip", debugIpDetection);

  // Enhanced IP diagnostics (detailed proxy and configuration info)
  app.get("/api/debug/ip-diagnostics", handleIPDiagnostics);
  app.get("/api/debug/test-login-ip-logging", handleTestLoginIPLogging);
}

// === LANDHOLDING DEPARTMENT ROUTES ===
app.post(
  "/api/admin/setup-landholding-departments",
  setupLandholdingDepartmentStructure,
);
app.get("/api/admin/department-hierarchy", getDepartmentHierarchyForAdmin);

// === ADMIN ROUTES ===
app.get("/api/admin/users", authenticateToken, requireAdmin, getUsers);
app.post("/api/admin/check-user", authenticateToken, requireAdmin, checkUser);
app.post("/api/admin/users", authenticateToken, requireAdmin, createUser);
app.put("/api/admin/users/:id", authenticateToken, requireAdmin, updateUser);
app.delete("/api/admin/users/:id", authenticateToken, requireAdmin, deleteUser);
app.post("/api/admin/fix-admin-data", fixAdminData);
app.get("/api/admin/check-admin-users", checkAdminUsers);

// === ADMIN PASSWORD RESET ROUTES ===
app.post(
  "/api/admin/users/:userId/reset-password",
  authenticateToken,
  requireAdmin,
  resetPasswordWithCredentials,
);
app.get(
  "/api/admin/users/:userId/download-credentials",
  authenticateToken,
  requireAdmin,
  downloadCredentials,
);
app.get("/api/admin/stats", authenticateToken, requireAdmin, getStatistics);
app.get(
  "/api/admin/statistics",
  authenticateToken,
  requireAdmin,
  getStatistics,
); // Alternative endpoint
app.get(
  "/api/admin/security/audits",
  authenticateToken,
  requireAdmin,
  getSecurityAuditLogs,
);
app.get(
  "/api/admin/settings",
  authenticateToken,
  requireAdmin,
  getGlobalSettings,
);
app.put(
  "/api/admin/settings",
  authenticateToken,
  requireAdmin,
  updateGlobalSettings,
);
app.post(
  "/api/admin/maintenance/toggle",
  authenticateToken,
  requireAdmin,
  toggleMaintenanceMode,
);
app.get("/api/admin/health", authenticateToken, requireAdmin, getSystemHealth);
app.post(
  "/api/admin/cleanup",
  authenticateToken,
  requireAdmin,
  resetSecurityForDeployment,
);
app.get("/api/admin/analytics", authenticateToken, requireAdmin, getStatistics);
app.get("/api/admin/logs", authenticateToken, requireAdmin, getActivityLogs);
// Database export (admin only)
app.get(
  "/api/admin/database/export",
  authenticateToken,
  requireAdmin,
  exportDatabase,
);
app.get(
  "/api/admin/activity-logs",
  authenticateToken,
  requireAdmin,
  getActivityLogs,
); // Alternative endpoint
app.get(
  "/api/admin/departments",
  authenticateToken,
  requireAdmin,
  getDepartments,
);
app.post(
  "/api/admin/departments",
  authenticateToken,
  requireAdmin,
  createDepartment,
);
app.put(
  "/api/admin/departments/:id",
  authenticateToken,
  requireAdmin,
  updateDepartment,
);
app.delete(
  "/api/admin/departments/:id",
  authenticateToken,
  requireAdmin,
  deleteDepartment,
);
app.get(
  "/api/admin/departments/hierarchical",
  authenticateToken,
  requireAdmin,
  getHierarchicalDepartments,
);
app.post(
  "/api/admin/departments/seed-test-data",
  authenticateToken,
  requireAdmin,
  seedDepartmentTestData,
);
app.get(
  "/api/admin/user-activities",
  authenticateToken,
  requireAdmin,
  getActivityLogs,
); // Alternative endpoint
app.post(
  "/api/admin/network-diagnostics",
  authenticateToken,
  requireAdmin,
  getNetworkDiagnostics,
);

// === ANALYTICS ROUTES ===
app.get(
  "/api/admin/analytics/file-types",
  authenticateToken,
  requireAdmin,
  getFileTypesAnalytics,
);
app.get(
  "/api/admin/analytics/department-users",
  authenticateToken,
  requireAdmin,
  getDepartmentUsersAnalytics,
);
app.get(
  "/api/admin/analytics/users",
  authenticateToken,
  requireAdmin,
  getUsersAnalytics,
);
app.get(
  "/api/admin/analytics/monthly-activity",
  authenticateToken,
  requireAdmin,
  getMonthlyActivityAnalytics,
);
app.get(
  "/api/admin/analytics/storage",
  authenticateToken,
  requireAdmin,
  getStorageAnalytics,
);

// === ANALYTICS EXPORT ROUTES ===
app.post(
  "/api/admin/analytics/export",
  authenticateToken,
  requireAdmin,
  handleAnalyticsExport,
);
app.get(
  "/api/admin/analytics/export/status/:taskId",
  authenticateToken,
  requireAdmin,
  handleGetExportStatus,
);
app.get(
  "/api/admin/analytics/download/:filename",
  authenticateToken,
  requireAdmin,
  handleDownloadExport,
);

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
        database: "PostgreSQL",
        fileStorage: storageStatus,
        hybridStorage: "active",
      },
    });
  } catch (error) {
    res.status(503).json({
      status: "unhealthy",
      error: "PostgreSQL connection failed",
      timestamp: new Date().toISOString(),
    });
  }
});

// Global error handler
app.use(
  (
    error: any,
    req: express.Request,
    res: express.Response,
    next: express.NextFunction,
  ) => {
    console.error("Global error handler:", error);

    // PostgreSQL specific errors
    if (error.name === "SequelizeConnectionError") {
      return res.status(503).json({
        error: "Database connection error",
        message: "PostgreSQL is temporarily unavailable",
      });
    }

    if (error.name === "SequelizeValidationError") {
      return res.status(400).json({
        error: "Validation error",
        details: error.errors?.map((e: any) => ({
          field: e.path,
          message: e.message,
        })),
      });
    }

    // File storage errors
    if (error.message?.includes("Storage limit exceeded")) {
      return res.status(413).json({
        error: "Storage limit exceeded",
        message: error.message,
      });
    }

    // Generic error response
    res.status(error.status || 500).json({
      error: error.message || "Internal server error",
      timestamp: new Date().toISOString(),
    });
  },
);

// 404 handler for API routes only
app.use("/api/*", (req, res) => {
  res.status(404).json({
    error: "API endpoint not found",
    path: req.originalUrl,
    method: req.method,
  });
});

// In development, let Vite handle all non-API routes
// In production, this would be handled by the production server setup

// Export createServer function for Vite integration
export function createServer() {
  return app;
}

// Export HTTP server for Socket.IO
export function createHttpServer() {
  return httpServer;
}

// Start server only if this file is run directly (not imported by node-build)
const isDirectExecution = import.meta.url === `file://${process.argv[1]}`;
const isNotImportedByNodeBuild = !process.argv[1]?.includes("node-build");

if (
  isDirectExecution &&
  isNotImportedByNodeBuild &&
  process.env.NODE_ENV !== "production"
) {
  httpServer.listen(PORT, () => {
    console.log(
      `🚀 File Management Server (PostgreSQL) running on port ${PORT}`,
    );
    console.log(`📊 Database: PostgreSQL with hybrid file storage`);
    console.log(`🌍 Environment: ${process.env.NODE_ENV || "development"}`);
    console.log(`���� Socket.IO enabled for real-time notifications`);
    console.log(`🔗 Health check: http://localhost:${PORT}/api/health`);
    console.log(`���� API Status: http://localhost:${PORT}/api/ping`);
  });
}

export default app;
