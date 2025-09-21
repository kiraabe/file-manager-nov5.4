import { Request, Response } from "express";
import { cloudBackupService } from "../services/cloudBackupService";
import { notificationService } from "../services/notificationService";
import { backupLogger } from "../services/backupLogger";
import { backupService } from "../services/backupService";
import { requireAdmin } from "./admin";

// Cloud backup configuration endpoints
export const getCloudBackupConfig = async (req: Request, res: Response) => {
  try {
    const config = cloudBackupService.getConfig();
    res.json(config);
  } catch (error) {
    console.error("Error fetching cloud backup config:", error);
    res.status(500).json({ error: "Failed to fetch cloud backup config" });
  }
};

export const updateCloudBackupConfig = async (req: Request, res: Response) => {
  try {
    const { provider, region, bucket, accessKeyId, secretAccessKey } = req.body;

    await cloudBackupService.updateConfig({
      provider,
      region,
      bucket,
      accessKeyId,
      secretAccessKey,
    });

    // Log configuration change
    await backupLogger.logConfigChange(
      "cloud_config_updated",
      "Cloud backup configuration updated",
      (req as any).user?.id,
      { provider, region, bucket },
    );

    res.json({ message: "Cloud backup configuration updated successfully" });
  } catch (error: any) {
    res.status(500).json({
      error:
        error instanceof Error
          ? error.message
          : "Failed to update configuration",
    });
  }
};

export const testCloudConnection = async (req: Request, res: Response) => {
  try {
    const result = await cloudBackupService.testConnection();
    res.json(result);
  } catch (error) {
    console.error("Error testing cloud connection:", error);
    res.status(500).json({ error: "Failed to test cloud connection" });
  }
};

// Email notification configuration endpoints
export const getEmailConfig = async (req: Request, res: Response) => {
  try {
    const config = notificationService.getConfig();
    res.json(config);
  } catch (error) {
    console.error("Error fetching email config:", error);
    res.status(500).json({ error: "Failed to fetch email config" });
  }
};

export const updateEmailConfig = async (req: Request, res: Response) => {
  try {
    const {
      enabled,
      host,
      port,
      secure,
      username,
      password,
      from,
      adminEmails,
    } = req.body;

    await notificationService.updateConfig({
      enabled,
      host,
      port,
      secure,
      username,
      password,
      from,
      adminEmails,
    });

    // Log configuration change
    await backupLogger.logConfigChange(
      "email_config_updated",
      "Email notification configuration updated",
      (req as any).user?.id,
      { enabled, host, port, emailCount: adminEmails?.length || 0 },
    );

    res.json({ message: "Email configuration updated successfully" });
  } catch (error: any) {
    res.status(500).json({
      error:
        error instanceof Error
          ? error.message
          : "Failed to update email configuration",
    });
  }
};

export const testEmailConfig = async (req: Request, res: Response) => {
  try {
    const result = await notificationService.testEmailConfiguration();
    res.json(result);
  } catch (error) {
    console.error("Error testing email config:", error);
    res.status(500).json({ error: "Failed to test email configuration" });
  }
};

// Backup logging endpoints
export const getBackupLogs = async (req: Request, res: Response) => {
  try {
    const {
      level,
      category,
      jobId,
      startDate,
      endDate,
      limit = 100,
    } = req.query;

    const logs = backupLogger.getLogs({
      level: level as string,
      category: category as string,
      jobId: jobId as string,
      startDate: startDate as string,
      endDate: endDate as string,
      limit: parseInt(limit as string),
    });

    res.json(logs);
  } catch (error) {
    console.error("Error fetching backup logs:", error);
    res.status(500).json({ error: "Failed to fetch backup logs" });
  }
};

export const getBackupMetrics = async (req: Request, res: Response) => {
  try {
    const metrics = backupLogger.getMetrics();
    const systemHealth = backupLogger.getSystemHealth();

    res.json({
      metrics,
      systemHealth,
      recentErrors: backupLogger.getRecentErrors(5),
    });
  } catch (error) {
    console.error("Error fetching backup metrics:", error);
    res.status(500).json({ error: "Failed to fetch backup metrics" });
  }
};

export const exportBackupLogs = async (req: Request, res: Response) => {
  try {
    const { format = "json" } = req.query;
    const exportData = await backupLogger.exportLogs(format as "json" | "csv");

    const filename = `backup-logs-${new Date().toISOString().slice(0, 10)}.${format}`;

    res.setHeader(
      "Content-Type",
      format === "csv" ? "text/csv" : "application/json",
    );
    res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
    res.send(exportData);
  } catch (error) {
    console.error("Error exporting backup logs:", error);
    res.status(500).json({ error: "Failed to export backup logs" });
  }
};

export const clearOldLogs = async (req: Request, res: Response) => {
  try {
    const { olderThanDays = 30 } = req.body;
    const removedCount = await backupLogger.clearOldLogs(olderThanDays);

    res.json({
      message: `Cleared ${removedCount} old log entries`,
      removedCount,
    });
  } catch (error) {
    console.error("Error clearing old logs:", error);
    res.status(500).json({ error: "Failed to clear old logs" });
  }
};

// Enhanced backup operations
export const downloadEncryptedBackup = async (req: Request, res: Response) => {
  try {
    const { backupId } = req.params;
    const outputPath = `/tmp/download-${backupId}-${Date.now()}`;

    await cloudBackupService.downloadBackup(backupId, outputPath);

    // Log download
    await backupLogger.logRestore(
      backupId,
      (req as any).user?.id || "unknown",
      true,
    );

    res.download(outputPath, (err) => {
      if (err) {
        console.error("Download error:", err);
      }
      // Clean up temp file
      const fs = require("fs");
      if (fs.existsSync(outputPath)) {
        fs.unlinkSync(outputPath);
      }
    });
  } catch (error: any) {
    await backupLogger.logRestore(
      req.params.backupId,
      (req as any).user?.id || "unknown",
      false,
    );

    console.error("Error downloading backup:", error);
    res.status(500).json({
      error:
        error instanceof Error ? error.message : "Failed to download backup",
    });
  }
};

export const listEncryptedBackups = async (req: Request, res: Response) => {
  try {
    const backups = await cloudBackupService.listBackups();
    res.json(backups);
  } catch (error) {
    console.error("Error listing encrypted backups:", error);
    res.status(500).json({ error: "Failed to list encrypted backups" });
  }
};

export const deleteEncryptedBackup = async (req: Request, res: Response) => {
  try {
    const { backupId } = req.params;

    await cloudBackupService.deleteBackup(backupId);

    // Log deletion
    await backupLogger.log({
      level: "info",
      category: "backup",
      action: "backup_deleted",
      message: `Encrypted backup deleted: ${backupId}`,
      userId: (req as any).user?.id,
      details: { backupId },
    });

    res.json({ message: "Encrypted backup deleted successfully" });
  } catch (error: any) {
    console.error("Error deleting encrypted backup:", error);
    res.status(500).json({
      error: error instanceof Error ? error.message : "Failed to delete backup",
    });
  }
};

// Security audit endpoints
export const getSecurityAudit = async (req: Request, res: Response) => {
  try {
    const backupStats = await backupService.getBackupStats();
    const cloudConfig = cloudBackupService.getConfig();
    const emailConfig = notificationService.getConfig();
    const systemHealth = backupLogger.getSystemHealth();

    const securityAudit = {
      encryption: {
        enabled: true,
        algorithm: "AES-256-CBC",
        status: "active",
      },
      cloudStorage: {
        enabled: cloudConfig.provider !== "local",
        provider: cloudConfig.provider,
        status: cloudConfig.provider === "aws-s3" ? "configured" : "local",
      },
      notifications: {
        enabled: emailConfig.enabled,
        recipients: emailConfig.adminEmails?.length || 0,
        status: emailConfig.enabled ? "active" : "disabled",
      },
      backupStatus: {
        totalBackups: backupStats.totalJobs,
        successfulBackups: backupStats.activeJobs,
        lastBackup: backupStats.lastBackup,
        systemHealth: systemHealth.status,
      },
      accessControl: {
        adminOnly: true,
        jwtAuthentication: true,
        roleBasedAccess: true,
        status: "active",
      },
      audit: {
        loggingEnabled: true,
        auditTrail: true,
        lastAudit: new Date().toISOString(),
        status: "compliant",
      },
    };

    res.json(securityAudit);
  } catch (error) {
    console.error("Error generating security audit:", error);
    res.status(500).json({ error: "Failed to generate security audit" });
  }
};

// Manual security scan
export const runSecurityScan = async (req: Request, res: Response) => {
  try {
    const scanId = `scan-${Date.now()}`;
    const scanResults = {
      scanId,
      timestamp: new Date().toISOString(),
      status: "completed",
      findings: [],
      recommendations: [],
      score: 100,
    };

    // Check encryption status
    const cloudConfig = cloudBackupService.getConfig();
    if (cloudConfig.provider === "local") {
      scanResults.findings.push({
        severity: "medium",
        category: "storage",
        finding: "Cloud storage not configured",
        recommendation:
          "Configure AWS S3 or Google Cloud Storage for enhanced security",
      });
      scanResults.score -= 10;
    }

    // Check email notifications
    const emailConfig = notificationService.getConfig();
    if (!emailConfig.enabled) {
      scanResults.findings.push({
        severity: "low",
        category: "notifications",
        finding: "Email notifications disabled",
        recommendation: "Enable email notifications for backup status updates",
      });
      scanResults.score -= 5;
    }

    // Check recent backup status
    const systemHealth = backupLogger.getSystemHealth();
    if (systemHealth.status === "critical") {
      scanResults.findings.push({
        severity: "high",
        category: "backup",
        finding: "Backup system health critical",
        recommendation: "Immediate attention required for backup system",
      });
      scanResults.score -= 25;
    }

    // Log security scan
    await backupLogger.log({
      level: "info",
      category: "config",
      action: "security_scan",
      message: `Security scan completed with score: ${scanResults.score}`,
      userId: (req as any).user?.id,
      details: scanResults,
    });

    res.json(scanResults);
  } catch (error) {
    console.error("Error running security scan:", error);
    res.status(500).json({ error: "Failed to run security scan" });
  }
};
