import cron from 'node-cron';
import { LoginProtectionService } from '../middleware/loginProtection';
import { getLoginProtectionConfig } from '../config/loginProtection';

/**
 * Scheduled service to automatically unlock accounts with expired lockouts
 */
class LoginProtectionScheduler {
  private cronJob: cron.ScheduledTask | null = null;
  private isRunning = false;

  /**
   * Initialize the scheduler
   */
  public initialize(): void {
    const config = getLoginProtectionConfig();
    
    if (!config.autoUnlockExpiredAccounts) {
      console.log('🔐 Auto-unlock of expired accounts is disabled');
      return;
    }

    // Create cron pattern based on check interval
    const cronPattern = this.createCronPattern(config.unlockCheckIntervalMinutes);
    
    console.log(`🔐 Initializing login protection scheduler (every ${config.unlockCheckIntervalMinutes} minutes)`);

    this.cronJob = cron.schedule(cronPattern, async () => {
      await this.checkAndUnlockExpiredAccounts();
    }, {
      scheduled: false, // Start manually
      timezone: 'UTC'
    });

    this.start();
  }

  /**
   * Start the scheduler
   */
  public start(): void {
    if (this.cronJob && !this.isRunning) {
      this.cronJob.start();
      this.isRunning = true;
      console.log('✅ Login protection scheduler started');
    }
  }

  /**
   * Stop the scheduler
   */
  public stop(): void {
    if (this.cronJob && this.isRunning) {
      this.cronJob.stop();
      this.isRunning = false;
      console.log('🛑 Login protection scheduler stopped');
    }
  }

  /**
   * Get scheduler status
   */
  public getStatus(): { isRunning: boolean; nextRun?: Date } {
    return {
      isRunning: this.isRunning,
      nextRun: this.isRunning && this.cronJob ? undefined : undefined // cron.ScheduledTask doesn't expose next run time
    };
  }

  /**
   * Manually trigger account unlock check
   */
  public async triggerUnlockCheck(): Promise<number> {
    console.log('🔍 Manually triggering expired account unlock check...');
    return await this.checkAndUnlockExpiredAccounts();
  }

  /**
   * Create cron pattern based on interval in minutes
   */
  private createCronPattern(intervalMinutes: number): string {
    // For intervals <= 60 minutes, use minute-based pattern
    if (intervalMinutes <= 60) {
      if (intervalMinutes === 1) {
        return '* * * * *'; // Every minute
      } else if (intervalMinutes === 5) {
        return '*/5 * * * *'; // Every 5 minutes
      } else if (intervalMinutes === 10) {
        return '*/10 * * * *'; // Every 10 minutes
      } else if (intervalMinutes === 15) {
        return '*/15 * * * *'; // Every 15 minutes
      } else if (intervalMinutes === 30) {
        return '*/30 * * * *'; // Every 30 minutes
      } else if (intervalMinutes === 60) {
        return '0 * * * *'; // Every hour
      } else {
        // For other values, use the closest standard interval
        return '*/5 * * * *'; // Default to every 5 minutes
      }
    }

    // For intervals > 60 minutes, use hour-based pattern
    const hours = Math.floor(intervalMinutes / 60);
    if (hours <= 24) {
      return `0 */${hours} * * *`; // Every N hours
    }

    // For very long intervals, default to once per day
    return '0 0 * * *'; // Daily at midnight
  }

  /**
   * Check and unlock expired accounts
   */
  private async checkAndUnlockExpiredAccounts(): Promise<number> {
    try {
      const unlockedCount = await LoginProtectionService.unlockExpiredAccounts();
      
      if (unlockedCount > 0) {
        console.log(`🔓 Automatically unlocked ${unlockedCount} expired account(s)`);
      }

      return unlockedCount;
    } catch (error) {
      console.error('❌ Error in scheduled account unlock check:', error);
      return 0;
    }
  }

  /**
   * Cleanup resources
   */
  public destroy(): void {
    this.stop();
    this.cronJob = null;
  }
}

// Create singleton instance
const loginProtectionScheduler = new LoginProtectionScheduler();

// Export the scheduler instance and class
export { LoginProtectionScheduler };
export default loginProtectionScheduler;

// Initialize scheduler when module is loaded (in production)
if (process.env.NODE_ENV === 'production') {
  // Delay initialization to ensure database is ready
  setTimeout(() => {
    loginProtectionScheduler.initialize();
  }, 5000); // 5 second delay
}

// Graceful shutdown handling
process.on('SIGTERM', () => {
  console.log('🔐 Shutting down login protection scheduler...');
  loginProtectionScheduler.destroy();
});

process.on('SIGINT', () => {
  console.log('🔐 Shutting down login protection scheduler...');
  loginProtectionScheduler.destroy();
});
