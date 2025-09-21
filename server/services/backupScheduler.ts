import { backupService } from "./backupService";

interface ScheduledJob {
  id: string;
  jobId: string;
  schedule: string;
  nextRun: Date;
  intervalId?: NodeJS.Timeout;
}

class BackupScheduler {
  private scheduledJobs: Map<string, ScheduledJob> = new Map();
  private isRunning = false;
  private intervalId?: NodeJS.Timeout;

  constructor() {
    // Check every minute for jobs that need to run
    this.intervalId = setInterval(() => {
      this.checkAndRunScheduledJobs();
    }, 60000);
  }

  start() {
    if (this.isRunning) return;

    this.isRunning = true;
    console.log("🔄 Backup scheduler started");

    // Schedule all existing backup jobs
    this.scheduleAllJobs();
  }

  stop() {
    if (!this.isRunning) return;

    this.isRunning = false;
    console.log("⏹️ Backup scheduler stopped");

    // Clear all scheduled jobs
    this.scheduledJobs.forEach((job) => {
      if (job.intervalId) {
        clearTimeout(job.intervalId);
      }
    });
    this.scheduledJobs.clear();
  }

  async checkDatabaseSettingsAndStart() {
    try {
      // Import here to avoid circular dependencies
      const { SystemSettings } = await import("../db/connection");

      const backupSetting = await SystemSettings.findOne({
        where: { key: "backup_enabled" },
      });

      const isEnabled = backupSetting?.value === "true";

      if (isEnabled && !this.isRunning) {
        this.start();
        console.log("✅ Automatic backups enabled from database settings");
      } else if (!isEnabled && this.isRunning) {
        this.stop();
        console.log("❌ Automatic backups disabled from database settings");
      } else if (!isEnabled) {
        console.log("🔄 Backup scheduler initialized but disabled in settings");
      }
    } catch (error) {
      console.error("Error checking backup settings from database:", error);
      // Default to enabled if we can't check settings
      if (!this.isRunning) {
        this.start();
        console.log("⚠️ Backup scheduler started with default settings");
      }
    }
  }

  async setAutomaticBackupsEnabled(enabled: boolean) {
    if (enabled && !this.isRunning) {
      this.start();
      console.log("✅ Automatic backups enabled via settings");
    } else if (!enabled && this.isRunning) {
      this.stop();
      console.log("❌ Automatic backups disabled via settings");
    }
  }

  isAutomaticBackupsEnabled(): boolean {
    return this.isRunning;
  }

  private async scheduleAllJobs() {
    try {
      const jobs = await backupService.getAllJobs();
      for (const job of jobs) {
        if (job.status !== "failed") {
          this.scheduleJob(job.id, job.schedule);
        }
      }
    } catch (error) {
      console.error("Error scheduling backup jobs:", error);
    }
  }

  scheduleJob(jobId: string, cronSchedule: string) {
    // Remove existing schedule if any
    this.unscheduleJob(jobId);

    try {
      const nextRun = this.parseScheduleToNextRun(cronSchedule);
      if (!nextRun) {
        console.warn(`Invalid schedule for job ${jobId}: ${cronSchedule}`);
        return;
      }

      const scheduledJob: ScheduledJob = {
        id: `schedule-${jobId}`,
        jobId,
        schedule: cronSchedule,
        nextRun,
      };

      this.scheduledJobs.set(jobId, scheduledJob);
      console.log(
        `📅 Scheduled backup job ${jobId} for ${nextRun.toISOString()}`,
      );
    } catch (error) {
      console.error(`Error scheduling job ${jobId}:`, error);
    }
  }

  unscheduleJob(jobId: string) {
    const scheduledJob = this.scheduledJobs.get(jobId);
    if (scheduledJob) {
      if (scheduledJob.intervalId) {
        clearTimeout(scheduledJob.intervalId);
      }
      this.scheduledJobs.delete(jobId);
      console.log(`🗑️ Unscheduled backup job ${jobId}`);
    }
  }

  private async checkAndRunScheduledJobs() {
    if (!this.isRunning) return;

    const now = new Date();

    for (const [jobId, scheduledJob] of this.scheduledJobs.entries()) {
      if (now >= scheduledJob.nextRun) {
        console.log(`⏰ Running scheduled backup job ${jobId}`);

        try {
          await backupService.runBackup(jobId);
          console.log(`✅ Completed scheduled backup job ${jobId}`);

          // Schedule next run
          const nextRun = this.parseScheduleToNextRun(scheduledJob.schedule);
          if (nextRun) {
            scheduledJob.nextRun = nextRun;
            console.log(
              `📅 Next run for job ${jobId}: ${nextRun.toISOString()}`,
            );
          }
        } catch (error) {
          console.error(
            `❌ Failed to run scheduled backup job ${jobId}:`,
            error,
          );
        }
      }
    }
  }

  private parseScheduleToNextRun(cronSchedule: string): Date | null {
    // Simple cron parser for basic schedules
    // Format: "minute hour day month dayofweek"
    // Example: "0 2 * * *" = daily at 2 AM

    const parts = cronSchedule.split(" ");
    if (parts.length !== 5) {
      console.warn("Invalid cron format:", cronSchedule);
      return null;
    }

    const [minute, hour, day, month, dayOfWeek] = parts;

    const now = new Date();
    const nextRun = new Date(now);

    // Set time
    nextRun.setSeconds(0);
    nextRun.setMilliseconds(0);

    if (minute !== "*") {
      nextRun.setMinutes(parseInt(minute));
    }

    if (hour !== "*") {
      nextRun.setHours(parseInt(hour));
    }

    // If the time has already passed today, schedule for tomorrow
    if (nextRun <= now) {
      nextRun.setDate(nextRun.getDate() + 1);
    }

    // Handle daily schedules (most common case)
    if (day === "*" && month === "*" && dayOfWeek === "*") {
      return nextRun;
    }

    // For weekly schedules
    if (dayOfWeek !== "*") {
      const targetDay = parseInt(dayOfWeek);
      const currentDay = nextRun.getDay();
      let daysToAdd = targetDay - currentDay;

      if (daysToAdd <= 0) {
        daysToAdd += 7; // Next week
      }

      nextRun.setDate(nextRun.getDate() + daysToAdd);
      return nextRun;
    }

    // For monthly schedules
    if (day !== "*") {
      const targetDay = parseInt(day);
      nextRun.setDate(targetDay);

      // If the date has passed this month, go to next month
      if (nextRun <= now) {
        nextRun.setMonth(nextRun.getMonth() + 1);
      }

      return nextRun;
    }

    // Default to next day if we can't parse properly
    nextRun.setDate(nextRun.getDate() + 1);
    return nextRun;
  }

  getScheduledJobs(): Array<{
    jobId: string;
    schedule: string;
    nextRun: string;
  }> {
    return Array.from(this.scheduledJobs.values()).map((job) => ({
      jobId: job.jobId,
      schedule: job.schedule,
      nextRun: job.nextRun.toISOString(),
    }));
  }

  async rescheduleAllJobs() {
    console.log("🔄 Rescheduling all backup jobs...");
    this.scheduledJobs.clear();
    await this.scheduleAllJobs();
  }

  isJobScheduled(jobId: string): boolean {
    return this.scheduledJobs.has(jobId);
  }

  getNextRunTime(jobId: string): Date | null {
    const scheduledJob = this.scheduledJobs.get(jobId);
    return scheduledJob ? scheduledJob.nextRun : null;
  }
}

export const backupScheduler = new BackupScheduler();

// Note: Scheduler will be started based on database settings during server initialization

// Graceful shutdown
process.on("SIGTERM", () => {
  console.log("🛑 Shutting down backup scheduler...");
  backupScheduler.stop();
});

process.on("SIGINT", () => {
  console.log("🛑 Shutting down backup scheduler...");
  backupScheduler.stop();
});
