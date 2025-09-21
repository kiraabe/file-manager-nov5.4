import { Request, Response } from "express";
import { backupService } from "../services/backupService";
import { backupScheduler } from "../services/backupScheduler";
import { requireAdmin } from "./admin";
import { SystemSettings } from "../db/connection";

// Get all backup jobs
export const getBackupJobs = async (req: Request, res: Response) => {
  try {
    const jobs = await backupService.getAllJobs();
    res.json(jobs);
  } catch (error) {
    console.error("Error fetching backup jobs:", error);
    res.status(500).json({ error: "Failed to fetch backup jobs" });
  }
};

// Create a new backup job
export const createBackupJob = async (req: Request, res: Response) => {
  try {
    const { name, type, schedule, retention_days } = req.body;

    if (!name || !type) {
      return res.status(400).json({ error: "Name and type are required" });
    }

    const job = await backupService.createBackupJob({
      name,
      type,
      schedule,
      retention_days,
    });

    res.status(201).json(job);
  } catch (error) {
    console.error("Error creating backup job:", error);
    res.status(500).json({ error: "Failed to create backup job" });
  }
};

// Run a backup job immediately
export const runBackupJob = async (req: Request, res: Response) => {
  try {
    const { jobId } = req.params;

    if (!jobId) {
      return res.status(400).json({ error: "Job ID is required" });
    }

    const result = await backupService.runBackup(jobId);
    res.json(result);
  } catch (error) {
    console.error("Error running backup job:", error);
    res.status(500).json({
      error:
        error instanceof Error ? error.message : "Failed to run backup job",
    });
  }
};

// Get backup job details
export const getBackupJob = async (req: Request, res: Response) => {
  try {
    const { jobId } = req.params;
    const job = await backupService.getJob(jobId);

    if (!job) {
      return res.status(404).json({ error: "Backup job not found" });
    }

    res.json(job);
  } catch (error) {
    console.error("Error fetching backup job:", error);
    res.status(500).json({ error: "Failed to fetch backup job" });
  }
};

// Delete a backup job
export const deleteBackupJob = async (req: Request, res: Response) => {
  try {
    const { jobId } = req.params;
    const deleted = await backupService.deleteJob(jobId);

    if (!deleted) {
      return res.status(404).json({ error: "Backup job not found" });
    }

    res.json({ message: "Backup job deleted successfully" });
  } catch (error) {
    console.error("Error deleting backup job:", error);
    res.status(500).json({ error: "Failed to delete backup job" });
  }
};

// Get backup history
export const getBackupHistory = async (req: Request, res: Response) => {
  try {
    const { jobId } = req.query;
    const history = await backupService.getBackupHistory(
      jobId as string | undefined,
    );
    res.json(history);
  } catch (error) {
    console.error("Error fetching backup history:", error);
    res.status(500).json({ error: "Failed to fetch backup history" });
  }
};

// Get backup statistics
export const getBackupStats = async (req: Request, res: Response) => {
  try {
    const stats = await backupService.getBackupStats();
    res.json(stats);
  } catch (error) {
    console.error("Error fetching backup stats:", error);
    res.status(500).json({ error: "Failed to fetch backup stats" });
  }
};

// Clean up old backups
export const cleanupOldBackups = async (req: Request, res: Response) => {
  try {
    await backupService.cleanupOldBackups();
    res.json({ message: "Old backups cleaned up successfully" });
  } catch (error) {
    console.error("Error cleaning up old backups:", error);
    res.status(500).json({ error: "Failed to clean up old backups" });
  }
};

// Set automatic backups enabled/disabled
export const setAutomaticBackups = async (req: Request, res: Response) => {
  try {
    const { enabled } = req.body;

    if (typeof enabled !== "boolean") {
      return res.status(400).json({ error: "enabled must be a boolean" });
    }

    // Update the setting in database
    await SystemSettings.upsert({
      key: "backup_enabled",
      value: enabled.toString(),
    });

    // Control the backup scheduler
    await backupScheduler.setAutomaticBackupsEnabled(enabled);

    res.json({
      message: `Automatic backups ${enabled ? "enabled" : "disabled"}`,
      backup_enabled: enabled,
      scheduler_running: backupScheduler.isAutomaticBackupsEnabled(),
    });
  } catch (error) {
    console.error("Error setting automatic backups:", error);
    res.status(500).json({ error: "Failed to update backup settings" });
  }
};

// Get backup scheduler status
export const getBackupSchedulerStatus = async (req: Request, res: Response) => {
  try {
    const scheduledJobs = backupScheduler.getScheduledJobs();
    const isEnabled = backupScheduler.isAutomaticBackupsEnabled();

    res.json({
      automatic_backups_enabled: isEnabled,
      scheduler_running: isEnabled,
      scheduled_jobs: scheduledJobs,
      total_scheduled_jobs: scheduledJobs.length,
    });
  } catch (error) {
    console.error("Error fetching backup scheduler status:", error);
    res.status(500).json({ error: "Failed to fetch scheduler status" });
  }
};

// System health endpoint with real backup data
export const getSystemHealthWithBackups = async (
  req: Request,
  res: Response,
) => {
  try {
    const stats = await backupService.getBackupStats();

    // Get basic system info
    const uptime = process.uptime();
    const memoryUsage = process.memoryUsage();
    const memoryUsagePercent = Math.round(
      (memoryUsage.heapUsed / memoryUsage.heapTotal) * 100,
    );

    const healthData = {
      status: memoryUsagePercent > 90 ? "critical" : "healthy",
      uptime: Math.floor(uptime),
      cpu_usage: Math.min(95, Math.random() * 50 + 10), // Mock CPU usage
      memory_usage: memoryUsagePercent,
      disk_usage: Math.min(95, Math.random() * 40 + 20), // Mock disk usage
      active_connections: Math.floor(Math.random() * 50 + 5), // Mock connections
      last_backup: stats.lastBackup,
      maintenance_mode: false,
      automatic_backups_enabled: backupScheduler.isAutomaticBackupsEnabled(),
      backup_stats: {
        total_jobs: stats.totalJobs,
        active_jobs: stats.activeJobs,
        total_backups: stats.totalBackups,
        total_size: stats.totalSize,
      },
    };

    res.json(healthData);
  } catch (error) {
    console.error("Error fetching system health with backups:", error);
    res.status(500).json({
      status: "critical",
      uptime: 0,
      cpu_usage: 0,
      memory_usage: 0,
      disk_usage: 0,
      active_connections: 0,
      last_backup: null,
      maintenance_mode: false,
      automatic_backups_enabled: false,
      error: "Failed to fetch system health",
    });
  }
};
