import { exec } from "child_process";
import { promisify } from "util";
import * as fs from "fs";
import * as path from "path";
import { sequelize } from "../db/connection";

const execAsync = promisify(exec);

export interface BackupJob {
  id: string;
  name: string;
  type: "full" | "incremental" | "database" | "files";
  schedule: string;
  status: "pending" | "running" | "completed" | "failed";
  last_run: string | null;
  next_run: string | null;
  size: number;
  retention_days: number;
  created_at: string;
  updated_at: string;
}

export interface BackupHistory {
  id: string;
  job_id: string;
  backup_type: string;
  file_path: string;
  file_size: number;
  status: "completed" | "failed";
  started_at: string;
  completed_at: string | null;
  error_message?: string;
}

class BackupService {
  private backupDir: string;
  private jobs: Map<string, BackupJob> = new Map();
  private history: BackupHistory[] = [];

  constructor() {
    this.backupDir = path.join(process.cwd(), "backups");
    this.ensureBackupDirectory();
    this.initializeMockJobs();
  }

  // Lazy import helpers to avoid circular dependencies and database access on startup
  private async getCloudBackupService() {
    const { cloudBackupService } = await import("./cloudBackupService");
    return cloudBackupService;
  }

  private async getNotificationService() {
    const { notificationService } = await import("./notificationService");
    return notificationService;
  }

  private async getBackupLogger() {
    const { backupLogger } = await import("./backupLogger");
    return backupLogger;
  }

  private ensureBackupDirectory(): void {
    if (!fs.existsSync(this.backupDir)) {
      fs.mkdirSync(this.backupDir, { recursive: true });
    }
  }

  private initializeMockJobs(): void {
    // Create some initial backup jobs for demonstration
    const jobs: BackupJob[] = [
      {
        id: "daily-full",
        name: "Daily Full Backup",
        type: "full",
        schedule: "0 2 * * *", // Daily at 2 AM
        status: "completed",
        last_run: new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString(),
        next_run: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
        size: 1024 * 1024 * 150, // 150MB
        retention_days: 30,
        created_at: new Date(
          Date.now() - 7 * 24 * 60 * 60 * 1000,
        ).toISOString(),
        updated_at: new Date().toISOString(),
      },
      {
        id: "weekly-database",
        name: "Weekly Database Backup",
        type: "database",
        schedule: "0 3 * * 0", // Weekly on Sunday at 3 AM
        status: "pending",
        last_run: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString(),
        next_run: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
        size: 1024 * 1024 * 50, // 50MB
        retention_days: 90,
        created_at: new Date(
          Date.now() - 14 * 24 * 60 * 60 * 1000,
        ).toISOString(),
        updated_at: new Date().toISOString(),
      },
    ];

    jobs.forEach((job) => this.jobs.set(job.id, job));
  }

  async createBackupJob(jobData: Partial<BackupJob>): Promise<BackupJob> {
    const id = `backup-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
    const job: BackupJob = {
      id,
      name: jobData.name || "Unnamed Backup",
      type: jobData.type || "full",
      schedule: jobData.schedule || "0 2 * * *",
      status: "pending",
      last_run: null,
      next_run: this.calculateNextRun(jobData.schedule || "0 2 * * *"),
      size: 0,
      retention_days: jobData.retention_days || 30,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    this.jobs.set(id, job);

    // Notify scheduler about new job
    this.notifyScheduler?.(id, job.schedule);

    return job;
  }

  private notifyScheduler?: (jobId: string, schedule: string) => void;

  setSchedulerCallback(callback: (jobId: string, schedule: string) => void) {
    this.notifyScheduler = callback;
  }

  async runBackup(jobId: string): Promise<BackupHistory> {
    const job = this.jobs.get(jobId);
    if (!job) {
      throw new Error(`Backup job ${jobId} not found`);
    }

    const startTime = Date.now();

    // Log backup start
    const logger = await this.getBackupLogger();
    await logger.logBackupStart(jobId, job.name, job.type);

    // Update job status to running
    job.status = "running";
    job.updated_at = new Date().toISOString();

    const historyId = `history-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
    const historyEntry: BackupHistory = {
      id: historyId,
      job_id: jobId,
      backup_type: job.type,
      file_path: "",
      file_size: 0,
      status: "completed",
      started_at: new Date().toISOString(),
      completed_at: null,
    };

    try {
      let backupPath: string;
      let size: number;

      // Create local backup first
      switch (job.type) {
        case "database":
          ({ backupPath, size } = await this.createDatabaseBackup(job.name));
          break;
        case "files":
          ({ backupPath, size } = await this.createFilesBackup(job.name));
          break;
        case "full":
          ({ backupPath, size } = await this.createFullBackup(job.name));
          break;
        case "incremental":
          ({ backupPath, size } = await this.createIncrementalBackup(job.name));
          break;
        default:
          throw new Error(`Unknown backup type: ${job.type}`);
      }

      // Upload to cloud storage with encryption
      const cloudService = await this.getCloudBackupService();
      const cloudMetadata = await cloudService.uploadBackup(
        backupPath,
        jobId,
        job.type,
      );

      historyEntry.file_path = cloudMetadata.encryptedPath;
      historyEntry.file_size = size;
      historyEntry.status = "completed";
      historyEntry.completed_at = new Date().toISOString();

      // Update job
      job.status = "completed";
      job.last_run = new Date().toISOString();
      job.next_run = this.calculateNextRun(job.schedule);
      job.size = size;
      job.updated_at = new Date().toISOString();

      const duration = Date.now() - startTime;

      // Log success
      const logger = await this.getBackupLogger();
      await logger.logBackupSuccess(jobId, job.name, duration, {
        size,
        cloudPath: cloudMetadata.encryptedPath,
        encrypted: true,
        checksum: cloudMetadata.checksum,
      });

      // Send success notification
      const notificationSvc = await this.getNotificationService();
      await notificationSvc.notifyBackupSuccess(job.name, job.type, {
        size: this.formatBytes(size),
        duration: this.formatDuration(duration),
        cloudStorage: true,
        encrypted: true,
        timestamp: new Date().toISOString(),
      });

      // Clean up local file
      if (fs.existsSync(backupPath)) {
        fs.unlinkSync(backupPath);
      }
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : "Unknown error";

      historyEntry.status = "failed";
      historyEntry.error_message = errorMessage;
      historyEntry.completed_at = new Date().toISOString();

      job.status = "failed";
      job.updated_at = new Date().toISOString();

      // Log failure
      const logger = await this.getBackupLogger();
      await logger.logBackupFailure(jobId, job.name, errorMessage, {
        duration: Date.now() - startTime,
      });

      // Send failure notification
      const notificationSvc = await this.getNotificationService();
      await notificationSvc.notifyBackupFailure(
        job.name,
        job.type,
        errorMessage,
        {
          timestamp: new Date().toISOString(),
          jobId,
        },
      );
    }

    this.history.push(historyEntry);
    return historyEntry;
  }

  private formatBytes(bytes: number): string {
    if (bytes === 0) return "0 Bytes";
    const k = 1024;
    const sizes = ["Bytes", "KB", "MB", "GB", "TB"];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + " " + sizes[i];
  }

  private formatDuration(ms: number): string {
    const seconds = Math.floor(ms / 1000);
    const minutes = Math.floor(seconds / 60);
    const hours = Math.floor(minutes / 60);

    if (hours > 0) {
      return `${hours}h ${minutes % 60}m ${seconds % 60}s`;
    } else if (minutes > 0) {
      return `${minutes}m ${seconds % 60}s`;
    } else {
      return `${seconds}s`;
    }
  }

  private async createDatabaseBackup(
    name: string,
  ): Promise<{ backupPath: string; size: number }> {
    const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
    const filename = `database-${name.replace(/\s+/g, "-").toLowerCase()}-${timestamp}.sql`;
    const backupPath = path.join(this.backupDir, filename);

    try {
      // Export database schema and data
      const tables = await sequelize.getQueryInterface().showAllTables();
      let sqlContent = `-- Database Backup: ${name}\n-- Created: ${new Date().toISOString()}\n\n`;

      for (const table of tables) {
        // Get table structure
        const [tableInfo] = await sequelize.query(
          `PRAGMA table_info(${table})`,
        );

        // Get table data
        const [tableData] = await sequelize.query(`SELECT * FROM ${table}`);

        if (Array.isArray(tableData) && tableData.length > 0) {
          sqlContent += `-- Table: ${table}\n`;

          // Add INSERT statements
          for (const row of tableData) {
            const columns = Object.keys(row);
            const values = Object.values(row).map((val) =>
              val === null
                ? "NULL"
                : typeof val === "string"
                  ? `'${val.replace(/'/g, "''")}'`
                  : val,
            );

            sqlContent += `INSERT INTO ${table} (${columns.join(", ")}) VALUES (${values.join(", ")});\n`;
          }
          sqlContent += "\n";
        }
      }

      await fs.promises.writeFile(backupPath, sqlContent);
      const stats = await fs.promises.stat(backupPath);

      return { backupPath, size: stats.size };
    } catch (error) {
      throw new Error(
        `Database backup failed: ${error instanceof Error ? error.message : "Unknown error"}`,
      );
    }
  }

  private async createFilesBackup(
    name: string,
  ): Promise<{ backupPath: string; size: number }> {
    const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
    const filename = `files-${name.replace(/\s+/g, "-").toLowerCase()}-${timestamp}.tar.gz`;
    const backupPath = path.join(this.backupDir, filename);

    try {
      // Backup uploads directory and other important files
      const sourceDirs = ["uploads", "client/dist", ".env"].filter((dir) => {
        try {
          return fs.existsSync(dir);
        } catch {
          return false;
        }
      });

      if (sourceDirs.length === 0) {
        // Create a minimal backup with package.json and README if they exist
        const minimalFiles = ["package.json", "README.md"].filter((file) =>
          fs.existsSync(file),
        );
        if (minimalFiles.length > 0) {
          const command = `tar -czf "${backupPath}" ${minimalFiles.join(" ")}`;
          await execAsync(command);
        } else {
          // Create an empty archive
          await execAsync(`tar -czf "${backupPath}" -T /dev/null`);
        }
      } else {
        const command = `tar -czf "${backupPath}" ${sourceDirs.join(" ")}`;
        await execAsync(command);
      }

      const stats = await fs.promises.stat(backupPath);
      return { backupPath, size: stats.size };
    } catch (error) {
      throw new Error(
        `Files backup failed: ${error instanceof Error ? error.message : "Unknown error"}`,
      );
    }
  }

  private async createFullBackup(
    name: string,
  ): Promise<{ backupPath: string; size: number }> {
    const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
    const filename = `full-${name.replace(/\s+/g, "-").toLowerCase()}-${timestamp}.tar.gz`;
    const backupPath = path.join(this.backupDir, filename);

    try {
      // First create database backup
      const dbBackup = await this.createDatabaseBackup(`${name}-db`);

      // Then create files backup
      const filesBackup = await this.createFilesBackup(`${name}-files`);

      // Combine both into a full backup
      const command = `tar -czf "${backupPath}" "${dbBackup.backupPath}" "${filesBackup.backupPath}"`;
      await execAsync(command);

      // Clean up individual backups
      await fs.promises.unlink(dbBackup.backupPath);
      await fs.promises.unlink(filesBackup.backupPath);

      const stats = await fs.promises.stat(backupPath);
      return { backupPath, size: stats.size };
    } catch (error) {
      throw new Error(
        `Full backup failed: ${error instanceof Error ? error.message : "Unknown error"}`,
      );
    }
  }

  private async createIncrementalBackup(
    name: string,
  ): Promise<{ backupPath: string; size: number }> {
    // For incremental backups, we'll backup only files modified in the last 24 hours
    const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
    const filename = `incremental-${name.replace(/\s+/g, "-").toLowerCase()}-${timestamp}.tar.gz`;
    const backupPath = path.join(this.backupDir, filename);

    try {
      // Find files modified in the last 24 hours
      const oneDayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);
      const command = `find uploads -type f -newer /tmp/yesterday -o -name "*.log" | tar -czf "${backupPath}" -T -`;

      // Create a timestamp file for reference
      await execAsync(
        `touch -t ${oneDayAgo.toISOString().slice(0, 19).replace(/[-:]/g, "").replace("T", "")} /tmp/yesterday`,
      );

      try {
        await execAsync(command);
      } catch {
        // If no files found or uploads doesn't exist, create empty backup
        await execAsync(`tar -czf "${backupPath}" -T /dev/null`);
      }

      const stats = await fs.promises.stat(backupPath);
      return { backupPath, size: stats.size };
    } catch (error) {
      throw new Error(
        `Incremental backup failed: ${error instanceof Error ? error.message : "Unknown error"}`,
      );
    }
  }

  private calculateNextRun(schedule: string): string {
    // Simple calculation - for production, use a proper cron parser
    const now = new Date();
    const nextRun = new Date(now.getTime() + 24 * 60 * 60 * 1000); // Next day
    return nextRun.toISOString();
  }

  async getAllJobs(): Promise<BackupJob[]> {
    return Array.from(this.jobs.values());
  }

  async getJob(id: string): Promise<BackupJob | null> {
    return this.jobs.get(id) || null;
  }

  async deleteJob(id: string): Promise<boolean> {
    return this.jobs.delete(id);
  }

  async getBackupHistory(jobId?: string): Promise<BackupHistory[]> {
    if (jobId) {
      return this.history.filter((h) => h.job_id === jobId);
    }
    return this.history;
  }

  async cleanupOldBackups(): Promise<void> {
    const jobs = Array.from(this.jobs.values());

    for (const job of jobs) {
      const cutoffDate = new Date(
        Date.now() - job.retention_days * 24 * 60 * 60 * 1000,
      );

      // Clean up old backup files
      try {
        const files = await fs.promises.readdir(this.backupDir);
        for (const file of files) {
          const filePath = path.join(this.backupDir, file);
          const stats = await fs.promises.stat(filePath);

          if (
            stats.mtime < cutoffDate &&
            file.includes(job.name.replace(/\s+/g, "-").toLowerCase())
          ) {
            await fs.promises.unlink(filePath);
          }
        }
      } catch (error) {
        console.error(`Error cleaning up backups for job ${job.id}:`, error);
      }
    }

    // Clean up old history entries
    this.history = this.history.filter((h) => {
      const historyDate = new Date(h.started_at);
      return historyDate > new Date(Date.now() - 90 * 24 * 60 * 60 * 1000); // Keep 90 days of history
    });
  }

  async getBackupStats(): Promise<{
    totalJobs: number;
    activeJobs: number;
    totalBackups: number;
    totalSize: number;
    lastBackup: string | null;
  }> {
    const jobs = Array.from(this.jobs.values());
    const activeJobs = jobs.filter((j) => j.status !== "failed").length;
    const totalSize = jobs.reduce((sum, job) => sum + job.size, 0);
    const lastBackup =
      jobs
        .filter((j) => j.last_run)
        .sort(
          (a, b) =>
            new Date(b.last_run!).getTime() - new Date(a.last_run!).getTime(),
        )[0]?.last_run || null;

    return {
      totalJobs: jobs.length,
      activeJobs,
      totalBackups: this.history.filter((h) => h.status === "completed").length,
      totalSize,
      lastBackup,
    };
  }
}

export const backupService = new BackupService();
