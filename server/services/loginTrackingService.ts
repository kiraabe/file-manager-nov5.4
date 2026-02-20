import { Request } from 'express';
import * as geoip from 'geoip-lite';
import crypto from 'crypto';
import { Op } from 'sequelize';
import { SecurityAudit, FileActivity } from '../db/connection';
import { getClientIP, getUserAgent } from '../utils/activityLogger';
import GeolocationService from './geolocationService';

/**
 * Enhanced Login Tracking Service
 * Captures user IP, browser details, and stores in secure database
 */

export interface LoginTrackingData {
  userId: string;
  email: string;
  ipAddress: string;
  userAgent: string;
  browser: string;
  browserVersion: string;
  os: string;
  deviceType: string;
  location?: {
    country: string;
    region: string;
    city: string;
    timezone: string;
  };
  loginTime: Date;
  eventType: 'successful_login' | 'failed_login' | 'logout';
  details?: string;
}

/**
 * Get real client IP address with comprehensive proxy support
 */
function getClientIp(req: Request): string {
  try {
    // Use existing activityLogger function which handles edge cases
    const ip = getClientIP(req);
    
    // Additional validation for private IP ranges
    if (isPrivateIp(ip)) {
      // In development, this is expected - return it anyway
      if (process.env.NODE_ENV !== 'production') {
        return ip;
      }
      
      // In production, try to get public IP from headers
      const headers = ['x-forwarded-for', 'x-real-ip', 'cf-connecting-ip'];
      for (const header of headers) {
        const headerValue = req.headers[header];
        if (headerValue && typeof headerValue === 'string') {
          const ips = headerValue.split(',');
          for (const potentialIp of ips) {
            const trimmedIp = potentialIp.trim();
            if (!isPrivateIp(trimmedIp) && trimmedIp !== 'unknown') {
              return trimmedIp;
            }
          }
        }
      }
    }
    
    return ip;
  } catch (err) {
    console.error('IP detection error:', err);
    return 'unknown';
  }
}

/**
 * Helper to check private IP ranges
 */
function isPrivateIp(ip: string): boolean {
  if (!ip || ip === 'unknown') return false;

  return /^(10\.|192\.168|172\.(1[6-9]|2[0-9]|3[0-1]))/.test(ip) ||
         ip === '127.0.0.1' ||
         ip === '::1' ||
         ip.includes('::ffff:127.0.0.1') ||
         ip.includes('::ffff:192.168') ||
         ip.includes('::ffff:10.');
}

/**
 * Get location information from IP address
 */
function getLocationFromIP(ip: string) {
  try {
    if (!ip || ip === 'unknown' || isPrivateIp(ip)) {
      return {
        country: 'Unknown',
        region: 'Unknown',
        city: 'Unknown',
        timezone: 'Unknown'
      };
    }

    const geo = geoip.lookup(ip);
    if (geo) {
      return {
        country: geo.country || 'Unknown',
        region: geo.region || 'Unknown',
        city: geo.city || 'Unknown',
        timezone: geo.timezone || 'Unknown'
      };
    }
  } catch (error) {
    console.error('Geolocation lookup error:', error);
  }

  return {
    country: 'Unknown',
    region: 'Unknown',
    city: 'Unknown',
    timezone: 'Unknown'
  };
}

/**
 * Extract comprehensive browser and device information
 */
async function extractBrowserInfo(userAgent: string) {
  try {
    const UAParserModule = await import('ua-parser-js');
    const UAParser = (UAParserModule as any).UAParser || (UAParserModule as any).default;
    const parser = new UAParser(userAgent);
    const result = parser.getResult();

    return {
      browser: result.browser.name || 'unknown',
      browserVersion: result.browser.version || 'unknown',
      os: result.os.name || 'unknown',
      osVersion: result.os.version || 'unknown',
      deviceType: result.device.type || 'desktop',
      deviceModel: result.device.model || 'unknown',
      deviceVendor: result.device.vendor || 'unknown',
      engine: result.engine.name || 'unknown',
      engineVersion: result.engine.version || 'unknown',
    };
  } catch (error) {
    console.warn('Failed to parse user agent:', error);
    return {
      browser: 'unknown',
      browserVersion: 'unknown',
      os: 'unknown',
      osVersion: 'unknown',
      deviceType: 'desktop',
      deviceModel: 'unknown',
      deviceVendor: 'unknown',
      engine: 'unknown',
      engineVersion: 'unknown',
    };
  }
}

/**
 * Generate device fingerprint for enhanced security
 */
function generateDeviceFingerprint(req: Request): string {
  const headers = req.headers;
  const fingerprintData = [
    headers['user-agent'],
    headers['accept-language'],
    headers['accept-encoding'],
    headers['accept'],
    headers['connection']
  ].filter(Boolean).join('|');
  
  return crypto
    .createHash('sha256')
    .update(fingerprintData)
    .digest('hex')
    .substring(0, 16); // Use first 16 chars for readability
}

/**
 * Main login tracking function
 */
export async function trackLogin({
  req,
  userId,
  email,
  eventType,
  details = '',
}: {
  req: Request;
  userId?: string;
  email: string;
  eventType: 'successful_login' | 'failed_login' | 'logout';
  details?: string;
}): Promise<void> {
  try {
    // Get client information
    const clientIp = getClientIp(req);
    const userAgent = getUserAgent(req);
    const browserInfo = await extractBrowserInfo(userAgent);
    const geo = await GeolocationService.getGeoLocationEnhanced(clientIp);
    const locationInfo = {
      country: geo.country || 'Unknown',
      region: geo.region || 'Unknown',
      city: geo.city || 'Unknown',
      timezone: geo.timezone || 'Unknown',
    };
    const deviceFingerprint = generateDeviceFingerprint(req);
    const loginTime = new Date();

    // Enhanced details with browser and location information
    const enhancedDetails = JSON.stringify({
      originalDetails: details,
      browserInfo: {
        browser: browserInfo.browser,
        browserVersion: browserInfo.browserVersion,
        os: browserInfo.os,
        osVersion: browserInfo.osVersion,
        deviceType: browserInfo.deviceType,
        deviceModel: browserInfo.deviceModel,
        deviceVendor: browserInfo.deviceVendor,
        engine: browserInfo.engine,
        engineVersion: browserInfo.engineVersion,
      },
      locationInfo: {
        country: locationInfo.country,
        region: locationInfo.region,
        city: locationInfo.city,
        timezone: locationInfo.timezone,
      },
      deviceFingerprint,
      timestamp: loginTime.toISOString(),
      headers: {
        acceptLanguage: req.headers['accept-language'],
        acceptEncoding: req.headers['accept-encoding'],
        connection: req.headers['connection'],
      }
    });

    // Log to SecurityAudit table
    await SecurityAudit.create({
      user_id: userId || null,
      email: email.toLowerCase().trim(),
      event_type: eventType,
      ip_address: clientIp,
      user_agent: userAgent,
      details: enhancedDetails,
      severity: eventType === 'failed_login' ? 'medium' : 'low',
      created_at: loginTime,
      location: {
        country: geo.country || null,
        region: geo.region || null,
        city: geo.city || null,
        timezone: geo.timezone || null,
        latitude: geo.latitude || null,
        longitude: geo.longitude || null,
        isp: geo.isp || null,
      },
    });

    // Also log to FileActivity for consistency with existing system
    if (userId && (eventType === 'successful_login' || eventType === 'logout')) {
      const action = eventType === 'successful_login' ? 'login' : 'logout';
      await FileActivity.create({
        file_id: null,
        user_id: userId,
        action: action,
        ip_address: clientIp,
        user_agent: userAgent,
        details: `${action} from ${browserInfo.browser} ${browserInfo.browserVersion} on ${browserInfo.os} (${browserInfo.deviceType})`,
        created_at: new Date(loginTime.getTime() + 1), // Slightly offset to ensure unique timestamp
      });
    }

    // Console logging for monitoring
    console.log(`[LoginTracker] ${eventType} for ${email}:`);
    console.log(`  IP: ${clientIp}`);
    console.log(`  Location: ${locationInfo.city}, ${locationInfo.region}, ${locationInfo.country} (${locationInfo.timezone})`);
    console.log(`  Browser: ${browserInfo.browser} ${browserInfo.browserVersion}`);
    console.log(`  OS: ${browserInfo.os} ${browserInfo.osVersion}`);
    console.log(`  Device: ${browserInfo.deviceType} (${browserInfo.deviceModel})`);
    console.log(`  Fingerprint: ${deviceFingerprint}`);
    console.log(`  Time: ${loginTime.toISOString()}`);

    // Security monitoring - detect suspicious activity
    if (eventType === 'failed_login') {
      await detectSuspiciousActivity(email, clientIp, browserInfo, req);
    }

  } catch (error) {
    console.error('Failed to track login:', error);
    // Don't throw to avoid breaking the main authentication flow
  }
}

/**
 * Detect suspicious login activity
 */
async function detectSuspiciousActivity(
  email: string, 
  clientIp: string, 
  browserInfo: any, 
  req: Request
): Promise<void> {
  try {
    const lastHour = new Date(Date.now() - 60 * 60 * 1000);
    
    // Check for multiple failed attempts from same IP
    const recentFailedAttempts = await SecurityAudit.count({
      where: {
        ip_address: clientIp,
        event_type: 'failed_login',
        created_at: {
          [Op.gte]: lastHour
        }
      }
    });

    // Check for attempts from multiple IPs for same email
    const recentIpCount = await SecurityAudit.count({
      where: {
        email: email.toLowerCase(),
        event_type: 'failed_login',
        created_at: {
          [Op.gte]: lastHour
        }
      },
      distinct: true,
      col: 'ip_address'
    });

    // Log suspicious activity if thresholds exceeded
    if (recentFailedAttempts >= 5 || recentIpCount >= 3) {
      const suspiciousDetails = JSON.stringify({
        trigger: recentFailedAttempts >= 5 ? 'multiple_ip_attempts' : 'multiple_email_ips',
        recentFailedAttempts,
        recentIpCount,
        currentAttempt: {
          ip: clientIp,
          browser: `${browserInfo.browser} ${browserInfo.browserVersion}`,
          os: `${browserInfo.os} ${browserInfo.osVersion}`,
          deviceType: browserInfo.deviceType,
        }
      });

      await SecurityAudit.create({
        user_id: null,
        email: email.toLowerCase(),
        event_type: 'suspicious_activity',
        ip_address: clientIp,
        user_agent: getUserAgent(req),
        details: suspiciousDetails,
        severity: 'high',
      });

      console.warn(`[LoginTracker] Suspicious activity detected for ${email} from ${clientIp}`);
    }
  } catch (error) {
    console.error('Failed to detect suspicious activity:', error);
  }
}

/**
 * Get login history for a user (admin function)
 */
export async function getLoginHistory(
  email: string, 
  limit: number = 50
): Promise<LoginTrackingData[]> {
  try {
    const loginEvents = await SecurityAudit.findAll({
      where: {
        email: email.toLowerCase(),
        event_type: ['successful_login', 'failed_login', 'logout']
      },
      order: [['created_at', 'DESC']],
      limit,
    });

    return loginEvents.map(event => {
      let browserInfo = { browser: 'unknown', browserVersion: 'unknown', os: 'unknown', deviceType: 'unknown' };
      let locationInfo = { country: 'Unknown', region: 'Unknown', city: 'Unknown', timezone: 'Unknown' };

      try {
        if (event.details) {
          const parsed = JSON.parse(event.details);
          browserInfo = parsed.browserInfo || browserInfo;
          locationInfo = parsed.locationInfo || locationInfo;
        } else if (event.user_agent) {
          const parsed = extractBrowserInfo(event.user_agent);
          browserInfo = {
            browser: parsed.browser,
            browserVersion: parsed.browserVersion,
            os: parsed.os,
            deviceType: parsed.deviceType,
          };
        }

        // If no location data in details, try to get it from IP
        if (locationInfo.country === 'Unknown' && event.ip_address) {
          locationInfo = getLocationFromIP(event.ip_address);
        }
      } catch (e) {
        // Fallback to parsing user agent directly
        if (event.user_agent) {
          const parsed = extractBrowserInfo(event.user_agent);
          browserInfo = {
            browser: parsed.browser,
            browserVersion: parsed.browserVersion,
            os: parsed.os,
            deviceType: parsed.deviceType,
          };
        }

        // Try to get location from IP as fallback
        if (event.ip_address) {
          locationInfo = getLocationFromIP(event.ip_address);
        }
      }

      return {
        userId: event.user_id || '',
        email: event.email,
        ipAddress: event.ip_address || 'unknown',
        userAgent: event.user_agent || 'unknown',
        browser: browserInfo.browser,
        browserVersion: browserInfo.browserVersion,
        os: browserInfo.os,
        deviceType: browserInfo.deviceType,
        location: locationInfo,
        loginTime: event.created_at || new Date(),
        eventType: event.event_type as 'successful_login' | 'failed_login' | 'logout',
        details: event.details || '',
      };
    });
  } catch (error) {
    console.error('Failed to get login history:', error);
    return [];
  }
}

// Default export
export default {
  trackLogin,
  getLoginHistory,
  extractBrowserInfo,
  generateDeviceFingerprint,
};
