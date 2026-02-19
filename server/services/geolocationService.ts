import axios from 'axios';
import geoip from 'geoip-lite';
import requestIp from 'request-ip';
import { Request } from 'express';

export interface GeolocationData {
  ip: string;
  country?: string;
  region?: string;
  city?: string;
  timezone?: string;
  isp?: string;
  latitude?: number;
  longitude?: number;
  connection_type?: string;
  is_vpn?: boolean;
  is_proxy?: boolean;
  risk_score?: number;
}

export interface SecurityContext {
  ip: string;
  user_agent: string;
  session_id: string;
  geolocation: GeolocationData;
  device_fingerprint: string;
  risk_assessment: {
    score: number;
    factors: string[];
    is_suspicious: boolean;
  };
}

class GeolocationService {
  private static instance: GeolocationService;
  private apiKey: string;
  private apiUrl: string;

  constructor() {
    // You can get a free API key from Abstract API or other providers
    this.apiKey = process.env.GEOLOCATION_API_KEY || '';
    this.apiUrl = 'https://ipgeolocation.abstractapi.com/v1/';
  }

  public static getInstance(): GeolocationService {
    if (!GeolocationService.instance) {
      GeolocationService.instance = new GeolocationService();
    }
    return GeolocationService.instance;
  }

  /**
   * Extract client IP address with enhanced proxy handling
   * Handles proxies, load balancers, and various deployment scenarios
   */
  public getClientIp(req: Request): string {
    // Check various proxy headers in order of reliability
    const headers = [
      'true-client-ip',      // Akamai
      'cf-connecting-ip',    // Cloudflare
      'x-forwarded-for',     // Standard proxy header (may contain list)
      'x-real-ip',           // Nginx
      'x-client-ip',         // Apache
      'x-cluster-client-ip', // Cluster
      'x-forwarded',         // Deprecated but still used
      'forwarded-for',       // RFC 7239
      'forwarded'            // RFC 7239
    ];

    // Try each header in order
    for (const header of headers) {
      const value = req.headers[header] as string;
      if (value) {
        // Handle comma-separated IPs (x-forwarded-for can contain multiple IPs)
        const ips = value.split(',').map(ip => ip.trim());
        for (const ip of ips) {
          const cleanIp = this.normalizeIp(ip);
          if (this.isValidPublicIp(cleanIp)) {
            console.log(`🌐 Real client IP found in ${header}: ${cleanIp}`);
            return cleanIp;
          }
        }
      }
    }

    // Fallback to request-ip package
    const requestIpResult = requestIp.getClientIp(req);
    if (requestIpResult) {
      const cleanIp = this.normalizeIp(requestIpResult);
      if (this.isValidPublicIp(cleanIp)) {
        console.log(`🌐 Client IP from request-ip: ${cleanIp}`);
        return cleanIp;
      }
    }

    // Final fallback to socket address
    const socketIp = req.socket.remoteAddress;
    if (socketIp) {
      const cleanIp = this.normalizeIp(socketIp);
      if (this.isValidPublicIp(cleanIp)) {
        console.log(`🌐 Client IP from socket: ${cleanIp}`);
        return cleanIp;
      }
    }

    // Development fallback - try to get a reasonable IP for development
    const devIp = this.getDevelopmentIp(req);
    console.log(`🔧 Development mode - using IP: ${devIp}`);
    return devIp;
  }

  /**
   * Normalize IP address by removing IPv6 mapping and cleaning format
   */
  private normalizeIp(ip: string): string {
    if (!ip) return '';

    // Remove IPv6 mapping prefix for IPv4 addresses
    if (ip.startsWith('::ffff:')) {
      ip = ip.substring(7);
    }

    // Handle IPv6 localhost
    if (ip === '::1') {
      return '127.0.0.1';
    }

    // Remove port if present
    const portIndex = ip.lastIndexOf(':');
    if (portIndex > 0 && ip.indexOf('.') !== -1) {
      // This is IPv4 with port
      ip = ip.substring(0, portIndex);
    }

    // Clean whitespace
    return ip.trim();
  }

  /**
   * Check if IP is a valid public IP address
   */
  private isValidPublicIp(ip: string): boolean {
    if (!ip) return false;

    // Basic IP format validation
    const ipv4Regex = /^(?:(?:25[0-5]|2[0-4]\d|[01]?\d\d?)\.){3}(?:25[0-5]|2[0-4]\d|[01]?\d\d?)$/;
    const ipv6Regex = /^(?:[0-9a-fA-F]{1,4}:){7}[0-9a-fA-F]{1,4}$/;

    if (!ipv4Regex.test(ip) && !ipv6Regex.test(ip)) {
      return false;
    }

    // Exclude private/local IP ranges for production use
    if (process.env.NODE_ENV === 'production') {
      // Exclude localhost
      if (ip === '127.0.0.1' || ip === '::1') return false;

      // Exclude private IP ranges
      if (ip.startsWith('192.168.')) return false;
      if (ip.startsWith('10.')) return false;
      if (ip.match(/^172\.(1[6-9]|2\d|3[01])\./)) return false;

      // Exclude link-local
      if (ip.startsWith('169.254.')) return false;
    }

    return true;
  }

  /**
   * Get a reasonable IP for development environments
   */
  private getDevelopmentIp(req: Request): string {
    // In development, try to find any non-localhost IP
    const headers = ['x-forwarded-for', 'x-real-ip', 'x-client-ip'];

    for (const header of headers) {
      const value = req.headers[header] as string;
      if (value) {
        const ips = value.split(',').map(ip => ip.trim());
        for (const ip of ips) {
          const cleanIp = this.normalizeIp(ip);
          if (cleanIp && cleanIp !== '127.0.0.1' && cleanIp !== '::1') {
            return cleanIp;
          }
        }
      }
    }

    // For development, return a placeholder that geolocation can handle
    return '8.8.8.8'; // Google DNS - will geolocate to US
  }

  /**
   * Get geolocation data using local GeoIP database (fast, offline)
   */
  public getGeoLocationLocal(ip: string): GeolocationData {
    try {
      const geo = geoip.lookup(ip);
      
      if (!geo) {
        return { ip };
      }

      return {
        ip,
        country: geo.country,
        region: geo.region,
        city: geo.city,
        timezone: geo.timezone,
        latitude: geo.ll?.[0],
        longitude: geo.ll?.[1]
      };
    } catch (error) {
      console.error('Error getting local geolocation:', error);
      return { ip };
    }
  }

  /**
   * Get enhanced geolocation data using external API (ipapi.co), fallback to local geoip
   */
  public async getGeoLocationEnhanced(ip: string): Promise<GeolocationData> {
    try {
      // Prefer ipapi.co (no API key required)
      const geo = await this.getGeoLocationFromIpapi(ip);
      if (geo && (geo.country || geo.city)) {
        return geo;
      }
      return this.getGeoLocationLocal(ip);
    } catch (error) {
      console.warn('External geolocation API failed, falling back to local:', error);
      return this.getGeoLocationLocal(ip);
    }
  }

  /**
   * ipapi.co lookup: https://ipapi.co/json/ or /{ip}/json/
   */
  public async getGeoLocationFromIpapi(ip: string): Promise<GeolocationData> {
    // Skip external API for localhost
    if (ip === '127.0.0.1' || ip === 'localhost') {
      return this.getGeoLocationLocal(ip);
    }
    const url = ip ? `https://ipapi.co/${encodeURIComponent(ip)}/json/` : 'https://ipapi.co/json/';
    try {
      const response = await axios.get(url, {
        timeout: 5000,
        headers: {
          'Accept': 'application/json',
          'User-Agent': 'nodejs-ipapi-v1.02'
        }
      });
      const d = response.data || {};
      return {
        ip: d.ip || ip,
        city: d.city || undefined,
        region: d.region || d.region_code || undefined,
        country: d.country || d.country_code || undefined,
        timezone: d.timezone || d.utc_offset || undefined,
        latitude: typeof d.latitude === 'number' ? d.latitude : (typeof d.lat === 'number' ? d.lat : undefined),
        longitude: typeof d.longitude === 'number' ? d.longitude : (typeof d.lon === 'number' ? d.lon : undefined),
        isp: d.org || d.asn || undefined,
      };
    } catch (e) {
      return this.getGeoLocationLocal(ip);
    }
  }

  /**
   * Generate device fingerprint from request headers
   */
  public generateDeviceFingerprint(req: Request): string {
    const components = [
      req.headers['user-agent'] || '',
      req.headers['accept-language'] || '',
      req.headers['accept-encoding'] || '',
      req.headers['accept'] || '',
      this.getClientIp(req)
    ];
    
    // Simple hash of combined components
    const fingerprint = Buffer.from(components.join('|')).toString('base64');
    return fingerprint.substring(0, 32); // Truncate for storage
  }

  /**
   * Assess security risk based on geolocation and behavior patterns
   */
  public assessSecurityRisk(geolocation: GeolocationData, previousIps: string[] = []): {
    score: number;
    factors: string[];
    is_suspicious: boolean;
  } {
    let score = 0;
    const factors: string[] = [];

    // VPN/Proxy detection
    if (geolocation.is_vpn) {
      score += 30;
      factors.push('VPN detected');
    }
    if (geolocation.is_proxy) {
      score += 25;
      factors.push('Proxy detected');
    }

    // Geographic risk factors
    const highRiskCountries = ['CN', 'RU', 'IR', 'KP']; // Example list
    if (geolocation.country && highRiskCountries.includes(geolocation.country)) {
      score += 20;
      factors.push('High-risk geographic location');
    }

    // IP change detection
    if (previousIps.length > 0 && !previousIps.includes(geolocation.ip)) {
      const recentIpChanges = previousIps.slice(-5); // Last 5 IPs
      if (recentIpChanges.length >= 3) {
        score += 15;
        factors.push('Frequent IP address changes');
      }
    }

    // Connection type assessment
    if (geolocation.connection_type === 'mobile') {
      score += 5; // Mobile connections are slightly less stable
      factors.push('Mobile connection');
    }

    return {
      score: Math.min(score, 100),
      factors,
      is_suspicious: score >= 50
    };
  }

  /**
   * Create comprehensive security context for a request
   */
  public async createSecurityContext(req: Request, sessionId: string, previousIps: string[] = []): Promise<SecurityContext> {
    const ip = this.getClientIp(req);
    const userAgent = req.headers['user-agent'] || '';
    const deviceFingerprint = this.generateDeviceFingerprint(req);
    
    // Log IP extraction for debugging
    console.log(`🔍 IP Resolution: Original socket: ${req.socket.remoteAddress}, Extracted: ${ip}`);

    // Get enhanced geolocation data
    const geolocation = await this.getGeoLocationEnhanced(ip);
    
    // Assess security risk
    const riskAssessment = this.assessSecurityRisk(geolocation, previousIps);

    return {
      ip,
      user_agent: userAgent,
      session_id: sessionId,
      geolocation,
      device_fingerprint: deviceFingerprint,
      risk_assessment: riskAssessment
    };
  }

  /**
   * Log security event with geolocation context
   */
  public async logSecurityEvent(
    userId: string,
    action: string,
    securityContext: SecurityContext,
    additionalDetails: any = {}
  ): Promise<void> {
    try {
      // Dynamically import to avoid circular dependencies and get the initialized models
      const getModels = (await import('../models/postgresql-optimized.js')).default;
      const models = getModels();
      const { FileActivity } = models;

      await FileActivity.create({
        user_id: userId,
        action,
        ip_address: securityContext.ip,
        user_agent: securityContext.user_agent,
        session_id: securityContext.session_id,
        country: securityContext.geolocation.country,
        region: securityContext.geolocation.region,
        city: securityContext.geolocation.city,
        timezone: securityContext.geolocation.timezone,
        isp: securityContext.geolocation.isp,
        details: {
          device_fingerprint: securityContext.device_fingerprint,
          risk_score: securityContext.risk_assessment.score,
          risk_factors: securityContext.risk_assessment.factors,
          is_suspicious: securityContext.risk_assessment.is_suspicious,
          geolocation: securityContext.geolocation,
          ...additionalDetails
        }
      });

      // Log high-risk events
      if (securityContext.risk_assessment.is_suspicious) {
        console.warn(`🚨 High-risk security event detected:`, {
          userId,
          action,
          ip: securityContext.ip,
          risk_score: securityContext.risk_assessment.score,
          factors: securityContext.risk_assessment.factors
        });
      }
    } catch (error) {
      console.error('Error logging security event:', error);
    }
  }
}

export default GeolocationService.getInstance();
