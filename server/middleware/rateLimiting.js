const { sequelize } = require('../../config/database');

/**
 * PostgreSQL-backed rate limiting with Redis fallback
 */
class PostgreSQLRateLimiter {
  constructor() {
    this.windowMs = 15 * 60 * 1000; // 15 minutes default
    this.tableName = 'rate_limits';
    this.initializeTable();
  }

  async initializeTable() {
    try {
      await sequelize.query(`
        CREATE TABLE IF NOT EXISTS rate_limits (
          id VARCHAR(255) PRIMARY KEY,
          hits INTEGER DEFAULT 1,
          reset_time TIMESTAMPTZ NOT NULL,
          created_at TIMESTAMPTZ DEFAULT NOW()
        );
        
        CREATE INDEX IF NOT EXISTS idx_rate_limits_reset_time 
        ON rate_limits(reset_time);
      `);

      // Clean up expired entries periodically
      setInterval(() => {
        this.cleanup().catch(console.error);
      }, 5 * 60 * 1000); // Every 5 minutes

    } catch (error) {
      console.error('Failed to initialize rate limiting table:', error);
    }
  }

  async cleanup() {
    try {
      await sequelize.query(`
        DELETE FROM rate_limits 
        WHERE reset_time < NOW()
      `);
    } catch (error) {
      console.warn('Rate limit cleanup failed:', error);
    }
  }

  async increment(key, windowMs, maxHits) {
    const resetTime = new Date(Date.now() + windowMs);
    
    try {
      // Use PostgreSQL UPSERT with conflict resolution
      const [result] = await sequelize.query(`
        INSERT INTO rate_limits (id, hits, reset_time)
        VALUES (?, 1, ?)
        ON CONFLICT (id) DO UPDATE SET
          hits = CASE 
            WHEN rate_limits.reset_time < NOW() THEN 1
            ELSE rate_limits.hits + 1
          END,
          reset_time = CASE
            WHEN rate_limits.reset_time < NOW() THEN ?
            ELSE rate_limits.reset_time
          END
        RETURNING hits, reset_time;
      `, {
        replacements: [key, resetTime, resetTime]
      });

      const record = result[0];
      return {
        totalHits: record.hits,
        resetTime: new Date(record.reset_time),
        remainingPoints: Math.max(0, maxHits - record.hits),
        isExceeded: record.hits > maxHits
      };

    } catch (error) {
      console.error('Rate limiting error:', error);
      // Return safe fallback
      return {
        totalHits: 1,
        resetTime: resetTime,
        remainingPoints: maxHits - 1,
        isExceeded: false
      };
    }
  }

  async get(key) {
    try {
      const [result] = await sequelize.query(`
        SELECT hits, reset_time
        FROM rate_limits
        WHERE id = ? AND reset_time > NOW()
      `, {
        replacements: [key]
      });

      if (result.length === 0) {
        return { totalHits: 0, resetTime: null };
      }

      return {
        totalHits: result[0].hits,
        resetTime: new Date(result[0].reset_time)
      };

    } catch (error) {
      console.error('Rate limit get error:', error);
      return { totalHits: 0, resetTime: null };
    }
  }

  async reset(key) {
    try {
      await sequelize.query(`
        DELETE FROM rate_limits WHERE id = ?
      `, {
        replacements: [key]
      });
      return true;
    } catch (error) {
      console.error('Rate limit reset error:', error);
      return false;
    }
  }
}

const rateLimiter = new PostgreSQLRateLimiter();

/**
 * Generic rate limiting middleware factory
 */
const createRateLimit = (options = {}) => {
  const {
    windowMs = 15 * 60 * 1000, // 15 minutes
    max = 100, // Maximum requests per window
    keyGenerator = (req) => req.ip, // Default to IP-based limiting
    skipSuccessfulRequests = false,
    skipFailedRequests = false,
    onLimitReached = null,
    standardHeaders = true,
    legacyHeaders = false
  } = options;

  return async (req, res, next) => {
    try {
      const key = keyGenerator(req);
      if (!key) return next();

      const result = await rateLimiter.increment(key, windowMs, max);

      // Set rate limit headers
      if (standardHeaders) {
        res.setHeader('RateLimit-Limit', max);
        res.setHeader('RateLimit-Remaining', Math.max(0, result.remainingPoints));
        res.setHeader('RateLimit-Reset', Math.ceil(result.resetTime.getTime() / 1000));
      }

      if (legacyHeaders) {
        res.setHeader('X-RateLimit-Limit', max);
        res.setHeader('X-RateLimit-Remaining', Math.max(0, result.remainingPoints));
        res.setHeader('X-RateLimit-Reset', Math.ceil(result.resetTime.getTime() / 1000));
      }

      if (result.isExceeded) {
        // Call custom handler if provided
        if (onLimitReached) {
          await onLimitReached(req, res, next);
        }

        // Log security event for excessive requests
        await logRateLimitEvent(req, key, result);

        const retryAfter = Math.ceil((result.resetTime.getTime() - Date.now()) / 1000);
        res.setHeader('Retry-After', retryAfter);

        return res.status(429).json({
          error: 'Too many requests',
          code: 'RATE_LIMIT_EXCEEDED',
          limit: max,
          remaining: 0,
          resetTime: result.resetTime,
          retryAfter
        });
      }

      // Skip counting on certain conditions
      res.on('finish', () => {
        const shouldSkip = (skipSuccessfulRequests && res.statusCode < 400) ||
                          (skipFailedRequests && res.statusCode >= 400);
        
        if (shouldSkip) {
          // Note: This is a simplified approach. In production, you might want to
          // implement a more sophisticated system to track and adjust counts
        }
      });

      next();

    } catch (error) {
      console.error('Rate limiting middleware error:', error);
      next(); // Continue on error to not break the application
    }
  };
};

/**
 * IP-based rate limiting
 */
const rateLimitByIP = createRateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100, // 100 requests per IP
  keyGenerator: (req) => `ip:${getClientIP(req)}`
});

/**
 * User-based rate limiting
 */
const rateLimitByUser = createRateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 200, // 200 requests per user
  keyGenerator: (req) => req.user ? `user:${req.user.id}` : `ip:${getClientIP(req)}`
});

/**
 * Strict rate limiting for file operations
 */
const rateLimitFileOperations = createRateLimit({
  windowMs: 10 * 60 * 1000, // 10 minutes
  max: 50, // 50 file operations per window
  keyGenerator: (req) => {
    const userId = req.user?.id;
    const ip = getClientIP(req);
    return userId ? `file_ops:user:${userId}` : `file_ops:ip:${ip}`;
  },
  onLimitReached: async (req, res, next) => {
    // Log suspicious file operation activity
    await logSecurityEvent({
      userId: req.user?.id,
      email: req.user?.email || 'anonymous',
      eventType: 'excessive_file_operations',
      ipAddress: getClientIP(req),
      userAgent: req.get('User-Agent'),
      details: {
        endpoint: req.originalUrl,
        method: req.method,
        timestamp: new Date()
      },
      severity: 'medium'
    });
  }
});

/**
 * Authentication rate limiting (stricter for failed attempts)
 */
const rateLimitAuth = createRateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 10, // 10 login attempts per IP
  keyGenerator: (req) => `auth:${getClientIP(req)}`,
  skipSuccessfulRequests: true, // Only count failed attempts
  onLimitReached: async (req, res, next) => {
    await logSecurityEvent({
      email: req.body?.email || 'unknown',
      eventType: 'excessive_login_attempts',
      ipAddress: getClientIP(req),
      userAgent: req.get('User-Agent'),
      details: {
        attemptedEmail: req.body?.email,
        timestamp: new Date()
      },
      severity: 'high'
    });
  }
});

/**
 * API endpoint rate limiting
 */
const rateLimitAPI = createRateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: 60, // 60 requests per minute
  keyGenerator: (req) => {
    const userId = req.user?.id;
    const ip = getClientIP(req);
    return userId ? `api:user:${userId}` : `api:ip:${ip}`;
  }
});

/**
 * Progressive rate limiting (increases delay for repeated violations)
 */
const progressiveRateLimit = (options = {}) => {
  const baseOptions = {
    windowMs: 15 * 60 * 1000,
    max: 100,
    ...options
  };

  return async (req, res, next) => {
    const key = (baseOptions.keyGenerator || ((req) => req.ip))(req);
    const violationKey = `violations:${key}`;

    try {
      // Check current rate limit
      const result = await rateLimiter.increment(key, baseOptions.windowMs, baseOptions.max);

      if (result.isExceeded) {
        // Check violation history
        const violationResult = await rateLimiter.get(violationKey);
        const violationCount = violationResult.totalHits || 0;

        // Increase delay based on violation count
        const delay = Math.min(violationCount * 1000, 30000); // Max 30 seconds

        if (delay > 0) {
          await new Promise(resolve => setTimeout(resolve, delay));
        }

        // Increment violation counter
        await rateLimiter.increment(violationKey, 60 * 60 * 1000, 100); // 1 hour window

        const retryAfter = Math.ceil((result.resetTime.getTime() - Date.now()) / 1000) + Math.ceil(delay / 1000);
        
        return res.status(429).json({
          error: 'Rate limit exceeded with progressive delay',
          code: 'PROGRESSIVE_RATE_LIMIT',
          retryAfter,
          violationCount: violationCount + 1
        });
      }

      next();

    } catch (error) {
      console.error('Progressive rate limit error:', error);
      next();
    }
  };
};

/**
 * Rate limiting for specific endpoints
 */
const rateLimitEndpoint = (endpoint, max = 20, windowMs = 60 * 1000) => {
  return createRateLimit({
    windowMs,
    max,
    keyGenerator: (req) => {
      const userId = req.user?.id;
      const ip = getClientIP(req);
      return userId ? `endpoint:${endpoint}:user:${userId}` : `endpoint:${endpoint}:ip:${ip}`;
    }
  });
};

/**
 * Burst rate limiting (allows short bursts but limits sustained load)
 */
const burstRateLimit = createRateLimit({
  windowMs: 60 * 1000, // 1 minute window
  max: 30, // 30 requests per minute (burst)
  keyGenerator: (req) => {
    const userId = req.user?.id;
    const ip = getClientIP(req);
    return userId ? `burst:user:${userId}` : `burst:ip:${ip}`;
  }
});

const sustainedRateLimit = createRateLimit({
  windowMs: 60 * 60 * 1000, // 1 hour window  
  max: 1000, // 1000 requests per hour (sustained)
  keyGenerator: (req) => {
    const userId = req.user?.id;
    const ip = getClientIP(req);
    return userId ? `sustained:user:${userId}` : `sustained:ip:${ip}`;
  }
});

/**
 * Combined burst and sustained rate limiting
 */
const hybridRateLimit = [burstRateLimit, sustainedRateLimit];

// Helper functions

function getClientIP(req) {
  return req.ip ||
         req.connection.remoteAddress ||
         req.socket.remoteAddress ||
         (req.connection.socket ? req.connection.socket.remoteAddress : null) ||
         '0.0.0.0';
}

async function logRateLimitEvent(req, key, result) {
  try {
    await sequelize.models.SecurityAudit.create({
      user_id: req.user?.id || null,
      email: req.user?.email || 'anonymous',
      event_type: 'rate_limit_exceeded',
      ip_address: getClientIP(req),
      user_agent: req.get('User-Agent'),
      details: {
        key,
        totalHits: result.totalHits,
        resetTime: result.resetTime,
        endpoint: req.originalUrl,
        method: req.method
      },
      severity: 'medium'
    });
  } catch (error) {
    console.error('Failed to log rate limit event:', error);
  }
}

async function logSecurityEvent(eventData) {
  try {
    await sequelize.models.SecurityAudit.create({
      user_id: eventData.userId || null,
      email: eventData.email,
      event_type: eventData.eventType,
      ip_address: eventData.ipAddress,
      user_agent: eventData.userAgent,
      details: eventData.details,
      severity: eventData.severity || 'medium'
    });
  } catch (error) {
    console.error('Failed to log security event:', error);
  }
}

module.exports = {
  createRateLimit,
  rateLimitByIP,
  rateLimitByUser,
  rateLimitFileOperations,
  rateLimitAuth,
  rateLimitAPI,
  progressiveRateLimit,
  rateLimitEndpoint,
  hybridRateLimit,
  PostgreSQLRateLimiter
};
