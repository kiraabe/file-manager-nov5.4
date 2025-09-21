const jwt = require('jsonwebtoken');
const { sequelize } = require('../../config/database');
const { Op } = require('sequelize');

/**
 * Enhanced authentication middleware with PostgreSQL optimizations
 */
const auth = async (req, res, next) => {
  try {
    // Extract token from various sources
    let token = null;
    
    // Check Authorization header
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      token = authHeader.substring(7);
    }
    
    // Check cookies as fallback
    if (!token && req.cookies && req.cookies.authToken) {
      token = req.cookies.authToken;
    }
    
    // Check query parameter for file downloads/previews
    if (!token && req.query.token) {
      token = req.query.token;
    }

    if (!token) {
      return res.status(401).json({
        error: 'Authentication required',
        code: 'NO_TOKEN'
      });
    }

    // Verify JWT token
    let decoded;
    try {
      decoded = jwt.verify(token, process.env.JWT_SECRET);
    } catch (jwtError) {
      if (jwtError.name === 'TokenExpiredError') {
        return res.status(401).json({
          error: 'Token expired',
          code: 'TOKEN_EXPIRED'
        });
      }
      
      return res.status(401).json({
        error: 'Invalid token',
        code: 'INVALID_TOKEN'
      });
    }

    // Get user with optimized query including security checks
    const user = await sequelize.models.User.findOne({
      where: { 
        id: decoded.id,
        status: { [Op.in]: ['active'] } // Only active users
      },
      include: [
        {
          model: sequelize.models.Department,
          as: 'department',
          attributes: ['id', 'name', 'department_type', 'storage_limit']
        }
      ],
      attributes: [
        'id', 'email', 'name', 'role', 'status', 'department_id',
        'storage_limit', 'max_file_size', 'last_login_at',
        'failed_login_attempts', 'locked_until',
        // Security settings
        'email_notifications', 'share_notifications', 'upload_notifications',
        'activity_digest', 'security_alerts',
        // Privacy settings
        'profile_visible', 'activity_visible', 'allow_file_sharing',
        'show_online_status',
        // Storage settings
        'auto_delete_old_files', 'auto_delete_days', 'compression_enabled'
      ]
    });

    if (!user) {
      return res.status(401).json({
        error: 'User not found or inactive',
        code: 'USER_NOT_FOUND'
      });
    }

    // Check if account is locked
    if (user.isLocked()) {
      return res.status(423).json({
        error: 'Account is locked',
        code: 'ACCOUNT_LOCKED',
        lockedUntil: user.locked_until
      });
    }

    // Add user to request object
    req.user = user;
    req.userId = user.id;
    req.userRole = user.role;

    // Add session tracking
    req.sessionId = decoded.sessionId || null;

    // Update last activity (async, don't wait)
    updateLastActivity(user.id, req.ip, req.get('User-Agent')).catch(err => {
      console.warn('Failed to update last activity:', err.message);
    });

    next();

  } catch (error) {
    console.error('Authentication error:', error);
    return res.status(500).json({
      error: 'Authentication service error',
      code: 'AUTH_ERROR'
    });
  }
};

/**
 * Admin-only authentication middleware
 */
const requireAdmin = (req, res, next) => {
  if (!req.user) {
    return res.status(401).json({
      error: 'Authentication required',
      code: 'NO_AUTH'
    });
  }

  if (req.user.role !== 'admin') {
    return res.status(403).json({
      error: 'Admin access required',
      code: 'ADMIN_REQUIRED'
    });
  }

  next();
};

/**
 * Role-based authorization middleware
 */
const requireRole = (roles) => {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        error: 'Authentication required',
        code: 'NO_AUTH'
      });
    }

    const userRole = req.user.role;
    const allowedRoles = Array.isArray(roles) ? roles : [roles];

    if (!allowedRoles.includes(userRole)) {
      return res.status(403).json({
        error: `Required role: ${allowedRoles.join(' or ')}`,
        code: 'INSUFFICIENT_ROLE'
      });
    }

    next();
  };
};

/**
 * Optional authentication (for public endpoints with user-specific features)
 */
const optionalAuth = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return next(); // Continue without authentication
    }

    const token = authHeader.substring(7);
    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    const user = await sequelize.models.User.findOne({
      where: { 
        id: decoded.id,
        status: 'active'
      },
      attributes: ['id', 'email', 'name', 'role', 'status', 'department_id']
    });

    if (user && !user.isLocked()) {
      req.user = user;
      req.userId = user.id;
      req.userRole = user.role;
    }

    next();

  } catch (error) {
    // Silently continue without authentication for optional auth
    next();
  }
};

/**
 * Department-based access control
 */
const requireDepartment = (allowedDepartmentTypes = []) => {
  return async (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        error: 'Authentication required',
        code: 'NO_AUTH'
      });
    }

    try {
      const userDepartment = req.user.department;
      
      if (!userDepartment) {
        return res.status(403).json({
          error: 'No department assigned',
          code: 'NO_DEPARTMENT'
        });
      }

      if (allowedDepartmentTypes.length > 0 && 
          !allowedDepartmentTypes.includes(userDepartment.department_type)) {
        return res.status(403).json({
          error: 'Department access denied',
          code: 'DEPARTMENT_ACCESS_DENIED',
          required: allowedDepartmentTypes,
          current: userDepartment.department_type
        });
      }

      req.userDepartment = userDepartment;
      next();

    } catch (error) {
      console.error('Department check error:', error);
      return res.status(500).json({
        error: 'Access control error',
        code: 'ACCESS_ERROR'
      });
    }
  };
};

/**
 * Session validation middleware
 */
const validateSession = async (req, res, next) => {
  if (!req.user || !req.sessionId) {
    return next(); // Skip if no user or session
  }

  try {
    // Check if session is still valid (implement session store if needed)
    const sessionTimeout = parseInt(process.env.SESSION_TIMEOUT) || 3600; // 1 hour
    const lastActivity = req.user.last_login_at;
    
    if (lastActivity && 
        new Date() - new Date(lastActivity) > sessionTimeout * 1000) {
      return res.status(401).json({
        error: 'Session expired',
        code: 'SESSION_EXPIRED'
      });
    }

    next();

  } catch (error) {
    console.error('Session validation error:', error);
    next(); // Continue on error
  }
};

/**
 * Rate limiting based on user and action
 */
const userRateLimit = (action, maxRequests = 100, windowMs = 900000) => { // 15 minutes
  const requestCounts = new Map();

  return (req, res, next) => {
    if (!req.user) {
      return next(); // Skip for unauthenticated requests
    }

    const key = `${req.user.id}:${action}`;
    const now = Date.now();
    const windowStart = now - windowMs;

    // Clean old entries
    const userRequests = requestCounts.get(key) || [];
    const validRequests = userRequests.filter(time => time > windowStart);

    if (validRequests.length >= maxRequests) {
      return res.status(429).json({
        error: 'Rate limit exceeded',
        code: 'RATE_LIMIT_EXCEEDED',
        action,
        maxRequests,
        windowMs,
        retryAfter: Math.ceil((validRequests[0] + windowMs - now) / 1000)
      });
    }

    // Add current request
    validRequests.push(now);
    requestCounts.set(key, validRequests);

    next();
  };
};

/**
 * IP-based access control
 */
const ipWhitelist = (allowedIPs = []) => {
  return (req, res, next) => {
    if (allowedIPs.length === 0) {
      return next(); // No restrictions
    }

    const clientIP = getClientIP(req);
    const isAllowed = allowedIPs.some(allowedIP => {
      if (allowedIP.includes('/')) {
        // CIDR notation support (basic)
        return isIPInRange(clientIP, allowedIP);
      }
      return clientIP === allowedIP;
    });

    if (!isAllowed) {
      // Log security event
      logSecurityEvent({
        email: req.user?.email || 'unknown',
        eventType: 'ip_blocked',
        ipAddress: clientIP,
        userAgent: req.get('User-Agent'),
        details: { allowedIPs, requestedIP: clientIP },
        severity: 'medium'
      }).catch(console.error);

      return res.status(403).json({
        error: 'IP address not allowed',
        code: 'IP_BLOCKED'
      });
    }

    next();
  };
};

/**
 * Security headers middleware
 */
const securityHeaders = (req, res, next) => {
  // Remove server information
  res.removeHeader('X-Powered-By');
  
  // Security headers
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('X-XSS-Protection', '1; mode=block');
  res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  
  // CSP for file serving
  if (req.path.includes('/files/') && req.method === 'GET') {
    res.setHeader('Content-Security-Policy', "default-src 'none'");
  }

  next();
};

// Helper Functions

async function updateLastActivity(userId, ipAddress, userAgent) {
  try {
    await sequelize.models.User.update(
      { last_login_at: new Date() },
      { 
        where: { id: userId },
        silent: true // Don't trigger hooks/timestamps
      }
    );

    // Optional: Log activity in separate table for analytics
    await sequelize.models.FileActivity.create({
      user_id: userId,
      action: 'activity_ping',
      ip_address: ipAddress,
      user_agent: userAgent,
      details: { type: 'background_activity' }
    });

  } catch (error) {
    console.warn('Failed to update user activity:', error.message);
  }
}

function getClientIP(req) {
  return req.ip ||
         req.connection.remoteAddress ||
         req.socket.remoteAddress ||
         (req.connection.socket ? req.connection.socket.remoteAddress : null) ||
         '0.0.0.0';
}

function isIPInRange(ip, cidr) {
  // Basic CIDR check - for production, use a proper library like 'ip-range-check'
  const [range, bits] = cidr.split('/');
  if (!bits) return ip === range;
  
  // This is a simplified version - implement proper CIDR checking for production
  return ip.startsWith(range.split('.').slice(0, Math.ceil(bits / 8)).join('.'));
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
  auth,
  requireAdmin,
  requireRole,
  optionalAuth,
  requireDepartment,
  validateSession,
  userRateLimit,
  ipWhitelist,
  securityHeaders,
  getClientIP,
  logSecurityEvent
};
