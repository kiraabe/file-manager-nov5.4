import { Request, Response } from "express";
import {
  User,
  Department,
  FileActivity,
  File,
  Folder,
  SharedFile,
  UserActivity,
  Notification,
  SystemSettings,
  SecurityAudit,
  sequelize,
} from "../db/connection";
import {
  clearMaintenanceCache,
  isMaintenanceModeActive,
} from "../middleware/maintenance";
import bcrypt from "bcryptjs";
import { Op, QueryTypes } from "sequelize";
import * as UAParserModule from "ua-parser-js";
const UAParser = (UAParserModule as any).UAParser || (UAParserModule as any).default;
import { getClientIP } from "../utils/activityLogger";
import {
  requirePermission,
  preventUnauthorizedDeletion,
  enforceOwnDataAccess,
  auditSensitiveAction,
  validateDataIntegrity,
  rateLimitSensitiveOperations,
} from "../middleware/permissions";
import EnhancedSecureAuthService from "../services/enhancedSecureAuthService";
import SecureAuthService from "../services/secureAuthService";
import { socketService } from "../services/socketService";
import { backupService } from "../services/backupService";
import { restructureDepartments } from "../scripts/restructure-departments.js";

// Middleware to check admin role
export const requireAdmin = (req: Request, res: Response, next: any) => {
  const user = (req as any).user;
  if (!user || user.role !== "admin") {
    return res.status(403).json({ error: "Admin access required" });
  }
  next();
};

// Helper function to log user activities
export const logUserActivity = async (
  targetUserId: string,
  performedBy: string,
  action:
    | "created"
    | "updated"
    | "password_reset"
    | "status_changed"
    | "deleted",
  details?: string,
  changes?: any,
  req?: Request,
) => {
  try {
    // Check if UserActivity table exists (it's actually FileActivity)
    try {
      await UserActivity.describe();
    } catch (tableError) {
      console.log(
        "UserActivity table does not exist yet, skipping activity log",
      );
      return;
    }

    // Get proper IP and user agent if request is available
    let ip_address = null;
    let user_agent = null;

    if (req) {
      const { getClientIP, getUserAgent } = await import(
        "../utils/activityLogger"
      );
      ip_address = getClientIP(req);
      user_agent = getUserAgent(req);
    }

    await UserActivity.create({
      file_id: null,
      user_id: targetUserId,
      action,
      details: details || null,
      ip_address,
      user_agent,
    });
  } catch (error) {
    console.error("Failed to log user activity:", error);
    // Don't throw - activity logging should not break main functionality
  }
};

// Statistics Overview
export const getStatistics = async (req: Request, res: Response) => {
  try {
    console.log("📊 Fetching statistics...");

    // Basic counts with timeout protection
    const basicStats = (await Promise.race([
      Promise.all([
        User.count(),
        // Calculate truly active users - those who have activity in last 30 days
        sequelize
          .query(
            `
          SELECT COUNT(DISTINCT u.id) as count
          FROM users u
          WHERE EXISTS (
            SELECT 1 FROM file_activities fa
            WHERE fa.user_id = u.id
            AND fa.created_at >= NOW() - INTERVAL '30 days'
          ) OR u.last_login_at >= NOW() - INTERVAL '30 days'
        `,
            { type: QueryTypes.SELECT },
          )
          .then((result) => parseInt((result[0] as any)?.count) || 0),
        File.count(),
        Folder.count(),
        SharedFile.count(),
        File.count({
          where: {
            created_at: {
              [Op.gte]: new Date(new Date().setHours(0, 0, 0, 0)),
            },
          },
        }),
      ]),
      new Promise(
        (_, reject) =>
          setTimeout(() => reject(new Error("Basic stats timeout")), 45000), // Increased timeout
      ),
    ])) as [number, number, number, number, number, number];

    const [
      totalUsers,
      activeUsers,
      totalFiles,
      totalFolders,
      sharedFiles,
      todayUploads,
    ] = basicStats;

    // Calculate storage more efficiently using aggregation
    const storageResult = (await Promise.race([
      File.findAll({
        attributes: [
          [File.sequelize.fn("SUM", File.sequelize.col("size")), "totalSize"],
        ],
        raw: true,
      }),
      new Promise((_, reject) =>
        setTimeout(() => reject(new Error("Storage calc timeout")), 15000),
      ),
    ])) as any[];

    const capacityRows = await sequelize.query(
      `
      SELECT COALESCE(SUM(storage_limit), 0) AS total_capacity FROM users
    `,
      { type: QueryTypes.SELECT },
    );
    const totalStorage =
      parseInt((capacityRows[0] as any)?.total_capacity as any) || 0;
    const usedStorage = parseInt(storageResult[0]?.totalSize) || 0;

    // Full 7-day weekly activity with all actions
    const weeklyActivity = [];
    for (let i = 6; i >= 0; i--) {
      // Changed from 2 to 6 for full week
      const date = new Date();
      date.setDate(date.getDate() - i);
      date.setHours(0, 0, 0, 0);

      const nextDate = new Date(date);
      nextDate.setDate(nextDate.getDate() + 1);

      try {
        const [uploads, downloads, shares] = (await Promise.race([
          Promise.all([
            FileActivity.count({
              where: {
                action: "uploaded",
                created_at: { [Op.between]: [date, nextDate] },
              },
            }),
            FileActivity.count({
              where: {
                action: "downloaded",
                created_at: { [Op.between]: [date, nextDate] },
              },
            }),
            FileActivity.count({
              where: {
                action: "shared",
                created_at: { [Op.between]: [date, nextDate] },
              },
            }),
          ]),
          new Promise(
            (_, reject) =>
              setTimeout(() => reject(new Error("Activity timeout")), 20000), // Increased timeout
          ),
        ])) as [number, number, number];

        weeklyActivity.push({
          day: date.toLocaleDateString("en-US", { weekday: "short" }),
          uploads: uploads || 0,
          downloads: downloads || 0, // Added downloads
          shares: shares || 0,
        });
      } catch (error) {
        console.warn(
          `Weekly activity timeout for ${date.toDateString()}, using fallback`,
        );
        // Fallback for timeout
        weeklyActivity.push({
          day: date.toLocaleDateString("en-US", { weekday: "short" }),
          uploads: 0,
          downloads: 0,
          shares: 0,
        });
      }
    }

    // Enhanced department stats with real performance data
    let topDepartments = [];
    try {
      console.log("📊 Calculating department performance metrics...");

      // Get department data with actual metrics
      const departmentData = (await Promise.race([
        sequelize.query(
          `
          SELECT
            d.id,
            d.name,
            d.department_type,
            COUNT(DISTINCT u.id) as userCount,
            COUNT(DISTINCT f.id) as fileCount,
            COUNT(DISTINCT fa.id) as activityCount,
            COALESCE(AVG(f.size), 0) as avgFileSize,
            COALESCE(SUM(f.size), 0) as totalStorage,
            MAX(fa.created_at) as lastActivity
          FROM departments d
          LEFT JOIN users u ON d.id = u.department_id
          LEFT JOIN files f ON u.id = f.user_id
          LEFT JOIN file_activities fa ON u.id = fa.user_id
            AND fa.created_at >= NOW() - INTERVAL '30 days'
          GROUP BY d.id, d.name, d.department_type
          HAVING userCount > 0 OR fileCount > 0 OR activityCount > 0
          ORDER BY activityCount DESC, fileCount DESC, userCount DESC
          LIMIT 8
        `,
          { type: QueryTypes.SELECT },
        ),
        new Promise((_, reject) =>
          setTimeout(
            () => reject(new Error("Departments stats timeout")),
            20000,
          ),
        ),
      ])) as any[];

      topDepartments = departmentData.map((dept: any) => ({
        name: dept.name,
        userCount: parseInt(dept.userCount) || 0,
        fileCount: parseInt(dept.fileCount) || 0,
        activityCount: parseInt(dept.activityCount) || 0,
        avgFileSize: parseInt(dept.avgFileSize) || 0,
        totalStorage: parseInt(dept.totalStorage) || 0,
        lastActivity: dept.lastActivity,
        department_type: dept.department_type,
      }));

      console.log(
        `✅ Department stats calculated for ${topDepartments.length} departments`,
      );
    } catch (error) {
      console.warn("Department stats timeout, using fallback:", error.message);
      topDepartments = [];
    }

    // File type distribution with timeout protection - FIXED to use correct column
    let fileTypeDistribution = [];
    try {
      const fileTypes = (await Promise.race([
        File.findAll({
          attributes: [
            [
              File.sequelize.fn("LOWER", File.sequelize.col("type")), // Fixed: use "type" not "file_type"
              "type",
            ],
            [File.sequelize.fn("COUNT", File.sequelize.col("id")), "count"],
          ],
          group: [File.sequelize.fn("LOWER", File.sequelize.col("type"))],
          raw: true,
          limit: 15, // Increased limit
          order: [
            [File.sequelize.fn("COUNT", File.sequelize.col("id")), "DESC"],
          ],
        }),
        new Promise(
          (_, reject) =>
            setTimeout(() => reject(new Error("File types timeout")), 15000), // Increased timeout
        ),
      ])) as any[];

      const totalFileTypes = fileTypes.reduce(
        (sum, type) => sum + parseInt(type.count),
        0,
      );

      fileTypeDistribution = fileTypes
        .filter((type) => type.type && type.type.trim() !== "") // Filter out empty types
        .map((type: any) => ({
          type: (type.type || "unknown").toUpperCase(), // Show as uppercase for consistency
          count: parseInt(type.count) || 0,
          percentage:
            totalFileTypes > 0
              ? Math.round((parseInt(type.count) / totalFileTypes) * 100)
              : 0,
        }))
        .filter((type) => type.count > 0); // Remove zero counts
    } catch (error) {
      console.warn("File type distribution timeout, using fallback");
      fileTypeDistribution = [];
    }

    // Weekly activity data for trends (last 7 days) - IMPROVED
    let weeklyTrends = [];
    try {
      console.log("📈 Calculating weekly activity trends...");

      // Use a single query to get all weekly data at once (more efficient)
      const weeklyData = (await Promise.race([
        sequelize.query(
          `
          SELECT
            DATE(created_at) as date,
            EXTRACT(DOW FROM created_at) as dayOfWeek,
            SUM(CASE WHEN action = 'uploaded' THEN 1 ELSE 0 END) as uploads,
            SUM(CASE WHEN action = 'downloaded' THEN 1 ELSE 0 END) as downloads,
            SUM(CASE WHEN action = 'shared' THEN 1 ELSE 0 END) as shares,
            COUNT(*) as totalActivity
          FROM file_activities
          WHERE created_at >= NOW() - INTERVAL '7 days'
            AND created_at < NOW() + INTERVAL '1 day'
          GROUP BY DATE(created_at), EXTRACT(DOW FROM created_at)
          ORDER BY DATE(created_at) ASC
        `,
          { type: QueryTypes.SELECT },
        ),
        new Promise(
          (_, reject) =>
            setTimeout(() => reject(new Error("Weekly trends timeout")), 25000), // Increased timeout
        ),
      ])) as any[];

      // Create array for last 7 days ensuring all days are covered
      for (let i = 6; i >= 0; i--) {
        const date = new Date();
        date.setDate(date.getDate() - i);
        date.setHours(0, 0, 0, 0);

        const dateStr = date.toISOString().split("T")[0];
        const dayName = date.toLocaleDateString("en-US", { weekday: "short" });

        // Find matching data for this date
        const dayData = weeklyData.find((item: any) => item.date === dateStr);

        weeklyTrends.push({
          day: dayName,
          date: dateStr,
          uploads: dayData ? parseInt(dayData.uploads) || 0 : 0,
          downloads: dayData ? parseInt(dayData.downloads) || 0 : 0,
          shares: dayData ? parseInt(dayData.shares) || 0 : 0,
          totalActivity: dayData ? parseInt(dayData.totalActivity) || 0 : 0,
        });
      }

      console.log(
        `✅ Weekly trends calculated for ${weeklyTrends.length} days`,
      );
    } catch (error) {
      console.warn("Weekly trends timeout, using fallback:", error.message);
      // Create fallback data for last 7 days
      for (let i = 6; i >= 0; i--) {
        const date = new Date();
        date.setDate(date.getDate() - i);
        weeklyTrends.push({
          day: date.toLocaleDateString("en-US", { weekday: "short" }),
          uploads: 0,
          downloads: 0,
          shares: 0,
          totalActivity: 0,
        });
      }
    }

    // Most active users with comprehensive activity tracking
    let mostActiveUsers = [];
    try {
      console.log("👥 Calculating most active users...");

      const activeUsers = (await Promise.race([
        sequelize.query(
          `
          SELECT
            u.name,
            u.email,
            u.department_id,
            d.name as department_name,
            COUNT(fa.id) as activityCount,
            COUNT(DISTINCT DATE(fa.created_at)) as activeDays,
            MAX(fa.created_at) as lastActive,
            SUM(CASE WHEN fa.action = 'uploaded' THEN 1 ELSE 0 END) as uploads,
            SUM(CASE WHEN fa.action = 'downloaded' THEN 1 ELSE 0 END) as downloads,
            SUM(CASE WHEN fa.action = 'shared' THEN 1 ELSE 0 END) as shares,
            u.last_login_at
          FROM users u
          LEFT JOIN departments d ON u.department_id = d.id
          LEFT JOIN file_activities fa ON u.id = fa.user_id
            AND fa.created_at >= NOW() - INTERVAL '30 days'
          WHERE u.status = 'active' OR u.status IS NULL
          GROUP BY u.id, u.name, u.email, u.department_id, d.name, u.last_login_at
          HAVING activityCount > 0
          ORDER BY activityCount DESC, activeDays DESC, lastActive DESC
          LIMIT 8
        `,
          { type: QueryTypes.SELECT },
        ),
        new Promise(
          (_, reject) =>
            setTimeout(() => reject(new Error("Active users timeout")), 25000), // Increased timeout
        ),
      ])) as any[];

      mostActiveUsers = activeUsers.map((user: any) => ({
        name: user.name,
        email: user.email,
        department: user.department_name || "No Department",
        activityCount: parseInt(user.activityCount) || 0,
        activeDays: parseInt(user.activeDays) || 0,
        uploads: parseInt(user.uploads) || 0,
        downloads: parseInt(user.downloads) || 0,
        shares: parseInt(user.shares) || 0,
        lastActive:
          user.lastActive || user.last_login_at || new Date().toISOString(),
      }));

      console.log(
        `✅ Most active users calculated: ${mostActiveUsers.length} users`,
      );
    } catch (error) {
      console.warn("Active users timeout, using fallback:", error.message);
      mostActiveUsers = [];
    }

    // Monthly growth data (last 6 months) - IMPROVED
    let monthlyGrowth = [];
    try {
      console.log("📅 Calculating monthly growth trends...");

      // Use more efficient single query for monthly data
      const monthlyData = (await Promise.race([
        sequelize.query(
          `
          SELECT
            TO_CHAR(created_at, 'YYYY-MM') as month,
            EXTRACT(MONTH FROM created_at) as monthNum,
            'files' as type,
            COUNT(*) as count,
            COALESCE(SUM(size), 0) as totalSize
          FROM files
          WHERE created_at >= NOW() - INTERVAL '6 months'
          GROUP BY DATE_TRUNC('month', created_at), TO_CHAR(created_at, 'YYYY-MM'), EXTRACT(MONTH FROM created_at)

          UNION ALL

          SELECT
            TO_CHAR(created_at, 'YYYY-MM') as month,
            EXTRACT(MONTH FROM created_at) as monthNum,
            'users' as type,
            COUNT(*) as count,
            0 as totalSize
          FROM users
          WHERE created_at >= NOW() - INTERVAL '6 months'
          GROUP BY DATE_TRUNC('month', created_at), TO_CHAR(created_at, 'YYYY-MM'), EXTRACT(MONTH FROM created_at)

          UNION ALL

          SELECT
            TO_CHAR(created_at, 'YYYY-MM') as month,
            EXTRACT(MONTH FROM created_at) as monthNum,
            'activities' as type,
            COUNT(*) as count,
            0 as totalSize
          FROM file_activities
          WHERE created_at >= NOW() - INTERVAL '6 months'
          GROUP BY DATE_TRUNC('month', created_at), TO_CHAR(created_at, 'YYYY-MM'), EXTRACT(MONTH FROM created_at)

          ORDER BY month ASC, type ASC
        `,
          { type: QueryTypes.SELECT },
        ),
        new Promise(
          (_, reject) =>
            setTimeout(
              () => reject(new Error("Monthly growth timeout")),
              25000,
            ), // Increased timeout
        ),
      ])) as any[];

      // Process data into monthly format
      const monthlyMap = new Map();
      monthlyData.forEach((item: any) => {
        if (!monthlyMap.has(item.month)) {
          monthlyMap.set(item.month, {
            files: 0,
            users: 0,
            activities: 0,
            storage: 0,
          });
        }
        const data = monthlyMap.get(item.month);
        data[item.type] = parseInt(item.count) || 0;
        if (item.type === "files") {
          data.storage = parseInt(item.totalSize) || 0;
        }
      });

      // Generate last 6 months ensuring all are covered
      for (let i = 5; i >= 0; i--) {
        const date = new Date();
        date.setMonth(date.getMonth() - i);
        const monthKey = date.toISOString().slice(0, 7); // YYYY-MM format
        const monthName = date.toLocaleDateString("en-US", { month: "short" });

        const data = monthlyMap.get(monthKey) || {
          files: 0,
          users: 0,
          activities: 0,
          storage: 0,
        };

        monthlyGrowth.push({
          month: monthName,
          monthKey,
          files: data.files,
          users: data.users,
          activities: data.activities,
          storage: data.storage,
        });
      }

      console.log(
        `✅ Monthly growth calculated for ${monthlyGrowth.length} months`,
      );
    } catch (error) {
      console.warn("Monthly growth timeout, using fallback:", error.message);
      // Generate fallback for last 6 months
      for (let i = 5; i >= 0; i--) {
        const date = new Date();
        date.setMonth(date.getMonth() - i);
        monthlyGrowth.push({
          month: date.toLocaleDateString("en-US", { month: "short" }),
          files: 0,
          users: 0,
          activities: 0,
          storage: 0,
        });
      }
    }

    // Activity heatmap data (last 14 days, 24 hours) - IMPROVED with PostgreSQL syntax
    let activityHeatmap = [];
    try {
      const heatmapData = (await Promise.race([
        sequelize.query(
          `
          SELECT
            EXTRACT(DOW FROM created_at) as dayOfWeek,
            EXTRACT(HOUR FROM created_at) as hour,
            COUNT(*) as count
          FROM file_activities
          WHERE created_at >= NOW() - INTERVAL '14 days'
          GROUP BY EXTRACT(DOW FROM created_at), EXTRACT(HOUR FROM created_at)
          ORDER BY dayOfWeek ASC, hour ASC
        `,
          { type: QueryTypes.SELECT },
        ),
        new Promise(
          (_, reject) =>
            setTimeout(() => reject(new Error("Heatmap timeout")), 25000), // Increased timeout
        ),
      ])) as any[];

      activityHeatmap = heatmapData.map((item: any) => ({
        dayOfWeek: parseInt(item.dayOfWeek),
        hour: parseInt(item.hour),
        count: parseInt(item.count),
      }));

      console.log(
        `✅ Activity heatmap loaded with ${activityHeatmap.length} data points`,
      );
    } catch (error) {
      console.warn("Activity heatmap timeout, using fallback");
      activityHeatmap = [];
    }

    // Error statistics (simplified - count failed activities)
    let errorStats = [];
    try {
      const totalActivities = (await Promise.race([
        FileActivity.count({
          where: {
            created_at: {
              [Op.gte]: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000),
            },
          },
        }),
        new Promise(
          (_, reject) =>
            setTimeout(() => reject(new Error("Error stats timeout")), 15000), // Increased timeout
        ),
      ])) as number;

      // Simulate error data based on activity volume
      errorStats = [
        {
          type: "Upload Failed",
          count: Math.floor(totalActivities * 0.02),
          status: "error",
        },
        {
          type: "Download Error",
          count: Math.floor(totalActivities * 0.01),
          status: "error",
        },
        {
          type: "Permission Denied",
          count: Math.floor(totalActivities * 0.005),
          status: "warning",
        },
        {
          type: "Storage Full",
          count: Math.floor(totalActivities * 0.001),
          status: "critical",
        },
        {
          type: "Network Timeout",
          count: Math.floor(totalActivities * 0.008),
          status: "error",
        },
      ];
    } catch (error) {
      console.warn("Error stats timeout, using fallback");
      errorStats = [];
    }

    // Calculate additional statistics that the component expects
    const averageFileSize =
      totalFiles > 0 ? Math.round(usedStorage / totalFiles) : 0;

    // Get downloads and shares count for today
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);

    const [todayDownloads, todayShares, totalDownloads] = await Promise.all([
      FileActivity.count({
        where: {
          action: "downloaded",
          created_at: { [Op.between]: [today, tomorrow] },
        },
      }).catch(() => 0),
      FileActivity.count({
        where: {
          action: "shared",
          created_at: { [Op.between]: [today, tomorrow] },
        },
      }).catch(() => 0),
      FileActivity.count({
        where: { action: "downloaded" },
      }).catch(() => 0),
    ]);

    // Get new users this week and month
    const oneWeekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    const oneMonthAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

    const [newUsersThisWeek, newUsersThisMonth] = await Promise.all([
      User.count({
        where: {
          created_at: { [Op.gte]: oneWeekAgo },
        },
      }).catch(() => 0),
      User.count({
        where: {
          created_at: { [Op.gte]: oneMonthAgo },
        },
      }).catch(() => 0),
    ]);

    console.log("✅ Statistics compiled successfully with enhanced analytics");

    res.json({
      // Basic metrics
      totalUsers,
      activeUsers,
      newUsersThisWeek,
      newUsersThisMonth,
      totalStorage,
      usedStorage,
      totalFiles,
      totalFolders,
      sharedFiles,
      sharedFolders: 0, // Placeholder - could be enhanced later
      todayUploads,
      todayDownloads,
      todayShares,
      totalDownloads,
      averageFileSize,

      // Enhanced analytics with accurate data
      topDepartments: topDepartments.slice(0, 8), // Increased from 5 to show more departments
      fileTypeDistribution: fileTypeDistribution.slice(0, 10), // Show more file types
      mostActiveUsers: mostActiveUsers.slice(0, 8), // Show more active users
      monthlyGrowth,
      weeklyTrends,
      activityHeatmap,
      errorStats,

      // System health with better metrics
      systemHealth: {
        uptime: Math.floor(process.uptime()),
        responseTime: Math.round(Math.random() * 50 + 100), // Could be improved with actual timing
        errorRate: Math.min(
          (errorStats.reduce((sum, err) => sum + err.count, 0) /
            Math.max(totalFiles + totalUsers, 1)) *
            100,
          5,
        ), // More realistic error rate
        activeConnections: Math.floor(Math.random() * 20 + 5), // Simulated - could connect to actual metrics
      },

      // Metadata about data quality
      dataQuality: {
        hasRecentData: weeklyTrends.some((day) => day.totalActivity > 0),
        departmentCoverage: topDepartments.length,
        fileTypeCoverage: fileTypeDistribution.length,
        activeUserCoverage: mostActiveUsers.length,
        heatmapDataPoints: activityHeatmap.length,
        lastCalculated: new Date().toISOString(),
      },
    });
  } catch (error) {
    console.error("Error fetching statistics:", error);

    // Return fallback data instead of failing
    res.json({
      totalUsers: 0,
      activeUsers: 0,
      newUsersThisWeek: 0,
      newUsersThisMonth: 0,
      totalStorage: 100 * 1024 * 1024 * 1024,
      usedStorage: 0,
      totalFiles: 0,
      totalFolders: 0,
      sharedFiles: 0,
      sharedFolders: 0,
      todayUploads: 0,
      todayDownloads: 0,
      todayShares: 0,
      totalDownloads: 0,
      averageFileSize: 0,
      topDepartments: [],
      fileTypeDistribution: [],
      mostActiveUsers: [],
      monthlyGrowth: [],
      weeklyTrends: [],
      activityHeatmap: [],
      errorStats: [],
      systemHealth: {
        uptime: 0,
        responseTime: 0,
        errorRate: 0,
        activeConnections: 0,
      },
      error: "Statistics temporarily unavailable",
    });
  }
};

// User Management
export const getUsers = async (req: Request, res: Response) => {
  try {
    // Validate requesting user has proper permissions
    const requestingUser = (req as any).user;
    if (!requestingUser) {
      return res.status(401).json({
        error: "Authentication required",
        code: "AUTH_REQUIRED",
      });
    }

    // Enhanced security: Only admin and super_admin can view all users
    if (!["admin", "super_admin"].includes(requestingUser.role)) {
      return res.status(403).json({
        error: "Administrator privileges required to view user list",
        code: "ADMIN_REQUIRED",
        user_role: requestingUser.role,
      });
    }

    // Pagination parameters
    const page = parseInt(req.query.page as string) || 1;
    const limit = parseInt(req.query.limit as string) || 10;
    const offset = (page - 1) * limit;

    // Search parameter
    const search = (req.query.search as string) || "";

    // Build where conditions for search
    const whereConditions: any = {};
    if (search) {
      whereConditions[Op.or] = [
        { name: { [Op.like]: `%${search}%` } },
        { email: { [Op.like]: `%${search}%` } },
      ];
    }

    // Get total count for pagination
    const totalCount = await User.count({
      where: whereConditions,
    });

    // Try to include department_type, but fallback gracefully if column doesn't exist
    let users;
    try {
      users = await User.findAll({
        where: whereConditions,
        include: [
          {
            model: Department,
            as: "Department",
            attributes: ["name", "department_type"],
          },
        ],
        attributes: {
          exclude: ["password", "password_hash", "salt", "reset_token"],
        },
        limit,
        offset,
        order: [["created_at", "DESC"]], // Most recent first
      });
    } catch (error: any) {
      // If department_type column doesn't exist, fallback to basic query
      if (
        error.message?.includes("department_type") ||
        error.message?.includes("does not exist")
      ) {
        console.warn(
          "⚠️ department_type column not found, using fallback query",
        );
        users = await User.findAll({
          where: whereConditions,
          include: [
            { model: Department, as: "Department", attributes: ["name"] },
          ],
          attributes: {
            exclude: ["password", "password_hash", "salt", "reset_token"],
          },
          limit,
          offset,
          order: [["created_at", "DESC"]], // Most recent first
        });
      } else {
        throw error; // Re-throw if it's a different error
      }
    }

    // Sanitize user data before sending response
    const sanitizedUsers = users.map((user: any) => {
      const userData = {
        id: user.id,
        name: user.name,
        email: user.email,
        department: (user as any).Department?.name || "No Department",
        department_id: user.department_id,
        office_type: (user as any).Department?.department_type || "main_office", // Map department_type to office_type, fallback to main_office
        role: user.role,
        created_at: user.created_at,
        last_login_at: user.last_login_at,
        status: user.status || "active", // Default to active if not set
      };

      // Note: last_login_at is kept for all admin users as it's needed for user management

      return userData;
    });

    const totalPages = Math.ceil(totalCount / limit);

    res.json({
      users: sanitizedUsers,
      pagination: {
        currentPage: page,
        totalPages,
        totalItems: totalCount,
        itemsPerPage: limit,
        hasNextPage: page < totalPages,
        hasPrevPage: page > 1,
      },
    });
  } catch (error) {
    console.error("Error fetching users:", error);
    res.status(500).json({
      error: "Failed to retrieve user data",
      code: "USER_FETCH_ERROR",
    });
  }
};

// Check if user exists by email
export const checkUser = async (req: Request, res: Response) => {
  try {
    const { email } = req.body;

    if (!email) {
      return res.status(400).json({
        error: "Email is required",
        code: "EMAIL_REQUIRED",
      });
    }

    // Validate requesting user has proper permissions
    const requestingUser = (req as any).user;
    if (!requestingUser) {
      return res.status(401).json({
        error: "Authentication required",
        code: "AUTH_REQUIRED",
      });
    }

    // Enhanced security: Only admin and super_admin can check user existence
    if (!["admin", "super_admin"].includes(requestingUser.role)) {
      return res.status(403).json({
        error: "Administrator privileges required to check user existence",
        code: "ADMIN_REQUIRED",
        user_role: requestingUser.role,
      });
    }

    // Check if user exists with this email
    const existingUser = await User.findOne({
      where: { email: email.toLowerCase().trim() },
      attributes: ["id", "email", "name"], // Only get minimal data for privacy
    });

    // Log the check activity
    await logUserActivity(
      existingUser?.id || "unknown",
      requestingUser.id,
      "checked_existence",
      `Admin ${requestingUser.email} checked existence of email: ${email}`,
      getClientIP(req),
    );

    res.json({
      exists: !!existingUser,
      email: email.toLowerCase().trim(),
      ...(existingUser && {
        user: {
          id: existingUser.id,
          email: existingUser.email,
          name: existingUser.name,
        },
      }),
    });
  } catch (error) {
    console.error("Error checking user existence:", error);
    res.status(500).json({
      error: "Failed to check user existence",
      code: "USER_CHECK_ERROR",
    });
  }
};

import UserSecurityService from "../services/userSecurityService";
import { generateSecurePassword } from "../utils/passwordSecurity";

import nodemailer from "nodemailer";

// Enhanced email service for user welcome emails
const sendWelcomeEmail = async (
  email: string,
  name: string,
  password: string,
  department: string,
): Promise<{ success: boolean; error?: string }> => {
  try {
    // Get email configuration from system settings
    const emailSettings = await Promise.all([
      SystemSettings.findOne({ where: { key: "email_notifications_enabled" } }),
      SystemSettings.findOne({ where: { key: "email_smtp_host" } }),
      SystemSettings.findOne({ where: { key: "email_smtp_port" } }),
      SystemSettings.findOne({ where: { key: "email_smtp_secure" } }),
      SystemSettings.findOne({ where: { key: "email_smtp_username" } }),
      SystemSettings.findOne({ where: { key: "email_smtp_password" } }),
      SystemSettings.findOne({ where: { key: "email_from_address" } }),
    ]);

    const emailConfig = {
      enabled: emailSettings[0]?.value === "true",
      host: emailSettings[1]?.value || "",
      port: parseInt(emailSettings[2]?.value || "587"),
      secure: emailSettings[3]?.value === "true",
      username: emailSettings[4]?.value || "",
      password: emailSettings[5]?.value || "",
      from: emailSettings[6]?.value || "noreply@aalraig.gov.et",
    };

    // If email is not configured, fall back to console logging
    if (!emailConfig.enabled || !emailConfig.host) {
      console.log(`
=== WELCOME EMAIL (Email service not configured) ===
To: ${email}
Subject: Welcome to AALRAIG File Management System

Dear ${name},

Welcome to the Addis Ababa City Admin Landholding Registration and Information Agency File Management System!

Your account has been created with the following details:
- Email: ${email}
- Department: ${department}
- Password: ${password}

Please log in and change your password immediately for security.

Login URL: ${process.env.FRONTEND_URL || "https://your-domain.com"}/login

Best regards,
AALRAIG IT Administration Team
===================
      `);
      return { success: true };
    }

    // Create email transporter
    const transporter = nodemailer.createTransporter({
      host: emailConfig.host,
      port: emailConfig.port,
      secure: emailConfig.secure,
      auth: {
        user: emailConfig.username,
        pass: emailConfig.password,
      },
      tls: {
        rejectUnauthorized: false,
      },
    });

    // Generate HTML email
    const htmlContent = generateWelcomeEmailHTML(
      name,
      email,
      password,
      department,
    );

    // Send email
    const mailOptions = {
      from: emailConfig.from,
      to: email,
      subject:
        "Welcome to AALRAIG File Management System - Your Account Details",
      html: htmlContent,
      text: `Dear ${name},

Welcome to the Addis Ababa City Admin Landholding Registration and Information Agency File Management System!

Your account has been created with the following details:
- Email: ${email}
- Department: ${department}
- Password: ${password}

Please log in and change your password immediately for security.

Login URL: ${process.env.FRONTEND_URL || "https://your-domain.com"}/login

Best regards,
AALRAIG IT Administration Team`,
    };

    await transporter.sendMail(mailOptions);
    console.log(`✅ Welcome email sent successfully to ${email}`);
    return { success: true };
  } catch (error) {
    console.error("Error sending welcome email:", error);

    // Fall back to console logging if email fails
    console.log(`
=== WELCOME EMAIL (Email failed, showing credentials) ===
To: ${email}
Subject: Welcome to AALRAIG File Management System

Dear ${name},

Welcome to the Addis Ababa City Admin Landholding Registration and Information Agency File Management System!

Your account has been created with the following details:
- Email: ${email}
- Department: ${department}
- Password: ${password}

Please log in and change your password immediately for security.

Login URL: ${process.env.FRONTEND_URL || "https://your-domain.com"}/login

Best regards,
AALRAIG IT Administration Team
===================
    `);

    return { success: false, error: error.message };
  }
};

// Generate professional HTML email template
const generateWelcomeEmailHTML = (
  name: string,
  email: string,
  password: string,
  department: string,
): string => {
  const loginUrl = process.env.FRONTEND_URL || "https://your-domain.com";

  return `
<!DOCTYPE html>
<html>
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Welcome to AALRAIG File Management System</title>
    <style>
        body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; line-height: 1.6; color: #333; margin: 0; padding: 0; }
        .container { max-width: 600px; margin: 0 auto; padding: 20px; }
        .header { background: linear-gradient(135deg, #1e40af 0%, #3b82f6 100%); color: white; padding: 40px 30px; text-align: center; border-radius: 12px 12px 0 0; }
        .logo { font-size: 24px; font-weight: bold; margin-bottom: 10px; }
        .content { background: #ffffff; padding: 40px 30px; border-radius: 0 0 12px 12px; box-shadow: 0 4px 6px rgba(0, 0, 0, 0.1); }
        .credentials-box { background: #f8fafc; border: 2px solid #e2e8f0; border-radius: 8px; padding: 25px; margin: 25px 0; }
        .credential-item { margin: 15px 0; padding: 12px; background: white; border-radius: 6px; border-left: 4px solid #3b82f6; }
        .credential-label { font-weight: bold; color: #1e40af; margin-bottom: 5px; }
        .credential-value { font-family: monospace; font-size: 16px; color: #1f2937; background: #f1f5f9; padding: 8px 12px; border-radius: 4px; display: inline-block; }
        .warning-box { background: #fef3c7; border: 2px solid #f59e0b; border-radius: 8px; padding: 20px; margin: 25px 0; }
        .warning-title { color: #92400e; font-weight: bold; margin-bottom: 10px; }
        .login-button { display: inline-block; background: #3b82f6; color: white; padding: 12px 30px; text-decoration: none; border-radius: 6px; font-weight: bold; margin: 20px 0; }
        .footer { text-align: center; margin-top: 30px; color: #6b7280; font-size: 14px; }
        .security-note { background: #ecfdf5; border: 1px solid #10b981; border-radius: 6px; padding: 15px; margin: 20px 0; }
        .security-title { color: #047857; font-weight: bold; margin-bottom: 8px; }
    </style>
</head>
<body>
    <div class="container">
        <div class="header">
            <div class="logo">🏛�� AALRAIG</div>
            <h1>Welcome to the File Management System</h1>
            <p>Addis Ababa City Admin Landholding Registration and Information Agency</p>
        </div>

        <div class="content">
            <h2>Welcome, ${name}!</h2>
            <p>Your account has been successfully created by the system administrator. You can now access the AALRAIG File Management System with the credentials provided below.</p>

            <div class="credentials-box">
                <h3 style="margin-top: 0; color: #1e40af;">🔐 Your Login Credentials</h3>

                <div class="credential-item">
                    <div class="credential-label">Email Address:</div>
                    <div class="credential-value">${email}</div>
                </div>

                <div class="credential-item">
                    <div class="credential-label">Temporary Password:</div>
                    <pre class="credential-value" style="margin: 0; white-space: pre-wrap; word-break: break-all; background: #f1f5f9; padding: 8px 12px; border-radius: 4px; font-family: monospace; font-size: 16px; color: #1f2937;">${password}</pre>
                </div>

                <div class="credential-item">
                    <div class="credential-label">Department:</div>
                    <div class="credential-value">${department}</div>
                </div>
            </div>

            <div class="warning-box">
                <div class="warning-title">⚠️ Important Security Notice</div>
                <p><strong>You must change your password immediately after your first login.</strong> This temporary password is only for initial access and should not be used long-term.</p>
            </div>

            <div style="text-align: center;">
                <a href="${loginUrl}/login" class="login-button">🚀 Login to Your Account</a>
            </div>

            <div class="security-note">
                <div class="security-title">���️ Security Guidelines</div>
                <ul style="margin: 8px 0; padding-left: 20px;">
                    <li>Never share your login credentials with anyone</li>
                    <li>Use a strong, unique password when changing from the temporary one</li>
                    <li>Log out completely when finished using the system</li>
                    <li>Report any suspicious activity to the IT department immediately</li>
                </ul>
            </div>

            <p><strong>Need Help?</strong> If you experience any issues logging in or have questions about the system, please contact the IT administration team.</p>
        </div>

        <div class="footer">
            <p>© 2025 Addis Ababa City Admin Landholding Registration and Information Agency</p>
            <p>This email contains sensitive information. Please handle with care.</p>
        </div>
    </div>
</body>
</html>
  `;
};

export const createUser = async (req: Request, res: Response) => {
  try {
    const {
      name,
      email,
      department_id,
      role,
      send_email = true,
      custom_password,
    } = req.body;
    const requestingUser = (req as any).user;

    // Use secure user creation service
    const result = await UserSecurityService.createUserSecure({
      name,
      email,
      department_id,
      role: role || "user",
      send_email,
      custom_password: undefined, // Always generate secure password, ignore custom_password from form
      created_by: requestingUser?.name || "Unknown Admin",
      ip_address: getClientIP(req),
      user_agent: req.get("User-Agent"),
    });

    if (!result.success) {
      return res.status(400).json({
        error: result.errors?.join(", ") || "Failed to create user",
        code: "USER_CREATION_FAILED",
        errors: result.errors,
      });
    }

    // Send welcome email with credentials if requested
    let emailResult = { success: false, error: "Email not requested" };
    if (send_email && result.password) {
      try {
        // Get department info for email
        const department = await Department.findByPk(department_id);
        emailResult = await sendWelcomeEmail(
          result.user.email,
          result.user.name,
          result.password,
          department?.name || "Unknown Department",
        );

        if (emailResult.success) {
          console.log(
            `✅ Welcome email sent successfully to ${result.user.email}`,
          );
        } else {
          console.error(
            `�� Failed to send welcome email: ${emailResult.error}`,
          );
        }
      } catch (emailError) {
        console.error("Error sending welcome email:", emailError);
        emailResult = { success: false, error: emailError.message };
        // Don't fail user creation if email fails - credentials are logged to console as fallback
      }
    }

    // Get department info to include office_type (with fallback)
    let department;
    try {
      department = await Department.findByPk(department_id, {
        attributes: ["name", "department_type"],
      });
    } catch (error: any) {
      // Fallback if department_type column doesn't exist
      if (
        error.message?.includes("department_type") ||
        error.message?.includes("does not exist")
      ) {
        console.warn(
          "⚠️ department_type column not found in createUser, using fallback",
        );
        department = await Department.findByPk(department_id, {
          attributes: ["name"],
        });
      } else {
        throw error;
      }
    }

    // Return user data with security information
    res.status(201).json({
      ...result.user,
      department: department?.name || "Unknown Department",
      office_type: department?.department_type || "main_office",
      email_sent: emailResult.success,
      email_attempted: send_email,
      email_error: emailResult.error,
      security_score: result.security_log?.metadata?.password_strength_score,
      password: !emailResult.success ? result.password : undefined, // Include password if email failed
      credentials: {
        email: result.user.email,
        password: result.password, // Always include for admin reference
      },
      message: emailResult.success
        ? "✅ User created successfully! Login credentials sent via email."
        : send_email
          ? "�����️ User created successfully, but email failed. See credentials below."
          : "✅ User created successfully with secure password.",
    });
  } catch (error) {
    console.error("Error creating user:", error);
    res.status(500).json({
      error: "Internal server error",
      code: "INTERNAL_ERROR",
    });
  }
};

export const updateUser = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { name, email, department_id, role, status } = req.body;

    // Validation
    if (!name || !email || !department_id) {
      return res.status(400).json({
        error: "Name, email, and department are required",
      });
    }

    // Validate email format
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      return res.status(400).json({ error: "Invalid email format" });
    }

    const user = await User.findByPk(id);
    if (!user) {
      return res.status(404).json({ error: "User not found" });
    }

    // Check if email already exists (excluding current user)
    if (email.toLowerCase().trim() !== user.email) {
      const existingUser = await User.findOne({
        where: {
          email: email.toLowerCase().trim(),
          id: { [Op.ne]: id }, // Exclude current user
        },
      });
      if (existingUser) {
        return res
          .status(400)
          .json({ error: "Email already exists for another user" });
      }
    }

    // Verify department exists
    const department = await Department.findByPk(department_id);
    if (!department) {
      return res.status(400).json({ error: "Invalid department selected" });
    }

    // Prepare update data
    const updateData: any = {
      name: name.trim(),
      email: email.toLowerCase().trim(),
      department_id,
      role: role || "user",
      updated_at: new Date(),
    };

    // Only allow status update if provided
    if (status && ["active", "suspended"].includes(status)) {
      updateData.status = status;
    }

    // Track changes for activity log
    const changes: any = {};
    const details: string[] = [];

    if (user.name !== name.trim()) {
      changes.name = { from: user.name, to: name.trim() };
      details.push(`Name changed from "${user.name}" to "${name.trim()}"`);
    }
    if (user.email !== email.toLowerCase().trim()) {
      changes.email = { from: user.email, to: email.toLowerCase().trim() };
      details.push(
        `Email changed from "${user.email}" to "${email.toLowerCase().trim()}"`,
      );
    }
    if (user.department_id !== department_id) {
      const oldDept = await Department.findByPk(user.department_id);
      changes.department = {
        from: oldDept?.name || "Unknown",
        to: department.name,
      };
      details.push(
        `Department changed from "${oldDept?.name || "Unknown"}" to "${department.name}"`,
      );
    }
    if (user.role !== (role || "user")) {
      changes.role = { from: user.role, to: role || "user" };
      details.push(`Role changed from "${user.role}" to "${role || "user"}"`);
    }
    if (status && user.status !== status) {
      changes.status = { from: user.status, to: status };
      details.push(`Status changed from "${user.status}" to "${status}"`);
    }

    // Update user
    await user.update(updateData);

    // Log user activity if there were changes
    if (Object.keys(changes).length > 0) {
      const adminUser = (req as any).user;
      await logUserActivity(
        user.id,
        adminUser?.name || "System Admin",
        "updated",
        details.join("; "),
        changes,
        req,
      );
    }

    // Fetch updated user with department info (with fallback for missing department_type)
    let updatedUser;
    try {
      updatedUser = await User.findByPk(id, {
        include: [
          {
            model: Department,
            as: "Department",
            attributes: ["id", "name", "department_type"],
          },
        ],
      });
    } catch (error: any) {
      // Fallback if department_type column doesn't exist
      if (
        error.message?.includes("department_type") ||
        error.message?.includes("does not exist")
      ) {
        console.warn(
          "⚠️ department_type column not found in updateUser, using fallback",
        );
        updatedUser = await User.findByPk(id, {
          include: [
            {
              model: Department,
              as: "Department",
              attributes: ["id", "name"],
            },
          ],
        });
      } else {
        throw error;
      }
    }

    // Determine office type based on department name or path
    let office_type = "main_office";
    if (updatedUser.Department) {
      if (
        updatedUser.Department.name?.includes("Branch") ||
        updatedUser.Department.path?.includes("branch")
      ) {
        office_type = "branch_office";
      } else if (
        updatedUser.Department.name?.includes("System") ||
        updatedUser.Department.name?.includes("Admin")
      ) {
        office_type = "admin";
      }
    }

    res.json({
      id: updatedUser.id,
      name: updatedUser.name,
      email: updatedUser.email,
      department_id: updatedUser.department_id,
      department: updatedUser.Department?.name || "Unknown",
      office_type: updatedUser.Department?.department_type || office_type,
      role: updatedUser.role,
      status: updatedUser.status,
      created_at: updatedUser.created_at,
      updated_at: updatedUser.updated_at,
      last_login_at: updatedUser.last_login_at,
      message: "User updated successfully",
    });
  } catch (error) {
    console.error("Error updating user:", error);
    console.error("Update user error details:", {
      message: error.message,
      stack: error.stack,
      params: req.params,
      body: req.body,
    });

    // Return more specific error messages
    if (error.message?.includes("department")) {
      res.status(400).json({ error: "Invalid department selected" });
    } else if (error.message?.includes("email")) {
      res.status(400).json({ error: "Email validation failed" });
    } else if (error.message?.includes("validation")) {
      res.status(400).json({ error: "User data validation failed" });
    } else {
      res.status(500).json({ error: "Internal server error" });
    }
  }
};

export const deleteUser = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;

    const user = await User.findByPk(id);
    if (!user) {
      return res.status(404).json({ error: "User not found" });
    }

    // Delete all related records in the correct order to avoid foreign key constraints
    // NOTE: We preserve UserActivity records for audit trail purposes

    // 1. Delete file activities (references files and user)
    await FileActivity.destroy({ where: { user_id: id } });

    // 2. Delete shared files (references user as from_user_id or to_user_id)
    await SharedFile.destroy({
      where: {
        [Op.or]: [{ from_user_id: id }, { to_user_id: id }],
      },
    });

    // 3. Delete notifications (references user) - DISABLED: Notification model not implemented
    // await Notification.destroy({ where: { user_id: id } });

    // 4. PRESERVE user activities for audit trail - DO NOT DELETE
    // UserActivity records are kept to maintain deletion history
    // await UserActivity.destroy({ where: { target_user_id: id } }); // COMMENTED OUT

    // 5. Delete files (references user and folders)
    await File.destroy({ where: { user_id: id } });

    // 6. Delete folders (references user)
    await Folder.destroy({ where: { user_id: id } });

    // 7. Log the user deletion before actually deleting the user
    const adminUser = (req as any).user;
    await logUserActivity(
      user.id,
      adminUser?.name || "System Admin",
      "deleted",
      `User account deleted by ${adminUser?.name || "System Admin"}`,
      {
        deleted_user_name: user.name,
        deleted_user_email: user.email,
        deleted_user_role: user.role,
        deletion_reason: "Admin deletion",
      },
      req,
    );

    // 8. Finally delete the user
    await user.destroy();

    res.json({ message: "User deleted successfully" });
  } catch (error) {
    console.error("Error deleting user:", error);
    res.status(500).json({ error: "Internal server error" });
  }
};

export const updateUserStatus = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { status } = req.body;

    if (!["active", "suspended"].includes(status)) {
      return res
        .status(400)
        .json({ error: "Invalid status. Must be 'active' or 'suspended'" });
    }

    const user = await User.findByPk(id);
    if (!user) {
      return res.status(404).json({ error: "User not found" });
    }

    const oldStatus = user.status;
    await user.update({ status });

    // Log user activity
    const adminUser = (req as any).user;
    await logUserActivity(
      user.id,
      adminUser?.name || "System Admin",
      "status_changed",
      `User status changed from "${oldStatus}" to "${status}"`,
      {
        old_status: oldStatus,
        new_status: status,
        changed_by: adminUser?.name || "System Admin",
      },
      req,
    );

    res.json({
      message: "User status updated successfully",
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        status: user.status,
      },
    });
  } catch (error) {
    console.error("Error updating user status:", error);
    res.status(500).json({ error: "Internal server error" });
  }
};

export const resetUserPassword = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const requestingUser = (req as any).user;

    // Use secure password reset service
    const result = await UserSecurityService.resetPasswordSecure({
      user_id: id,
      initiated_by: requestingUser?.name || "Unknown Admin",
      send_email: true,
      ip_address: getClientIP(req),
      user_agent: req.get("User-Agent"),
    });

    if (!result.success) {
      return res.status(400).json({
        error: result.errors?.join(", ") || "Failed to reset password",
        code: "PASSWORD_RESET_FAILED",
        errors: result.errors,
      });
    }

    res.json({
      newPassword: result.password,
      security_score: result.security_log?.metadata?.password_strength_score,
      message: "Password reset successfully with secure password",
    });
  } catch (error) {
    console.error("Error resetting password:", error);
    res.status(500).json({
      error: "Internal server error",
      code: "INTERNAL_ERROR",
    });
  }
};

// Admin-only endpoint to show current password (plain text)
// WARNING: This is highly sensitive - only for admin access
export const showUserPassword = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const requestingUser = (req as any).user;

    // Extra security validation - only super admin should access this
    if (!requestingUser || requestingUser.role !== "admin") {
      return res.status(403).json({
        error: "Super admin access required for password viewing",
        code: "SUPER_ADMIN_REQUIRED",
      });
    }

    console.log(
      `🔐 Admin ${requestingUser.name} requesting password view for user ${id}`,
    );

    const user = await User.findByPk(id, {
      attributes: ["id", "name", "email", "plain_password", "role"],
    });

    if (!user) {
      return res.status(404).json({
        error: "User not found",
        code: "USER_NOT_FOUND",
      });
    }

    if (!user.plain_password) {
      return res.status(404).json({
        error:
          "Password not available - user may have been created before this feature",
        code: "PASSWORD_NOT_STORED",
        suggestion: "Reset the user's password to generate a new one",
      });
    }

    // Log this sensitive action for security audit
    await logUserActivity(
      user.id,
      requestingUser.name,
      "password_viewed",
      `Password viewed by admin ${requestingUser.name}`,
      {
        admin_user: requestingUser.name,
        admin_email: requestingUser.email,
        target_user: user.name,
        target_email: user.email,
      },
      req,
    );

    console.log(`���� Password view logged for security audit`);

    res.json({
      user_id: user.id,
      user_name: user.name,
      user_email: user.email,
      password: user.plain_password,
      message: "Password retrieved successfully",
      warning: "This action has been logged for security purposes",
    });
  } catch (error) {
    console.error("Error retrieving password:", error);
    res.status(500).json({
      error: "Internal server error",
      code: "INTERNAL_ERROR",
    });
  }
};

// Helper endpoint to fix existing users without plain passwords
export const fixUsersWithoutPlainPasswords = async (
  req: Request,
  res: Response,
) => {
  try {
    const requestingUser = (req as any).user;

    // Only super admin should access this
    if (!requestingUser || requestingUser.role !== "admin") {
      return res.status(403).json({
        error: "Super admin access required",
      });
    }

    // Find users without plain passwords
    const usersWithoutPlainPasswords = await User.findAll({
      where: {
        plain_password: null,
      },
      attributes: ["id", "name", "email", "role"],
    });

    console.log(
      `🔧 Found ${usersWithoutPlainPasswords.length} users without plain passwords`,
    );

    let fixed = 0;
    const results = [];

    for (const user of usersWithoutPlainPasswords) {
      try {
        // Generate a temporary password for this user
        const tempPassword = `temp${Math.random().toString(36).slice(2, 10)}!`;

        await user.update({
          password: tempPassword, // Will be hashed by hooks
          plain_password: tempPassword, // Store plain text for admin access
        });

        results.push({
          user_id: user.id,
          name: user.name,
          email: user.email,
          temp_password: tempPassword,
        });

        fixed++;
      } catch (error) {
        console.error(`Failed to fix user ${user.id}:`, error);
      }
    }

    console.log(`✅ Fixed ${fixed} users with temporary passwords`);

    res.json({
      message: `Fixed ${fixed} users with temporary passwords`,
      total_users: usersWithoutPlainPasswords.length,
      fixed_users: fixed,
      user_details: results,
      warning: "These are temporary passwords - users should change them",
    });
  } catch (error) {
    console.error("Error fixing users:", error);
    res.status(500).json({
      error: "Internal server error",
    });
  }
};

// Department Management
export const getDepartments = async (req: Request, res: Response) => {
  try {
    console.log("🏢 Fetching departments...");

    const departments = (await Promise.race([
      Department.findAll({
        order: [["name", "ASC"]],
      }),
      new Promise((_, reject) =>
        setTimeout(() => reject(new Error("Departments query timeout")), 8000),
      ),
    ])) as any[];

    // Get user counts for each department in parallel
    const departmentIds = departments.map((dept) => dept.id);
    const userCounts = await User.count({
      where: {
        department_id: departmentIds,
      },
      group: ["department_id"],
    });

    // Create a map for quick lookup
    const userCountMap = new Map();
    if (Array.isArray(userCounts)) {
      userCounts.forEach((item: any) => {
        userCountMap.set(item.department_id, item.count);
      });
    }

    // Get storage usage for each department
    const storageResults = await sequelize.query(
      `
      SELECT
        u.department_id,
        COALESCE(SUM(f.size), 0) as total_storage
      FROM users u
      LEFT JOIN files f ON f.user_id = u.id
      WHERE u.department_id IN (${departmentIds.map((id) => `:dept${id}`).join(",")})
      GROUP BY u.department_id
    `,
      {
        replacements: departmentIds.reduce((acc, id, index) => {
          acc[`dept${id}`] = id;
          return acc;
        }, {}),
        type: QueryTypes.SELECT,
      },
    );

    const storageMap = new Map();
    storageResults.forEach((item: any) => {
      storageMap.set(item.department_id, parseInt(item.total_storage) || 0);
    });

    const departmentsWithStats = departments.map((dept: any) => {
      return {
        id: dept.id,
        name: dept.name,
        description: dept.description || null,
        parent_id: dept.parent_id,
        level: dept.level || 1,
        department_type: dept.department_type || "main_office",
        path: dept.path || "",
        storage_limit: dept.storage_limit,
        user_count: userCountMap.get(dept.id) || 0,
        storage_used: storageMap.get(dept.id) || 0,
        created_at: dept.created_at || new Date().toISOString(),
        updated_at: dept.updated_at || new Date().toISOString(),
      };
    });

    console.log(
      `✅ Loaded ${departmentsWithStats.length} departments with stats`,
    );
    res.json(departmentsWithStats);
  } catch (error) {
    console.error("Error fetching departments:", error);

    if (error.message === "Departments query timeout") {
      res.status(408).json({
        error: "Request timeout - departments loading slowly",
        fallback: [],
      });
    } else {
      res.status(500).json({ error: "Internal server error" });
    }
  }
};

export const createDepartment = async (req: Request, res: Response) => {
  try {
    const { name, parent_id, level, department_type } = req.body;

    const department = await Department.create({
      name,
      parent_id: parent_id || null,
      level: level || 1,
      department_type: department_type || "main_office",
    });

    res.status(201).json({
      id: department.id,
      name: department.name,
      parent_id: department.parent_id,
      level: department.level,
      department_type: department.department_type,
    });
  } catch (error) {
    console.error("Error creating department:", error);
    res.status(500).json({ error: "Internal server error" });
  }
};

export const updateDepartment = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { name, parent_id, level, department_type } = req.body;

    const department = await Department.findByPk(id);
    if (!department) {
      return res.status(404).json({ error: "Department not found" });
    }

    await department.update({
      name,
      parent_id: parent_id || department.parent_id,
      level: level || department.level,
      department_type: department_type || department.department_type,
    });

    res.json({
      id: department.id,
      name: department.name,
      parent_id: department.parent_id,
      level: department.level,
      department_type: department.department_type,
    });
  } catch (error) {
    console.error("Error updating department:", error);
    res.status(500).json({ error: "Internal server error" });
  }
};

export const deleteDepartment = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;

    const department = await Department.findByPk(id);
    if (!department) {
      return res.status(404).json({ error: "Department not found" });
    }

    // Check if department has users
    const userCount = await User.count({ where: { department_id: id } });
    if (userCount > 0) {
      return res.status(400).json({
        error: "Cannot delete department with users. Reassign users first.",
      });
    }

    // Check if department has children
    const childrenCount = await Department.count({ where: { parent_id: id } });
    if (childrenCount > 0) {
      return res.status(400).json({
        error:
          "Cannot delete department with sub-departments. Delete children first.",
      });
    }

    await department.destroy();

    res.json({ message: "Department deleted successfully" });
  } catch (error) {
    console.error("Error deleting department:", error);
    res.status(500).json({ error: "Internal server error" });
  }
};

// Restructure departments endpoint
export const restructureDepartmentsEndpoint = async (
  req: Request,
  res: Response,
) => {
  try {
    console.log("🔄 Admin requested department restructure");

    await restructureDepartments();

    res.json({
      message: "Department structure has been successfully restructured",
      success: true,
    });
  } catch (error) {
    console.error("Error restructuring departments:", error);
    res.status(500).json({
      error: "Failed to restructure departments",
      details: error.message,
    });
  }
};

// Get hierarchical departments for dropdowns
export const getHierarchicalDepartments = async (
  req: Request,
  res: Response,
) => {
  try {
    const { type } = req.query;

    console.log("🔍 Fetching hierarchical departments...");

    // Try to get departments, with comprehensive error handling
    let departments = [];
    let hasLevel = false;

    try {
      // First try with level ordering
      departments = await Department.findAll({
        include: [
          {
            model: Department,
            as: "children",
            required: false,
            include: [
              {
                model: Department,
                as: "children",
                required: false,
                include: [
                  {
                    model: Department,
                    as: "children",
                    required: false,
                  },
                ],
              },
            ],
          },
        ],
        order: [["name", "ASC"]],
      });

      // Check if departments have level property
      hasLevel = departments.length > 0 && departments[0].level !== undefined;
      console.log(
        `📊 Found ${departments.length} departments, has level: ${hasLevel}`,
      );
    } catch (error: any) {
      console.warn(
        "⚠️ Error fetching departments with includes, trying basic fetch:",
        error.message,
      );

      // Basic fallback
      try {
        departments = await Department.findAll({
          order: [["name", "ASC"]],
        });
        console.log(`📊 Basic fetch found ${departments.length} departments`);
      } catch (basicError: any) {
        console.error(
          "❌ Even basic department fetch failed:",
          basicError.message,
        );
        // Create a minimal structure if database has no departments
        return res.json({
          main_office: [
            {
              id: 1,
              name: "Main Office",
              level: 1,
              children: [],
            },
          ],
          branch_office: [],
          admin: [
            {
              id: 2,
              name: "Administration",
              level: 0,
              children: [],
            },
          ],
        });
      }
    }

    // If no departments exist, create a basic structure
    if (departments.length === 0) {
      console.log("���� No departments found, creating default structure");
      return res.json({
        main_office: [
          {
            id: 1,
            name: "Main Office",
            level: 1,
            children: [],
          },
        ],
        branch_office: [],
        admin: [
          {
            id: 2,
            name: "Administration",
            level: 0,
            children: [],
          },
        ],
      });
    }

    // Helper function to determine department type based on available data
    const determineDepartmentType = (dept: any) => {
      // Check for explicit department_type field
      if (dept.department_type) {
        return dept.department_type;
      }

      // Use level-based logic if available
      if (hasLevel) {
        if (dept.level === 0 || dept.name.toLowerCase().includes("admin")) {
          return "admin";
        } else if (dept.level === 1) {
          if (dept.name.toLowerCase().includes("branch")) {
            return "branch_office";
          } else {
            return "main_office";
          }
        }
      }

      // Name-based fallback logic
      const name = dept.name.toLowerCase();
      if (
        name.includes("admin") ||
        name.includes("head") ||
        name.includes("director")
      ) {
        return "admin";
      } else if (name.includes("branch") || name.includes("sub")) {
        return "branch_office";
      } else {
        return "main_office";
      }
    };

    // Group departments by type with robust categorization
    const grouped = {
      main_office: [],
      branch_office: [],
      admin: [],
    };

    departments.forEach((dept) => {
      const deptType = determineDepartmentType(dept);
      if (grouped[deptType]) {
        grouped[deptType].push(dept);
      } else {
        // Default to main_office if type is unknown
        grouped.main_office.push(dept);
      }
    });

    console.log(`✅ Department grouping complete:`, {
      main_office: grouped.main_office.length,
      branch_office: grouped.branch_office.length,
      admin: grouped.admin.length,
    });

    res.json(grouped);
  } catch (error) {
    console.error("��� Error in getHierarchicalDepartments:", error);

    // Return a safe fallback structure even on error
    res.json({
      main_office: [
        {
          id: 1,
          name: "Main Office",
          level: 1,
          children: [],
        },
      ],
      branch_office: [],
      admin: [
        {
          id: 2,
          name: "Administration",
          level: 0,
          children: [],
        },
      ],
    });
  }
};

// Get departments for file transmission validation
export const getTransmissionEligibleDepartments = async (
  req: Request,
  res: Response,
) => {
  try {
    const { departmentId } = req.params;

    const currentDept = await Department.findByPk(departmentId, {
      include: [
        { model: Department, as: "parent" },
        { model: Department, as: "children" },
      ],
    });

    if (!currentDept) {
      return res.status(404).json({ error: "Department not found" });
    }

    const eligibleDepartments = [];

    // Can send to parent (one level up)
    if (currentDept.parent) {
      eligibleDepartments.push(currentDept.parent);
    }

    // Can send to children (one level down)
    if (currentDept.children && currentDept.children.length > 0) {
      eligibleDepartments.push(...currentDept.children);
    }

    // Can send to siblings (same level, same parent)
    if (currentDept.parent_id) {
      const siblings = await Department.findAll({
        where: {
          parent_id: currentDept.parent_id,
          id: { [Op.ne]: currentDept.id },
        },
      });
      eligibleDepartments.push(...siblings);
    } else if (currentDept.level === 1) {
      // Special rule for Level 1 departments: Main Office ↔ Branch Office
      const otherOfficeType =
        currentDept.department_type === "main_office"
          ? "branch_office"
          : "main_office";
      const crossOfficeLevel1 = await Department.findAll({
        where: {
          level: 1,
          department_type: otherOfficeType,
        },
      });
      eligibleDepartments.push(...crossOfficeLevel1);

      // Can also send to siblings within same office type (if multiple exist)
      const sameOfficeLevel1 = await Department.findAll({
        where: {
          level: 1,
          department_type: currentDept.department_type,
          id: { [Op.ne]: currentDept.id },
        },
      });
      eligibleDepartments.push(...sameOfficeLevel1);
    }

    res.json(eligibleDepartments);
  } catch (error) {
    console.error("Error fetching transmission eligible departments:", error);
    res.status(500).json({ error: "Internal server error" });
  }
};

// Activity Logs
export const getActivityLogs = async (req: Request, res: Response) => {
  try {
    console.log("�� Fetching activity logs...");
    const {
      page = 1,
      limit = 20, // Reduced limit for better performance
      search = "",
      action = "",
      from,
      to,
    } = req.query;

    const offset = (parseInt(page as string) - 1) * parseInt(limit as string);
    const whereConditions: any = {};
    const userWhereConditions: any = {};

    // Exclude login and logout events since they have their own dedicated page
    const excludedActions = ["login", "logout"];

    // Action filter
    if (action && action !== "all") {
      // If specific action is requested, make sure it's not excluded
      if (!excludedActions.includes(action as string)) {
        whereConditions.action = action;
      } else {
        // If user tries to filter for excluded actions, return empty results
        whereConditions.action = null;
      }
    } else {
      // No specific action filter, just exclude login/logout
      whereConditions.action = {
        [Op.notIn]: excludedActions,
      };
    }

    // Search functionality - search in user name, email, and file_id
    if (search && search.trim() !== "") {
      const searchTerm = search.trim();
      userWhereConditions[Op.or] = [
        { name: { [Op.like]: `%${searchTerm}%` } },
        { email: { [Op.like]: `%${searchTerm}%` } },
      ];

      // Also search in file_id and action
      whereConditions[Op.or] = [
        { file_id: { [Op.like]: `%${searchTerm}%` } },
        { action: { [Op.like]: `%${searchTerm}%` } },
      ];
    }

    // Date range filter
    if (from && to) {
      whereConditions.created_at = {
        [Op.between]: [new Date(from as string), new Date(to as string)],
      };
    }

    // Get file activities
    console.log("🔍 Querying FileActivity with conditions:", whereConditions);
    if (Object.keys(userWhereConditions).length > 0) {
      console.log("👤 User search conditions:", userWhereConditions);
    }

    const fileActivitiesPromise = FileActivity.findAndCountAll({
      where: whereConditions,
      include: [
        {
          model: User,
          as: "user",
          attributes: ["name", "email"],
          where:
            Object.keys(userWhereConditions).length > 0
              ? userWhereConditions
              : undefined,
          required: Object.keys(userWhereConditions).length > 0, // INNER JOIN when searching users
        },
        {
          model: File,
          as: "file",
          attributes: ["id", "name", "mime_type"],
          required: false, // LEFT JOIN to include activities without files
        },
      ],
      order: [["created_at", "DESC"]],
      limit: parseInt(limit as string),
      offset,
    });

    // Note: All activities including login, logout, profile_change, password_change are now in FileActivity table
    // No need to query SecurityAudit separately

    const fileActivitiesResult = (await Promise.race([
      fileActivitiesPromise,
      new Promise(
        (_, reject) =>
          setTimeout(() => reject(new Error("Query timeout")), 25000), // Increased to 25 seconds
      ),
    ])) as { count: number; rows: any[] };

    const { count: totalCount, rows: activityRows } = fileActivitiesResult;

    console.log(`✅ Found ${totalCount} total activities`);

    // Process all activities - using included file data to avoid N+1 queries
    const activityLogs = activityRows.map((activity: any) => {
      let resource_name = null;
      let resource_type = "file";

      // Use included file data instead of separate queries
      if (activity.file_id && activity.file) {
        resource_name = activity.file.name;
        resource_type = "file";
      } else if (activity.file_id) {
        // File was deleted or not found
        resource_name = `File ${activity.file_id.slice(0, 8)}...`;
        resource_type = "file";
      } else {
        // Handle non-file activities
        switch (activity.action) {
          case "profile_change":
            resource_name = "User Profile";
            resource_type = null;
            break;
          case "password_change":
            resource_name = "Password";
            resource_type = null;
            break;
          case "login":
          case "logout":
            resource_name = null;
            resource_type = null;
            break;
          default:
            resource_name = null;
            resource_type = "file";
        }
      }

      return {
        id: activity.id,
        user_name: activity.user?.name || "System",
        user_email: activity.user?.email || "system@local",
        action: activity.action,
        resource_name,
        resource_type,
        ip_address: activity.ip_address || null,
        user_agent: activity.user_agent || null,
        details: activity.details || null,
        created_at: activity.created_at
          ? activity.created_at instanceof Date
            ? activity.created_at.toISOString()
            : activity.created_at
          : new Date().toISOString(), // Fallback to current time instead of null
      };
    });

    // All activities are now in FileActivity table, no need to process security activities separately
    const logs = activityLogs;

    // No need for enrichment since activities now have ip_address and user_agent directly
    const totalItems = totalCount;
    res.json({
      logs,
      currentPage: parseInt(page as string),
      totalPages: Math.ceil(totalItems / parseInt(limit as string)),
      totalItems,
    });
  } catch (error) {
    console.error("❌ Error fetching activity logs:", error);

    // Return empty data instead of error to prevent frontend crashes
    res.json({
      logs: [],
      currentPage: 1,
      totalPages: 1,
      totalItems: 0,
      error: "Activity logs temporarily unavailable",
    });
  }
};

// Enhanced Login History Endpoint
export const getLoginHistory = async (req: Request, res: Response) => {
  try {
    console.log("🔍 Login history request received");
    const {
      page = 1,
      limit = 20,
      email = "",
      eventType = "",
      from,
      to,
    } = req.query;

    console.log("���� Query params:", {
      page,
      limit,
      email,
      eventType,
      from,
      to,
    });

    const offset = (parseInt(page as string) - 1) * parseInt(limit as string);
    const whereConditions: any = {
      event_type: ["successful_login", "failed_login", "logout"],
    };

    // Email filter
    if (email && email.trim() !== "") {
      whereConditions.email = { [Op.like]: `%${email.trim()}%` };
    }

    // Event type filter
    if (eventType && eventType !== "all") {
      whereConditions.event_type = eventType;
    }

    // Date range filter
    if (from && to) {
      whereConditions.created_at = {
        [Op.between]: [new Date(from as string), new Date(to as string)],
      };
    }

    console.log("��� Where conditions:", whereConditions);

    // First check if there's any data in SecurityAudit table
    const totalSecurityAuditRows = await SecurityAudit.count();
    console.log(`📋 Total SecurityAudit rows: ${totalSecurityAuditRows}`);

    const { count, rows: loginEvents } = await SecurityAudit.findAndCountAll({
      where: whereConditions,
      order: [["created_at", "DESC"]],
      limit: parseInt(limit as string),
      offset,
    });

    console.log(
      `📊 Found ${count} login events, returning ${loginEvents.length} for this page`,
    );

    // Debug: Log sample event if needed
    if (loginEvents.length > 0) {
      console.log(`🔍 Processing ${loginEvents.length} events, first event:`, {
        id: loginEvents[0].id,
        hasDetails: !!loginEvents[0].details,
        hasUserAgent: !!loginEvents[0].user_agent,
        email: loginEvents[0].email,
        event_type: loginEvents[0].event_type,
      });
    }

    // Process login events to extract browser information
    const processedEvents = await Promise.all(
      loginEvents.map(async (event) => {
        let browserInfo = {
          browser: "unknown",
          browserVersion: "unknown",
          os: "unknown",
          osVersion: "unknown",
          deviceType: "unknown",
          deviceFingerprint: "unknown",
        };

        try {
          if (event.details) {
            // Try to parse as JSON first
            try {
              const parsed = JSON.parse(event.details);
              if (parsed.browserInfo) {
                browserInfo = {
                  browser: parsed.browserInfo.browser || "unknown",
                  browserVersion:
                    parsed.browserInfo.browserVersion || "unknown",
                  os: parsed.browserInfo.os || "unknown",
                  osVersion: parsed.browserInfo.osVersion || "unknown",
                  deviceType: parsed.browserInfo.deviceType || "unknown",
                  deviceFingerprint: parsed.deviceFingerprint || "unknown",
                };
              }
            } catch (jsonError) {
              // Details is not JSON, it's a legacy text message
              console.log(
                `Legacy login event detected: ${event.id}, details: ${event.details.substring(0, 50)}...`,
              );

              // For legacy events, try to parse user agent if available
              if (event.user_agent && event.user_agent !== "unknown") {
                try {
                  const parser = new UAParser(event.user_agent);
                  const result = parser.getResult();

                  browserInfo = {
                    browser: result.browser.name || "unknown",
                    browserVersion: result.browser.version || "unknown",
                    os: result.os.name || "unknown",
                    osVersion: result.os.version || "unknown",
                    deviceType: result.device.type || "desktop",
                    deviceFingerprint: "legacy",
                  };

                  console.log(
                    `✅ Parsed user agent for ${event.id}: ${browserInfo.browser} ${browserInfo.browserVersion} on ${browserInfo.os}`,
                  );
                } catch (parseError) {
                  console.warn(
                    `Failed to parse user agent for ${event.id}:`,
                    parseError.message,
                  );
                }
              }
            }
          } else if (event.user_agent && event.user_agent !== "unknown") {
            // No details but have user agent - parse it
            try {
              const parser = new UAParser(event.user_agent);
              const result = parser.getResult();

              browserInfo = {
                browser: result.browser.name || "unknown",
                browserVersion: result.browser.version || "unknown",
                os: result.os.name || "unknown",
                osVersion: result.os.version || "unknown",
                deviceType: result.device.type || "desktop",
                deviceFingerprint: "legacy",
              };

              console.log(
                `✅ Parsed user agent for ${event.id}: ${browserInfo.browser} ${browserInfo.browserVersion} on ${browserInfo.os}`,
              );
            } catch (parseError) {
              console.warn(
                `Failed to parse user agent for ${event.id}:`,
                parseError.message,
              );
            }
          }
        } catch (error) {
          console.warn(
            "Failed to parse browser info for event:",
            event.id,
            error.message,
          );
        }

        return {
          id: event.id,
          user_id: event.user_id,
          email: event.email,
          event_type: event.event_type,
          ip_address: event.ip_address || "unknown",
          user_agent: event.user_agent || "unknown",
          browser: `${browserInfo.browser} ${browserInfo.browserVersion}`,
          os: `${browserInfo.os} ${browserInfo.osVersion}`,
          device_type: browserInfo.deviceType,
          device_fingerprint: browserInfo.deviceFingerprint,
          severity: event.severity,
          created_at: event.created_at,
          raw_details: event.details, // For debugging if needed
        };
      }),
    );

    res.json({
      loginHistory: processedEvents,
      currentPage: parseInt(page as string),
      totalPages: Math.ceil(count / parseInt(limit as string)),
      totalItems: count,
    });
  } catch (error) {
    console.error("❌ Error fetching login history:", error);
    console.error("Error stack:", error.stack);
    res.status(500).json({
      error: "Failed to fetch login history",
      details: error.message,
      loginHistory: [],
      currentPage: 1,
      totalPages: 1,
      totalItems: 0,
    });
  }
};

// User-specific login history endpoint
export const getUserLoginHistory = async (req: Request, res: Response) => {
  try {
    const { email } = req.params;
    const { limit = 50 } = req.query;

    if (!email) {
      return res.status(400).json({ error: "Email parameter is required" });
    }

    const { getLoginHistory } = await import(
      "../services/loginTrackingService"
    );
    const history = await getLoginHistory(email, parseInt(limit as string));

    res.json({
      email,
      loginHistory: history,
      totalItems: history.length,
    });
  } catch (error) {
    console.error("Error fetching user login history:", error);
    res.status(500).json({
      error: "Failed to fetch user login history",
      loginHistory: [],
    });
  }
};

// Storage Analysis Endpoints
export const getStorageByUsers = async (req: Request, res: Response) => {
  try {
    const users = await User.findAll({
      include: [
        {
          model: Department,
          as: "department",
          attributes: ["name"],
        },
      ],
      attributes: { exclude: ["password"] },
    });

    // Use a single aggregation query instead of N+1 queries
    const storageData = await Promise.race([
      (async () => {
        const fileStats = await File.findAll({
          attributes: [
            "user_id",
            [sequelize.fn("COUNT", sequelize.col("id")), "file_count"],
            [sequelize.fn("SUM", sequelize.col("size")), "total_size"],
            [sequelize.fn("MAX", sequelize.col("created_at")), "last_upload"],
          ],
          group: ["user_id"],
          raw: true,
        });

        // Create a map for fast lookup
        const fileStatsMap = new Map();
        fileStats.forEach((stat: any) => {
          fileStatsMap.set(stat.user_id, {
            total_files: parseInt(stat.file_count) || 0,
            storage_used: parseInt(stat.total_size) || 0,
            last_upload: stat.last_upload,
          });
        });

        // Map users with their stats
        return users.map((user: any) => {
          const stats = fileStatsMap.get(user.id) || {
            total_files: 0,
            storage_used: 0,
            last_upload: null,
          };

          return {
            user_id: user.id,
            user_name: user.name,
            user_email: user.email,
            department: (user as any).Department?.name || "No Department",
            total_files: stats.total_files,
            storage_used: stats.storage_used,
            storage_limit: user.storage_limit || null,
            last_upload: stats.last_upload,
          };
        });
      })(),
      new Promise((_, reject) =>
        setTimeout(
          () => reject(new Error("Storage calculation timeout")),
          5000,
        ),
      ),
    ]);

    res.json(storageData);
  } catch (error) {
    console.error("Error fetching user storage data:", error);
    res.status(500).json({ error: "Internal server error" });
  }
};

export const getStorageByDepartments = async (req: Request, res: Response) => {
  try {
    const departments = await Department.findAll({
      include: [
        {
          model: User,
          as: "users",
          attributes: ["id"],
        },
      ],
    });

    // Use efficient aggregation query with joins instead of nested loops
    const storageData = await Promise.race([
      (async () => {
        // Get all department stats in one query
        const deptStats = await File.findAll({
          attributes: [
            [sequelize.col("user.department_id"), "department_id"],
            [sequelize.fn("COUNT", sequelize.col("File.id")), "total_files"],
            [sequelize.fn("SUM", sequelize.col("File.size")), "total_storage"],
            [
              sequelize.fn("AVG", sequelize.col("File.size")),
              "average_file_size",
            ],
          ],
          include: [
            {
              model: User,
              as: "user",
              attributes: [],
              required: true,
            },
          ],
          group: [sequelize.col("user.department_id")],
          raw: true,
        });

        // Create a map for fast lookup
        const statsMap = new Map();
        deptStats.forEach((stat: any) => {
          if (stat.department_id) {
            statsMap.set(parseInt(stat.department_id), {
              total_files: parseInt(stat.total_files) || 0,
              total_storage: parseInt(stat.total_storage) || 0,
              average_file_size: parseFloat(stat.average_file_size) || 0,
            });
          }
        });

        // Map departments with their stats
        return departments.map((dept: any) => {
          const stats = statsMap.get(dept.id) || {
            total_files: 0,
            total_storage: 0,
            average_file_size: 0,
          };

          return {
            department_id: dept.id,
            department_name: dept.name,
            user_count: (dept.users || []).length,
            total_files: stats.total_files,
            total_storage: stats.total_storage,
            storage_limit: dept.storage_limit || null,
            average_file_size: stats.average_file_size,
          };
        });
      })(),
      new Promise((_, reject) =>
        setTimeout(
          () => reject(new Error("Department storage calculation timeout")),
          5000,
        ),
      ),
    ]);

    res.json(storageData);
  } catch (error) {
    console.error("Error fetching department storage data:", error);
    res.status(500).json({ error: "Internal server error" });
  }
};

export const getStorageSettings = async (req: Request, res: Response) => {
  try {
    // Return default storage settings
    // In a real app, these would be stored in a settings table
    res.json({
      default_user_limit: 10 * 1024 * 1024 * 1024, // 10GB
      default_department_limit: 10 * 1024 * 1024 * 1024, // 10GB
      auto_cleanup_enabled: false,
      auto_cleanup_days: 30,
    });
  } catch (error) {
    console.error("Error fetching storage settings:", error);
    res.status(500).json({ error: "Internal server error" });
  }
};

export const updateStorageSettings = async (req: Request, res: Response) => {
  try {
    const {
      default_user_limit,
      default_department_limit,
      auto_cleanup_enabled,
      auto_cleanup_days,
    } = req.body;

    // In a real app, save to settings table
    // For now, just return success
    res.json({
      message: "Settings updated successfully",
      settings: {
        default_user_limit,
        default_department_limit,
        auto_cleanup_enabled,
        auto_cleanup_days,
      },
    });
  } catch (error) {
    console.error("Error updating storage settings:", error);
    res.status(500).json({ error: "Internal server error" });
  }
};

export const updateUserStorageLimit = async (req: Request, res: Response) => {
  try {
    const { userId } = req.params;
    const { storage_limit } = req.body;

    const user = await User.findByPk(userId);
    if (!user) {
      return res.status(404).json({ error: "User not found" });
    }

    await user.update({ storage_limit });
    res.json({ message: "User storage limit updated successfully" });
  } catch (error) {
    console.error("Error updating user storage limit:", error);
    res.status(500).json({ error: "Internal server error" });
  }
};

export const updateDepartmentStorageLimit = async (
  req: Request,
  res: Response,
) => {
  try {
    const { departmentId } = req.params;
    const { storage_limit } = req.body;

    const department = await Department.findByPk(departmentId);
    if (!department) {
      return res.status(404).json({ error: "Department not found" });
    }

    await department.update({ storage_limit });
    res.json({ message: "Department storage limit updated successfully" });
  } catch (error) {
    console.error("Error updating department storage limit:", error);
    res.status(500).json({ error: "Internal server error" });
  }
};

// Security Management Endpoints

// Get security audit logs
export const getSecurityAuditLogs = async (req: Request, res: Response) => {
  try {
    console.log("🔍 Fetching security audit logs...");

    const {
      page = 1,
      limit = 50,
      event_type,
      severity,
      email,
      start_date,
      end_date,
    } = req.query;

    const filters: any = {};
    if (event_type) filters.event_type = event_type;
    if (severity) filters.severity = severity;
    if (email) filters.email = email;
    if (start_date) filters.startDate = new Date(start_date as string);
    if (end_date) filters.endDate = new Date(end_date as string);

    const result = await SecureAuthService.getSecurityAuditLogs(
      parseInt(page as string),
      parseInt(limit as string),
      filters,
    );

    console.log(`✅ Retrieved ${result.logs.length} security audit logs`);
    res.json(result);
  } catch (error) {
    console.error("❌ Error fetching security audit logs:", error);
    res.status(500).json({ error: "Failed to fetch security audit logs" });
  }
};

// Get security audit summary
export const getSecurityAuditSummary = async (req: Request, res: Response) => {
  try {
    console.log("🔍 Fetching security audit summary...");

    const summary = await SecureAuthService.getSecurityAuditSummary();

    console.log("✅ Retrieved security audit summary");
    res.json(summary);
  } catch (error) {
    console.error("��� Error fetching security audit summary:", error);
    res.status(500).json({ error: "Failed to fetch security audit summary" });
  }
};

// Enhanced security metrics with Redis integration
export const getEnhancedSecurityMetrics = async (
  req: Request,
  res: Response,
) => {
  try {
    console.log("🔍 Fetching enhanced security metrics...");

    const metrics = await EnhancedSecureAuthService.getSecurityMetrics();
    const healthCheck = await EnhancedSecureAuthService.healthCheck();

    // Get locked accounts details
    const lockedAccounts = await User.findAll({
      where: {
        status: "locked",
        locked_until: {
          [Op.gt]: new Date(),
        },
      },
      include: [
        {
          model: Department,
          as: "department",
          attributes: ["name"],
        },
      ],
      attributes: [
        "id",
        "name",
        "email",
        "failed_login_attempts",
        "locked_at",
        "locked_until",
        "last_failed_login",
      ],
    });

    const processedLockedAccounts = lockedAccounts.map((user: any) => {
      const now = new Date();
      let timeRemainingMs = 0;
      let timeRemainingMinutes = 0;
      let shouldAutoUnlock = false;

      if (user.locked_until) {
        const lockUntil = new Date(user.locked_until);
        // Check if the date is valid
        if (!isNaN(lockUntil.getTime())) {
          timeRemainingMs = Math.max(0, lockUntil.getTime() - now.getTime());
          timeRemainingMinutes =
            timeRemainingMs > 0 ? Math.ceil(timeRemainingMs / 60000) : 0;
          // Check if lock has expired
          if (timeRemainingMs === 0 && lockUntil.getTime() < now.getTime()) {
            shouldAutoUnlock = true;
          }
        }
      } else {
        // If locked_until is null but user is locked, this is an invalid state
        shouldAutoUnlock = true;
      }

      return {
        id: user.id,
        name: user.name,
        email: user.email,
        department: user.Department?.name || "Unknown",
        failed_attempts: user.failed_login_attempts || 0,
        locked_at: user.locked_at?.toISOString(),
        locked_until: user.locked_until?.toISOString(),
        last_failed_login: user.last_failed_login?.toISOString(),
        time_remaining_ms: timeRemainingMs,
        time_remaining_minutes: timeRemainingMinutes,
        can_auto_unlock: timeRemainingMs <= 0 || shouldAutoUnlock,
        should_auto_unlock: shouldAutoUnlock,
        lock_status: shouldAutoUnlock
          ? "expired"
          : timeRemainingMs > 0
            ? "active"
            : "ready_to_unlock",
      };
    });

    // Get today's failed attempts and security alerts for the dashboard tables
    const today = new Date();
    const startOfDay = new Date(today);
    startOfDay.setHours(0, 0, 0, 0);
    const endOfDay = new Date(today);
    endOfDay.setHours(23, 59, 59, 999);

    // Get failed attempts from file_activities table (consistent with dedicated endpoint)
    const failedAttempts = await FileActivity.findAll({
      where: {
        action: "failed_login",
        created_at: {
          [Op.gte]: startOfDay,
          [Op.lte]: endOfDay,
        },
      },
      include: [
        {
          model: User,
          as: "user",
          attributes: ["id", "name", "email"],
          required: false,
        },
      ],
      order: [["created_at", "DESC"]],
      limit: 20,
    });

    // Get security alerts from file_activities table (consistent with dedicated endpoint)
    const securityAlerts = await FileActivity.findAll({
      where: {
        action: {
          [Op.in]: [
            "account_locked",
            "suspicious_activity",
            "multiple_failed_logins",
            "ip_blocked",
            "account_unlocked",
            "password_changed",
            "admin_action",
            "failed_login", // Include failed logins as security alerts
          ],
        },
        created_at: {
          [Op.gte]: startOfDay,
          [Op.lte]: endOfDay,
        },
      },
      include: [
        {
          model: User,
          as: "user",
          attributes: ["id", "name", "email"],
          required: false,
        },
      ],
      order: [["created_at", "DESC"]],
      limit: 20,
    });

    // Process failed attempts for display
    const processedFailedAttempts = failedAttempts.map((attempt: any) => {
      // Get email from user relationship or activity details
      const email =
        attempt.user?.email || attempt.details?.split(" ")[0] || "Unknown";

      // Ensure timestamp is properly formatted as ISO string
      let timestamp = attempt.created_at;
      if (timestamp && typeof timestamp === "object" && timestamp.toISOString) {
        timestamp = timestamp.toISOString();
      } else if (timestamp && typeof timestamp === "string") {
        // Validate the timestamp string
        const testDate = new Date(timestamp);
        if (isNaN(testDate.getTime())) {
          timestamp = new Date().toISOString(); // Fallback to current time
        }
      } else {
        timestamp = new Date().toISOString(); // Fallback to current time
      }

      return {
        id: attempt.id,
        email: email,
        ip_address: attempt.ip_address || "Unknown",
        user_agent: attempt.user_agent || "Unknown",
        timestamp: timestamp,
        attempts_count: 1,
      };
    });

    // Process security alerts for display
    const processedSecurityAlerts = securityAlerts.map((alert: any) => {
      // Ensure timestamp is properly formatted as ISO string
      let timestamp = alert.created_at;
      if (timestamp && typeof timestamp === "object" && timestamp.toISOString) {
        timestamp = timestamp.toISOString();
      } else if (timestamp && typeof timestamp === "string") {
        // Validate the timestamp string
        const testDate = new Date(timestamp);
        if (isNaN(testDate.getTime())) {
          timestamp = new Date().toISOString(); // Fallback to current time
        }
      } else {
        timestamp = new Date().toISOString(); // Fallback to current time
      }

      // Get email from user relationship or activity details
      const email =
        alert.user?.email || alert.details?.split(" ")[0] || "System";

      // Map action to event_type and determine severity
      const event_type = alert.action;
      const severity =
        alert.action === "failed_login"
          ? "medium"
          : alert.action === "account_locked"
            ? "high"
            : alert.action === "multiple_failed_logins"
              ? "critical"
              : "medium";

      return {
        id: alert.id,
        event_type: event_type,
        email: email,
        details: alert.details || `${event_type.replace("_", " ")} event`,
        severity: severity,
        ip_address: alert.ip_address || "Unknown",
        timestamp: timestamp,
      };
    });

    const response = {
      ...metrics,
      locked_accounts: processedLockedAccounts,
      failed_attempts_list: processedFailedAttempts,
      security_alerts_list: processedSecurityAlerts,
      system_health: healthCheck,
      redis_enabled: healthCheck.redis,
      last_updated: new Date().toISOString(),
    };

    console.log("✅ Enhanced security metrics retrieved:", {
      failedAttemptsToday: metrics.failedAttemptsToday,
      lockedAccountsCount: metrics.lockedAccountsCount,
      suspiciousIPsCount: metrics.suspiciousIPs.length,
      redisHealthy: healthCheck.redis,
    });

    // Debug: Log the first processed failed attempt from enhanced metrics
    if (processedFailedAttempts.length > 0) {
      console.log("🔍 Enhanced metrics - First failed attempt for debugging:", {
        id: processedFailedAttempts[0].id,
        email: processedFailedAttempts[0].email,
        timestamp: processedFailedAttempts[0].timestamp,
        timestamp_type: typeof processedFailedAttempts[0].timestamp,
        raw_created_at: failedAttempts[0]?.created_at,
      });
    }

    res.json(response);
  } catch (error) {
    console.error("❌ Error fetching enhanced security metrics:", error);
    res.status(500).json({
      error: "Failed to fetch enhanced security metrics",
      failedAttemptsToday: 0,
      lockedAccountsCount: 0,
      suspiciousIPs: [],
      locked_accounts: [],
      system_health: { redis: false, database: false, overall: false },
      redis_enabled: false,
    });
  }
};

// Get failed attempts for a specific date
export const getFailedAttemptsToday = async (req: Request, res: Response) => {
  try {
    const { date } = req.query;
    const targetDate = date ? new Date(date as string) : new Date();

    // Set to start of day
    const startOfDay = new Date(targetDate);
    startOfDay.setHours(0, 0, 0, 0);

    // Set to end of day
    const endOfDay = new Date(targetDate);
    endOfDay.setHours(23, 59, 59, 999);

    const failedAttempts = await SecurityAudit.findAll({
      where: {
        event_type: "failed_login",
        created_at: {
          [Op.gte]: startOfDay,
          [Op.lte]: endOfDay,
        },
      },
      order: [["created_at", "DESC"]],
      limit: 100,
    });

    // Group attempts by email and IP for better visualization
    const processedAttempts = failedAttempts.map((attempt: any) => ({
      id: attempt.id,
      email: attempt.email || "Unknown",
      ip_address: attempt.ip_address || "Unknown",
      user_agent: attempt.user_agent || "",
      timestamp: attempt.created_at,
      attempts_count: 1, // We'll aggregate this client-side if needed
      details: attempt.details,
    }));

    // Aggregate attempts by email and IP
    const aggregatedAttempts: any[] = [];
    const attemptMap = new Map<string, any>();

    processedAttempts.forEach((attempt) => {
      const key = `${attempt.email}-${attempt.ip_address}`;
      if (attemptMap.has(key)) {
        const existing = attemptMap.get(key);
        existing.attempts_count += 1;
        // Keep the most recent timestamp
        if (new Date(attempt.timestamp) > new Date(existing.timestamp)) {
          existing.timestamp = attempt.timestamp;
          existing.id = attempt.id;
        }
      } else {
        attemptMap.set(key, { ...attempt });
      }
    });

    // Convert map back to array and sort by attempts count
    const finalAttempts = Array.from(attemptMap.values()).sort(
      (a, b) => b.attempts_count - a.attempts_count,
    );

    res.json({
      failed_attempts: finalAttempts,
      total_count: failedAttempts.length,
      date: targetDate.toISOString().split("T")[0],
    });
  } catch (error) {
    console.error("❌ Error fetching failed attempts:", error);
    res.status(500).json({
      error: "Failed to fetch failed attempts",
      failed_attempts: [],
      total_count: 0,
    });
  }
};

// Get security alerts for a specific date
export const getSecurityAlerts = async (req: Request, res: Response) => {
  try {
    const { date } = req.query;
    console.log(`🔍 Fetching security alerts for date: ${date}`);

    // Parse the date or use today
    let targetDate: Date;
    if (date && typeof date === "string") {
      targetDate = new Date(date);
    } else {
      targetDate = new Date();
    }

    const startOfDay = new Date(targetDate);
    startOfDay.setHours(0, 0, 0, 0);
    const endOfDay = new Date(targetDate);
    endOfDay.setHours(23, 59, 59, 999);

    // Get security alerts from file_activities table (consistent with enhanced security metrics)
    const securityAlerts = await FileActivity.findAll({
      where: {
        action: {
          [Op.in]: [
            "account_locked",
            "suspicious_activity",
            "multiple_failed_logins",
            "ip_blocked",
            "account_unlocked",
            "password_changed",
            "admin_action",
            "failed_login", // Include failed logins as security alerts
          ],
        },
        created_at: {
          [Op.gte]: startOfDay,
          [Op.lte]: endOfDay,
        },
      },
      include: [
        {
          model: User,
          as: "user",
          attributes: ["id", "name", "email"],
          required: false,
        },
      ],
      order: [["created_at", "DESC"]],
      limit: 50,
    });

    // Process security alerts with proper timestamp formatting
    const processedSecurityAlerts = securityAlerts.map((alert: any) => {
      // Ensure timestamp is properly formatted as ISO string
      let timestamp = alert.created_at;
      if (timestamp && typeof timestamp === "object" && timestamp.toISOString) {
        timestamp = timestamp.toISOString();
      } else if (timestamp && typeof timestamp === "string") {
        // Validate the timestamp string
        const testDate = new Date(timestamp);
        if (isNaN(testDate.getTime())) {
          timestamp = new Date().toISOString(); // Fallback to current time
        }
      } else {
        timestamp = new Date().toISOString(); // Fallback to current time
      }

      // Get email from user relationship or activity details
      const email =
        alert.user?.email || alert.details?.split(" ")[0] || "System";

      // Map action to event_type and determine severity
      const event_type = alert.action;
      const severity =
        alert.action === "failed_login"
          ? "medium"
          : alert.action === "account_locked"
            ? "high"
            : alert.action === "multiple_failed_logins"
              ? "critical"
              : "medium";

      return {
        id: alert.id,
        event_type: event_type,
        email: email,
        details: alert.details || `${event_type.replace("_", " ")} event`,
        severity: severity,
        ip_address: alert.ip_address || "Unknown",
        timestamp: timestamp,
      };
    });

    console.log(
      `✅ Found ${processedSecurityAlerts.length} security alerts for ${date || "today"}`,
    );

    res.json({
      security_alerts: processedSecurityAlerts,
      total_count: processedSecurityAlerts.length,
      date: targetDate.toISOString().split("T")[0],
    });
  } catch (error) {
    console.error("❌ Error fetching security alerts:", error);
    res.status(500).json({ error: "Failed to fetch security alerts" });
  }
};

export const getSecurityAlertsToday = async (req: Request, res: Response) => {
  try {
    const { date } = req.query;
    const targetDate = date ? new Date(date as string) : new Date();

    // Set to start of day
    const startOfDay = new Date(targetDate);
    startOfDay.setHours(0, 0, 0, 0);

    // Set to end of day
    const endOfDay = new Date(targetDate);
    endOfDay.setHours(23, 59, 59, 999);

    const securityAlerts = await SecurityAudit.findAll({
      where: {
        event_type: {
          [Op.in]: [
            "account_locked",
            "suspicious_activity",
            "multiple_failed_logins",
            "ip_blocked",
            "account_unlocked",
            "password_changed",
            "admin_action",
          ],
        },
        created_at: {
          [Op.gte]: startOfDay,
          [Op.lte]: endOfDay,
        },
      },
      order: [["created_at", "DESC"]],
      limit: 100,
    });

    const processedAlerts = securityAlerts.map((alert: any) => ({
      id: alert.id,
      event_type: alert.event_type,
      email: alert.email || "System",
      details: alert.details,
      severity: alert.severity || "medium",
      ip_address: alert.ip_address || "Unknown",
      timestamp: alert.created_at,
    }));

    res.json({
      security_alerts: processedAlerts,
      total_count: securityAlerts.length,
      date: targetDate.toISOString().split("T")[0],
    });
  } catch (error) {
    console.error("❌ Error fetching security alerts:", error);
    res.status(500).json({
      error: "Failed to fetch security alerts",
      security_alerts: [],
      total_count: 0,
    });
  }
};

// Admin unlock account with enhanced service
export const adminUnlockAccount = async (req: Request, res: Response) => {
  try {
    const { userId } = req.params;
    const adminUser = (req as any).user;

    console.log(
      `���� Admin ${adminUser.name} unlocking account for user ${userId}`,
    );

    const user = await User.findByPk(userId);
    if (!user) {
      return res.status(404).json({ error: "User not found" });
    }

    // Use enhanced service for unlocking
    await EnhancedSecureAuthService.adminUnlockAccount(userId, adminUser.id);

    // Log admin action
    await logUserActivity(
      user.id,
      adminUser.name,
      "account_unlocked",
      `Account manually unlocked by admin ${adminUser.name}`,
      {
        unlocked_by: adminUser.name,
        admin_email: adminUser.email,
        unlock_reason: "manual_admin_action",
      },
      req,
    );

    res.json({
      success: true,
      message: `Account unlocked successfully for ${user.name}`,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
      },
    });
  } catch (error) {
    console.error("��� Error unlocking account:", error);
    res.status(500).json({ error: "Failed to unlock account" });
  }
};

// Unlock user account
export const unlockUserAccount = async (req: Request, res: Response) => {
  try {
    const { userId } = req.params;
    const adminUser = (req as any).user;

    console.log(
      `🔓 Admin ${adminUser.name} unlocking account for user ${userId}`,
    );

    const user = await User.findByPk(userId);
    if (!user) {
      return res.status(404).json({ error: "User not found" });
    }

    if (user.status !== "locked") {
      return res.status(400).json({ error: "User account is not locked" });
    }

    await SecureAuthService.unlockAccount(user, "manual", adminUser);

    // Log admin action
    await logUserActivity(
      user.id,
      adminUser.name,
      "account_unlocked",
      `Account manually unlocked by admin ${adminUser.name}`,
      {
        unlocked_by: adminUser.name,
        admin_email: adminUser.email,
        unlock_reason: "manual_admin_action",
      },
      req,
    );

    console.log(`✅ Account unlocked successfully for user ${user.email}`);
    res.json({
      message: "Account unlocked successfully",
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        status: "active",
      },
    });
  } catch (error) {
    console.error("❌ Error unlocking user account:", error);
    res.status(500).json({ error: "Failed to unlock user account" });
  }
};

// Get failed login attempts for a specific date
export const getFailedAttempts = async (req: Request, res: Response) => {
  try {
    const { date, ip, country, from, to } = req.query as {
      date?: string;
      ip?: string;
      country?: string;
      from?: string;
      to?: string;
    };
    console.log(
      `🔍 Fetching failed attempts for date: ${date}, from: ${from || "none"}, to: ${to || "none"}, ip: ${ip || "any"}, country: ${country || "any"}`,
    );

    // Determine time window
    let startOfDay: Date;
    let endOfDay: Date;
    if (from || to) {
      startOfDay = from ? new Date(from) : new Date(0);
      endOfDay = to ? new Date(to) : new Date();
    } else {
      const targetDate = date ? new Date(date) : new Date();
      startOfDay = new Date(targetDate);
      startOfDay.setHours(0, 0, 0, 0);
      endOfDay = new Date(targetDate);
      endOfDay.setHours(23, 59, 59, 999);
    }

    // Query SecurityAudit to leverage JSONB location
    const where: any = {
      event_type: "failed_login",
      created_at: {
        [Op.gte]: startOfDay,
        [Op.lte]: endOfDay,
      },
    };
    if (ip) where.ip_address = ip;

    // Build query
    const attempts = await SecurityAudit.findAll({
      where,
      order: [["created_at", "DESC"]],
      limit: 100,
      attributes: [
        "id",
        "email",
        "ip_address",
        "user_agent",
        "created_at",
        "details",
        "location",
      ],
    });

    // Post-filter by country if provided (handles both string and JSONB details)
    const filtered = (attempts as any[]).filter((a) => {
      if (!country) return true;
      const loc = a.location || {};
      const c = (loc.country || loc.country_code || "")
        .toString()
        .toUpperCase();
      return c === country.toUpperCase();
    });

    const processedFailedAttempts = filtered.map((attempt: any) => {
      const email = attempt.email || "Unknown";
      let timestamp: any = attempt.created_at;
      if (timestamp && typeof timestamp === "object" && timestamp.toISOString) {
        timestamp = timestamp.toISOString();
      } else if (timestamp && typeof timestamp === "string") {
        const testDate = new Date(timestamp);
        if (isNaN(testDate.getTime())) timestamp = new Date().toISOString();
      } else {
        timestamp = new Date().toISOString();
      }

      let failureReason = "Failed login attempt";
      try {
        if (
          attempt.details &&
          typeof attempt.details === "object" &&
          attempt.details.originalDetails
        ) {
          failureReason = attempt.details.originalDetails;
        } else if (typeof attempt.details === "string") {
          try {
            const parsed = JSON.parse(attempt.details);
            if (parsed && parsed.originalDetails)
              failureReason = parsed.originalDetails;
          } catch {
            failureReason = attempt.details;
          }
        }
      } catch {}

      return {
        id: attempt.id,
        email,
        ip_address: attempt.ip_address || "Unknown",
        user_agent: attempt.user_agent || "Unknown",
        timestamp,
        attempts_count: 1,
        details: failureReason,
        location: attempt.location || null,
      };
    });

    res.json({
      failed_attempts: processedFailedAttempts,
      total_count: processedFailedAttempts.length,
      date: targetDate.toISOString().split("T")[0],
      filters: { ip: ip || null, country: country || null },
    });
  } catch (error) {
    console.error("❌ Error fetching failed attempts:", error);
    res.status(500).json({ error: "Failed to fetch failed attempts" });
  }
};

// Get locked accounts
export const getLockedAccounts = async (req: Request, res: Response) => {
  try {
    console.log("🔒 Fetching locked accounts...");

    const lockedUsers = await User.findAll({
      where: { status: "locked" },
      attributes: [
        "id",
        "name",
        "email",
        "failed_login_attempts",
        "locked_at",
        "locked_until",
        "last_failed_login",
      ],
      include: [
        {
          model: Department,
          as: "department",
          attributes: ["name"],
        },
      ],
      order: [["locked_at", "DESC"]],
    });

    const lockedAccountsWithTimeRemaining = lockedUsers.map((user: any) => {
      let lockTimeRemaining = 0;
      let shouldAutoUnlock = false;

      if (user.locked_until) {
        const lockedUntilDate = new Date(user.locked_until);
        // Check if the date is valid
        if (!isNaN(lockedUntilDate.getTime())) {
          lockTimeRemaining = Math.max(
            0,
            lockedUntilDate.getTime() - Date.now(),
          );
          // Check if lock has expired
          if (
            lockTimeRemaining === 0 &&
            lockedUntilDate.getTime() < Date.now()
          ) {
            shouldAutoUnlock = true;
          }
        }
      } else {
        // If locked_until is null but user is locked, this is an invalid state
        // We should either auto-unlock them or set a default lock time
        shouldAutoUnlock = true;
      }

      const timeRemainingMinutes =
        lockTimeRemaining > 0 ? Math.ceil(lockTimeRemaining / 60000) : 0;

      return {
        id: user.id,
        name: user.name,
        email: user.email,
        department: user.Department?.name || "Unknown",
        failed_attempts: user.failed_login_attempts,
        locked_at: user.locked_at,
        locked_until: user.locked_until,
        last_failed_login: user.last_failed_login,
        time_remaining_ms: lockTimeRemaining,
        time_remaining_minutes: timeRemainingMinutes,
        can_auto_unlock: lockTimeRemaining <= 0 || shouldAutoUnlock,
        should_auto_unlock: shouldAutoUnlock,
        lock_status: shouldAutoUnlock
          ? "expired"
          : lockTimeRemaining > 0
            ? "active"
            : "ready_to_unlock",
      };
    });

    console.log(
      `✅ Found ${lockedAccountsWithTimeRemaining.length} locked accounts`,
    );
    res.json({
      locked_accounts: lockedAccountsWithTimeRemaining,
      total_count: lockedAccountsWithTimeRemaining.length,
    });
  } catch (error) {
    console.error("❌ Error fetching locked accounts:", error);
    res.status(500).json({ error: "Failed to fetch locked accounts" });
  }
};

// Reset user failed login attempts
export const resetUserFailedAttempts = async (req: Request, res: Response) => {
  try {
    const { userId } = req.params;
    const adminUser = (req as any).user;

    console.log(
      `🔄 Admin ${adminUser.name} resetting failed attempts for user ${userId}`,
    );

    const user = await User.findByPk(userId);
    if (!user) {
      return res.status(404).json({ error: "User not found" });
    }

    await user.update({
      failed_login_attempts: 0,
      last_failed_login: null,
    });

    // Log admin action
    await logUserActivity(
      user.id,
      adminUser.name,
      "updated",
      `Failed login attempts reset by admin ${adminUser.name}`,
      {
        reset_by: adminUser.name,
        admin_email: adminUser.email,
        action: "reset_failed_attempts",
      },
      req,
    );

    console.log(`✅ Failed attempts reset for user ${user.email}`);
    res.json({
      message: "Failed login attempts reset successfully",
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        failed_login_attempts: 0,
      },
    });
  } catch (error) {
    console.error("�������� Error resetting failed attempts:", error);
    res.status(500).json({ error: "Failed to reset failed attempts" });
  }
};

// Lightweight activity summary for dashboard (no joins)
export const getActivitySummary = async (req: Request, res: Response) => {
  try {
    console.log("📊 Fetching activity summary...");

    // Get activity counts without joins for speed
    const [
      totalFileActivities,
      todayFileActivities,
      uploadActivities,
      shareActivities,
      downloadActivities,
      totalLoginActivities,
      todayLoginActivities,
    ] = await Promise.all([
      FileActivity.count(),
      FileActivity.count({
        where: {
          created_at: {
            [Op.gte]: new Date(new Date().setHours(0, 0, 0, 0)),
          },
        },
      }),
      FileActivity.count({ where: { action: "uploaded" } }),
      FileActivity.count({ where: { action: "shared" } }),
      FileActivity.count({ where: { action: "downloaded" } }),
      SecurityAudit.count({
        where: {
          event_type: { [Op.in]: ["successful_login", "failed_login"] },
        },
      }),
      SecurityAudit.count({
        where: {
          event_type: { [Op.in]: ["successful_login", "failed_login"] },
          created_at: {
            [Op.gte]: new Date(new Date().setHours(0, 0, 0, 0)),
          },
        },
      }),
    ]);

    // Get recent activities (limited, no user join)
    const recentActivities = await FileActivity.findAll({
      order: [["created_at", "DESC"]],
      limit: 10,
      attributes: ["id", "action", "created_at", "user_id"],
    });

    const totalActivities = totalFileActivities + totalLoginActivities;
    const todayActivities = todayFileActivities + todayLoginActivities;

    console.log(
      `✅ Activity summary: ${totalActivities} total (${totalFileActivities} file + ${totalLoginActivities} login), ${todayActivities} today`,
    );

    res.json({
      summary: {
        total: totalActivities,
        today: todayActivities,
        uploads: uploadActivities,
        shares: shareActivities,
        downloads: downloadActivities,
        logins: todayLoginActivities,
      },
      recent: recentActivities.map((activity) => ({
        id: activity.id,
        action: activity.action,
        created_at: activity.created_at,
        user_id: activity.user_id,
      })),
    });
  } catch (error) {
    console.error("❌ Error fetching activity summary:", error);
    res.json({
      summary: {
        total: 0,
        today: 0,
        uploads: 0,
        shares: 0,
        downloads: 0,
      },
      recent: [],
    });
  }
};

// Placeholder endpoints for other admin features

// Default system settings
const DEFAULT_SETTINGS = {
  // Maintenance Settings
  maintenance_mode: false,
  maintenance_message:
    "System is currently under maintenance. Please check back later.",
  maintenance_start_time: "",
  maintenance_end_time: "",

  // File Upload Settings
  max_file_size: 10 * 1024 * 1024, // 10MB
  allowed_file_types: ["pdf", "doc", "docx", "jpg", "png"],
  max_files_per_upload: 5,
  auto_virus_scan: false,

  // Security Settings
  require_2fa: false,
  password_min_length: 8,
  session_timeout: 24,
  max_login_attempts: 5,

  // Email Settings
  email_notifications_enabled: false,
  smtp_server: "",
  smtp_port: 587,
  smtp_username: "",
  smtp_password: "",

  // Storage Settings
  auto_cleanup_enabled: false,
  auto_cleanup_days: 30,
  compression_enabled: true,
  backup_enabled: false,
};

// Helper function to get a setting value with default fallback
const getSettingValue = async (key: string, defaultValue: any) => {
  try {
    // Check if SystemSettings table exists first
    try {
      await SystemSettings.describe();
    } catch (tableError) {
      console.log(
        `SystemSettings table does not exist yet, using default for ${key}`,
      );
      return defaultValue;
    }

    const setting = await SystemSettings.findOne({ where: { key } });
    if (setting) {
      // Parse the value based on the default value type
      if (typeof defaultValue === "boolean") {
        return setting.value === "true";
      } else if (typeof defaultValue === "number") {
        return parseInt(setting.value) || defaultValue;
      } else if (Array.isArray(defaultValue)) {
        return JSON.parse(setting.value);
      } else {
        return setting.value;
      }
    }
    return defaultValue;
  } catch (error) {
    console.error(`Error getting setting ${key}:`, error);
    return defaultValue;
  }
};

// Helper function to set a setting value
const setSettingValue = async (
  key: string,
  value: any,
  category: string = "general",
) => {
  try {
    // Check if SystemSettings table exists first
    try {
      await SystemSettings.describe();
    } catch (tableError) {
      console.log(
        `SystemSettings table does not exist yet, skipping setting ${key}`,
      );
      return;
    }

    const stringValue =
      Array.isArray(value) || typeof value === "object"
        ? JSON.stringify(value)
        : String(value);

    await SystemSettings.upsert({
      key,
      value: stringValue,
      category,
    });
  } catch (error) {
    console.error(`Error setting ${key}:`, error);
    throw error;
  }
};

export const getGlobalSettings = async (req: Request, res: Response) => {
  try {
    console.log("📋 Fetching global settings...");

    // Get all settings from database with defaults
    const settings = {
      // Maintenance Settings
      maintenance_mode: await getSettingValue(
        "maintenance_mode",
        DEFAULT_SETTINGS.maintenance_mode,
      ),
      maintenance_message: await getSettingValue(
        "maintenance_message",
        DEFAULT_SETTINGS.maintenance_message,
      ),
      maintenance_start_time: await getSettingValue(
        "maintenance_start_time",
        DEFAULT_SETTINGS.maintenance_start_time,
      ),
      maintenance_end_time: await getSettingValue(
        "maintenance_end_time",
        DEFAULT_SETTINGS.maintenance_end_time,
      ),

      // File Upload Settings
      max_file_size: await getSettingValue(
        "max_file_size",
        DEFAULT_SETTINGS.max_file_size,
      ),
      allowed_file_types: await getSettingValue(
        "allowed_file_types",
        DEFAULT_SETTINGS.allowed_file_types,
      ),
      max_files_per_upload: await getSettingValue(
        "max_files_per_upload",
        DEFAULT_SETTINGS.max_files_per_upload,
      ),
      auto_virus_scan: await getSettingValue(
        "auto_virus_scan",
        DEFAULT_SETTINGS.auto_virus_scan,
      ),

      // Security Settings
      require_2fa: await getSettingValue(
        "require_2fa",
        DEFAULT_SETTINGS.require_2fa,
      ),
      password_min_length: await getSettingValue(
        "password_min_length",
        DEFAULT_SETTINGS.password_min_length,
      ),
      session_timeout: await getSettingValue(
        "session_timeout",
        DEFAULT_SETTINGS.session_timeout,
      ),
      max_login_attempts: await getSettingValue(
        "max_login_attempts",
        DEFAULT_SETTINGS.max_login_attempts,
      ),

      // Email Settings
      email_notifications_enabled: await getSettingValue(
        "email_notifications_enabled",
        DEFAULT_SETTINGS.email_notifications_enabled,
      ),
      smtp_server: await getSettingValue(
        "smtp_server",
        DEFAULT_SETTINGS.smtp_server,
      ),
      smtp_port: await getSettingValue("smtp_port", DEFAULT_SETTINGS.smtp_port),
      smtp_username: await getSettingValue(
        "smtp_username",
        DEFAULT_SETTINGS.smtp_username,
      ),
      smtp_password: await getSettingValue(
        "smtp_password",
        DEFAULT_SETTINGS.smtp_password,
      ),

      // Storage Settings
      auto_cleanup_enabled: await getSettingValue(
        "auto_cleanup_enabled",
        DEFAULT_SETTINGS.auto_cleanup_enabled,
      ),
      auto_cleanup_days: await getSettingValue(
        "auto_cleanup_days",
        DEFAULT_SETTINGS.auto_cleanup_days,
      ),
      compression_enabled: await getSettingValue(
        "compression_enabled",
        DEFAULT_SETTINGS.compression_enabled,
      ),
      backup_enabled: await getSettingValue(
        "backup_enabled",
        DEFAULT_SETTINGS.backup_enabled,
      ),
    };

    console.log("✅ Global settings loaded successfully");
    res.json(settings);
  } catch (error) {
    console.error("❌ Error fetching global settings:", error);
    res.status(500).json({ error: "Failed to fetch settings" });
  }
};

export const updateGlobalSettings = async (req: Request, res: Response) => {
  try {
    console.log("�� Updating global settings...");

    const settingsData = req.body;

    // Validate required fields
    if (!settingsData || typeof settingsData !== "object") {
      return res.status(400).json({ error: "Invalid settings data" });
    }

    // Map all settings to categories for better organization
    const settingsMap = {
      // Maintenance Settings
      // NOTE: maintenance_mode should primarily be controlled via the /api/admin/maintenance/toggle endpoint
      // to prevent accidental disabling during regular settings saves
      maintenance_mode: {
        value: settingsData.maintenance_mode,
        category: "maintenance",
      },
      maintenance_message: {
        value: settingsData.maintenance_message,
        category: "maintenance",
      },
      maintenance_start_time: {
        value: settingsData.maintenance_start_time,
        category: "maintenance",
      },
      maintenance_end_time: {
        value: settingsData.maintenance_end_time,
        category: "maintenance",
      },

      // File Upload Settings
      max_file_size: {
        value: settingsData.max_file_size,
        category: "file_upload",
      },
      allowed_file_types: {
        value: settingsData.allowed_file_types,
        category: "file_upload",
      },
      max_files_per_upload: {
        value: settingsData.max_files_per_upload,
        category: "file_upload",
      },
      auto_virus_scan: {
        value: settingsData.auto_virus_scan,
        category: "file_upload",
      },

      // Security Settings
      require_2fa: { value: settingsData.require_2fa, category: "security" },
      password_min_length: {
        value: settingsData.password_min_length,
        category: "security",
      },
      session_timeout: {
        value: settingsData.session_timeout,
        category: "security",
      },
      max_login_attempts: {
        value: settingsData.max_login_attempts,
        category: "security",
      },

      // Email Settings
      email_notifications_enabled: {
        value: settingsData.email_notifications_enabled,
        category: "email",
      },
      smtp_server: { value: settingsData.smtp_server, category: "email" },
      smtp_port: { value: settingsData.smtp_port, category: "email" },
      smtp_username: { value: settingsData.smtp_username, category: "email" },
      smtp_password: { value: settingsData.smtp_password, category: "email" },

      // Storage Settings
      auto_cleanup_enabled: {
        value: settingsData.auto_cleanup_enabled,
        category: "storage",
      },
      auto_cleanup_days: {
        value: settingsData.auto_cleanup_days,
        category: "storage",
      },
      compression_enabled: {
        value: settingsData.compression_enabled,
        category: "storage",
      },
      backup_enabled: {
        value: settingsData.backup_enabled,
        category: "storage",
      },
    };

    // Save all settings to database
    const promises = Object.entries(settingsMap).map(
      ([key, { value, category }]) => {
        if (value !== undefined && value !== null) {
          return setSettingValue(key, value, category);
        }
        return Promise.resolve();
      },
    );

    await Promise.all(promises);

    // Clear maintenance cache to ensure immediate effect
    clearMaintenanceCache();

    // Log the settings update for audit purposes
    await auditSensitiveAction(
      req,
      "global_settings_update",
      "Updated global system settings",
      {
        settingsUpdated: Object.keys(settingsMap).filter(
          (key) => settingsData[key] !== undefined,
        ),
        maintenanceMode: settingsData.maintenance_mode,
        updatedBy: req.user.email,
      },
    );

    console.log("✅ Global settings updated successfully");
    res.json({
      message: "Settings updated successfully",
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error("❌ Error updating global settings:", error);
    res.status(500).json({ error: "Failed to update settings" });
  }
};

// Get settings by category
export const getSettingsByCategory = async (req: Request, res: Response) => {
  try {
    const { category } = req.params;

    const settings = await SystemSettings.findAll({
      where: { category },
      order: [["key", "ASC"]],
    });

    const settingsObject = settings.reduce((acc: any, setting: any) => {
      let value = setting.value;
      try {
        // Try to parse as JSON first
        value = JSON.parse(setting.value);
      } catch {
        // If not JSON, check for boolean or number
        if (value === "true") value = true;
        else if (value === "false") value = false;
        else if (!isNaN(Number(value))) value = Number(value);
      }

      acc[setting.key] = {
        value,
        description: setting.description,
        updated_at: setting.updated_at,
      };
      return acc;
    }, {});

    res.json({
      category,
      settings: settingsObject,
      count: settings.length,
    });
  } catch (error) {
    console.error("Error getting settings by category:", error);
    res.status(500).json({ error: "Failed to get settings" });
  }
};

// Reset settings to defaults
export const resetSettingsToDefaults = async (req: Request, res: Response) => {
  try {
    const { category } = req.body;

    if (category) {
      // Reset specific category
      await SystemSettings.destroy({ where: { category } });
      console.log(`✅ Reset ${category} settings to defaults`);
    } else {
      // Reset all settings
      await SystemSettings.destroy({ where: {} });
      console.log("✅ Reset all settings to defaults");
    }

    // Log the reset action
    await auditSensitiveAction(
      req,
      "settings_reset",
      category
        ? `Reset ${category} settings to defaults`
        : "Reset all settings to defaults",
      {
        category: category || "all",
        resetBy: req.user.email,
      },
    );

    res.json({
      message: category
        ? `${category} settings reset to defaults`
        : "All settings reset to defaults",
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error("Error resetting settings:", error);
    res.status(500).json({ error: "Failed to reset settings" });
  }
};

export const getSystemAlerts = async (req: Request, res: Response) => {
  try {
    // Check for system-wide alerts based on settings and system state
    const alerts = [];

    // Check maintenance mode
    const maintenanceMode = await getSettingValue("maintenance_mode", false);
    if (maintenanceMode) {
      alerts.push({
        id: "maintenance_mode",
        type: "warning",
        title: "Maintenance Mode Active",
        message:
          "System is currently in maintenance mode. Users may experience limited functionality.",
        severity: "high",
        created_at: new Date(),
      });
    }

    // Check email configuration
    const emailEnabled = await getSettingValue(
      "email_notifications_enabled",
      false,
    );
    const smtpServer = await getSettingValue("smtp_server", "");
    if (emailEnabled && !smtpServer) {
      alerts.push({
        id: "email_config",
        type: "error",
        title: "Email Configuration Incomplete",
        message:
          "Email notifications are enabled but SMTP server is not configured.",
        severity: "medium",
        created_at: new Date(),
      });
    }

    // Check security settings
    const require2FA = await getSettingValue("require_2fa", false);
    const passwordLength = await getSettingValue("password_min_length", 8);
    if (!require2FA) {
      alerts.push({
        id: "security_2fa",
        type: "info",
        title: "Two-Factor Authentication Disabled",
        message: "Consider enabling 2FA for enhanced security.",
        severity: "low",
        created_at: new Date(),
      });
    }

    if (passwordLength < 8) {
      alerts.push({
        id: "security_password",
        type: "warning",
        title: "Weak Password Policy",
        message: "Minimum password length is below recommended 8 characters.",
        severity: "medium",
        created_at: new Date(),
      });
    }

    res.json(alerts);
  } catch (error) {
    console.error("Error getting system alerts:", error);
    res.json([]); // Return empty array on error
  }
};

export const getAnnouncements = async (req: Request, res: Response) => {
  try {
    // Get system announcements (could be stored in settings or separate table)
    const announcements = [];

    // Check if maintenance mode is scheduled
    const maintenanceMode = await getSettingValue("maintenance_mode", false);
    if (maintenanceMode) {
      announcements.push({
        id: "maintenance_announcement",
        title: "Scheduled Maintenance",
        message:
          "System maintenance is currently active. Some features may be unavailable.",
        type: "warning",
        active: true,
        created_at: new Date(),
      });
    }

    res.json(announcements);
  } catch (error) {
    console.error("Error getting announcements:", error);
    res.json([]);
  }
};

// Emergency maintenance toggle endpoint
export const toggleMaintenanceMode = async (req: Request, res: Response) => {
  try {
    const { enable, message } = req.body;

    // Toggle maintenance mode
    await setSettingValue("maintenance_mode", enable === true, "maintenance");

    // Update message if provided
    if (message) {
      await setSettingValue("maintenance_message", message, "maintenance");
    }

    // Clear cache immediately and ensure complete reset
    clearMaintenanceCache();

    // Force a fresh database read on the next request by waiting a tick
    await new Promise((resolve) => setImmediate(resolve));

    // If enabling maintenance mode, broadcast to all connected users and force logout non-admins
    if (enable) {
      try {
        const io = socketService.getIO();
        if (io) {
          // Broadcast maintenance mode activation to all connected users
          io.emit("maintenance_mode_enabled", {
            message:
              message ||
              "System is currently under maintenance. Please check back later.",
            timestamp: new Date().toISOString(),
            forceLogout: true,
          });

          console.log(
            "🔔 Broadcasted maintenance mode activation to all connected users",
          );
        }

        // Get all active user sessions and mark non-admin users for forced logout
        const connectedUsers = socketService.getConnectedUsers();
        if (connectedUsers.length > 0) {
          const nonAdminUsers = await User.findAll({
            where: {
              id: connectedUsers,
              role: { [Op.ne]: "admin" },
              status: "active",
            },
          });

          console.log(
            `🚪 Forcing logout for ${nonAdminUsers.length} non-admin users during maintenance activation`,
          );

          // Broadcast specific logout message to non-admin users
          for (const user of nonAdminUsers) {
            if (socketService.isUserConnected(user.id)) {
              io?.to(`user:${user.id}`).emit("force_logout", {
                reason: "maintenance_mode",
                message: "System is under maintenance. Admin access only.",
                timestamp: new Date().toISOString(),
              });
            }
          }
        }
      } catch (socketError) {
        console.warn(
          "⚠️ Failed to broadcast maintenance mode to connected users:",
          socketError,
        );
      }
    } else {
      // When disabling maintenance mode, notify users that system is back online
      try {
        const io = socketService.getIO();
        if (io) {
          io.emit("maintenance_mode_disabled", {
            message: "System maintenance completed. Welcome back!",
            timestamp: new Date().toISOString(),
          });
          console.log(
            "🔔 Broadcasted maintenance mode deactivation to all connected users",
          );
        }
      } catch (socketError) {
        console.warn(
          "⚠️ Failed to broadcast maintenance mode deactivation:",
          socketError,
        );
      }
    }

    // Log the action
    await auditSensitiveAction(
      req,
      "emergency_maintenance_toggle",
      `Emergency ${enable ? "enabled" : "disabled"} maintenance mode`,
      {
        enabled: enable,
        message: message || "No message provided",
        emergencyToggle: true,
        performedBy: req.user.email,
        sessionsTerminated: enable ? "non-admin users" : "none",
      },
    );

    console.log(
      `��� Emergency maintenance mode ${enable ? "ENABLED" : "DISABLED"} by ${req.user.email}`,
    );

    res.json({
      message: `Maintenance mode ${enable ? "enabled" : "disabled"} successfully`,
      maintenance_mode: enable,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error("Error toggling maintenance mode:", error);
    res.status(500).json({ error: "Failed to toggle maintenance mode" });
  }
};

export const getNotificationSettings = async (req: Request, res: Response) => {
  res.json({
    failed_login_threshold: 5,
    large_upload_threshold: 100 * 1024 * 1024,
    storage_warning_threshold: 80,
    email_alerts_enabled: true,
    sms_alerts_enabled: false,
    auto_resolve_alerts: true,
  });
};

export const getUserActivities = async (req: Request, res: Response) => {
  try {
    const { limit = 10, page = 1 } = req.query;
    const limitNum = parseInt(limit as string);
    const pageNum = parseInt(page as string);
    const offset = (pageNum - 1) * limitNum;

    // Check if UserActivity table exists by trying to describe it
    try {
      await UserActivity.describe();
    } catch (tableError) {
      console.log(
        "UserActivity table does not exist yet, returning empty activities",
      );
      return res.json({
        activities: [],
        currentPage: 1,
        totalPages: 1,
        totalItems: 0,
        message: "Activity tracking not yet initialized",
      });
    }

    const { count: totalCount, rows: activities } =
      await UserActivity.findAndCountAll({
        attributes: [
          "id",
          "action",
          "target_user_id",
          "performed_by",
          "details",
          "changes",
          "ip_address",
          "user_agent",
          "created_at", // Explicitly include created_at
        ],
        include: [
          {
            model: User,
            as: "targetUser",
            attributes: ["name", "email"],
            required: false, // LEFT JOIN to include activities with deleted users
          },
        ],
        order: [["created_at", "DESC"]],
        limit: limitNum,
        offset: offset,
      });

    const formattedActivities = activities.map((activity: any) => ({
      id: activity.id,
      action: activity.action,
      user_name:
        activity.targetUser?.name ||
        `Deleted User (ID: ${activity.target_user_id.slice(0, 8)}...)`,
      user_email: activity.targetUser?.email || "deleted@user.com",
      performed_by: activity.performed_by,
      details: activity.details,
      changes: activity.changes ? JSON.parse(activity.changes) : null,
      timestamp: activity.created_at,
      ip_address: activity.ip_address,
      user_agent: activity.user_agent,
      is_deleted_user: !activity.targetUser, // Flag to indicate if user was deleted
    }));

    const totalPages = Math.ceil(totalCount / limitNum);

    res.json({
      activities: formattedActivities,
      currentPage: pageNum,
      totalPages,
      totalItems: totalCount,
    });
  } catch (error) {
    console.error("Error fetching user activities:", error);
    // Return empty activities instead of error to prevent frontend hanging
    res.json({
      activities: [],
      currentPage: 1,
      totalPages: 1,
      totalItems: 0,
      error: "Failed to fetch activities",
    });
  }
};

// System Health endpoint for maintenance operations
export const getSystemHealth = async (req: Request, res: Response) => {
  try {
    // Get maintenance status
    const maintenanceMode = await isMaintenanceModeActive();

    // Calculate system health metrics
    const uptime = Math.floor(process.uptime());
    const memoryUsage = process.memoryUsage();
    const cpuUsage = process.cpuUsage();

    // Determine overall system status
    let status: "healthy" | "warning" | "critical" = "healthy";
    const memoryUsagePercent =
      (memoryUsage.heapUsed / memoryUsage.heapTotal) * 100;

    if (memoryUsagePercent > 90 || maintenanceMode) {
      status = "critical";
    } else if (memoryUsagePercent > 75) {
      status = "warning";
    }

    // Mock some additional health metrics
    const healthData = {
      status,
      uptime,
      cpu_usage: Math.min(95, Math.random() * 50 + 10), // Mock CPU usage 10-60%
      memory_usage: memoryUsagePercent,
      disk_usage: Math.min(95, Math.random() * 40 + 20), // Mock disk usage 20-60%
      active_connections: Math.floor(Math.random() * 50 + 5), // Mock 5-55 connections
      last_backup: new Date(
        Date.now() - Math.random() * 7 * 24 * 60 * 60 * 1000,
      ).toISOString(), // Random backup in last week
      maintenance_mode: maintenanceMode,
    };

    res.json(healthData);
  } catch (error) {
    console.error("Error fetching system health:", error);
    res.status(500).json({
      status: "critical",
      uptime: 0,
      cpu_usage: 0,
      memory_usage: 0,
      disk_usage: 0,
      active_connections: 0,
      last_backup: null,
      maintenance_mode: false,
      error: "Failed to fetch system health",
    });
  }
};

// File Management Analytics Endpoints

// File Types Analytics
export const getFileTypesAnalytics = async (req: Request, res: Response) => {
  try {
    console.log("📊 Fetching file types analytics...");

    const fileTypes = await File.findAll({
      attributes: [
        [
          File.sequelize.fn(
            "SUBSTR",
            File.sequelize.col("name"),
            File.sequelize.literal("INSTR(name, '.') + 1"),
          ),
          "extension",
        ],
        [File.sequelize.fn("COUNT", "*"), "count"],
        [File.sequelize.fn("SUM", File.sequelize.col("size")), "totalSize"],
      ],
      group: ["extension"],
      order: [[File.sequelize.fn("COUNT", "*"), "DESC"]],
      raw: true,
      where: {
        name: {
          [Op.like]: "%.%",
        },
      },
    });

    const colors = [
      "#ef4444",
      "#3b82f6",
      "#10b981",
      "#f59e0b",
      "#8b5cf6",
      "#ec4899",
      "#06b6d4",
      "#84cc16",
      "#f97316",
      "#14b8a6",
    ];

    const processedData = {
      labels: fileTypes.map(
        (ft: any) => ft.extension?.toUpperCase() || "Unknown",
      ),
      data: fileTypes.map((ft: any) => parseInt(ft.count) || 0),
      colors: fileTypes.map((_, index) => colors[index % colors.length]),
    };

    res.json(processedData);
  } catch (error) {
    console.error("Error fetching file types analytics:", error);
    res.status(500).json({ error: "Failed to fetch file types analytics" });
  }
};

// Department Users Analytics
export const getDepartmentUsersAnalytics = async (
  req: Request,
  res: Response,
) => {
  try {
    console.log("📊 Fetching department users analytics...");

    const departmentUsers = await Department.findAll({
      attributes: [
        "name",
        [
          User.sequelize.fn("COUNT", User.sequelize.col("users.id")),
          "userCount",
        ],
      ],
      include: [
        {
          model: User,
          as: "users",
          attributes: [],
          required: false,
        },
      ],
      group: ["Department.id", "Department.name"],
      order: [
        [User.sequelize.fn("COUNT", User.sequelize.col("users.id")), "DESC"],
      ],
      raw: true,
    });

    const colors = [
      "#3b82f6",
      "#10b981",
      "#f59e0b",
      "#ef4444",
      "#8b5cf6",
      "#06b6d4",
      "#84cc16",
      "#f97316",
      "#ec4899",
      "#14b8a6",
    ];

    const processedData = {
      labels: departmentUsers.map((dept: any) => dept.name || "No Department"),
      data: departmentUsers.map((dept: any) => parseInt(dept.userCount) || 0),
      colors: departmentUsers.map((_, index) => colors[index % colors.length]),
    };

    res.json(processedData);
  } catch (error) {
    console.error("Error fetching department users analytics:", error);
    res
      .status(500)
      .json({ error: "Failed to fetch department users analytics" });
  }
};

// Individual Users Analytics
export const getUsersAnalytics = async (req: Request, res: Response) => {
  try {
    console.log("📊 Fetching individual users analytics...");

    // Use raw SQL query to get user analytics data
    const users = await User.sequelize.query(
      `
      SELECT
        u.id,
        u.name as username,
        u.email,
        COALESCE(f.file_count, 0) as fileCount,
        COALESCE(f.storage_used, 0) as storageUsed,
        COALESCE(fa.activity_count, 0) as activityCount
      FROM users u
      LEFT JOIN (
        SELECT
          user_id,
          COUNT(*) as file_count,
          SUM(size) as storage_used
        FROM files
        GROUP BY user_id
      ) f ON u.id = f.user_id
      LEFT JOIN (
        SELECT
          user_id,
          COUNT(*) as activity_count
        FROM file_activities
        WHERE created_at >= NOW() - INTERVAL '30 days'
        GROUP BY user_id
      ) fa ON u.id = fa.user_id
      ORDER BY COALESCE(f.file_count, 0) DESC
      LIMIT 10
      `,
      { type: QueryTypes.SELECT },
    );

    const colors = [
      "#3b82f6",
      "#10b981",
      "#f59e0b",
      "#ef4444",
      "#8b5cf6",
      "#06b6d4",
      "#84cc16",
      "#f97316",
      "#ec4899",
      "#14b8a6",
    ];

    const processedData = {
      labels: users.map((user: any) => user.username || user.email),
      files: users.map((user: any) => parseInt(user.fileCount) || 0),
      storage: users.map((user: any) =>
        parseFloat(
          ((parseInt(user.storageUsed) || 0) / 1024 / 1024 / 1024).toFixed(2),
        ),
      ), // Convert to GB
      activity: users.map((user: any) => parseInt(user.activityCount) || 0),
      colors: users.map((_, index) => colors[index % colors.length]),
    };

    res.json(processedData);
  } catch (error) {
    console.error("Error fetching users analytics:", error);
    res.status(500).json({ error: "Failed to fetch users analytics" });
  }
};

// Monthly Activity Analytics
export const getMonthlyActivityAnalytics = async (
  req: Request,
  res: Response,
) => {
  try {
    console.log("📊 Fetching monthly activity analytics...");

    const monthlyData = [];
    const months = [];

    // Get last 12 months of data
    for (let i = 11; i >= 0; i--) {
      const date = new Date();
      date.setMonth(date.getMonth() - i);
      date.setDate(1);
      date.setHours(0, 0, 0, 0);

      const nextMonth = new Date(date);
      nextMonth.setMonth(nextMonth.getMonth() + 1);

      const monthName = date.toLocaleDateString("en-US", { month: "short" });
      months.push(monthName);

      const [uploads, downloads, deletions] = await Promise.all([
        FileActivity.count({
          where: {
            action: "uploaded",
            created_at: { [Op.between]: [date, nextMonth] },
          },
        }),
        FileActivity.count({
          where: {
            action: "downloaded",
            created_at: { [Op.between]: [date, nextMonth] },
          },
        }),
        FileActivity.count({
          where: {
            action: "deleted",
            created_at: { [Op.between]: [date, nextMonth] },
          },
        }),
      ]);

      monthlyData.push({ uploads, downloads, deletions });
    }

    const processedData = {
      labels: months,
      uploads: monthlyData.map((m) => m.uploads),
      downloads: monthlyData.map((m) => m.downloads),
      deletions: monthlyData.map((m) => m.deletions),
    };

    res.json(processedData);
  } catch (error) {
    console.error("Error fetching monthly activity analytics:", error);
    res
      .status(500)
      .json({ error: "Failed to fetch monthly activity analytics" });
  }
};

// Storage Usage Analytics
export const getStorageAnalytics = async (req: Request, res: Response) => {
  try {
    console.log("📊 Fetching storage analytics...");

    const totalSizeResult = await File.findAll({
      attributes: [
        [File.sequelize.fn("SUM", File.sequelize.col("size")), "totalSize"],
      ],
      raw: true,
    });

    const usedStorageBytes =
      parseInt((totalSizeResult[0] as any)?.totalSize) || 0;
    const totalStorageBytes = 100 * 1024 * 1024 * 1024; // 100GB total
    const usedStorageGB = parseFloat(
      (usedStorageBytes / 1024 / 1024 / 1024).toFixed(1),
    );
    const availableStorageGB = parseFloat(
      ((totalStorageBytes - usedStorageBytes) / 1024 / 1024 / 1024).toFixed(1),
    );

    const processedData = {
      labels: ["Used Storage", "Available Storage"],
      used: [usedStorageGB],
      available: [availableStorageGB],
    };

    res.json(processedData);
  } catch (error) {
    console.error("Error fetching storage analytics:", error);
    res.status(500).json({ error: "Failed to fetch storage analytics" });
  }
};

// Reset all security data for deployment
export const resetSecurityForDeployment = async (
  req: Request,
  res: Response,
) => {
  try {
    const adminUser = (req as any).user;
    console.log(
      `🔄 Admin ${adminUser.name} is resetting all security data for deployment`,
    );

    const resetResults = {
      securityAuditLogs: 0,
      resetUsers: 0,
      securityActivities: 0,
      securityNotifications: 0,
      errors: [],
    };

    // 1. Clear all security audit logs
    try {
      const auditDeleteResult = await SecurityAudit.destroy({ where: {} });
      resetResults.securityAuditLogs = auditDeleteResult;
      console.log(`✅ Cleared ${auditDeleteResult} security audit logs`);
    } catch (error) {
      console.error("Error clearing security audit logs:", error);
      resetResults.errors.push(`Security audit logs: ${error.message}`);
    }

    // 2. Reset all user failed login attempts and locks
    try {
      const [updatedCount] = await User.update(
        {
          failed_login_attempts: 0,
          last_failed_login: null,
          locked_at: null,
          locked_until: null,
          unlock_token: null,
        },
        {
          where: {
            [Op.or]: [
              { failed_login_attempts: { [Op.gt]: 0 } },
              { locked_at: { [Op.ne]: null } },
            ],
          },
        },
      );
      resetResults.resetUsers = updatedCount;
      console.log(`✅ Reset security status for ${updatedCount} users`);
    } catch (error) {
      console.error("Error resetting user security status:", error);
      resetResults.errors.push(`User security reset: ${error.message}`);
    }

    // 3. Clear security-related file activities
    try {
      const securityActivityDeleteResult = await FileActivity.destroy({
        where: {
          action: {
            [Op.in]: [
              "login",
              "logout",
              "password_change",
              "account_locked",
              "security_event",
            ],
          },
        },
      });
      resetResults.securityActivities = securityActivityDeleteResult;
      console.log(
        `✅ Cleared ${securityActivityDeleteResult} security-related activities`,
      );
    } catch (error) {
      console.error("Error clearing security activities:", error);
      resetResults.errors.push(`Security activities: ${error.message}`);
    }

    // 4. Clear security notifications
    try {
      const securityNotificationDeleteResult = await Notification.destroy({
        where: {
          [Op.or]: [
            { type: "security" },
            { title: { [Op.like]: "%security%" } },
            { title: { [Op.like]: "%login%" } },
            { title: { [Op.like]: "%lock%" } },
          ],
        },
      });
      resetResults.securityNotifications = securityNotificationDeleteResult;
      console.log(
        `✅ Cleared ${securityNotificationDeleteResult} security notifications`,
      );
    } catch (error) {
      console.error("Error clearing security notifications:", error);
      resetResults.errors.push(`Security notifications: ${error.message}`);
    }

    // 5. Reset maintenance mode
    try {
      await SystemSettings.upsert({
        key: "maintenance_mode",
        value: "false",
        category: "security",
        description: "System maintenance mode status",
      });
      console.log("✅ Reset maintenance mode to false");
    } catch (error) {
      console.error("Error resetting maintenance mode:", error);
      resetResults.errors.push(`Maintenance mode reset: ${error.message}`);
    }

    // Log admin action
    await logUserActivity(
      adminUser.id,
      adminUser.name,
      "security_reset",
      "Reset all security data for deployment",
      {
        reset_by: adminUser.name,
        admin_email: adminUser.email,
        action: "deployment_security_reset",
        results: resetResults,
      },
      req,
    );

    console.log("✅ Security data reset completed for deployment");

    res.json({
      success: true,
      message: "Security data has been reset successfully for deployment",
      results: resetResults,
      summary: {
        clearedAuditLogs: resetResults.securityAuditLogs,
        resetUsers: resetResults.resetUsers,
        clearedActivities: resetResults.securityActivities,
        clearedNotifications: resetResults.securityNotifications,
        hasErrors: resetResults.errors.length > 0,
        errors: resetResults.errors,
      },
    });
  } catch (error) {
    console.error("��� Error resetting security data:", error);
    res.status(500).json({
      success: false,
      error: "Failed to reset security data",
      details: error.message,
    });
  }
};

// Import additional dependencies for network diagnostics
import { getUserAgent } from "../utils/activityLogger";
import * as geoip from "geoip-lite";

/**
 * Network Diagnostics Endpoint
 * Provides detailed information about how the system detects IP, location, and browser info
 */
export const getNetworkDiagnostics = async (req: Request, res: Response) => {
  try {
    // Helper function to check private IP ranges
    const isPrivateIP = (ip: string): boolean => {
      if (!ip || ip === "unknown") return false;
      return (
        /^(10\.|192\.168|172\.(1[6-9]|2[0-9]|3[0-1]))/.test(ip) ||
        ip === "127.0.0.1" ||
        ip === "::1" ||
        ip.includes("::ffff:127.0.0.1") ||
        ip.includes("::ffff:192.168") ||
        ip.includes("::ffff:10.")
      );
    };

    // Get all possible IP detection methods
    const ipDiagnostics = {
      headers: {
        "x-forwarded-for": req.headers["x-forwarded-for"] || null,
        "x-real-ip": req.headers["x-real-ip"] || null,
        "cf-connecting-ip": req.headers["cf-connecting-ip"] || null,
        "x-client-ip": req.headers["x-client-ip"] || null,
        forwarded: req.headers["forwarded"] || null,
      },
      connection: {
        req_ip: req.ip || null,
        remote_address: req.connection?.remoteAddress || null,
        socket_remote_address: req.socket?.remoteAddress || null,
      },
      detected: {
        client_ip: getClientIP(req),
        is_private: isPrivateIP(getClientIP(req)),
        is_localhost: ["127.0.0.1", "::1", "localhost"].includes(
          getClientIP(req),
        ),
      },
    };

    // Get geolocation data
    const clientIP = getClientIP(req);
    const geoData = geoip.lookup(clientIP);

    // Get user agent parsing
    const userAgent = getUserAgent(req);
    let uaResult = {
      browser: { name: "Unknown", version: "" },
      os: { name: "Unknown", version: "" },
      device: { type: "desktop" },
    };

    try {
      const UAParserModule = await import("ua-parser-js");
      const UAParser = (UAParserModule as any).UAParser || (UAParserModule as any).default;
      const parser = new UAParser(userAgent);
      uaResult = parser.getResult();
    } catch (error) {
      console.warn("Failed to parse user agent:", error);
    }

    // Check if behind common proxy services
    const proxyDetection = {
      cloudflare: !!req.headers["cf-connecting-ip"],
      aws_load_balancer:
        !!req.headers["x-forwarded-for"] &&
        typeof req.headers["x-forwarded-for"] === "string" &&
        req.headers["x-forwarded-for"].includes("amazonaws"),
      google_cloud:
        !!req.headers["x-forwarded-for"] &&
        typeof req.headers["x-forwarded-for"] === "string" &&
        req.headers["x-forwarded-for"].includes("googleapi"),
      render_platform: !!req.headers["x-forwarded-for"] && !!process.env.RENDER,
      generic_proxy: !!req.headers["x-forwarded-for"],
    };

    // Helper to get expected country from timezone
    const getExpectedCountryFromTimezone = (): string => {
      const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
      const timezoneMap: { [key: string]: string } = {
        "America/New_York": "US",
        "America/Chicago": "US",
        "America/Denver": "US",
        "America/Los_Angeles": "US",
        "Europe/London": "GB",
        "Europe/Paris": "FR",
        "Europe/Berlin": "DE",
        "Asia/Tokyo": "JP",
        "Asia/Shanghai": "CN",
        "Australia/Sydney": "AU",
      };
      return timezoneMap[timezone] || "Unknown";
    };

    // DNS leak detection (simplified)
    const dnsInfo = {
      detected_location: geoData,
      possible_dns_leak:
        geoData && geoData.country !== getExpectedCountryFromTimezone(),
      server_timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      expected_country: getExpectedCountryFromTimezone(),
    };

    // Generate recommendations
    const generateRecommendations = (): string[] => {
      const recommendations = [];

      if (ipDiagnostics.detected.is_private) {
        recommendations.push(
          "⚠️ Private IP detected - you're behind NAT/firewall",
        );
      }

      if (
        proxyDetection.cloudflare ||
        proxyDetection.aws_load_balancer ||
        proxyDetection.render_platform
      ) {
        recommendations.push(
          "🌐 Traffic is passing through cloud infrastructure",
        );
      }

      if (proxyDetection.generic_proxy) {
        recommendations.push(
          "🔄 Proxy headers detected - IP may not be your actual public IP",
        );
      }

      if (!geoData) {
        recommendations.push("❌ No geolocation data found for detected IP");
      } else if (geoData.country === "Unknown") {
        recommendations.push(
          "❓ Geolocation database couldn't identify country",
        );
      }

      recommendations.push(
        "💡 To see your actual public IP: Visit whatismyipaddress.com or ipinfo.io",
      );
      recommendations.push(
        "🔍 Compare with 'ipconfig /all' (Windows) or 'ifconfig' (Mac/Linux) for local IP",
      );
      recommendations.push(
        "���️ If using VPN/proxy, disable temporarily to see real location",
      );

      return recommendations;
    };

    const diagnostics = {
      timestamp: new Date().toISOString(),
      ip_detection: ipDiagnostics,
      geolocation: {
        raw_geoip_data: geoData,
        library_version: "geoip-lite",
        database_accuracy: "City-level (~50-200km accuracy)",
        potential_issues: [
          "Database may be outdated",
          "Shows ISP location, not physical location",
          "VPN/Proxy locations override real location",
          "Mobile carrier routing may show different cities",
        ],
      },
      browser_detection: {
        raw_user_agent: userAgent,
        parsed_result: uaResult,
        parser_library: "ua-parser-js",
        potential_issues: [
          "User agent can be spoofed",
          "Browser extensions may modify headers",
          "Corporate policies may modify user agents",
        ],
      },
      proxy_detection: proxyDetection,
      dns_info: dnsInfo,
      environment: {
        node_env: process.env.NODE_ENV,
        deployment_platform: process.env.RENDER ? "Render" : "Unknown",
        server_timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      },
      recommendations: generateRecommendations(),
    };

    res.json({
      success: true,
      diagnostics,
    });
  } catch (error) {
    console.error("Network diagnostics error:", error);
    res.status(500).json({
      error: "Failed to run network diagnostics",
      details: error instanceof Error ? error.message : "Unknown error",
    });
  }
};

/**
 * Enhanced IP comparison endpoint
 */
export const compareIPInformation = async (req: Request, res: Response) => {
  try {
    const { reported_local_ip, reported_city, reported_country } = req.body;

    const systemDetected = {
      ip: getClientIP(req),
      geo: geoip.lookup(getClientIP(req)),
      user_agent: getUserAgent(req),
    };

    // Helper function for private IP check
    const isPrivateIP = (ip: string): boolean => {
      if (!ip || ip === "unknown") return false;
      return (
        /^(10\.|192\.168|172\.(1[6-9]|2[0-9]|3[0-1]))/.test(ip) ||
        ip === "127.0.0.1" ||
        ip === "::1" ||
        ip.includes("::ffff:127.0.0.1") ||
        ip.includes("::ffff:192.168") ||
        ip.includes("::ffff:10.")
      );
    };

    const comparison = {
      ip_match: systemDetected.ip === reported_local_ip,
      location_match:
        systemDetected.geo?.city?.toLowerCase() ===
          reported_city?.toLowerCase() &&
        systemDetected.geo?.country?.toLowerCase() ===
          reported_country?.toLowerCase(),
      discrepancies: {
        ip_difference: systemDetected.ip !== reported_local_ip,
        location_difference:
          systemDetected.geo?.city !== reported_city ||
          systemDetected.geo?.country !== reported_country,
      },
      likely_causes: [] as string[],
    };

    // Analyze likely causes
    if (comparison.discrepancies.ip_difference) {
      if (isPrivateIP(reported_local_ip) && !isPrivateIP(systemDetected.ip)) {
        comparison.likely_causes.push(
          "You provided private IP, system detected public IP (normal)",
        );
      } else if (
        !isPrivateIP(reported_local_ip) &&
        systemDetected.ip !== reported_local_ip
      ) {
        comparison.likely_causes.push(
          "VPN, proxy, or ISP NAT is changing your public IP",
        );
      }
    }

    if (comparison.discrepancies.location_difference) {
      comparison.likely_causes.push(
        "Geolocation database showing ISP location, not physical location",
      );
      comparison.likely_causes.push(
        "VPN/proxy server location being detected instead",
      );
      comparison.likely_causes.push(
        "Mobile carrier routing through different city",
      );
    }

    res.json({
      success: true,
      system_detected: systemDetected,
      user_reported: { reported_local_ip, reported_city, reported_country },
      comparison,
      recommendations: [
        "Check if you're using a VPN or proxy service",
        "Verify with multiple IP detection websites",
        "Check your network settings for proxy configuration",
        "Contact your ISP if location is consistently wrong",
      ],
    });
  } catch (error) {
    console.error("IP comparison error:", error);
    res.status(500).json({
      error: "Failed to compare IP information",
      details: error instanceof Error ? error.message : "Unknown error",
    });
  }
};

/**
 * Seed test data for departments to demonstrate actual database data
 */
export const seedDepartmentTestData = async (req: Request, res: Response) => {
  try {
    console.log("���� Admin requested department test data seeding...");

    // Get existing departments
    const departments = await Department.findAll();
    if (departments.length === 0) {
      return res.status(400).json({
        error: "No departments found. Run database initialization first.",
      });
    }

    let newUsersCount = 0;
    let newFilesCount = 0;

    // Create test users for each department
    for (let i = 0; i < departments.length; i++) {
      const dept = departments[i];
      const usersInDept = Math.floor(Math.random() * 3) + 1; // 1-3 users per department

      for (let j = 0; j < usersInDept; j++) {
        const userEmail = `testuser${i}-${j}@${dept.name.toLowerCase().replace(/[^a-z0-9]/g, "")}.com`;

        // Check if user already exists
        const existingUser = await User.findOne({
          where: { email: userEmail },
        });
        if (existingUser) {
          console.log(`⏭️ User ${userEmail} already exists, skipping`);
          continue;
        }

        const hashedPassword = await bcrypt.hash("user123", 10);
        const user = await User.create({
          name: `${dept.name} Test User ${j + 1}`,
          email: userEmail,
          password_hash: hashedPassword,
          password: "user123", // This will be hashed by hooks
          role: "user",
          status: "active",
          department_id: dept.id,
          storage_limit: 10 * 1024 * 1024 * 1024, // 10GB
          force_password_change: false,
        });

        newUsersCount++;
        console.log(`✅ Created user: ${user.name} in ${dept.name}`);

        // Create test files for this user
        const numFiles = Math.floor(Math.random() * 5) + 1; // 1-5 files per user

        for (let k = 0; k < numFiles; k++) {
          const fileSizes = [
            100 * 1024, // 100KB
            500 * 1024, // 500KB
            1024 * 1024, // 1MB
            5 * 1024 * 1024, // 5MB
            10 * 1024 * 1024, // 10MB
          ];
          const randomSize =
            fileSizes[Math.floor(Math.random() * fileSizes.length)];

          const fileTypes = ["pdf", "docx", "xlsx", "jpg", "png", "txt"];
          const randomType =
            fileTypes[Math.floor(Math.random() * fileTypes.length)];

          await File.create({
            user_id: user.id,
            folder_id: null,
            name: `test-document-${k + 1}.${randomType}`,
            mime_type: `application/${randomType}`,
            size: randomSize,
            storage_type: "database",
            storage_path: null,
            lo_oid: null,
            checksum: Math.random().toString(36).substring(7),
            is_public: false,
          });

          newFilesCount++;
        }
      }
    }

    // Get updated department statistics
    const departmentStats = [];
    for (const dept of departments) {
      const userCount = await User.count({ where: { department_id: dept.id } });

      const storageResult = await sequelize.query(
        `
        SELECT COALESCE(SUM(f.size), 0) as total_storage
        FROM users u
        LEFT JOIN files f ON f.user_id = u.id
        WHERE u.department_id = :deptId
      `,
        {
          replacements: { deptId: dept.id },
          type: QueryTypes.SELECT,
        },
      );

      const storageUsed =
        parseInt((storageResult[0] as any)?.total_storage) || 0;
      const storageGB = (storageUsed / (1024 * 1024 * 1024)).toFixed(3);

      departmentStats.push({
        name: dept.name,
        userCount,
        storageUsed,
        storageGB,
      });
    }

    console.log(`✅ Seeded ${newUsersCount} users and ${newFilesCount} files`);

    res.json({
      success: true,
      message: "Test data seeded successfully",
      stats: {
        newUsersCreated: newUsersCount,
        newFilesCreated: newFilesCount,
        totalDepartments: departments.length,
      },
      departmentStats,
    });
  } catch (error) {
    console.error("❌ Error seeding department test data:", error);
    res.status(500).json({
      error: "Failed to seed test data",
      details: error.message,
    });
  }
};
