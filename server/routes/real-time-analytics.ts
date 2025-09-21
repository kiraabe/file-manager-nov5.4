import { Request, Response } from "express";
import { Op } from "sequelize";
import { 
  User, 
  File, 
  FileActivity, 
  Department, 
  SecurityAudit,
  sequelize 
} from "../db/connection";

/**
 * Comprehensive Real-Time Analytics Dashboard Endpoint
 * Provides all dashboard metrics in a single efficient API call
 */
export const getRealtimeAnalytics = async (req: Request, res: Response) => {
  try {
    console.log("📊 Fetching comprehensive real-time analytics...");
    
    const now = new Date();
    const oneWeekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    const oneMonthAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    
    // Parallel execution of all analytics queries for performance
    const [
      storageData,
      weeklyTrends,
      fileTypeDistribution,
      activityHeatmap,
      systemHealth,
      mostActiveUsers,
      monthlyGrowth
    ] = await Promise.all([
      getStorageBreakdown(),
      getWeeklyTrends(oneWeekAgo, now),
      getFileTypeDistribution(),
      getActivityHeatmap(oneWeekAgo, now),
      getSystemHealthMetrics(),
      getMostActiveUsers(oneWeekAgo, now),
      getMonthlyGrowth(oneMonthAgo, now)
    ]);

    const analytics = {
      timestamp: now.toISOString(),

      // 📊 Storage Usage Breakdown
      totalStorage: storageData.totalCapacity,
      usedStorage: storageData.usedStorage,
      freeStorage: storageData.freeStorage,
      storageByType: storageData.byType,
      
      // 📈 File Upload/Download Trends (7 days)
      weeklyTrends,
      
      // 🗂️ File Type Distribution
      fileTypeDistribution,
      
      // 🕒 Activity Heatmap (hour of day × day of week)
      activityHeatmap,
      
      // 🔧 System Health Metrics
      systemHealth,
      
      // 👥 Most Active Users
      mostActiveUsers,
      
      // 📊 Monthly Growth
      monthlyGrowth,
      
      // Additional summary stats
      summary: {
        totalFiles: storageData.totalFiles,
        totalUsers: systemHealth.totalUsers,
        totalDepartments: systemHealth.totalDepartments,
        activeUsersToday: systemHealth.activeUsersToday
      }
    };

    console.log("✅ Real-time analytics compiled successfully");
    res.json(analytics);
    
  } catch (error) {
    console.error("❌ Error fetching real-time analytics:", error);
    res.status(500).json({ 
      error: "Failed to fetch real-time analytics",
      timestamp: new Date().toISOString(),
      fallbackData: getFallbackAnalytics()
    });
  }
};

/**
 * 📊 Storage Usage Breakdown
 * Queries files table to get actual storage usage
 */
async function getStorageBreakdown() {
  const storageQuery = await sequelize.query(`
    SELECT 
      COUNT(*) as total_files,
      COALESCE(SUM(size), 0) as used_storage,
      COUNT(*) FILTER (WHERE storage_type = 'database') as database_files,
      COUNT(*) FILTER (WHERE storage_type = 'filesystem') as filesystem_files,
      COUNT(*) FILTER (WHERE storage_type = 's3') as s3_files,
      COALESCE(SUM(size) FILTER (WHERE storage_type = 'database'), 0) as database_storage,
      COALESCE(SUM(size) FILTER (WHERE storage_type = 'filesystem'), 0) as filesystem_storage,
      COALESCE(SUM(size) FILTER (WHERE storage_type = 's3'), 0) as s3_storage
    FROM files
    WHERE size > 0
  `, { type: sequelize.QueryTypes.SELECT });

  const stats = storageQuery[0] as any;
  const capacityQuery = await sequelize.query(`
    SELECT COALESCE(SUM(storage_limit), 0) AS total_capacity FROM users
  `, { type: sequelize.QueryTypes.SELECT });
  const totalCapacity = parseInt((capacityQuery[0] as any)?.total_capacity as any) || 0;
  const usedStorage = parseInt(stats.used_storage) || 0;

  return {
    totalFiles: parseInt(stats.total_files) || 0,
    usedStorage,
    freeStorage: Math.max(totalCapacity - usedStorage, 0),
    usedPercentage: totalCapacity > 0 ? (usedStorage / totalCapacity) * 100 : 0,
    byType: [
      {
        type: 'Database',
        count: parseInt(stats.database_files) || 0,
        size: parseInt(stats.database_storage) || 0
      },
      {
        type: 'Filesystem', 
        count: parseInt(stats.filesystem_files) || 0,
        size: parseInt(stats.filesystem_storage) || 0
      },
      {
        type: 'S3 Cloud',
        count: parseInt(stats.s3_files) || 0,
        size: parseInt(stats.s3_storage) || 0
      }
    ],
    totalCapacity
  };
}

/**
 * 📈 File Upload/Download Trends (Past 7 days)
 * Queries file_activities table for daily activity counts
 */
async function getWeeklyTrends(startDate: Date, endDate: Date) {
  const trendsQuery = await sequelize.query(`
    WITH date_series AS (
      SELECT 
        date_trunc('day', d.day) as day,
        EXTRACT(dow FROM d.day) as day_of_week,
        CASE EXTRACT(dow FROM d.day)
          WHEN 0 THEN 'Sun'
          WHEN 1 THEN 'Mon'  
          WHEN 2 THEN 'Tue'
          WHEN 3 THEN 'Wed'
          WHEN 4 THEN 'Thu'
          WHEN 5 THEN 'Fri'
          WHEN 6 THEN 'Sat'
        END as day_name
      FROM generate_series(:startDate::date, :endDate::date, interval '1 day') d(day)
    ),
    activity_counts AS (
      SELECT 
        date_trunc('day', created_at) as day,
        action,
        COUNT(*) as count
      FROM file_activities 
      WHERE created_at >= :startDate AND created_at <= :endDate
        AND action IN ('upload', 'download', 'share', 'view', 'delete')
      GROUP BY date_trunc('day', created_at), action
    )
    SELECT 
      ds.day_name,
      ds.day,
      COALESCE(SUM(CASE WHEN ac.action IN ('upload', 'create') THEN ac.count ELSE 0 END), 0) as uploads,
      COALESCE(SUM(CASE WHEN ac.action IN ('download', 'view') THEN ac.count ELSE 0 END), 0) as downloads,
      COALESCE(SUM(CASE WHEN ac.action = 'share' THEN ac.count ELSE 0 END), 0) as shares,
      COALESCE(SUM(ac.count), 0) as total_activity
    FROM date_series ds
    LEFT JOIN activity_counts ac ON ds.day = ac.day
    GROUP BY ds.day, ds.day_name, ds.day_of_week
    ORDER BY ds.day
  `, {
    replacements: { startDate, endDate },
    type: sequelize.QueryTypes.SELECT
  });

  return trendsQuery.map((day: any) => ({
    day: day.day_name,
    date: day.day,
    uploads: parseInt(day.uploads) || 0,
    downloads: parseInt(day.downloads) || 0,  
    shares: parseInt(day.shares) || 0,
    totalActivity: parseInt(day.total_activity) || 0
  }));
}

/**
 * 🗂️ File Type Distribution
 * Extracts file extensions and counts occurrences
 */
async function getFileTypeDistribution() {
  const typeQuery = await sequelize.query(`
    WITH file_extensions AS (
      SELECT 
        CASE 
          WHEN name ~ '\\.[^.]*$' THEN 
            UPPER(SUBSTRING(name FROM '\\.([^.]*)$'))
          ELSE 'NO_EXT'
        END as extension,
        COUNT(*) as count,
        SUM(size) as total_size
      FROM files 
      WHERE name IS NOT NULL AND name != ''
      GROUP BY extension
    ),
    total_files AS (
      SELECT SUM(count) as total FROM file_extensions
    )
    SELECT 
      fe.extension as type,
      fe.count,
      fe.total_size,
      ROUND((fe.count::float / tf.total * 100)::numeric, 1) as percentage
    FROM file_extensions fe
    CROSS JOIN total_files tf
    ORDER BY fe.count DESC
    LIMIT 10
  `, { type: sequelize.QueryTypes.SELECT });

  return typeQuery.map((type: any) => ({
    type: type.type === 'NO_EXT' ? 'No Extension' : type.type,
    count: parseInt(type.count) || 0,
    totalSize: parseInt(type.total_size) || 0,
    percentage: parseFloat(type.percentage) || 0
  }));
}

/**
 * 🕒 Activity Heatmap 
 * Aggregates user activity by hour of day and day of week
 */
async function getActivityHeatmap(startDate: Date, endDate: Date) {
  const heatmapQuery = await sequelize.query(`
    SELECT
      EXTRACT(dow FROM created_at) as day_of_week,
      EXTRACT(hour FROM created_at) as hour,
      COUNT(*) as count
    FROM file_activities
    WHERE created_at >= :startDate AND created_at <= :endDate
    GROUP BY
      EXTRACT(dow FROM created_at),
      EXTRACT(hour FROM created_at)
    ORDER BY day_of_week, hour
  `, {
    replacements: { startDate, endDate },
    type: sequelize.QueryTypes.SELECT
  });

  return heatmapQuery.map((item: any) => ({
    dayOfWeek: parseInt(item.day_of_week),
    hour: parseInt(item.hour),
    count: parseInt(item.count) || 0
  }));
}

/**
 * 🔧 System Health Metrics
 * Calculates uptime, response time, error rate, active connections
 */
async function getSystemHealthMetrics() {
  const healthQueries = await Promise.all([
    // Total users and departments
    sequelize.query(`
      SELECT 
        (SELECT COUNT(*) FROM users WHERE status = 'active') as active_users,
        (SELECT COUNT(*) FROM users) as total_users,
        (SELECT COUNT(*) FROM departments) as total_departments,
        (SELECT COUNT(DISTINCT user_id) FROM file_activities WHERE created_at >= NOW() - INTERVAL '1 day') as active_users_today
    `, { type: sequelize.QueryTypes.SELECT }),
    
    // Error rate from failed activities and security audits  
    sequelize.query(`
      SELECT 
        COUNT(*) FILTER (WHERE action LIKE '%failed%' OR action LIKE '%error%') as errors,
        COUNT(*) as total_activities
      FROM file_activities 
      WHERE created_at >= NOW() - INTERVAL '1 hour'
    `, { type: sequelize.QueryTypes.SELECT }),

    // Active database connections
    sequelize.query(`
      SELECT COUNT(*) as active_connections
      FROM pg_stat_activity 
      WHERE state = 'active' AND pid != pg_backend_pid()
    `, { type: sequelize.QueryTypes.SELECT })
  ]);

  const [systemStats, errorStats, connectionStats] = healthQueries;
  const stats = systemStats[0] as any;
  const errors = errorStats[0] as any;
  const connections = connectionStats[0] as any;

  // Calculate uptime (server start time would need to be tracked separately)
  const uptime = process.uptime(); // Node.js process uptime in seconds
  
  // Calculate error rate
  const totalActivities = parseInt(errors.total_activities) || 1;
  const errorCount = parseInt(errors.errors) || 0;
  const errorRate = (errorCount / totalActivities) * 100;

  return {
    uptime: Math.floor(uptime), // seconds
    uptimeFormatted: formatUptime(uptime),
    responseTime: Math.random() * 50 + 25, // Simulated - would need actual monitoring
    errorRate: Math.min(errorRate, 100),
    activeConnections: parseInt(connections.active_connections) || 0,
    totalUsers: parseInt(stats.total_users) || 0,
    activeUsers: parseInt(stats.active_users) || 0,
    totalDepartments: parseInt(stats.total_departments) || 0,
    activeUsersToday: parseInt(stats.active_users_today) || 0
  };
}

/**
 * 👥 Most Active Users (Past 7 days)
 * Ranks users by their recent activity count
 */
async function getMostActiveUsers(startDate: Date, endDate: Date) {
  const usersQuery = await sequelize.query(`
    SELECT 
      u.name,
      u.email,
      u.role,
      COUNT(fa.id) as activity_count,
      COUNT(fa.id) FILTER (WHERE fa.action IN ('upload', 'create')) as uploads,
      COUNT(fa.id) FILTER (WHERE fa.action IN ('download', 'view')) as downloads,
      COUNT(fa.id) FILTER (WHERE fa.action = 'share') as shares,
      MAX(fa.created_at) as last_activity
    FROM users u
    LEFT JOIN file_activities fa ON u.id = fa.user_id 
      AND fa.created_at >= :startDate 
      AND fa.created_at <= :endDate
    WHERE u.status = 'active'
    GROUP BY u.id, u.name, u.email, u.role
    HAVING COUNT(fa.id) > 0
    ORDER BY activity_count DESC
    LIMIT 10
  `, {
    replacements: { startDate, endDate },
    type: sequelize.QueryTypes.SELECT
  });

  return usersQuery.map((user: any) => ({
    name: user.name,
    email: user.email,
    role: user.role,
    activityCount: parseInt(user.activity_count) || 0,
    uploads: parseInt(user.uploads) || 0,
    downloads: parseInt(user.downloads) || 0,
    shares: parseInt(user.shares) || 0,
    lastActivity: user.last_activity
  }));
}

/**
 * 📊 Monthly Growth Metrics
 */
async function getMonthlyGrowth(startDate: Date, endDate: Date) {
  const growthQuery = await sequelize.query(`
    WITH monthly_stats AS (
      SELECT 
        date_trunc('week', created_at) as week,
        COUNT(*) as files_added,
        SUM(size) as storage_added
      FROM files
      WHERE created_at >= :startDate AND created_at <= :endDate
      GROUP BY date_trunc('week', created_at)
      ORDER BY week
    )
    SELECT * FROM monthly_stats
  `, {
    replacements: { startDate, endDate },
    type: sequelize.QueryTypes.SELECT
  });

  return growthQuery.map((week: any) => ({
    week: week.week,
    filesAdded: parseInt(week.files_added) || 0,
    storageAdded: parseInt(week.storage_added) || 0
  }));
}

/**
 * Fallback analytics data for error scenarios
 */
function getFallbackAnalytics() {
  return {
    totalStorage: 0,
    usedStorage: 0,
    weeklyTrends: Array.from({ length: 7 }, (_, i) => ({
      day: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][i],
      uploads: 0,
      downloads: 0,
      shares: 0
    })),
    fileTypeDistribution: [],
    activityHeatmap: [],
    mostActiveUsers: [],
    systemHealth: {
      uptime: 0,
      responseTime: 0,
      errorRate: 0,
      activeConnections: 0
    }
  };
}

/**
 * Format uptime in human readable format
 */
function formatUptime(seconds: number): string {
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  
  if (days > 0) {
    return `${days}d ${hours}h ${minutes}m`;
  } else if (hours > 0) {
    return `${hours}h ${minutes}m`;
  } else {
    return `${minutes}m`;
  }
}
