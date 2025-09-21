import { sequelize } from "../db/connection";
import { getClientIP, getUserAgent } from "../utils/activityLogger";
import { Request } from "express";

/**
 * SecurityEvent Model - Enhanced security event logging with precise timestamps
 * Focused specifically on security-related events with SQLite timestamp precision
 */

export interface SecurityEventData {
  event_name: string;
  event_data?: Record<string, any>;
  user_id?: string;
  email?: string;
  ip_address?: string;
  user_agent?: string;
  severity?: 'low' | 'medium' | 'high' | 'critical';
  event_type?: 'failed_login' | 'successful_login' | 'account_locked' | 'account_unlocked' | 'suspicious_activity' | 'security_scan' | 'unauthorized_access';
  created_at?: string;
}

export interface SecurityEventWithRequest extends SecurityEventData {
  req?: Request;
}

/**
 * Get precise SQLite timestamp with milliseconds for security events
 */
function getPreciseSecurityTimestamp(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  const hours = String(now.getHours()).padStart(2, '0');
  const minutes = String(now.getMinutes()).padStart(2, '0');
  const seconds = String(now.getSeconds()).padStart(2, '0');
  const milliseconds = String(now.getMilliseconds()).padStart(3, '0');
  
  return `${year}-${month}-${day} ${hours}:${minutes}:${seconds}.${milliseconds}`;
}

/**
 * Prepare security event data with request context and precise timestamps
 */
function prepareSecurityEventData(eventData: SecurityEventWithRequest): SecurityEventData {
  const { req, ...baseData } = eventData;
  
  const preparedEvent: SecurityEventData = {
    ...baseData,
    created_at: baseData.created_at || getPreciseSecurityTimestamp(),
    severity: baseData.severity || 'medium',
    event_type: baseData.event_type || 'suspicious_activity'
  };

  // Add request context if available
  if (req) {
    preparedEvent.ip_address = preparedEvent.ip_address || getClientIP(req);
    preparedEvent.user_agent = preparedEvent.user_agent || getUserAgent(req);
    
    // Try to get user info from request
    if (!preparedEvent.user_id && (req as any).user?.id) {
      preparedEvent.user_id = (req as any).user.id;
    }
    if (!preparedEvent.email && (req as any).user?.email) {
      preparedEvent.email = (req as any).user.email;
    }
  }

  // Serialize event_data if it's an object
  if (preparedEvent.event_data && typeof preparedEvent.event_data === 'object') {
    preparedEvent.event_data = JSON.stringify(preparedEvent.event_data) as any;
  }

  return preparedEvent;
}

export class SecurityEvent {
  /**
   * Create a new security event with precise timestamp
   */
  static async create(eventData: SecurityEventWithRequest): Promise<void> {
    try {
      const prepared = prepareSecurityEventData(eventData);
      
      console.log(`[SecurityEvent] Logging security event '${prepared.event_name}' at ${prepared.created_at}`);
      
      // Insert into security_audits table with precise timestamp
      await sequelize.query(
        `INSERT INTO security_audits (id, user_id, email, event_type, ip_address, user_agent, details, severity, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        {
          replacements: [
            `sec_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`, // Unique ID
            prepared.user_id || null,
            prepared.email || 'unknown',
            prepared.event_type,
            prepared.ip_address || null,
            prepared.user_agent || null,
            JSON.stringify({
              event_name: prepared.event_name,
              event_data: prepared.event_data,
              timestamp: prepared.created_at
            }),
            prepared.severity,
            prepared.created_at
          ]
        }
      );
      
      console.log(`[SecurityEvent] Successfully logged security event: ${prepared.event_name}`);
      
    } catch (error) {
      console.error('Failed to create security event:', error);
      // Don't throw to avoid breaking the main request
    }
  }

  /**
   * Get security events with filtering
   */
  static async getAll(filters: {
    limit?: number;
    offset?: number;
    severity?: string;
    event_type?: string;
    startDate?: string;
    endDate?: string;
    userId?: string;
    ipAddress?: string;
  } = {}): Promise<any[]> {
    try {
      const whereConditions: string[] = [];
      const replacements: any[] = [];

      if (filters.severity) {
        whereConditions.push("severity = ?");
        replacements.push(filters.severity);
      }
      
      if (filters.event_type) {
        whereConditions.push("event_type = ?");
        replacements.push(filters.event_type);
      }
      
      if (filters.userId) {
        whereConditions.push("user_id = ?");
        replacements.push(filters.userId);
      }
      
      if (filters.ipAddress) {
        whereConditions.push("ip_address = ?");
        replacements.push(filters.ipAddress);
      }

      if (filters.startDate) {
        whereConditions.push("created_at >= ?");
        replacements.push(filters.startDate);
      }

      if (filters.endDate) {
        whereConditions.push("created_at <= ?");
        replacements.push(filters.endDate);
      }

      const whereClause = whereConditions.length > 0 
        ? `WHERE ${whereConditions.join(' AND ')}`
        : '';

      const limit = filters.limit || 100;
      const offset = filters.offset || 0;

      const [events] = await sequelize.query(
        `SELECT * FROM security_audits ${whereClause} 
         ORDER BY created_at DESC 
         LIMIT ? OFFSET ?`,
        { 
          replacements: [...replacements, limit, offset]
        }
      );

      return events as any[];
      
    } catch (error) {
      console.error('Failed to get security events:', error);
      return [];
    }
  }

  /**
   * Get security event statistics for the last 24 hours
   */
  static async getRecentStatistics(): Promise<{
    totalEvents: number;
    criticalEvents: number;
    highSeverityEvents: number;
    failedLogins: number;
    suspiciousActivity: number;
    uniqueIPs: number;
    eventsByHour: any[];
  }> {
    try {
      const last24Hours = new Date();
      last24Hours.setHours(last24Hours.getHours() - 24);
      const timestamp = getPreciseSecurityTimestamp();
      const startTime = timestamp.replace(/\d{2}:\d{2}:\d{2}\.\d{3}$/, '00:00:00.000');

      // Get counts for different event types and severities
      const [totalResult] = await sequelize.query(
        "SELECT COUNT(*) as total FROM security_audits WHERE created_at >= ?",
        { replacements: [startTime] }
      );

      const [criticalResult] = await sequelize.query(
        "SELECT COUNT(*) as total FROM security_audits WHERE created_at >= ? AND severity = 'critical'",
        { replacements: [startTime] }
      );

      const [highResult] = await sequelize.query(
        "SELECT COUNT(*) as total FROM security_audits WHERE created_at >= ? AND severity = 'high'",
        { replacements: [startTime] }
      );

      const [failedLoginsResult] = await sequelize.query(
        "SELECT COUNT(*) as total FROM security_audits WHERE created_at >= ? AND event_type = 'failed_login'",
        { replacements: [startTime] }
      );

      const [suspiciousResult] = await sequelize.query(
        "SELECT COUNT(*) as total FROM security_audits WHERE created_at >= ? AND event_type = 'suspicious_activity'",
        { replacements: [startTime] }
      );

      const [uniqueIPsResult] = await sequelize.query(
        "SELECT COUNT(DISTINCT ip_address) as total FROM security_audits WHERE created_at >= ? AND ip_address IS NOT NULL",
        { replacements: [startTime] }
      );

      // Get events by hour for the last 24 hours
      const [eventsByHour] = await sequelize.query(`
        SELECT 
          strftime('%H', created_at) as hour,
          COUNT(*) as count,
          severity
        FROM security_audits 
        WHERE created_at >= ?
        GROUP BY strftime('%H', created_at), severity
        ORDER BY hour, severity
      `, { replacements: [startTime] });

      return {
        totalEvents: (totalResult as any)[0].total,
        criticalEvents: (criticalResult as any)[0].total,
        highSeverityEvents: (highResult as any)[0].total,
        failedLogins: (failedLoginsResult as any)[0].total,
        suspiciousActivity: (suspiciousResult as any)[0].total,
        uniqueIPs: (uniqueIPsResult as any)[0].total,
        eventsByHour: eventsByHour as any[]
      };

    } catch (error) {
      console.error('Failed to get security statistics:', error);
      return {
        totalEvents: 0,
        criticalEvents: 0,
        highSeverityEvents: 0,
        failedLogins: 0,
        suspiciousActivity: 0,
        uniqueIPs: 0,
        eventsByHour: []
      };
    }
  }

  /**
   * Log failed login attempt with enhanced details
   */
  static async logFailedLogin(data: {
    email: string;
    req: Request;
    reason?: string;
    attemptCount?: number;
  }): Promise<void> {
    await this.create({
      event_name: 'failed_login_attempt',
      event_type: 'failed_login',
      email: data.email,
      severity: data.attemptCount && data.attemptCount > 3 ? 'high' : 'medium',
      event_data: {
        reason: data.reason || 'invalid_credentials',
        attempt_count: data.attemptCount || 1,
        timestamp: getPreciseSecurityTimestamp()
      },
      req: data.req
    });
  }

  /**
   * Log successful login with session details
   */
  static async logSuccessfulLogin(data: {
    userId: string;
    email: string;
    req: Request;
    sessionInfo?: Record<string, any>;
  }): Promise<void> {
    await this.create({
      event_name: 'successful_login',
      event_type: 'successful_login',
      user_id: data.userId,
      email: data.email,
      severity: 'low',
      event_data: {
        session_info: data.sessionInfo,
        login_method: 'standard',
        timestamp: getPreciseSecurityTimestamp()
      },
      req: data.req
    });
  }

  /**
   * Log suspicious activity
   */
  static async logSuspiciousActivity(data: {
    event_name: string;
    description: string;
    req: Request;
    user_id?: string;
    email?: string;
    severity?: 'medium' | 'high' | 'critical';
  }): Promise<void> {
    await this.create({
      event_name: data.event_name,
      event_type: 'suspicious_activity',
      user_id: data.user_id,
      email: data.email,
      severity: data.severity || 'high',
      event_data: {
        description: data.description,
        flagged_at: getPreciseSecurityTimestamp()
      },
      req: data.req
    });
  }

  /**
   * Log account lockout event
   */
  static async logAccountLocked(data: {
    userId: string;
    email: string;
    req: Request;
    lockReason: string;
    lockDuration?: number;
  }): Promise<void> {
    await this.create({
      event_name: 'account_locked',
      event_type: 'account_locked',
      user_id: data.userId,
      email: data.email,
      severity: 'high',
      event_data: {
        lock_reason: data.lockReason,
        lock_duration_minutes: data.lockDuration || 15,
        locked_at: getPreciseSecurityTimestamp()
      },
      req: data.req
    });
  }
}

// Export utility functions for use in other security modules
export { getPreciseSecurityTimestamp, prepareSecurityEventData };
