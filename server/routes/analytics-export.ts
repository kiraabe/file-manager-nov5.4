import { Request, Response } from "express";
import { z } from "zod";
import fs from "fs";
import path from "path";
import { Op } from "sequelize";
import { v4 as uuidv4 } from "uuid";
import * as XLSX from "xlsx";
import archiver from "archiver";
import ExcelJS from "exceljs";
import { ChartJSNodeCanvas } from "chartjs-node-canvas";
import * as UAParserModule from "ua-parser-js";
const UAParser = (UAParserModule as any).UAParser || (UAParserModule as any).default;
import {
  File,
  User,
  FileActivity,
  SharedFile,
  SecurityAudit,
  Notification,
  Department,
} from "../db/connection";
import { getCurrentUser } from "../auth";

// Export task storage (in production, use Redis or database)
const exportTasks = new Map<string, ExportTask>();

interface ExportTask {
  id: string;
  status: 'pending' | 'processing' | 'completed' | 'failed';
  progress: number;
  downloadUrl?: string;
  error?: string;
  createdAt: Date;
  userId: string;
}

// Validation schema for export requests
const exportRequestSchema = z.object({
  timeRange: z.string(),
  format: z.enum(["csv", "excel", "pdf"]),
  categories: z.array(z.string()),
  customStartDate: z.string().optional(),
  customEndDate: z.string().optional(),
  filenameOptions: z.object({
    customFilename: z.string().optional(),
    includeTimestamp: z.boolean().optional(),
    includeCategories: z.boolean().optional(),
    includeTimeRange: z.boolean().optional(),
    previewFilename: z.string().optional(),
  }).optional(),
});

// Utility function to calculate date range
const getDateRange = (timeRange: string, customStartDate?: string, customEndDate?: string) => {
  const now = new Date();
  let startDate: Date;
  let endDate: Date = now;

  switch (timeRange) {
    case "last-30-days":
      startDate = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
      break;
    case "last-3-months":
      startDate = new Date(now.getFullYear(), now.getMonth() - 3, now.getDate());
      break;
    case "last-6-months":
      startDate = new Date(now.getFullYear(), now.getMonth() - 6, now.getDate());
      break;
    case "last-year":
      startDate = new Date(now.getFullYear() - 1, now.getMonth(), now.getDate());
      break;
    case "this-month":
      startDate = new Date(now.getFullYear(), now.getMonth(), 1);
      break;
    case "this-quarter":
      const quarter = Math.floor(now.getMonth() / 3);
      startDate = new Date(now.getFullYear(), quarter * 3, 1);
      break;
    case "this-year":
      startDate = new Date(now.getFullYear(), 0, 1);
      break;
    case "custom":
      if (!customStartDate || !customEndDate) {
        throw new Error("Custom date range requires start and end dates");
      }
      startDate = new Date(customStartDate);
      endDate = new Date(customEndDate);
      break;
    default:
      throw new Error("Invalid time range");
  }

  return { startDate, endDate };
};

// CSV generation utilities
const generateCSV = (data: any[], headers: string[]): string => {
  const escapeCSV = (value: any): string => {
    if (value === null || value === undefined) return '';
    const str = String(value);
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const csvLines = [
    headers.join(','),
    ...data.map(row => 
      headers.map(header => escapeCSV(row[header])).join(',')
    )
  ];

  return csvLines.join('\n');
};

// File analytics data export
const exportFileAnalytics = async (startDate: Date, endDate: Date) => {
  const fileActivities = await FileActivity.findAll({
    where: {
      created_at: {
        [Op.between]: [startDate, endDate]
      }
    },
    include: [
      {
        model: File,
        as: 'file',
        attributes: ['id', 'name', 'mime_type', 'size']
      },
      {
        model: User,
        as: 'user',
        attributes: ['id', 'name', 'email', 'department_id']
      }
    ],
    order: [['created_at', 'DESC']]
  });

  const files = await File.findAll({
    where: {
      created_at: {
        [Op.between]: [startDate, endDate]
      }
    },
    include: [
      {
        model: User,
        as: 'user',
        attributes: ['id', 'name', 'email', 'department_id']
      }
    ]
  });

  const sharedFiles = await SharedFile.findAll({
    where: {
      created_at: {
        [Op.between]: [startDate, endDate]
      }
    },
    include: [
      {
        model: File,
        as: 'file',
        attributes: ['id', 'name', 'mime_type', 'size']
      },
      {
        model: User,
        as: 'fromUser',
        attributes: ['id', 'name', 'email']
      },
      {
        model: User,
        as: 'toUser',
        attributes: ['id', 'name', 'email']
      }
    ]
  });

  return {
    fileActivities: fileActivities.map(activity => ({
      activity_id: activity.id,
      file_id: activity.file_id,
      file_name: activity.file?.name || 'N/A',
      file_type: activity.file?.mime_type || 'N/A',
      file_size: activity.file?.size || 0,
      user_id: activity.user_id,
      user_name: activity.user?.name || 'N/A',
      user_email: activity.user?.email || 'N/A',
      action: activity.action,
      ip_address: activity.ip_address || 'N/A',
      user_agent: activity.user_agent || 'N/A',
      details: activity.details || 'N/A',
      timestamp: activity.created_at?.toISOString()
    })),
    files: files.map(file => ({
      file_id: file.id,
      file_name: file.name,
      file_type: file.mime_type,
      file_size: file.size,
      owner_id: file.user_id,
      owner_name: file.user?.name || 'N/A',
      owner_email: file.user?.email || 'N/A',
      upload_date: file.created_at?.toISOString(),
      last_modified: file.updated_at?.toISOString()
    })),
    sharedFiles: sharedFiles.map(share => ({
      share_id: share.id,
      file_id: share.file_id,
      file_name: share.file?.name || 'N/A',
      file_type: share.file?.mime_type || 'N/A',
      from_user_id: share.from_user_id,
      from_user_name: share.fromUser?.name || 'N/A',
      from_user_email: share.fromUser?.email || 'N/A',
      to_user_id: share.to_user_id,
      to_user_name: share.toUser?.name || 'N/A',
      to_user_email: share.toUser?.email || 'N/A',
      shared_date: share.created_at?.toISOString(),
      permission: share.permission || 'read'
    }))
  };
};

// User activity data export
const exportUserActivity = async (startDate: Date, endDate: Date) => {
  const activities = await FileActivity.findAll({
    where: {
      created_at: {
        [Op.between]: [startDate, endDate]
      }
    },
    include: [
      {
        model: User,
        as: 'user',
        attributes: ['id', 'name', 'email', 'department_id', 'role']
      },
      {
        model: File,
        as: 'file',
        attributes: ['id', 'name', 'mime_type']
      }
    ],
    order: [['created_at', 'DESC']]
  });

  return activities.map(activity => ({
    activity_id: activity.id,
    user_id: activity.user_id,
    user_name: activity.user?.name || 'N/A',
    user_email: activity.user?.email || 'N/A',
    user_role: activity.user?.role || 'N/A',
    department_id: activity.user?.department_id || 'N/A',
    action: activity.action,
    file_id: activity.file_id,
    file_name: activity.file?.name || 'N/A',
    ip_address: activity.ip_address || 'N/A',
    user_agent: activity.user_agent || 'N/A',
    details: activity.details || 'N/A',
    timestamp: activity.created_at?.toISOString()
  }));
};

// User management data export
const exportUserManagement = async (startDate: Date, endDate: Date) => {
  const users = await User.findAll({
    where: {
      created_at: {
        [Op.between]: [startDate, endDate]
      }
    },
    include: [
      {
        model: Department,
        as: 'Department',
        attributes: ['id', 'name', 'department_type', 'level']
      }
    ],
    order: [['created_at', 'DESC']]
  });

  return users.map(user => ({
    user_id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    status: user.status,
    department_id: user.department_id,
    department_name: user.Department?.name || 'N/A',
    department_type: user.Department?.department_type || 'N/A',
    department_level: user.Department?.level || 'N/A',
    bio: user.bio || 'N/A',
    last_login_at: user.last_login_at?.toISOString() || 'Never',
    force_password_change: user.force_password_change ? 'Yes' : 'No',
    email_notifications: user.email_notifications ? 'Yes' : 'No',
    share_notifications: user.share_notifications ? 'Yes' : 'No',
    upload_notifications: user.upload_notifications ? 'Yes' : 'No',
    activity_digest: user.activity_digest ? 'Yes' : 'No',
    security_alerts: user.security_alerts ? 'Yes' : 'No',
    profile_visible: user.profile_visible ? 'Yes' : 'No',
    activity_visible: user.activity_visible ? 'Yes' : 'No',
    allow_file_sharing: user.allow_file_sharing ? 'Yes' : 'No',
    show_online_status: user.show_online_status ? 'Yes' : 'No',
    auto_delete_old_files: user.auto_delete_old_files ? 'Yes' : 'No',
    auto_delete_days: user.auto_delete_days,
    max_file_size: user.max_file_size,
    compression_enabled: user.compression_enabled ? 'Yes' : 'No',
    storage_limit: user.storage_limit || 'Unlimited',
    created_at: user.created_at?.toISOString(),
    updated_at: user.updated_at?.toISOString()
  }));
};

// Department management data export
const exportDepartmentManagement = async (startDate: Date, endDate: Date) => {
  const departments = await Department.findAll({
    where: {
      created_at: {
        [Op.between]: [startDate, endDate]
      }
    },
    include: [
      {
        model: Department,
        as: 'parent',
        attributes: ['id', 'name']
      }
    ],
    order: [['created_at', 'DESC']]
  });

  // Get user counts for each department
  const departmentUserCounts = await Promise.all(
    departments.map(async (dept) => {
      const userCount = await User.count({
        where: { department_id: dept.id }
      });
      return { departmentId: dept.id, userCount };
    })
  );

  const userCountMap = departmentUserCounts.reduce((acc, item) => {
    acc[item.departmentId] = item.userCount;
    return acc;
  }, {} as Record<number, number>);

  return departments.map(dept => ({
    department_id: dept.id,
    name: dept.name,
    parent_id: dept.parent_id || 'None',
    parent_name: dept.parent?.name || 'None',
    level: dept.level,
    department_type: dept.department_type,
    storage_limit: dept.storage_limit || 'Unlimited',
    user_count: userCountMap[dept.id] || 0,
    created_at: dept.created_at?.toISOString(),
    updated_at: dept.updated_at?.toISOString()
  }));
};

// Folders data export
const exportFolders = async (startDate: Date, endDate: Date) => {
  const folders = await (Department.sequelize as any).models.Folder.findAll({
    where: {
      created_at: {
        [Op.between]: [startDate, endDate]
      }
    },
    include: [
      { model: User, as: 'user', attributes: ['id', 'name', 'email'] },
      { model: (Department.sequelize as any).models.Folder, as: 'parent', attributes: ['id', 'name'] },
    ],
    order: [['created_at', 'DESC']]
  });

  return folders.map((f: any) => ({
    folder_id: f.id,
    name: f.name,
    parent_id: f.parent_id || 'None',
    parent_name: f.parent?.name || 'None',
    owner_id: f.user_id,
    owner_name: f.user?.name || 'N/A',
    owner_email: f.user?.email || 'N/A',
    created_at: f.created_at?.toISOString(),
    updated_at: f.updated_at?.toISOString(),
  }));
};

// Security audit data export
const exportSecurityAudit = async (startDate: Date, endDate: Date) => {
  const auditLogs = await SecurityAudit.findAll({
    where: {
      created_at: {
        [Op.between]: [startDate, endDate]
      }
    },
    order: [['created_at', 'DESC']]
  });

  // Get user information separately to avoid association issues
  const userIds = auditLogs.map(audit => audit.user_id).filter(Boolean);
  const users = await User.findAll({
    where: {
      id: userIds
    },
    attributes: ['id', 'name', 'email', 'role']
  });

  const userMap = users.reduce((acc, user) => {
    acc[user.id] = user;
    return acc;
  }, {} as Record<string, User>);

  return auditLogs.map(audit => {
    const user = audit.user_id ? userMap[audit.user_id] : null;
    return {
      audit_id: audit.id,
      user_id: audit.user_id || 'N/A',
      user_name: user?.name || 'N/A',
      user_email: user?.email || audit.email || 'N/A',
      user_role: user?.role || 'N/A',
      event_type: audit.event_type,
      details: audit.details || 'N/A',
      ip_address: audit.ip_address || 'N/A',
      user_agent: audit.user_agent || 'N/A',
      severity: audit.severity,
      timestamp: audit.created_at?.toISOString()
    };
  });
};

// Enhanced security history data export with browser fingerprinting
const exportEnhancedSecurityHistory = async (startDate: Date, endDate: Date) => {
  const auditLogs = await SecurityAudit.findAll({
    where: {
      created_at: {
        [Op.between]: [startDate, endDate]
      }
    },
    order: [['created_at', 'DESC']]
  });

  // Get user information separately to avoid association issues
  const userIds = auditLogs.map(audit => audit.user_id).filter(Boolean);
  const users = await User.findAll({
    where: {
      id: userIds
    },
    attributes: ['id', 'name', 'email', 'role']
  });

  const userMap = users.reduce((acc, user) => {
    acc[user.id] = user;
    return acc;
  }, {} as Record<string, User>);

  // Helper function to parse browser info from details or user agent
  const parseBrowserInfo = (details: string, userAgent: string) => {
    let browserInfo = {
      browser: 'Unknown',
      browserVersion: 'Unknown',
      os: 'Unknown',
      osVersion: 'Unknown',
      deviceType: 'Unknown',
      deviceFingerprint: 'Unknown'
    };

    // Try to parse from details first (enhanced tracking)
    if (details) {
      try {
        const parsed = JSON.parse(details);
        if (parsed.browserInfo) {
          browserInfo = {
            browser: parsed.browserInfo.browser || 'Unknown',
            browserVersion: parsed.browserInfo.browserVersion || 'Unknown',
            os: parsed.browserInfo.os || 'Unknown',
            osVersion: parsed.browserInfo.osVersion || 'Unknown',
            deviceType: parsed.browserInfo.deviceType || 'Unknown',
            deviceFingerprint: parsed.deviceFingerprint || 'Unknown'
          };
        }
      } catch (error) {
        // If JSON parsing fails, try to parse user agent manually
        if (userAgent && userAgent !== 'unknown') {
          try {
            const parser = new UAParser(userAgent);
            const result = parser.getResult();

            browserInfo = {
              browser: result.browser.name || 'Unknown',
              browserVersion: result.browser.version || 'Unknown',
              os: result.os.name || 'Unknown',
              osVersion: result.os.version || 'Unknown',
              deviceType: result.device.type || 'desktop',
              deviceFingerprint: 'parsed'
            };
          } catch (parseError) {
            // Keep default values
          }
        }
      }
    }

    return browserInfo;
  };

  // Helper function to calculate risk score based on severity
  const mapSeverityToRiskScore = (severity: string): number => {
    const scores: { [key: string]: number } = {
      low: 25,
      medium: 50,
      high: 75,
      critical: 90,
    };
    return scores[severity] || 50;
  };

  return auditLogs.map(audit => {
    const user = audit.user_id ? userMap[audit.user_id] : null;
    const browserInfo = parseBrowserInfo(audit.details || '', audit.user_agent || '');
    const riskScore = mapSeverityToRiskScore(audit.severity || 'medium');

    return {
      audit_id: audit.id,
      source: 'audit',
      user_id: audit.user_id || 'N/A',
      user_name: user?.name || 'N/A',
      user_email: user?.email || audit.email || 'N/A',
      user_role: user?.role || 'N/A',
      event_type: audit.event_type,
      event_action: formatEventAction(audit.event_type || ''),
      details: audit.details || 'N/A',
      ip_address: audit.ip_address || 'N/A',
      user_agent: audit.user_agent || 'N/A',
      browser: browserInfo.browser,
      browser_version: browserInfo.browserVersion,
      operating_system: browserInfo.os,
      os_version: browserInfo.osVersion,
      device_type: browserInfo.deviceType,
      device_fingerprint: browserInfo.deviceFingerprint,
      severity: audit.severity,
      risk_score: riskScore,
      requires_review: audit.severity === 'high' || audit.severity === 'critical',
      timestamp: audit.created_at?.toISOString(),
      location: 'Unknown' // Could be enhanced with IP geolocation
    };
  });
};

// Helper function to format event actions
const formatEventAction = (eventType: string): string => {
  const actions: { [key: string]: string } = {
    failed_login: "Failed login attempt",
    successful_login: "Successful login",
    account_locked: "Account locked",
    account_unlocked: "Account unlocked",
    suspicious_activity: "Suspicious activity detected",
    logout: "User logout",
    permission_change: "Permission modification",
    data_access: "Data access",
    system_config: "System configuration change"
  };
  return actions[eventType] || "Security event";
};

// Main export handler
export const handleAnalyticsExport = async (req: Request, res: Response) => {
  try {
    const user = getCurrentUser(req);
    if (!user || user.role !== 'admin') {
      console.log("Analytics export: Admin access denied");
      return res.status(403).json({ error: "Admin access required" });
    }

    console.log("Analytics export request from user:", user.email);
    console.log("Request body:", req.body);

    const { timeRange, format, categories, customStartDate, customEndDate, filenameOptions } =
      exportRequestSchema.parse(req.body);

    console.log("Parsed request - categories:", categories, "format:", format, "timeRange:", timeRange);

    // Calculate date range
    const { startDate, endDate } = getDateRange(timeRange, customStartDate, customEndDate);
    console.log("Date range:", { startDate, endDate });

    // For large datasets, use async processing
    const estimatedSize = await estimateExportSize(categories, startDate, endDate);
    console.log("Estimated export size:", estimatedSize);

    if (estimatedSize > 10000) { // Large dataset threshold
      console.log("Using async processing for large dataset");
      // Create async task
      const taskId = uuidv4();
      const task: ExportTask = {
        id: taskId,
        status: 'processing',
        progress: 0,
        createdAt: new Date(),
        userId: user.id
      };

      exportTasks.set(taskId, task);

      // Process in background
      processExportAsync(taskId, categories, startDate, endDate, format, timeRange, user.id, filenameOptions);

      return res.json({ taskId });
    } else {
      console.log("Using direct processing for small dataset");
      // Direct processing for small datasets
      const exportData = await generateExportData(categories, startDate, endDate);
      console.log("Generated export data keys:", Object.keys(exportData));

      const filename = await generateExportFile(exportData, format, categories, startDate, endDate, timeRange, filenameOptions);
      console.log("Generated export file:", filename);

      const downloadUrl = `/api/admin/analytics/download/${filename}`;
      console.log("Download URL:", downloadUrl);

      return res.json({
        downloadUrl,
        filename
      });
    }

  } catch (error) {
    console.error("Analytics export error:", error);
    res.status(500).json({
      error: "Export failed",
      details: error instanceof Error ? error.message : "Unknown error"
    });
  }
};

// Estimate export size
const estimateExportSize = async (categories: string[], startDate: Date, endDate: Date): Promise<number> => {
  let totalSize = 0;

  for (const category of categories) {
    switch (category) {
      case 'file-analytics':
        const fileActivitiesCount = await FileActivity.count({
          where: { created_at: { [Op.between]: [startDate, endDate] } }
        });
        const filesCount = await File.count({
          where: { created_at: { [Op.between]: [startDate, endDate] } }
        });
        const sharedFilesCount = await SharedFile.count({
          where: { created_at: { [Op.between]: [startDate, endDate] } }
        });
        totalSize += fileActivitiesCount + filesCount + sharedFilesCount;
        break;
      
      case 'user-activity':
        const userActivitiesCount = await FileActivity.count({
          where: { created_at: { [Op.between]: [startDate, endDate] } }
        });
        totalSize += userActivitiesCount;
        break;
      
      case 'enhanced-security-history':
      case 'security-audit':
        const auditCount = await SecurityAudit.count({
          where: { created_at: { [Op.between]: [startDate, endDate] } }
        });
        totalSize += auditCount;
        break;

      case 'user-management':
        const userCount = await User.count({
          where: { created_at: { [Op.between]: [startDate, endDate] } }
        });
        totalSize += userCount;
        break;

      case 'department-management':
        const deptCount = await Department.count({
          where: { created_at: { [Op.between]: [startDate, endDate] } }
        });
        totalSize += deptCount;
        break;
    }
  }

  return totalSize;
};

// Generate export data
const generateExportData = async (categories: string[], startDate: Date, endDate: Date) => {
  const exportData: any = {};

  for (const category of categories) {
    switch (category) {
      case 'file-analytics':
        exportData.fileAnalytics = await exportFileAnalytics(startDate, endDate);
        exportData.files = exportData.fileAnalytics.files;
        exportData.shares = exportData.fileAnalytics.sharedFiles;
        exportData.activities = exportData.fileAnalytics.fileActivities;
        break;
      case 'user-activity':
        exportData.userActivity = await exportUserActivity(startDate, endDate);
        exportData.activities = exportData.userActivity;
        break;
      case 'enhanced-security-history':
        exportData.enhancedSecurityHistory = await exportEnhancedSecurityHistory(startDate, endDate);
        break;
      case 'security-audit':
        exportData.securityAudit = await exportSecurityAudit(startDate, endDate);
        break;
      case 'user-management':
        exportData.userManagement = await exportUserManagement(startDate, endDate);
        exportData.users = exportData.userManagement;
        break;
      case 'department-management':
        exportData.departmentManagement = await exportDepartmentManagement(startDate, endDate);
        break;
    }
  }

  // Support generic category identifiers
  for (const category of categories) {
    switch (category) {
      case 'users':
        if (!exportData.users) exportData.users = await exportUserManagement(startDate, endDate);
        break;
      case 'files':
        if (!exportData.files) exportData.files = (await exportFileAnalytics(startDate, endDate)).files;
        break;
      case 'folders':
        if (!exportData.folders) exportData.folders = await exportFolders(startDate, endDate);
        break;
      case 'shares':
        if (!exportData.shares) exportData.shares = (await exportFileAnalytics(startDate, endDate)).sharedFiles;
        break;
      case 'activities':
        if (!exportData.activities) exportData.activities = await exportUserActivity(startDate, endDate);
        break;
    }
  }

  return exportData;
};

// Generate Excel file with separate sheets per category
const generateExcelFile = (exportData: any, filename: string, categories: string[], startDate: Date, endDate: Date): void => {
  const workbook = XLSX.utils.book_new();

  // Add metadata sheet
  const metadataData = [
    ['Analytics Export Report'],
    [''],
    ['Generated', new Date().toISOString()],
    ['Date Range', `${startDate.toISOString()} to ${endDate.toISOString()}`],
    ['Categories', categories.join(', ')],
    [''],
    ['Sheets in this workbook:']
  ];

  let sheetCount = 0;

  // Process each category into separate sheets
  for (const [key, data] of Object.entries(exportData)) {
    if (Array.isArray(data)) {
      if (data.length > 0) {
        // Create worksheet for this category
        const worksheet = XLSX.utils.json_to_sheet(data);

        // Set column widths
        const headers = Object.keys(data[0]);
        const colWidths = headers.map(() => ({ wch: 15 }));
        worksheet['!cols'] = colWidths;

        // Create safe sheet name (Excel has 31 char limit)
        const sheetName = key.replace(/[^a-zA-Z0-9]/g, '_').substring(0, 31);
        XLSX.utils.book_append_sheet(workbook, worksheet, sheetName);
        sheetCount++;

        // Add to metadata
        metadataData.push([sheetName, `${data.length} records`]);
      }
    } else if (typeof data === 'object') {
      // Handle nested objects (like fileAnalytics)
      for (const [subKey, subData] of Object.entries(data)) {
        if (Array.isArray(subData) && subData.length > 0) {
          const worksheet = XLSX.utils.json_to_sheet(subData);

          // Set column widths
          const headers = Object.keys(subData[0]);
          const colWidths = headers.map(() => ({ wch: 15 }));
          worksheet['!cols'] = colWidths;

          // Create safe sheet name
          const sheetName = `${key}_${subKey}`.replace(/[^a-zA-Z0-9]/g, '_').substring(0, 31);
          XLSX.utils.book_append_sheet(workbook, worksheet, sheetName);
          sheetCount++;

          // Add to metadata
          metadataData.push([sheetName, `${subData.length} records`]);
        }
      }
    }
  }

  // Create and add metadata sheet
  const metadataSheet = XLSX.utils.aoa_to_sheet(metadataData);
  metadataSheet['!cols'] = [{ wch: 25 }, { wch: 15 }];
  XLSX.utils.book_append_sheet(workbook, metadataSheet, 'Metadata', 0); // Insert at beginning

  // Write the file
  const filepath = path.join(process.cwd(), 'exports', filename);
  XLSX.writeFile(workbook, filepath);
};

// Generate Excel file with multiple sheets and embedded charts
const generateExcelFileWithCharts = async (
  exportData: any,
  filename: string,
  categories: string[],
  startDate: Date,
  endDate: Date,
) => {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Analytics Exporter';
  workbook.created = new Date();

  const addSheetWithData = (name: string, rows: any[]) => {
    const sheet = workbook.addWorksheet(name.substring(0, 31));
    if (!rows || rows.length === 0) return sheet;
    const headers = Object.keys(rows[0]);
    sheet.addRow(headers);
    rows.forEach((r) => {
      sheet.addRow(headers.map((h) => (r as any)[h]));
    });
    sheet.columns = headers.map(() => ({ width: 20 }));
    return sheet;
  };

  // Metadata
  const meta = workbook.addWorksheet('Metadata');
  meta.addRows([
    ['Analytics Export Report'],
    ['Generated', new Date().toISOString()],
    ['Date Range', `${startDate.toISOString()} to ${endDate.toISOString()}`],
    ['Categories', categories.join(', ')],
  ]);

  if (exportData.users) addSheetWithData('Users', exportData.users);
  if (exportData.files) addSheetWithData('Files', exportData.files);
  if (exportData.folders) addSheetWithData('Folders', exportData.folders);
  if (exportData.shares) addSheetWithData('Shares', exportData.shares);
  if (exportData.activities) addSheetWithData('Activities', exportData.activities);

  const width = 800; const height = 400;
  let chartJSNodeCanvas: ChartJSNodeCanvas | null = null;
  try {
    chartJSNodeCanvas = new ChartJSNodeCanvas({ width, height, backgroundColour: 'white' });
  } catch (e) {
    chartJSNodeCanvas = null;
  }

  const addChartImage = async (sheet: ExcelJS.Worksheet, buffer: Buffer) => {
    const imageId = workbook.addImage({ buffer, extension: 'png' });
    sheet.addImage(imageId, { tl: { col: sheet.columnCount + 1, row: 2 }, ext: { width, height } });
  };

  if (chartJSNodeCanvas && exportData.activities && exportData.activities.length > 0) {
    try {
      const byDay: Record<string, { uploads: number; downloads: number; shares: number }> = {};
      for (const a of exportData.activities) {
        const day = (a.timestamp || '').slice(0, 10);
        if (!byDay[day]) byDay[day] = { uploads: 0, downloads: 0, shares: 0 };
        const act = (a.action || '').toLowerCase();
        if (act.includes('upload')) byDay[day].uploads++;
        else if (act.includes('download')) byDay[day].downloads++;
        else if (act.includes('share')) byDay[day].shares++;
      }
      const labels = Object.keys(byDay).sort();
      const uploads = labels.map((d) => byDay[d].uploads);
      const downloads = labels.map((d) => byDay[d].downloads);
      const shares = labels.map((d) => byDay[d].shares);
      const cfg = {
        type: 'line',
        data: { labels, datasets: [
          { label: 'Uploads', data: uploads, borderColor: '#10b981', backgroundColor: '#10b981' },
          { label: 'Downloads', data: downloads, borderColor: '#3b82f6', backgroundColor: '#3b82f6' },
          { label: 'Shares', data: shares, borderColor: '#8b5cf6', backgroundColor: '#8b5cf6' },
        ]},
        options: { responsive: false, plugins: { legend: { position: 'bottom' } } }
      } as any;
      const image = await chartJSNodeCanvas.renderToBuffer(cfg);
      const sheet = workbook.getWorksheet('Activities') || addSheetWithData('Activities', exportData.activities);
      await addChartImage(sheet, image);
    } catch {}
  }

  if (chartJSNodeCanvas && exportData.files && exportData.files.length > 0) {
    try {
      const counts: Record<string, number> = {};
      for (const f of exportData.files) {
        const t = (f.file_type || 'Unknown').split(';')[0];
        counts[t] = (counts[t] || 0) + 1;
      }
      const entries = Object.entries(counts).sort((a,b)=>b[1]-a[1]).slice(0,8);
      const labels = entries.map(e=>e[0]);
      const data = entries.map(e=>e[1]);
      const colors = ['#3b82f6','#10b981','#f59e0b','#ef4444','#8b5cf6','#14b8a6','#84cc16','#f97316'];
      const cfg = { type: 'pie', data: { labels, datasets: [{ data, backgroundColor: colors }] }, options: { responsive: false } } as any;
      const image = await chartJSNodeCanvas.renderToBuffer(cfg);
      const sheet = workbook.getWorksheet('Files') || addSheetWithData('Files', exportData.files);
      await addChartImage(sheet, image);
    } catch {}
  }

  if (chartJSNodeCanvas && exportData.users && exportData.activities) {
    try {
      const counts: Record<string, number> = {};
      for (const a of exportData.activities) {
        const name = a.user_name || a.user_email || 'Unknown';
        counts[name] = (counts[name] || 0) + 1;
      }
      const entries = Object.entries(counts).sort((a,b)=>b[1]-a[1]).slice(0,10);
      const labels = entries.map(e=>e[0]);
      const data = entries.map(e=>e[1]);
      const cfg = { type: 'bar', data: { labels, datasets: [{ label: 'Activities', data, backgroundColor: '#3b82f6' }] }, options: { responsive: false, plugins: { legend: { display: false } } } } as any;
      const image = await chartJSNodeCanvas.renderToBuffer(cfg);
      const sheet = workbook.getWorksheet('Users') || addSheetWithData('Users', exportData.users);
      await addChartImage(sheet, image);
    } catch {}
  }

  if (chartJSNodeCanvas && exportData.shares && exportData.shares.length > 0) {
    try {
      const counts: Record<string, number> = {};
      for (const s of exportData.shares) {
        const p = (s.permission || 'read').toString();
        counts[p] = (counts[p] || 0) + 1;
      }
      const labels = Object.keys(counts);
      const data = labels.map(l=>counts[l]);
      const cfg = { type: 'bar', data: { labels, datasets: [{ label: 'Shares', data, backgroundColor: '#10b981' }] }, options: { responsive: false, plugins: { legend: { display: false } } } } as any;
      const image = await chartJSNodeCanvas.renderToBuffer(cfg);
      const sheet = workbook.getWorksheet('Shares') || addSheetWithData('Shares', exportData.shares);
      await addChartImage(sheet, image);
    } catch {}
  }

  if (chartJSNodeCanvas && exportData.folders && exportData.folders.length > 0) {
    try {
      const counts: Record<string, number> = {};
      for (const f of exportData.folders) {
        const parent = f.parent_name || 'Root';
        counts[parent] = (counts[parent] || 0) + 1;
      }
      const entries = Object.entries(counts).sort((a,b)=>b[1]-a[1]).slice(0,10);
      const labels = entries.map(e=>e[0]);
      const data = entries.map(e=>e[1]);
      const cfg = { type: 'bar', data: { labels, datasets: [{ label: 'Folders', data, backgroundColor: '#f59e0b' }] }, options: { responsive: false, plugins: { legend: { display: false } } } } as any;
      const image = await chartJSNodeCanvas.renderToBuffer(cfg);
      const sheet = workbook.getWorksheet('Folders') || addSheetWithData('Folders', exportData.folders);
      await addChartImage(sheet, image);
    } catch {}
  }

  const filepath = path.join(process.cwd(), 'exports', filename);
  await workbook.xlsx.writeFile(filepath);
};


// Generate CSV files per category
const generateCSVFiles = async (
  exportData: any,
  baseFilename: string,
  categories: string[],
  startDate: Date,
  endDate: Date
): Promise<string> => {
  const zipFilename = `${baseFilename}.zip`;
  const zipPath = path.join(process.cwd(), 'exports', zipFilename);

  // Create a temporary directory for CSV files
  const tempDir = path.join(process.cwd(), 'exports', `temp-${baseFilename.replace(/[^a-z0-9]/gi, '_')}`);
  if (!fs.existsSync(tempDir)) {
    fs.mkdirSync(tempDir, { recursive: true });
  }

  const createdFiles: string[] = [];

  // Create metadata file
  const metadataContent = [
    '# Analytics Export Report',
    `# Generated: ${new Date().toISOString()}`,
    `# Date Range: ${startDate.toISOString()} to ${endDate.toISOString()}`,
    `# Categories: ${categories.join(', ')}`,
    '',
    '# Files in this export:'
  ].join('\n');

  let filesInfo = '';

  // Process each category into separate CSV files
  for (const [key, data] of Object.entries(exportData)) {
    if (Array.isArray(data)) {
      if (data.length > 0) {
        const csvFilename = `${key.replace(/[^a-zA-Z0-9]/g, '_')}.csv`;
        const csvPath = path.join(tempDir, csvFilename);

        // Generate CSV content
        const headers = Object.keys(data[0]);
        let csvContent = generateCSV(data, headers);

        // Add metadata header
        csvContent = [
          `# ${key.toUpperCase()}`,
          `# Generated: ${new Date().toISOString()}`,
          `# Records: ${data.length}`,
          '',
          csvContent
        ].join('\n');

        fs.writeFileSync(csvPath, csvContent, 'utf8');
        createdFiles.push(csvFilename);
        filesInfo += `${csvFilename} - ${data.length} records\n`;
      }
    } else if (typeof data === 'object') {
      // Handle nested objects (like fileAnalytics)
      for (const [subKey, subData] of Object.entries(data)) {
        if (Array.isArray(subData) && subData.length > 0) {
          const csvFilename = `${key}_${subKey}`.replace(/[^a-zA-Z0-9]/g, '_') + '.csv';
          const csvPath = path.join(tempDir, csvFilename);

          const headers = Object.keys(subData[0]);
          let csvContent = generateCSV(subData, headers);

          // Add metadata header
          csvContent = [
            `# ${key.toUpperCase()} - ${subKey.toUpperCase()}`,
            `# Generated: ${new Date().toISOString()}`,
            `# Records: ${subData.length}`,
            '',
            csvContent
          ].join('\n');

          fs.writeFileSync(csvPath, csvContent, 'utf8');
          createdFiles.push(csvFilename);
          filesInfo += `${csvFilename} - ${subData.length} records\n`;
        }
      }
    }
  }

  // Write metadata file
  const metadataPath = path.join(tempDir, 'README.txt');
  fs.writeFileSync(metadataPath, metadataContent + '\n' + filesInfo, 'utf8');
  createdFiles.push('README.txt');

  // Create ZIP file
  const output = fs.createWriteStream(zipPath);
  const archive = archiver('zip', { zlib: { level: 9 } });

  return new Promise((resolve, reject) => {
    output.on('close', () => {
      // Clean up temporary directory
      fs.rmSync(tempDir, { recursive: true, force: true });
      console.log(`CSV files zipped successfully: ${zipFilename}`);
      resolve(zipFilename);
    });

    archive.on('error', (err) => {
      reject(err);
    });

    archive.pipe(output);
    archive.directory(tempDir, false);
    archive.finalize();
  });
};

// Generate custom filename based on user preferences
const generateCustomFilename = (
  categories: string[],
  startDate: Date,
  endDate: Date,
  timeRange: string,
  format: string,
  filenameOptions?: any
): string => {
  const parts: string[] = [];

  // Add custom filename or default prefix
  if (filenameOptions?.customFilename?.trim()) {
    parts.push(filenameOptions.customFilename.trim().replace(/[^a-z0-9]/gi, '_'));
  } else {
    parts.push('analytics-export');
  }

  // Add categories if enabled (default true)
  if (filenameOptions?.includeCategories !== false && categories.length > 0) {
    if (categories.length <= 2) {
      const categoryNames = categories.map(cat => cat.replace(/[^a-z0-9]/gi, '_').toLowerCase());
      parts.push(categoryNames.join('_'));
    } else {
      parts.push(`${categories.length}_categories`);
    }
  }

  // Add time range if enabled (default true)
  if (filenameOptions?.includeTimeRange !== false) {
    if (timeRange === 'custom') {
      const startStr = startDate.toISOString().split('T')[0];
      const endStr = endDate.toISOString().split('T')[0];
      parts.push(`${startStr}_to_${endStr}`);
    } else {
      parts.push(timeRange.replace(/[^a-z0-9]/gi, '_').toLowerCase());
    }
  }

  // Add timestamp if enabled (default true)
  if (filenameOptions?.includeTimestamp !== false) {
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-').replace('T', '_').slice(0, 19);
    parts.push(timestamp);
  }

  const baseFilename = parts.join('_');
  const extension = format === 'excel' ? 'xlsx' : 'zip';

  // Ensure filename is not too long (limit to 200 chars before extension)
  const maxLength = 200;
  if (baseFilename.length > maxLength) {
    const truncated = baseFilename.substring(0, maxLength);
    return `${truncated}.${extension}`;
  }

  return `${baseFilename}.${extension}`;
};

// Generate export file
const generateExportFile = async (
  exportData: any,
  format: string,
  categories: string[],
  startDate: Date,
  endDate: Date,
  timeRange: string,
  filenameOptions?: any
): Promise<string> => {
  // Generate custom filename
  const filename = generateCustomFilename(categories, startDate, endDate, timeRange, format, filenameOptions);

  // Ensure exports directory exists
  const exportsDir = path.join(process.cwd(), 'exports');
  if (!fs.existsSync(exportsDir)) {
    fs.mkdirSync(exportsDir, { recursive: true });
  }

  switch (format) {
    case 'excel':
      await generateExcelFileWithCharts(exportData, filename, categories, startDate, endDate);
      console.log("Excel file written successfully:", filename);
      return filename;

    case 'csv':
    default:
      // For CSV, we need the filename without extension since generateCSVFiles adds .zip
      const baseFilename = filename.replace('.zip', '');
      const zipFilename = await generateCSVFiles(exportData, baseFilename, categories, startDate, endDate);
      console.log("CSV files zipped successfully:", zipFilename);
      return zipFilename;
  }
};

// Process export asynchronously
const processExportAsync = async (
  taskId: string,
  categories: string[],
  startDate: Date,
  endDate: Date,
  format: string,
  timeRange: string,
  userId: string,
  filenameOptions?: any
) => {
  try {
    const task = exportTasks.get(taskId);
    if (!task) return;

    // Update progress
    task.progress = 10;
    exportTasks.set(taskId, task);

    // Generate data
    const exportData = await generateExportData(categories, startDate, endDate);
    task.progress = 70;
    exportTasks.set(taskId, task);

    // Generate file
    const filename = await generateExportFile(exportData, format, categories, startDate, endDate, timeRange, filenameOptions);
    task.progress = 90;
    exportTasks.set(taskId, task);

    // Complete
    task.status = 'completed';
    task.progress = 100;
    task.downloadUrl = `/api/admin/analytics/download/${filename}`;
    exportTasks.set(taskId, task);

  } catch (error) {
    const task = exportTasks.get(taskId);
    if (task) {
      task.status = 'failed';
      task.error = error instanceof Error ? error.message : 'Unknown error';
      exportTasks.set(taskId, task);
    }
  }
};

// Get export task status
export const handleGetExportStatus = async (req: Request, res: Response) => {
  try {
    const user = getCurrentUser(req);
    if (!user || user.role !== 'admin') {
      return res.status(403).json({ error: "Admin access required" });
    }

    const { taskId } = req.params;
    const task = exportTasks.get(taskId);

    if (!task) {
      return res.status(404).json({ error: "Task not found" });
    }

    if (task.userId !== user.id) {
      return res.status(403).json({ error: "Access denied" });
    }

    res.json({
      status: task.status,
      progress: task.progress,
      downloadUrl: task.downloadUrl,
      error: task.error
    });

  } catch (error) {
    console.error("Get export status error:", error);
    res.status(500).json({ error: "Failed to get task status" });
  }
};

// Download export file
export const handleDownloadExport = async (req: Request, res: Response) => {
  try {
    console.log("Download request received");
    console.log("Headers:", req.headers);
    console.log("Params:", req.params);

    const user = getCurrentUser(req);
    console.log("Current user:", user?.email || "none");

    if (!user || user.role !== 'admin') {
      console.log("Access denied - user role:", user?.role);
      return res.status(403).json({ error: "Admin access required" });
    }

    const { filename } = req.params;

    // Security check: ensure filename doesn't contain path traversal
    if (filename.includes('..') || filename.includes('/') || filename.includes('\\')) {
      console.log("Invalid filename detected:", filename);
      return res.status(400).json({ error: "Invalid filename" });
    }

    const filepath = path.join(process.cwd(), 'exports', filename);

    console.log("Download request for:", filename);
    console.log("Full filepath:", filepath);
    console.log("File exists:", fs.existsSync(filepath));

    if (!fs.existsSync(filepath)) {
      const availableFiles = fs.readdirSync(path.join(process.cwd(), 'exports'));
      console.log("Available files in exports:", availableFiles);
      return res.status(404).json({
        error: "File not found",
        availableFiles,
        requestedFile: filename
      });
    }

    try {
      // Get file stats for additional info
      const stats = fs.statSync(filepath);
      console.log("File size:", stats.size);
      console.log("File modified:", stats.mtime);

      // Set proper headers for file download
      const extension = path.extname(filename).toLowerCase();
      let contentType = 'application/octet-stream'; // default

      switch (extension) {
        case '.csv':
          contentType = 'text/csv';
          break;
        case '.xlsx':
          contentType = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
          break;
        case '.zip':
          contentType = 'application/zip';
          break;
      }

      res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
      res.setHeader('Content-Type', contentType);
      res.setHeader('Content-Length', stats.size.toString());

      // Use res.sendFile with absolute path
      const absolutePath = path.resolve(filepath);
      console.log("Serving file from absolute path:", absolutePath);

      res.sendFile(absolutePath, (err) => {
        if (err) {
          console.error("SendFile error:", err);
          if (!res.headersSent) {
            res.status(500).json({
              error: "Download failed",
              details: err.message
            });
          }
        } else {
          console.log("File download successful:", filename);
        }
      });
    } catch (fileError) {
      console.error("File operation error:", fileError);
      return res.status(500).json({
        error: "File access error",
        details: fileError.message
      });
    }

  } catch (error) {
    console.error("Download export error:", error);
    res.status(500).json({
      error: "Download failed",
      details: error instanceof Error ? error.message : "Unknown error"
    });
  }
};
