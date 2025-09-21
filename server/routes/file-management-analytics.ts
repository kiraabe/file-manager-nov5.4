import { Request, Response } from "express";
import { Op } from "sequelize";
import { 
  User, 
  File, 
  FileActivity, 
  Department, 
  sequelize 
} from "../db/connection";

/**
 * File Types Distribution - Pie/Doughnut Chart Data
 * Groups files by extension and returns count + percentage
 */
export const getFileTypesDistribution = async (req: Request, res: Response) => {
  try {
    console.log("📊 Fetching file types distribution...");
    
    const { dateFilter } = req.query;
    let whereClause: any = {
      name: {
        [Op.like]: "%.%"  // Only files with extensions
      }
    };
    
    // Add date filter if provided
    if (dateFilter && dateFilter !== 'all') {
      const date = getDateFilter(dateFilter as string);
      if (date) {
        whereClause.created_at = {
          [Op.gte]: date
        };
      }
    }

    // Query file extensions with counts and sizes
    const fileTypesQuery = await sequelize.query(`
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
        WHERE name IS NOT NULL 
          AND name != ''
          AND name LIKE '%.%'
          ${dateFilter && dateFilter !== 'all' ? `AND created_at >= :dateFilter` : ''}
        GROUP BY extension
      ),
      total_files AS (
        SELECT SUM(count) as total FROM file_extensions
      )
      SELECT 
        fe.extension as type,
        fe.count::int as count,
        fe.total_size::bigint as totalSize,
        ROUND((fe.count::float / tf.total * 100)::numeric, 1) as percentage
      FROM file_extensions fe
      CROSS JOIN total_files tf
      ORDER BY fe.count DESC
      LIMIT 15
    `, {
      replacements: { 
        dateFilter: dateFilter && dateFilter !== 'all' ? getDateFilter(dateFilter as string) : null 
      },
      type: sequelize.QueryTypes.SELECT
    });

    const colors = [
      "#ef4444", "#3b82f6", "#10b981", "#f59e0b", "#8b5cf6",
      "#ec4899", "#06b6d4", "#84cc16", "#f97316", "#14b8a6",
      "#f43f5e", "#6366f1", "#22c55e", "#eab308", "#a855f7"
    ];

    const response = {
      labels: fileTypesQuery.map((item: any) => item.type === 'NO_EXT' ? 'No Extension' : item.type),
      data: fileTypesQuery.map((item: any) => item.count),
      sizes: fileTypesQuery.map((item: any) => item.totalsize || 0),
      percentages: fileTypesQuery.map((item: any) => parseFloat(item.percentage) || 0),
      colors: fileTypesQuery.map((_, index) => colors[index % colors.length]),
      totalFiles: fileTypesQuery.reduce((sum: number, item: any) => sum + item.count, 0),
      totalSize: fileTypesQuery.reduce((sum: number, item: any) => sum + (item.totalsize || 0), 0)
    };

    console.log(`✅ File types distribution: ${response.labels.length} types, ${response.totalFiles} total files`);
    res.json(response);
    
  } catch (error) {
    console.error("❌ Error fetching file types distribution:", error);
    res.status(500).json({ error: "Failed to fetch file types distribution" });
  }
};

/**
 * Department Storage Usage - Horizontal Bar Chart Data
 * Shows storage consumption by department through user files
 */
export const getDepartmentStorageAnalysis = async (req: Request, res: Response) => {
  try {
    console.log("📊 Fetching department storage analysis...");
    
    const { dateFilter } = req.query;
    let dateClause = '';
    
    if (dateFilter && dateFilter !== 'all') {
      dateClause = `AND f.created_at >= :dateFilter`;
    }

    const departmentStorageQuery = await sequelize.query(`
      SELECT 
        d.name as department_name,
        d.id as department_id,
        COUNT(DISTINCT u.id) as user_count,
        COUNT(f.id) as file_count,
        COALESCE(SUM(f.size), 0) as total_storage_bytes,
        ROUND(COALESCE(SUM(f.size), 0)::numeric / (1024.0 * 1024.0 * 1024.0), 3) as total_storage_gb,
        COALESCE(AVG(f.size), 0) as avg_file_size,
        MAX(f.created_at) as latest_upload
      FROM departments d
      LEFT JOIN users u ON d.id = u.department_id AND u.status = 'active'
      LEFT JOIN files f ON u.id = f.user_id ${dateClause}
      GROUP BY d.id, d.name
      HAVING COUNT(f.id) > 0 OR COUNT(DISTINCT u.id) > 0
      ORDER BY total_storage_bytes DESC
      LIMIT 20
    `, {
      replacements: { 
        dateFilter: dateFilter && dateFilter !== 'all' ? getDateFilter(dateFilter as string) : null 
      },
      type: sequelize.QueryTypes.SELECT
    });

    const colors = [
      "#3b82f6", "#10b981", "#f59e0b", "#ef4444", "#8b5cf6",
      "#06b6d4", "#84cc16", "#f97316", "#ec4899", "#14b8a6"
    ];

    const response = {
      labels: departmentStorageQuery.map((dept: any) => dept.department_name || 'Unknown Dept'),
      storageGB: departmentStorageQuery.map((dept: any) => parseFloat(dept.total_storage_gb) || 0),
      storageBytes: departmentStorageQuery.map((dept: any) => parseInt(dept.total_storage_bytes) || 0),
      fileCounts: departmentStorageQuery.map((dept: any) => parseInt(dept.file_count) || 0),
      userCounts: departmentStorageQuery.map((dept: any) => parseInt(dept.user_count) || 0),
      avgFileSizes: departmentStorageQuery.map((dept: any) => parseInt(dept.avg_file_size) || 0),
      colors: departmentStorageQuery.map((_, index) => colors[index % colors.length]),
      totalDepartments: departmentStorageQuery.length,
      totalStorage: departmentStorageQuery.reduce((sum: number, dept: any) => sum + parseFloat(dept.total_storage_gb), 0)
    };

    console.log(`✅ Department storage analysis: ${response.labels.length} departments, ${response.totalStorage.toFixed(2)} GB total`);
    res.json(response);
    
  } catch (error) {
    console.error("❌ Error fetching department storage analysis:", error);
    res.status(500).json({ error: "Failed to fetch department storage analysis" });
  }
};

/**
 * User Activity Leaderboard - Vertical Bar Chart Data
 * Ranks users by file activities (uploads, downloads, shares)
 */
export const getUserActivityLeaderboard = async (req: Request, res: Response) => {
  try {
    console.log("📊 Fetching user activity leaderboard...");
    
    const { dateFilter } = req.query;
    let dateClause = '';
    
    if (dateFilter && dateFilter !== 'all') {
      dateClause = `AND fa.created_at >= :dateFilter`;
    }

    const userActivityQuery = await sequelize.query(`
      SELECT 
        u.name as user_name,
        u.email as user_email,
        u.id as user_id,
        d.name as department_name,
        COUNT(fa.id) as total_activities,
        COUNT(fa.id) FILTER (WHERE fa.action IN ('upload', 'create', 'uploaded')) as uploads,
        COUNT(fa.id) FILTER (WHERE fa.action IN ('download', 'view', 'downloaded')) as downloads,
        COUNT(fa.id) FILTER (WHERE fa.action = 'share') as shares,
        COUNT(fa.id) FILTER (WHERE fa.action IN ('delete', 'removed')) as deletions,
        COUNT(DISTINCT f.id) as total_files_owned,
        COALESCE(SUM(f.size), 0) as total_storage_bytes,
        MAX(fa.created_at) as last_activity
      FROM users u
      LEFT JOIN departments d ON u.department_id = d.id
      LEFT JOIN file_activities fa ON u.id = fa.user_id ${dateClause}
      LEFT JOIN files f ON u.id = f.user_id
      WHERE u.status = 'active'
      GROUP BY u.id, u.name, u.email, d.name
      HAVING COUNT(fa.id) > 0
      ORDER BY total_activities DESC, uploads DESC, downloads DESC
      LIMIT 20
    `, {
      replacements: { 
        dateFilter: dateFilter && dateFilter !== 'all' ? getDateFilter(dateFilter as string) : null 
      },
      type: sequelize.QueryTypes.SELECT
    });

    const colors = [
      "#3b82f6", "#10b981", "#f59e0b", "#ef4444", "#8b5cf6",
      "#06b6d4", "#84cc16", "#f97316", "#ec4899", "#14b8a6",
      "#f43f5e", "#6366f1", "#22c55e", "#eab308", "#a855f7"
    ];

    const response = {
      labels: userActivityQuery.map((user: any) => user.user_name || 'Unknown User'),
      emails: userActivityQuery.map((user: any) => user.user_email),
      departments: userActivityQuery.map((user: any) => user.department_name || 'No Department'),
      totalActivities: userActivityQuery.map((user: any) => parseInt(user.total_activities) || 0),
      uploads: userActivityQuery.map((user: any) => parseInt(user.uploads) || 0),
      downloads: userActivityQuery.map((user: any) => parseInt(user.downloads) || 0),
      shares: userActivityQuery.map((user: any) => parseInt(user.shares) || 0),
      deletions: userActivityQuery.map((user: any) => parseInt(user.deletions) || 0),
      filesOwned: userActivityQuery.map((user: any) => parseInt(user.total_files_owned) || 0),
      storageBytes: userActivityQuery.map((user: any) => parseInt(user.total_storage_bytes) || 0),
      lastActivity: userActivityQuery.map((user: any) => user.last_activity),
      colors: userActivityQuery.map((_, index) => colors[index % colors.length]),
      totalUsers: userActivityQuery.length,
      totalActivitiesSum: userActivityQuery.reduce((sum: number, user: any) => sum + parseInt(user.total_activities), 0)
    };

    console.log(`✅ User activity leaderboard: ${response.labels.length} active users, ${response.totalActivities} total activities`);
    res.json(response);
    
  } catch (error) {
    console.error("❌ Error fetching user activity leaderboard:", error);
    res.status(500).json({ error: "Failed to fetch user activity leaderboard" });
  }
};

/**
 * Activity Temporal Trends - Multi-line Line Chart Data
 * Shows uploads, downloads, shares over time (daily/weekly for 30 days)
 */
export const getActivityTemporalTrends = async (req: Request, res: Response) => {
  try {
    console.log("📊 Fetching activity temporal trends...");
    
    const { period = '30days', granularity = 'daily' } = req.query;
    
    let dateRange = 30; // days
    let groupByClause = "DATE(created_at)";
    let labelFormat = "YYYY-MM-DD";
    
    if (period === '7days') {
      dateRange = 7;
    } else if (period === '3months') {
      dateRange = 90;
      groupByClause = "DATE_TRUNC('week', created_at)";
      labelFormat = "YYYY-\"W\"WW";
    } else if (period === '1year') {
      dateRange = 365;
      groupByClause = "DATE_TRUNC('month', created_at)";
      labelFormat = "YYYY-MM";
    }

    if (granularity === 'weekly') {
      groupByClause = "DATE_TRUNC('week', created_at)";
      labelFormat = "YYYY-\"W\"WW";
    } else if (granularity === 'monthly') {
      groupByClause = "DATE_TRUNC('month', created_at)";
      labelFormat = "YYYY-MM";
    }

    const trendsQuery = await sequelize.query(`
      WITH date_series AS (
        SELECT 
          ${groupByClause} as period,
          TO_CHAR(${groupByClause}, '${labelFormat}') as label
        FROM generate_series(
          NOW() - INTERVAL '${dateRange} days',
          NOW(),
          INTERVAL '${granularity === 'daily' ? '1 day' : granularity === 'weekly' ? '1 week' : '1 month'}'
        ) d(period)
      ),
      activity_counts AS (
        SELECT 
          ${groupByClause} as period,
          action,
          COUNT(*) as count
        FROM file_activities 
        WHERE created_at >= NOW() - INTERVAL '${dateRange} days'
          AND action IN ('upload', 'create', 'uploaded', 'download', 'view', 'downloaded', 'share', 'delete', 'removed')
        GROUP BY ${groupByClause}, action
      )
      SELECT 
        ds.label,
        ds.period,
        COALESCE(SUM(CASE WHEN ac.action IN ('upload', 'create', 'uploaded') THEN ac.count ELSE 0 END), 0) as uploads,
        COALESCE(SUM(CASE WHEN ac.action IN ('download', 'view', 'downloaded') THEN ac.count ELSE 0 END), 0) as downloads,
        COALESCE(SUM(CASE WHEN ac.action = 'share' THEN ac.count ELSE 0 END), 0) as shares,
        COALESCE(SUM(CASE WHEN ac.action IN ('delete', 'removed') THEN ac.count ELSE 0 END), 0) as deletions,
        COALESCE(SUM(ac.count), 0) as total_activities
      FROM date_series ds
      LEFT JOIN activity_counts ac ON ds.period = ac.period
      GROUP BY ds.period, ds.label
      ORDER BY ds.period
    `, { type: sequelize.QueryTypes.SELECT });

    const response = {
      labels: trendsQuery.map((item: any) => item.label),
      periods: trendsQuery.map((item: any) => item.period),
      uploads: trendsQuery.map((item: any) => parseInt(item.uploads) || 0),
      downloads: trendsQuery.map((item: any) => parseInt(item.downloads) || 0),
      shares: trendsQuery.map((item: any) => parseInt(item.shares) || 0),
      deletions: trendsQuery.map((item: any) => parseInt(item.deletions) || 0),
      totalActivities: trendsQuery.map((item: any) => parseInt(item.total_activities) || 0),
      summary: {
        totalUploads: trendsQuery.reduce((sum: number, item: any) => sum + parseInt(item.uploads), 0),
        totalDownloads: trendsQuery.reduce((sum: number, item: any) => sum + parseInt(item.downloads), 0),
        totalShares: trendsQuery.reduce((sum: number, item: any) => sum + parseInt(item.shares), 0),
        totalDeletions: trendsQuery.reduce((sum: number, item: any) => sum + parseInt(item.deletions), 0),
        period: period,
        granularity: granularity
      }
    };

    console.log(`✅ Activity temporal trends: ${response.labels.length} data points, ${response.summary.totalUploads + response.summary.totalDownloads + response.summary.totalShares} total activities`);
    res.json(response);
    
  } catch (error) {
    console.error("❌ Error fetching activity temporal trends:", error);
    res.status(500).json({ error: "Failed to fetch activity temporal trends" });
  }
};

/**
 * Storage Overview - Summary Card Data
 * Provides total storage, file count, and largest file type
 */
export const getStorageOverview = async (req: Request, res: Response) => {
  try {
    console.log("📊 Fetching storage overview...");
    
    const { dateFilter } = req.query;
    let whereClause = '';
    
    if (dateFilter && dateFilter !== 'all') {
      whereClause = `WHERE created_at >= :dateFilter`;
    }

    // Get overall storage statistics
    const overviewQuery = await sequelize.query(`
      SELECT 
        COUNT(*) as total_files,
        COALESCE(SUM(size), 0) as total_storage_bytes,
        ROUND(COALESCE(SUM(size), 0)::numeric / (1024.0 * 1024.0 * 1024.0), 3) as total_storage_gb,
        COALESCE(AVG(size), 0) as avg_file_size,
        MIN(size) as smallest_file,
        MAX(size) as largest_file,
        COUNT(DISTINCT user_id) as unique_users
      FROM files 
      ${whereClause}
    `, {
      replacements: { 
        dateFilter: dateFilter && dateFilter !== 'all' ? getDateFilter(dateFilter as string) : null 
      },
      type: sequelize.QueryTypes.SELECT
    });

    // Get largest file type by cumulative size
    const largestTypeQuery = await sequelize.query(`
      WITH file_type_sizes AS (
        SELECT 
          CASE 
            WHEN name ~ '\\.[^.]*$' THEN 
              UPPER(SUBSTRING(name FROM '\\.([^.]*)$'))
            ELSE 'NO_EXT'
          END as extension,
          COUNT(*) as count,
          SUM(size) as total_size
        FROM files 
        WHERE name IS NOT NULL 
          AND name != ''
          ${whereClause ? 'AND ' + whereClause.replace('WHERE ', '') : ''}
        GROUP BY extension
        ORDER BY total_size DESC
        LIMIT 1
      )
      SELECT extension, count, total_size
      FROM file_type_sizes
    `, {
      replacements: { 
        dateFilter: dateFilter && dateFilter !== 'all' ? getDateFilter(dateFilter as string) : null 
      },
      type: sequelize.QueryTypes.SELECT
    });

    // Get recent activity stats
    const recentActivityQuery = await sequelize.query(`
      SELECT 
        COUNT(*) FILTER (WHERE created_at >= NOW() - INTERVAL '24 hours') as last_24h_activities,
        COUNT(*) FILTER (WHERE created_at >= NOW() - INTERVAL '7 days') as last_7d_activities,
        COUNT(*) FILTER (WHERE action IN ('upload', 'create', 'uploaded')) as total_uploads,
        COUNT(*) FILTER (WHERE action IN ('download', 'view', 'downloaded')) as total_downloads
      FROM file_activities
      ${whereClause ? 'WHERE ' + whereClause.replace('WHERE created_at', 'created_at') : ''}
    `, {
      replacements: { 
        dateFilter: dateFilter && dateFilter !== 'all' ? getDateFilter(dateFilter as string) : null 
      },
      type: sequelize.QueryTypes.SELECT
    });

    const overview = overviewQuery[0] as any;
    const largestType = largestTypeQuery[0] as any;
    const recentActivity = recentActivityQuery[0] as any;

    const response = {
      totalFiles: parseInt(overview.total_files) || 0,
      totalStorageBytes: parseInt(overview.total_storage_bytes) || 0,
      totalStorageGB: parseFloat(overview.total_storage_gb) || 0,
      avgFileSize: parseInt(overview.avg_file_size) || 0,
      smallestFile: parseInt(overview.smallest_file) || 0,
      largestFile: parseInt(overview.largest_file) || 0,
      uniqueUsers: parseInt(overview.unique_users) || 0,
      largestFileType: largestType ? {
        extension: largestType.extension === 'NO_EXT' ? 'No Extension' : largestType.extension,
        count: parseInt(largestType.count) || 0,
        totalSize: parseInt(largestType.total_size) || 0,
        totalSizeGB: parseFloat((parseInt(largestType.total_size) / (1024 * 1024 * 1024)).toFixed(3)) || 0
      } : null,
      recentActivity: {
        last24Hours: parseInt(recentActivity.last_24h_activities) || 0,
        last7Days: parseInt(recentActivity.last_7d_activities) || 0,
        totalUploads: parseInt(recentActivity.total_uploads) || 0,
        totalDownloads: parseInt(recentActivity.total_downloads) || 0
      },
      storageCapacity: {
        used: parseFloat(overview.total_storage_gb) || 0,
        total: 100.0, // GB - configurable
        percentage: ((parseFloat(overview.total_storage_gb) || 0) / 100.0) * 100
      }
    };

    console.log(`✅ Storage overview: ${response.totalFiles} files, ${response.totalStorageGB} GB used`);
    res.json(response);
    
  } catch (error) {
    console.error("❌ Error fetching storage overview:", error);
    res.status(500).json({ error: "Failed to fetch storage overview" });
  }
};

/**
 * Helper function to convert date filter strings to Date objects
 */
function getDateFilter(filter: string): Date | null {
  const now = new Date();
  
  switch (filter) {
    case 'today':
      return new Date(now.getFullYear(), now.getMonth(), now.getDate());
    case 'thisWeek':
      const thisWeek = new Date(now);
      thisWeek.setDate(now.getDate() - now.getDay());
      return thisWeek;
    case 'thisMonth':
      return new Date(now.getFullYear(), now.getMonth(), 1);
    case 'thisQuarter':
      const quarterMonth = Math.floor(now.getMonth() / 3) * 3;
      return new Date(now.getFullYear(), quarterMonth, 1);
    case 'thisYear':
      return new Date(now.getFullYear(), 0, 1);
    case '7days':
      const sevenDays = new Date(now);
      sevenDays.setDate(now.getDate() - 7);
      return sevenDays;
    case '30days':
      const thirtyDays = new Date(now);
      thirtyDays.setDate(now.getDate() - 30);
      return thirtyDays;
    case '3months':
      const threeMonths = new Date(now);
      threeMonths.setMonth(now.getMonth() - 3);
      return threeMonths;
    default:
      return null;
  }
}
