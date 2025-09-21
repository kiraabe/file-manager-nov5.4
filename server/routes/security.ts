import { Request, Response } from "express";
import { sequelize } from "../db/connection";
import { QueryTypes } from "sequelize";
import { models } from "../db/connection";
import GeolocationService from '../services/geolocationService';

// Enhanced security metrics endpoint
export const getEnhancedSecurityMetrics = async (req: Request, res: Response) => {
  try {
    console.log("🔒 Fetching enhanced security metrics...");

    // Get locked accounts
    const lockedAccounts = await sequelize.query(`
      SELECT 
        id,
        name,
        email,
        failed_login_attempts,
        locked_at,
        locked_until,
        last_failed_login
      FROM users 
      WHERE locked_until IS NOT NULL 
        AND locked_until > NOW()
      ORDER BY locked_at DESC
    `, { type: QueryTypes.SELECT });

    // Get failed login attempts today
    const failedAttemptsToday = await sequelize.query(`
      SELECT COUNT(*) as count
      FROM file_activities 
      WHERE action = 'failed_login' 
        AND created_at >= CURRENT_DATE
    `, { type: QueryTypes.SELECT });

    // Get failed attempts list for today
    const failedAttemptsList = await sequelize.query(`
      SELECT
        fa.id,
        fa.created_at as timestamp,
        fa.ip_address,
        fa.user_agent,
        fa.details,
        u.email,
        u.name,
        1 as attempts_count
      FROM file_activities fa
      LEFT JOIN users u ON fa.user_id = u.id
      WHERE fa.action = 'failed_login'
        AND fa.created_at >= CURRENT_DATE
      ORDER BY fa.created_at DESC
      LIMIT 50
    `, { type: QueryTypes.SELECT });

    // Get suspicious IPs (IPs with multiple failed attempts)
    const suspiciousIPs = await sequelize.query(`
      SELECT 
        ip_address,
        COUNT(*) as attempt_count,
        COUNT(DISTINCT user_id) as targeted_users,
        MAX(created_at) as last_attempt
      FROM file_activities 
      WHERE action = 'failed_login' 
        AND created_at >= NOW() - INTERVAL '24 hours'
        AND ip_address IS NOT NULL
      GROUP BY ip_address
      HAVING COUNT(*) > 3
      ORDER BY attempt_count DESC
      LIMIT 10
    `, { type: QueryTypes.SELECT });

    // Create security alerts based on failed attempts
    const securityAlerts = await sequelize.query(`
      SELECT
        ROW_NUMBER() OVER (ORDER BY COUNT(*) DESC, MAX(fa.created_at) DESC) as id,
        'multiple_failed_logins' as event_type,
        u.email,
        CONCAT('Multiple failed login attempts (', COUNT(*), ' attempts) from IP: ', fa.ip_address) as details,
        CASE
          WHEN COUNT(*) >= 10 THEN 'critical'
          WHEN COUNT(*) >= 5 THEN 'high'
          ELSE 'medium'
        END as severity,
        fa.ip_address,
        MAX(fa.created_at) as timestamp
      FROM file_activities fa
      LEFT JOIN users u ON fa.user_id = u.id
      WHERE fa.action = 'failed_login'
        AND fa.created_at >= CURRENT_DATE
      GROUP BY fa.ip_address, u.email
      HAVING COUNT(*) >= 3
      ORDER BY COUNT(*) DESC, MAX(fa.created_at) DESC
      LIMIT 20
    `, { type: QueryTypes.SELECT });

    const metrics = {
      locked_accounts: lockedAccounts,
      lockedAccountsCount: lockedAccounts.length,
      failedAttemptsToday: parseInt((failedAttemptsToday[0] as any)?.count) || 0,
      failed_attempts_list: failedAttemptsList,
      security_alerts_list: securityAlerts,
      suspiciousIPs: suspiciousIPs,
      redis_enabled: false, // We're not using Redis in this implementation
      last_updated: new Date().toISOString()
    };

    console.log(`✅ Enhanced security metrics calculated`);
    res.json(metrics);

  } catch (error) {
    console.error("Error fetching enhanced security metrics:", error);
    res.status(500).json({ 
      error: "Failed to fetch security metrics",
      locked_accounts: [],
      lockedAccountsCount: 0,
      failedAttemptsToday: 0,
      failed_attempts_list: [],
      security_alerts_list: [],
      suspiciousIPs: [],
      redis_enabled: false
    });
  }
};

// Get locked accounts
export const getLockedAccounts = async (req: Request, res: Response) => {
  try {
    console.log("🔒 Fetching locked accounts...");

    const lockedAccounts = await sequelize.query(`
      SELECT 
        id,
        name,
        email,
        failed_login_attempts,
        locked_at,
        locked_until,
        last_failed_login,
        department_id
      FROM users 
      WHERE locked_until IS NOT NULL 
        AND locked_until > NOW()
      ORDER BY locked_at DESC
    `, { type: QueryTypes.SELECT });

    console.log(`✅ Found ${lockedAccounts.length} locked accounts`);
    res.json(lockedAccounts);

  } catch (error) {
    console.error("Error fetching locked accounts:", error);
    res.status(500).json({ 
      error: "Failed to fetch locked accounts",
      accounts: []
    });
  }
};

// Get failed login attempts
export const getFailedAttempts = async (req: Request, res: Response) => {
  try {
    console.log("🔒 Fetching failed login attempts...");
    
    const date = req.query.date as string;
    const targetDate = date || new Date().toISOString().split('T')[0];

    const failedAttempts = await sequelize.query(`
      SELECT
        fa.id,
        fa.created_at as timestamp,
        fa.ip_address,
        fa.user_agent,
        fa.details,
        u.email,
        u.name,
        u.id as user_id,
        1 as attempts_count
      FROM file_activities fa
      LEFT JOIN users u ON fa.user_id = u.id
      WHERE fa.action = 'failed_login'
        AND DATE(fa.created_at) = ?
      ORDER BY fa.created_at DESC
      LIMIT 100
    `, {
      replacements: [targetDate],
      type: QueryTypes.SELECT
    });

    console.log(`✅ Found ${failedAttempts.length} failed attempts for ${targetDate}`);
    // Enrich failed attempts with display-friendly IP and location information
    const geoService = GeolocationService;
    const enrichedAttempts = await Promise.all((failedAttempts as any[]).map(async (a) => {
      const ip = (a.ip_address && a.ip_address !== '127.0.0.1') ? a.ip_address : null;
      let display_ip = ip || 'Unknown';
      let location = { city: 'Unknown', country: 'Unknown' };
      if (ip) {
        try {
          const geo = await geoService.getGeoLocationEnhanced(ip);
          location = {
            city: geo.city || 'Unknown',
            country: geo.country || 'Unknown'
          };
        } catch (e) {
          // ignore geolocation errors
        }
      }
      return {
        ...a,
        display_ip,
        location
      };
    }));

    res.json({ failed_attempts: enrichedAttempts });

  } catch (error) {
    console.error("Error fetching failed attempts:", error);
    res.status(500).json({ 
      error: "Failed to fetch failed attempts",
      attempts: []
    });
  }
};

// Get security alerts
export const getSecurityAlerts = async (req: Request, res: Response) => {
  try {
    console.log("🔒 Fetching security alerts...");
    
    const date = req.query.date as string;
    const targetDate = date || new Date().toISOString().split('T')[0];

    // Generate security alerts based on patterns
    const securityAlerts = await sequelize.query(`
      SELECT
        fa.id,
        'failed_login_attempt' as event_type,
        'warning' as severity,
        fa.ip_address,
        fa.created_at as timestamp,
        u.email,
        fa.details,
        COUNT(*) OVER (PARTITION BY fa.ip_address) as ip_attempt_count
      FROM file_activities fa
      LEFT JOIN users u ON fa.user_id = u.id
      WHERE fa.action = 'failed_login'
        AND DATE(fa.created_at) = ?
      ORDER BY fa.created_at DESC
      LIMIT 50
    `, {
      replacements: [targetDate],
      type: QueryTypes.SELECT
    });

    // Add some high-severity alerts for multiple attempts from same IP
    const highSeverityAlerts = await sequelize.query(`
      SELECT
        ROW_NUMBER() OVER (ORDER BY COUNT(*) DESC, MAX(fa.created_at) DESC) + 1000 as id,
        'multiple_failed_logins' as event_type,
        'critical' as severity,
        fa.ip_address,
        MAX(fa.created_at) as timestamp,
        STRING_AGG(DISTINCT u.email, ', ') as email,
        CONCAT('Multiple failed login attempts (', COUNT(*), ' attempts)') as details,
        COUNT(*) as ip_attempt_count
      FROM file_activities fa
      LEFT JOIN users u ON fa.user_id = u.id
      WHERE fa.action = 'failed_login'
        AND DATE(fa.created_at) = ?
      GROUP BY fa.ip_address
      HAVING COUNT(*) >= 3
      ORDER BY ip_attempt_count DESC
      LIMIT 20
    `, {
      replacements: [targetDate],
      type: QueryTypes.SELECT
    });

    const allAlerts = [...highSeverityAlerts, ...securityAlerts]
      .sort((a: any, b: any) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());

    console.log(`✅ Found ${allAlerts.length} security alerts for ${targetDate}`);
    res.json({ security_alerts: allAlerts });

  } catch (error) {
    console.error("Error fetching security alerts:", error);
    res.status(500).json({ 
      error: "Failed to fetch security alerts",
      alerts: []
    });
  }
};

// Unlock user account
export const unlockUserAccount = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const requestingUser = (req as any).user;

    console.log(`🔓 Unlocking user account ${id} by ${requestingUser?.name}`);

    // Find the user
    const user = await models.User.findByPk(id);
    if (!user) {
      return res.status(404).json({ error: "User not found" });
    }

    // Unlock the account
    await user.update({
      locked_at: null,
      locked_until: null,
      failed_login_attempts: 0,
      last_failed_login: null
    });

    // Log the unlock action
    await models.FileActivity.create({
      user_id: user.id,
      action: 'account_unlocked',
      ip_address: req.ip,
      user_agent: req.get('User-Agent'),
      details: JSON.stringify({
        unlocked_by: requestingUser?.name,
        admin_id: requestingUser?.id,
        unlock_time: new Date().toISOString()
      })
    });

    console.log(`✅ Account ${user.email} unlocked successfully`);
    res.json({ 
      success: true, 
      message: `Account ${user.email} has been unlocked`,
      user: {
        id: user.id,
        email: user.email,
        name: user.name
      }
    });

  } catch (error) {
    console.error("Error unlocking user account:", error);
    res.status(500).json({ 
      error: "Failed to unlock account"
    });
  }
};

// Reset failed login attempts
export const resetFailedAttempts = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const requestingUser = (req as any).user;

    console.log(`🔄 Resetting failed attempts for user ${id} by ${requestingUser?.name}`);

    // Find the user
    const user = await models.User.findByPk(id);
    if (!user) {
      return res.status(404).json({ error: "User not found" });
    }

    // Reset failed attempts
    await user.update({
      failed_login_attempts: 0,
      last_failed_login: null
    });

    // Log the reset action
    await models.FileActivity.create({
      user_id: user.id,
      action: 'failed_attempts_reset',
      ip_address: req.ip,
      user_agent: req.get('User-Agent'),
      details: JSON.stringify({
        reset_by: requestingUser?.name,
        admin_id: requestingUser?.id,
        reset_time: new Date().toISOString()
      })
    });

    console.log(`✅ Failed attempts reset for ${user.email}`);
    res.json({ 
      success: true, 
      message: `Failed attempts reset for ${user.email}`,
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        failed_login_attempts: 0
      }
    });

  } catch (error) {
    console.error("Error resetting failed attempts:", error);
    res.status(500).json({
      error: "Failed to reset attempts"
    });
  }
};

// Get login history with filtering
export const getLoginHistory = async (req: Request, res: Response) => {
  try {
    const {
      page = 1,
      limit = 50,
      email = '',
      eventType = 'all',
      from = '',
      to = ''
    } = req.query;

    console.log('🔍 Fetching login history with filters:', { page, limit, email, eventType, from, to });

    const offset = (parseInt(page as string) - 1) * parseInt(limit as string);

    // Build WHERE conditions
    const whereConditions = [];
    const replacements: any[] = [];

    // Filter by email if provided
    if (email && email !== '') {
      whereConditions.push('u.email ILIKE ?');
      replacements.push(`%${email}%`);
    }

    // Filter by event type
    if (eventType && eventType !== 'all') {
      whereConditions.push('fa.action = ?');
      replacements.push(eventType);
    }

    // Filter by date range
    if (from && from !== '') {
      whereConditions.push('DATE(fa.created_at) >= ?');
      replacements.push(from);
    }

    if (to && to !== '') {
      whereConditions.push('DATE(fa.created_at) <= ?');
      replacements.push(to);
    }

    // Ensure we only get login-related actions
    const loginActions = ['login', 'successful_login', 'failed_login', 'logout'];
    whereConditions.push(`fa.action IN (${loginActions.map(() => '?').join(', ')})`);
    replacements.push(...loginActions);

    const whereClause = whereConditions.length > 0 ? `WHERE ${whereConditions.join(' AND ')}` : '';

    // Get total count for pagination
    const countQuery = `
      SELECT COUNT(*) as total
      FROM file_activities fa
      LEFT JOIN users u ON fa.user_id = u.id
      ${whereClause}
    `;

    const totalResult = await sequelize.query(countQuery, {
      replacements,
      type: QueryTypes.SELECT
    });

    const total = parseInt((totalResult[0] as any)?.total) || 0;

    // Get login history data
    const loginQuery = `
      SELECT
        fa.id,
        fa.user_id,
        u.email,
        u.name as user_name,
        fa.action as event_type,
        fa.ip_address,
        fa.user_agent,
        fa.created_at,
        fa.details,
        CASE
          WHEN fa.action = 'failed_login' THEN 'high'
          WHEN fa.action = 'login' OR fa.action = 'successful_login' THEN 'low'
          ELSE 'medium'
        END as severity,
        CASE
          WHEN fa.user_agent ILIKE '%mobile%' OR fa.user_agent ILIKE '%android%' OR fa.user_agent ILIKE '%iphone%' THEN 'mobile'
          WHEN fa.user_agent ILIKE '%tablet%' OR fa.user_agent ILIKE '%ipad%' THEN 'tablet'
          ELSE 'desktop'
        END as device_type,
        CONCAT(fa.user_id, '-', EXTRACT(EPOCH FROM fa.created_at)::text) as device_fingerprint
      FROM file_activities fa
      LEFT JOIN users u ON fa.user_id = u.id
      ${whereClause}
      ORDER BY fa.created_at DESC
      LIMIT ? OFFSET ?
    `;

    replacements.push(parseInt(limit as string), offset);

    const loginHistory = await sequelize.query(loginQuery, {
      replacements,
      type: QueryTypes.SELECT
    });

    const totalPages = Math.ceil(total / parseInt(limit as string));

    console.log(`✅ Found ${loginHistory.length} login history records (${total} total)`);

    res.json({
      loginHistory,
      pagination: {
        currentPage: parseInt(page as string),
        totalPages,
        totalItems: total,
        itemsPerPage: parseInt(limit as string)
      }
    });

  } catch (error) {
    console.error('Error fetching login history:', error);
    res.status(500).json({
      error: 'Failed to fetch login history',
      loginHistory: [],
      pagination: {
        currentPage: 1,
        totalPages: 0,
        totalItems: 0,
        itemsPerPage: 50
      }
    });
  }
};

// Get security audit logs with filtering
export const getSecurityAuditLogs = async (req: Request, res: Response) => {
  try {
    const {
      page = 1,
      limit = 50,
      email = '',
      event_type = '',
      severity = '',
      start_date = '',
      end_date = ''
    } = req.query;

    console.log('🔍 Fetching security audit logs with filters:', { page, limit, email, event_type, severity, start_date, end_date });

    const offset = (parseInt(page as string) - 1) * parseInt(limit as string);

    // Build WHERE conditions
    const whereConditions = [];
    const replacements: any[] = [];

    // Filter by email if provided
    if (email && email !== '') {
      whereConditions.push('u.email ILIKE ?');
      replacements.push(`%${email}%`);
    }

    // Filter by event type
    if (event_type && event_type !== '') {
      whereConditions.push('fa.action = ?');
      replacements.push(event_type);
    }

    // Filter by date range
    if (start_date && start_date !== '') {
      whereConditions.push('DATE(fa.created_at) >= ?');
      replacements.push(start_date);
    }

    if (end_date && end_date !== '') {
      whereConditions.push('DATE(fa.created_at) <= ?');
      replacements.push(end_date);
    }

    // Exclude basic login actions (focus on security events)
    const securityActions = [
      'failed_login', 'account_locked', 'account_unlocked', 'password_changed',
      'permission_change', 'file_access', 'file_download', 'file_upload',
      'failed_attempts_reset', 'suspicious_activity', 'admin_action'
    ];
    whereConditions.push(`fa.action IN (${securityActions.map(() => '?').join(', ')})`);
    replacements.push(...securityActions);

    const whereClause = whereConditions.length > 0 ? `WHERE ${whereConditions.join(' AND ')}` : '';

    // Get total count for pagination
    const countQuery = `
      SELECT COUNT(*) as total
      FROM file_activities fa
      LEFT JOIN users u ON fa.user_id = u.id
      ${whereClause}
    `;

    const totalResult = await sequelize.query(countQuery, {
      replacements,
      type: QueryTypes.SELECT
    });

    const total = parseInt((totalResult[0] as any)?.total) || 0;

    // Get security audit logs data
    const auditQuery = `
      SELECT
        fa.id,
        fa.user_id,
        u.email as user_email,
        u.name as user_name,
        fa.action as event_type,
        fa.ip_address,
        fa.user_agent,
        fa.created_at as timestamp,
        fa.details,
        fa.file_id as target_id,
        f.name as target_name,
        'file' as target_type,
        CASE
          WHEN fa.action = 'failed_login' THEN 'high'
          WHEN fa.action IN ('account_locked', 'suspicious_activity') THEN 'critical'
          WHEN fa.action IN ('account_unlocked', 'password_changed') THEN 'medium'
          ELSE 'low'
        END as severity,
        CASE
          WHEN fa.action = 'failed_login' THEN 'Failed authentication attempt'
          WHEN fa.action = 'account_locked' THEN 'User account has been locked due to security concerns'
          WHEN fa.action = 'account_unlocked' THEN 'User account has been unlocked by administrator'
          WHEN fa.action = 'password_changed' THEN 'User password has been changed'
          WHEN fa.action = 'file_access' THEN 'User accessed a file'
          WHEN fa.action = 'file_download' THEN 'User downloaded a file'
          WHEN fa.action = 'file_upload' THEN 'User uploaded a file'
          WHEN fa.action = 'admin_action' THEN 'Administrative action performed'
          ELSE CONCAT('Security event: ', fa.action)
        END as description,
        CASE
          WHEN fa.action IN ('failed_login', 'account_locked', 'suspicious_activity') THEN 75
          WHEN fa.action IN ('account_unlocked', 'password_changed') THEN 50
          ELSE 25
        END as risk_score,
        CASE
          WHEN fa.action IN ('failed_login', 'account_locked', 'suspicious_activity') THEN true
          ELSE false
        END as requires_review,
        fa.session_id,
        CONCAT(fa.user_id, '-', EXTRACT(EPOCH FROM fa.created_at)::text) as device_fingerprint
      FROM file_activities fa
      LEFT JOIN users u ON fa.user_id = u.id
      LEFT JOIN files f ON fa.file_id = f.id
      ${whereClause}
      ORDER BY fa.created_at DESC
      LIMIT ? OFFSET ?
    `;

    replacements.push(parseInt(limit as string), offset);

    const auditLogs = await sequelize.query(auditQuery, {
      replacements,
      type: QueryTypes.SELECT
    });

    // Filter by severity after the query if needed (for more accurate filtering)
    let filteredLogs = auditLogs;
    if (severity && severity !== '') {
      filteredLogs = auditLogs.filter((log: any) => log.severity === severity);
    }

    const totalPages = Math.ceil(total / parseInt(limit as string));

    console.log(`✅ Found ${filteredLogs.length} security audit logs (${total} total)`);

    res.json({
      logs: filteredLogs,
      pagination: {
        currentPage: parseInt(page as string),
        totalPages,
        totalItems: total,
        itemsPerPage: parseInt(limit as string)
      }
    });

  } catch (error) {
    console.error('Error fetching security audit logs:', error);
    res.status(500).json({
      error: 'Failed to fetch security audit logs',
      logs: [],
      pagination: {
        currentPage: 1,
        totalPages: 0,
        totalItems: 0,
        itemsPerPage: 50
      }
    });
  }
};
