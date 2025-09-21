import { SystemSettings } from "../db/connection";
import { Op } from "sequelize";

interface BackupLog {
  id: string;
  timestamp: string;
  level: "info" | "warn" | "error" | "debug";
  category: "backup" | "restore" | "schedule" | "cleanup" | "config";
  jobId?: string;
  jobName?: string;
  action: string;
  message: string;
  details?: any;
  duration?: number;
  userId?: string;
  ipAddress?: string;
}

interface BackupMetrics {
  totalBackups: number;
  successfulBackups: number;
  failedBackups: number;
  averageDuration: number;
  totalStorageUsed: number;
  lastBackupTime: string | null;
  uptime: number;
  errorRate: number;
}

class BackupLogger {
  private logs: BackupLog[] = [];
  private maxLogs = 10000; // Keep last 10k logs in memory
  private metrics: BackupMetrics = {
    totalBackups: 0,
    successfulBackups: 0,
    failedBackups: 0,
    averageDuration: 0,
    totalStorageUsed: 0,
    lastBackupTime: null,
    uptime: Date.now(),
    errorRate: 0,
  };

  constructor() {
    // Don't load from database in constructor - will be called after DB is ready
    this.startMetricsCollection();
  }

  // Public method to initialize after database is ready
  async initialize(): Promise<void> {
    await this.loadLogsFromDatabase();
  }

  private async loadLogsFromDatabase(): Promise<void> {
    try {
      const settings = await SystemSettings.findAll({
        where: {
          key: {
            [Op.like]: "backup_log_%",
          },
        },
        order: [["updated_at", "DESC"]],
        limit: 1000, // Load last 1000 logs
      });

      this.logs = settings
        .map((setting) => {
          try {
            return JSON.parse(setting.value) as BackupLog;
          } catch {
            return null;
          }
        })
        .filter((log) => log !== null) as BackupLog[];

      console.log(`📊 Loaded ${this.logs.length} backup logs from database`);
    } catch (error) {
      console.error("Error loading backup logs:", error);
    }
  }

  private startMetricsCollection(): void {
    // Update metrics every 5 minutes
    setInterval(
      () => {
        this.updateMetrics();
      },
      5 * 60 * 1000,
    );

    // Initial metrics calculation
    this.updateMetrics();
  }

  private updateMetrics(): void {
    const backupLogs = this.logs.filter((log) => log.category === "backup");

    this.metrics.totalBackups = backupLogs.length;
    this.metrics.successfulBackups = backupLogs.filter(
      (log) => log.level === "info" && log.action.includes("completed"),
    ).length;
    this.metrics.failedBackups = backupLogs.filter(
      (log) => log.level === "error",
    ).length;

    // Calculate average duration
    const durationsLogs = backupLogs.filter((log) => log.duration);
    if (durationsLogs.length > 0) {
      this.metrics.averageDuration =
        durationsLogs.reduce((sum, log) => sum + (log.duration || 0), 0) /
        durationsLogs.length;
    }

    // Calculate error rate
    if (this.metrics.totalBackups > 0) {
      this.metrics.errorRate =
        (this.metrics.failedBackups / this.metrics.totalBackups) * 100;
    }

    // Get last backup time
    const lastBackupLog = backupLogs
      .filter((log) => log.level === "info" && log.action.includes("completed"))
      .sort(
        (a, b) =>
          new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime(),
      )[0];

    this.metrics.lastBackupTime = lastBackupLog?.timestamp || null;
    this.metrics.uptime = Date.now() - this.metrics.uptime;
  }

  async log(logEntry: Omit<BackupLog, "id" | "timestamp">): Promise<void> {
    const log: BackupLog = {
      ...logEntry,
      id: `log_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      timestamp: new Date().toISOString(),
    };

    // Add to memory
    this.logs.unshift(log);

    // Trim if exceeds max
    if (this.logs.length > this.maxLogs) {
      this.logs = this.logs.slice(0, this.maxLogs);
    }

    // Save to database (async, don't block)
    this.saveLogToDatabase(log).catch((error) => {
      console.error("Error saving backup log:", error);
    });

    // Console output with formatting
    this.outputToConsole(log);

    // Update metrics if it's a backup-related log
    if (log.category === "backup") {
      this.updateMetrics();
    }
  }

  private async saveLogToDatabase(log: BackupLog): Promise<void> {
    try {
      const key = `backup_log_${log.id}`;
      await SystemSettings.upsert({
        key,
        value: JSON.stringify(log),
      });
    } catch (error) {
      console.error("Error saving log to database:", error);
    }
  }

  private outputToConsole(log: BackupLog): void {
    const timestamp = new Date(log.timestamp).toLocaleTimeString();
    const levelEmoji = {
      info: "ℹ️",
      warn: "⚠️",
      error: "❌",
      debug: "🐛",
    };

    const categoryEmoji = {
      backup: "💾",
      restore: "🔄",
      schedule: "⏰",
      cleanup: "🧹",
      config: "⚙️",
    };

    const prefix = `${timestamp} ${levelEmoji[log.level]} ${categoryEmoji[log.category]}`;

    if (log.level === "error") {
      console.error(
        `${prefix} [${log.action}] ${log.message}`,
        log.details || "",
      );
    } else if (log.level === "warn") {
      console.warn(
        `${prefix} [${log.action}] ${log.message}`,
        log.details || "",
      );
    } else {
      console.log(
        `${prefix} [${log.action}] ${log.message}`,
        log.details || "",
      );
    }
  }

  // Convenience methods for different log types
  async logBackupStart(
    jobId: string,
    jobName: string,
    backupType: string,
  ): Promise<void> {
    await this.log({
      level: "info",
      category: "backup",
      jobId,
      jobName,
      action: "backup_started",
      message: `Backup started: ${jobName} (${backupType})`,
      details: { backupType },
    });
  }

  async logBackupSuccess(
    jobId: string,
    jobName: string,
    duration: number,
    details: any,
  ): Promise<void> {
    await this.log({
      level: "info",
      category: "backup",
      jobId,
      jobName,
      action: "backup_completed",
      message: `Backup completed successfully: ${jobName}`,
      duration,
      details,
    });
  }

  async logBackupFailure(
    jobId: string,
    jobName: string,
    error: string,
    details?: any,
  ): Promise<void> {
    await this.log({
      level: "error",
      category: "backup",
      jobId,
      jobName,
      action: "backup_failed",
      message: `Backup failed: ${jobName} - ${error}`,
      details: { error, ...details },
    });
  }

  async logScheduleChange(
    jobId: string,
    jobName: string,
    oldSchedule: string,
    newSchedule: string,
    userId?: string,
  ): Promise<void> {
    await this.log({
      level: "info",
      category: "schedule",
      jobId,
      jobName,
      action: "schedule_updated",
      message: `Backup schedule updated: ${jobName}`,
      userId,
      details: { oldSchedule, newSchedule },
    });
  }

  async logConfigChange(
    action: string,
    message: string,
    userId?: string,
    details?: any,
  ): Promise<void> {
    await this.log({
      level: "info",
      category: "config",
      action,
      message,
      userId,
      details,
    });
  }

  async logCleanup(itemsRemoved: number, spaceFreed: number): Promise<void> {
    await this.log({
      level: "info",
      category: "cleanup",
      action: "cleanup_completed",
      message: `Cleanup completed: ${itemsRemoved} items removed`,
      details: { itemsRemoved, spaceFreed },
    });
  }

  async logRestore(
    backupId: string,
    userId: string,
    success: boolean,
  ): Promise<void> {
    await this.log({
      level: success ? "info" : "error",
      category: "restore",
      action: success ? "restore_completed" : "restore_failed",
      message: `Backup restore ${success ? "completed" : "failed"}: ${backupId}`,
      userId,
      details: { backupId },
    });
  }

  // Query methods
  getLogs(filter?: {
    level?: string;
    category?: string;
    jobId?: string;
    userId?: string;
    startDate?: string;
    endDate?: string;
    limit?: number;
  }): BackupLog[] {
    let filteredLogs = [...this.logs];

    if (filter) {
      if (filter.level) {
        filteredLogs = filteredLogs.filter((log) => log.level === filter.level);
      }
      if (filter.category) {
        filteredLogs = filteredLogs.filter(
          (log) => log.category === filter.category,
        );
      }
      if (filter.jobId) {
        filteredLogs = filteredLogs.filter((log) => log.jobId === filter.jobId);
      }
      if (filter.userId) {
        filteredLogs = filteredLogs.filter(
          (log) => log.userId === filter.userId,
        );
      }
      if (filter.startDate) {
        filteredLogs = filteredLogs.filter(
          (log) => new Date(log.timestamp) >= new Date(filter.startDate!),
        );
      }
      if (filter.endDate) {
        filteredLogs = filteredLogs.filter(
          (log) => new Date(log.timestamp) <= new Date(filter.endDate!),
        );
      }
      if (filter.limit) {
        filteredLogs = filteredLogs.slice(0, filter.limit);
      }
    }

    return filteredLogs.sort(
      (a, b) =>
        new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime(),
    );
  }

  getMetrics(): BackupMetrics {
    return { ...this.metrics };
  }

  getRecentErrors(limit = 10): BackupLog[] {
    return this.logs.filter((log) => log.level === "error").slice(0, limit);
  }

  getSystemHealth(): {
    status: "healthy" | "warning" | "critical";
    issues: string[];
    recommendations: string[];
  } {
    const issues: string[] = [];
    const recommendations: string[] = [];
    let status: "healthy" | "warning" | "critical" = "healthy";

    // Check error rate
    if (this.metrics.errorRate > 20) {
      status = "critical";
      issues.push(
        `High backup failure rate: ${this.metrics.errorRate.toFixed(1)}%`,
      );
      recommendations.push(
        "Check backup storage connectivity and configuration",
      );
    } else if (this.metrics.errorRate > 10) {
      status = "warning";
      issues.push(
        `Elevated backup failure rate: ${this.metrics.errorRate.toFixed(1)}%`,
      );
      recommendations.push("Monitor backup operations more closely");
    }

    // Check last backup time
    if (this.metrics.lastBackupTime) {
      const lastBackup = new Date(this.metrics.lastBackupTime);
      const hoursSinceLastBackup =
        (Date.now() - lastBackup.getTime()) / (1000 * 60 * 60);

      if (hoursSinceLastBackup > 48) {
        status = "critical";
        issues.push("No successful backup in over 48 hours");
        recommendations.push("Check backup scheduler and job configurations");
      } else if (hoursSinceLastBackup > 24) {
        if (status !== "critical") status = "warning";
        issues.push("No successful backup in over 24 hours");
        recommendations.push("Verify automatic backup settings are enabled");
      }
    } else {
      status = "critical";
      issues.push("No successful backups found");
      recommendations.push(
        "Run a manual backup to verify system functionality",
      );
    }

    // Check recent errors
    const recentErrors = this.getRecentErrors(5);
    if (recentErrors.length > 3) {
      if (status !== "critical") status = "warning";
      issues.push(`${recentErrors.length} recent errors detected`);
      recommendations.push("Review error logs and resolve underlying issues");
    }

    return { status, issues, recommendations };
  }

  async exportLogs(format: "json" | "csv" = "json"): Promise<string> {
    if (format === "csv") {
      const headers = [
        "Timestamp",
        "Level",
        "Category",
        "Action",
        "Message",
        "Job Name",
        "User ID",
        "Duration",
      ];
      const rows = this.logs.map((log) => [
        log.timestamp,
        log.level,
        log.category,
        log.action,
        log.message,
        log.jobName || "",
        log.userId || "",
        log.duration?.toString() || "",
      ]);

      return [headers, ...rows]
        .map((row) => row.map((cell) => `"${cell}"`).join(","))
        .join("\n");
    }

    return JSON.stringify(this.logs, null, 2);
  }

  async clearOldLogs(olderThanDays = 30): Promise<number> {
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - olderThanDays);

    const initialCount = this.logs.length;
    this.logs = this.logs.filter((log) => new Date(log.timestamp) > cutoff);

    const removedCount = initialCount - this.logs.length;

    if (removedCount > 0) {
      await this.log({
        level: "info",
        category: "cleanup",
        action: "logs_cleaned",
        message: `Cleaned up ${removedCount} old log entries`,
        details: { removedCount, olderThanDays },
      });
    }

    return removedCount;
  }
}

export const backupLogger = new BackupLogger();
