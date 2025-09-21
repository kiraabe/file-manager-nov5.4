import RedisSecurityService from '../services/redisSecurityService';

let redisInitialized = false;

export async function initializeRedis(): Promise<boolean> {
  if (redisInitialized) {
    return true;
  }

  try {
    const redisService = RedisSecurityService.getInstance();
    const isHealthy = await redisService.healthCheck();
    
    if (isHealthy) {
      console.log('✅ Redis security service initialized successfully');
      redisInitialized = true;
      return true;
    } else {
      console.log('⚠️ Redis not available, security service will use database fallback');
      return false;
    }
  } catch (error) {
    console.log('⚠️ Redis initialization failed, using database fallback:', error instanceof Error ? error.message : 'Unknown error');
    return false;
  }
}

export function isRedisAvailable(): boolean {
  return redisInitialized;
}

// Graceful shutdown
export async function shutdownRedis(): Promise<void> {
  if (redisInitialized) {
    try {
      const redisService = RedisSecurityService.getInstance();
      await redisService.disconnect();
      console.log('✅ Redis connection closed gracefully');
    } catch (error) {
      console.warn('⚠️ Error during Redis shutdown:', error);
    }
  }
}
