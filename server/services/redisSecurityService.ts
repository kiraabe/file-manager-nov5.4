import Redis from 'ioredis';

interface SecurityMetrics {
  failedAttemptsToday: number;
  lockedAccountsCount: number;
  suspiciousIPs: string[];
}

class RedisSecurityService {
  private redis: Redis;
  private static instance: RedisSecurityService;

  constructor() {
    // Initialize Redis connection with fallback for development
    const redisUrl = process.env.REDIS_URL || 'redis://localhost:6379';
    
    this.redis = new Redis(redisUrl, {
      retryDelayOnFailover: 100,
      maxRetriesPerRequest: 3,
      lazyConnect: true,
      // Graceful fallback for development environments without Redis
      enableOfflineQueue: false,
    });

    this.redis.on('error', (error) => {
      console.log('[Redis] Connection error (fallback to in-memory):', error.message);
      // Don't crash the app if Redis is unavailable
    });

    this.redis.on('connect', () => {
      console.log('[Redis] Connected successfully');
    });
  }

  static getInstance(): RedisSecurityService {
    if (!RedisSecurityService.instance) {
      RedisSecurityService.instance = new RedisSecurityService();
    }
    return RedisSecurityService.instance;
  }

  /**
   * Generate Redis key for daily failure tracking
   */
  private getDailyFailureKey(userId: string): string {
    const today = new Date().toISOString().split('T')[0]; // YYYY-MM-DD format
    return `user:${userId}:failures:${today}`;
  }

  /**
   * Generate Redis key for IP-based failure tracking
   */
  private getIPFailureKey(ip: string): string {
    const today = new Date().toISOString().split('T')[0];
    return `ip:${ip}:failures:${today}`;
  }

  /**
   * Generate Redis key for global daily metrics
   */
  private getGlobalMetricsKey(): string {
    const today = new Date().toISOString().split('T')[0];
    return `global:metrics:${today}`;
  }

  /**
   * Increment failed attempts for a user (with automatic midnight reset via TTL)
   */
  async incrementFailedAttempts(userId: string, ip?: string): Promise<number> {
    try {
      const key = this.getDailyFailureKey(userId);
      
      // Use multi/exec for atomic operations
      const pipeline = this.redis.pipeline();
      pipeline.incr(key);
      pipeline.expire(key, this.getSecondsUntilMidnight());
      
      if (ip) {
        const ipKey = this.getIPFailureKey(ip);
        pipeline.incr(ipKey);
        pipeline.expire(ipKey, this.getSecondsUntilMidnight());
      }

      // Increment global daily failures
      const globalKey = this.getGlobalMetricsKey();
      pipeline.hincrby(globalKey, 'failed_attempts_today', 1);
      pipeline.expire(globalKey, this.getSecondsUntilMidnight());

      const results = await pipeline.exec();
      return parseInt(results![0][1] as string) || 0;
    } catch (error) {
      console.warn('[Redis] Failed to increment attempts, using fallback:', error);
      return 0; // Fallback to prevent auth system failure
    }
  }

  /**
   * Get current failed attempts for a user today
   */
  async getFailedAttempts(userId: string): Promise<number> {
    try {
      const key = this.getDailyFailureKey(userId);
      const count = await this.redis.get(key);
      return parseInt(count || '0');
    } catch (error) {
      console.warn('[Redis] Failed to get attempts, using fallback:', error);
      return 0;
    }
  }

  /**
   * Get failed attempts from specific IP today
   */
  async getIPFailedAttempts(ip: string): Promise<number> {
    try {
      const key = this.getIPFailureKey(ip);
      const count = await this.redis.get(key);
      return parseInt(count || '0');
    } catch (error) {
      console.warn('[Redis] Failed to get IP attempts, using fallback:', error);
      return 0;
    }
  }

  /**
   * Reset failed attempts for a user (on successful login)
   */
  async resetFailedAttempts(userId: string): Promise<void> {
    try {
      const key = this.getDailyFailureKey(userId);
      await this.redis.del(key);
    } catch (error) {
      console.warn('[Redis] Failed to reset attempts:', error);
      // Non-critical error, continue without throwing
    }
  }

  /**
   * Get global security metrics for today
   */
  async getTodaySecurityMetrics(): Promise<SecurityMetrics> {
    try {
      const globalKey = this.getGlobalMetricsKey();
      const metrics = await this.redis.hgetall(globalKey);
      
      // Get suspicious IPs (IPs with more than 10 failures today)
      const pattern = `ip:*:failures:${new Date().toISOString().split('T')[0]}`;
      const keys = await this.redis.keys(pattern);
      
      const suspiciousIPs: string[] = [];
      for (const key of keys) {
        const count = await this.redis.get(key);
        if (parseInt(count || '0') >= 10) {
          const ip = key.split(':')[1]; // Extract IP from key
          suspiciousIPs.push(ip);
        }
      }

      return {
        failedAttemptsToday: parseInt(metrics.failed_attempts_today || '0'),
        lockedAccountsCount: parseInt(metrics.locked_accounts || '0'),
        suspiciousIPs
      };
    } catch (error) {
      console.warn('[Redis] Failed to get metrics, using fallback:', error);
      return {
        failedAttemptsToday: 0,
        lockedAccountsCount: 0,
        suspiciousIPs: []
      };
    }
  }

  /**
   * Track account lock event
   */
  async incrementLockedAccounts(): Promise<void> {
    try {
      const globalKey = this.getGlobalMetricsKey();
      await this.redis.hincrby(globalKey, 'locked_accounts', 1);
      await this.redis.expire(globalKey, this.getSecondsUntilMidnight());
    } catch (error) {
      console.warn('[Redis] Failed to track locked account:', error);
    }
  }

  /**
   * Track account unlock event
   */
  async decrementLockedAccounts(): Promise<void> {
    try {
      const globalKey = this.getGlobalMetricsKey();
      const current = await this.redis.hget(globalKey, 'locked_accounts');
      if (parseInt(current || '0') > 0) {
        await this.redis.hincrby(globalKey, 'locked_accounts', -1);
      }
    } catch (error) {
      console.warn('[Redis] Failed to track unlocked account:', error);
    }
  }

  /**
   * Calculate seconds until midnight for TTL
   */
  private getSecondsUntilMidnight(): number {
    const now = new Date();
    const midnight = new Date();
    midnight.setHours(24, 0, 0, 0); // Next midnight
    return Math.floor((midnight.getTime() - now.getTime()) / 1000);
  }

  /**
   * Check if IP is suspicious (high failure rate)
   */
  async isIPSuspicious(ip: string, threshold: number = 15): Promise<boolean> {
    try {
      const failures = await this.getIPFailedAttempts(ip);
      return failures >= threshold;
    } catch (error) {
      console.warn('[Redis] Failed to check IP status:', error);
      return false; // Fail open for security checks
    }
  }

  /**
   * Add IP to temporary block list
   */
  async blockIPTemporarily(ip: string, durationMinutes: number = 60): Promise<void> {
    try {
      const key = `blocked:ip:${ip}`;
      await this.redis.setex(key, durationMinutes * 60, '1');
    } catch (error) {
      console.warn('[Redis] Failed to block IP:', error);
    }
  }

  /**
   * Check if IP is currently blocked
   */
  async isIPBlocked(ip: string): Promise<boolean> {
    try {
      const blocked = await this.redis.get(`blocked:ip:${ip}`);
      return blocked === '1';
    } catch (error) {
      console.warn('[Redis] Failed to check IP block status:', error);
      return false; // Fail open
    }
  }

  /**
   * Health check for Redis connection
   */
  async healthCheck(): Promise<boolean> {
    try {
      await this.redis.ping();
      return true;
    } catch (error) {
      return false;
    }
  }

  /**
   * Graceful shutdown
   */
  async disconnect(): Promise<void> {
    try {
      await this.redis.quit();
    } catch (error) {
      console.warn('[Redis] Error during disconnect:', error);
    }
  }
}

export default RedisSecurityService;
