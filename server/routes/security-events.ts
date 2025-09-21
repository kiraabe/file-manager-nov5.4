import { Request, Response } from "express";
import { SecurityEvent } from "../models/SecurityEvent";
import { getClientIP, getUserAgent } from "../utils/activityLogger";

/**
 * Security Events Controller
 * Handles security-specific event creation and retrieval with precise timestamps
 */

/**
 * Create a new security event
 */
export const createSecurityEvent = async (req: Request, res: Response) => {
  try {
    const { 
      event_name, 
      event_data, 
      severity, 
      event_type,
      user_id,
      email 
    } = req.body;
    
    if (!event_name) {
      return res.status(400).json({
        success: false,
        error: "event_name is required"
      });
    }

    // Log the security event
    await SecurityEvent.create({
      event_name,
      event_data: event_data || {},
      severity: severity || 'medium',
      event_type: event_type || 'suspicious_activity',
      user_id,
      email,
      req
    });

    res.status(201).json({
      success: true,
      message: "Security event logged successfully",
      timestamp: new Date().toISOString()
    });

  } catch (error) {
    console.error("Error creating security event:", error);
    res.status(500).json({
      success: false,
      error: "Failed to create security event",
      details: error instanceof Error ? error.message : "Unknown error"
    });
  }
};

/**
 * Get security events with filtering
 */
export const getSecurityEvents = async (req: Request, res: Response) => {
  try {
    const { 
      page = 1, 
      limit = 50, 
      severity, 
      event_type,
      startDate,
      endDate,
      userId,
      ipAddress
    } = req.query;

    const offset = (Number(page) - 1) * Number(limit);
    
    const events = await SecurityEvent.getAll({
      limit: Number(limit),
      offset,
      severity: severity as string,
      event_type: event_type as string,
      startDate: startDate as string,
      endDate: endDate as string,
      userId: userId as string,
      ipAddress: ipAddress as string
    });

    res.json({
      success: true,
      data: {
        events,
        pagination: {
          page: Number(page),
          limit: Number(limit),
          total: events.length
        }
      }
    });

  } catch (error) {
    console.error("Error fetching security events:", error);
    res.status(500).json({
      success: false,
      error: "Failed to fetch security events",
      details: error instanceof Error ? error.message : "Unknown error"
    });
  }
};

/**
 * Get security event statistics
 */
export const getSecurityStatistics = async (req: Request, res: Response) => {
  try {
    const stats = await SecurityEvent.getRecentStatistics();
    
    res.json({
      success: true,
      data: stats,
      timestamp: new Date().toISOString()
    });

  } catch (error) {
    console.error("Error fetching security statistics:", error);
    res.status(500).json({
      success: false,
      error: "Failed to fetch security statistics",
      details: error instanceof Error ? error.message : "Unknown error"
    });
  }
};

/**
 * Log failed login attempt
 */
export const logFailedLogin = async (req: Request, res: Response) => {
  try {
    const { email, reason, attemptCount } = req.body;
    
    if (!email) {
      return res.status(400).json({
        success: false,
        error: "email is required"
      });
    }

    await SecurityEvent.logFailedLogin({
      email,
      reason,
      attemptCount,
      req
    });

    res.status(201).json({
      success: true,
      message: "Failed login logged successfully"
    });

  } catch (error) {
    console.error("Error logging failed login:", error);
    res.status(500).json({
      success: false,
      error: "Failed to log failed login",
      details: error instanceof Error ? error.message : "Unknown error"
    });
  }
};

/**
 * Log successful login
 */
export const logSuccessfulLogin = async (req: Request, res: Response) => {
  try {
    const { userId, email, sessionInfo } = req.body;
    
    if (!userId || !email) {
      return res.status(400).json({
        success: false,
        error: "userId and email are required"
      });
    }

    await SecurityEvent.logSuccessfulLogin({
      userId,
      email,
      sessionInfo,
      req
    });

    res.status(201).json({
      success: true,
      message: "Successful login logged successfully"
    });

  } catch (error) {
    console.error("Error logging successful login:", error);
    res.status(500).json({
      success: false,
      error: "Failed to log successful login",
      details: error instanceof Error ? error.message : "Unknown error"
    });
  }
};

/**
 * Log suspicious activity
 */
export const logSuspiciousActivity = async (req: Request, res: Response) => {
  try {
    const { 
      event_name, 
      description, 
      user_id, 
      email, 
      severity 
    } = req.body;
    
    if (!event_name || !description) {
      return res.status(400).json({
        success: false,
        error: "event_name and description are required"
      });
    }

    await SecurityEvent.logSuspiciousActivity({
      event_name,
      description,
      user_id,
      email,
      severity: severity || 'high',
      req
    });

    res.status(201).json({
      success: true,
      message: "Suspicious activity logged successfully"
    });

  } catch (error) {
    console.error("Error logging suspicious activity:", error);
    res.status(500).json({
      success: false,
      error: "Failed to log suspicious activity",
      details: error instanceof Error ? error.message : "Unknown error"
    });
  }
};

/**
 * Log account lockout
 */
export const logAccountLocked = async (req: Request, res: Response) => {
  try {
    const { 
      userId, 
      email, 
      lockReason, 
      lockDuration 
    } = req.body;
    
    if (!userId || !email || !lockReason) {
      return res.status(400).json({
        success: false,
        error: "userId, email, and lockReason are required"
      });
    }

    await SecurityEvent.logAccountLocked({
      userId,
      email,
      lockReason,
      lockDuration,
      req
    });

    res.status(201).json({
      success: true,
      message: "Account lockout logged successfully"
    });

  } catch (error) {
    console.error("Error logging account lockout:", error);
    res.status(500).json({
      success: false,
      error: "Failed to log account lockout",
      details: error instanceof Error ? error.message : "Unknown error"
    });
  }
};

/**
 * Security event dashboard - aggregated view for security monitoring
 */
export const getSecurityDashboard = async (req: Request, res: Response) => {
  try {
    const { timeRange = '24h' } = req.query;
    
    // Get statistics
    const stats = await SecurityEvent.getRecentStatistics();
    
    // Get recent critical events
    const criticalEvents = await SecurityEvent.getAll({
      severity: 'critical',
      limit: 10
    });
    
    // Get recent failed logins
    const recentFailedLogins = await SecurityEvent.getAll({
      event_type: 'failed_login',
      limit: 20
    });
    
    // Get suspicious activities
    const suspiciousActivities = await SecurityEvent.getAll({
      event_type: 'suspicious_activity',
      limit: 15
    });
    
    // Current request context for monitoring
    const currentContext = {
      ip: getClientIP(req),
      userAgent: getUserAgent(req),
      timestamp: new Date().toISOString(),
      requestId: `req_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`
    };

    res.json({
      success: true,
      data: {
        statistics: stats,
        criticalEvents,
        recentFailedLogins,
        suspiciousActivities,
        currentContext,
        timeRange,
        generatedAt: new Date().toISOString()
      }
    });

  } catch (error) {
    console.error("Error fetching security dashboard:", error);
    res.status(500).json({
      success: false,
      error: "Failed to fetch security dashboard",
      details: error instanceof Error ? error.message : "Unknown error"
    });
  }
};

/**
 * Test security event creation (for testing timestamp precision)
 */
export const testSecurityEvent = async (req: Request, res: Response) => {
  try {
    const testEvents = [
      {
        event_name: 'test_failed_login',
        event_type: 'failed_login' as const,
        severity: 'medium' as const,
        email: 'test@example.com'
      },
      {
        event_name: 'test_suspicious_activity',
        event_type: 'suspicious_activity' as const,
        severity: 'high' as const,
        email: 'suspicious@example.com'
      },
      {
        event_name: 'test_successful_login',
        event_type: 'successful_login' as const,
        severity: 'low' as const,
        email: 'user@example.com'
      }
    ];

    // Create test events with small time intervals to test timestamp precision
    for (let i = 0; i < testEvents.length; i++) {
      await SecurityEvent.create({
        ...testEvents[i],
        event_data: {
          test: true,
          sequence: i + 1,
          timestamp: new Date().toISOString()
        },
        req
      });
      
      // Small delay to ensure different timestamps
      await new Promise(resolve => setTimeout(resolve, 10));
    }

    // Retrieve the created events to verify timestamps
    const recentEvents = await SecurityEvent.getAll({ limit: 10 });

    res.json({
      success: true,
      message: "Test security events created successfully",
      data: {
        createdEvents: testEvents.length,
        recentEvents: recentEvents.slice(0, 5),
        requestContext: {
          ip: getClientIP(req),
          userAgent: getUserAgent(req),
          timestamp: new Date().toISOString()
        }
      }
    });

  } catch (error) {
    console.error("Error creating test security events:", error);
    res.status(500).json({
      success: false,
      error: "Failed to create test security events",
      details: error instanceof Error ? error.message : "Unknown error"
    });
  }
};
