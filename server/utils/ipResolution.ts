import { Request } from 'express';

/**
 * Enhanced IP resolution utility for production and development environments
 * Handles various proxy configurations including:
 * - Fly.io
 * - Vercel
 * - Netlify
 * - Cloudflare
 * - AWS/ELB
 * - Heroku
 * - Standard nginx/Apache proxies
 */

export interface IPResolutionResult {
  ip: string;
  source: string;
  isRealIP: boolean;
  isProxied: boolean;
  proxySources: string[];
}

class IPResolution {
  /**
   * Get real client IP with detailed resolution information
   */
  public static getClientIP(req: Request): IPResolutionResult {
    const proxySources: string[] = [];
    let detectedIP: string | null = null;

    // Check headers in order of reliability for different platforms
    const headerChecks = [
      // Fly.io specific
      { header: 'fly-client-ip', platform: 'fly.io' },
      // Cloudflare
      { header: 'cf-connecting-ip', platform: 'cloudflare' },
      // Vercel
      { header: 'x-vercel-forwarded-for', platform: 'vercel' },
      { header: 'x-vercel-ip', platform: 'vercel' },
      // AWS/ELB
      { header: 'x-amzn-trace-id', platform: 'aws' },
      // Standard X-Forwarded-For
      { header: 'x-forwarded-for', platform: 'standard-proxy' },
      // Nginx
      { header: 'x-real-ip', platform: 'nginx' },
      // Apache
      { header: 'x-client-ip', platform: 'apache' },
      { header: 'x-forwarded', platform: 'apache' },
      // Standard forwarding
      { header: 'forwarded', platform: 'rfc7239' },
      { header: 'x-cluster-client-ip', platform: 'cluster' },
    ];

    // Attempt to extract IP from headers
    for (const check of headerChecks) {
      const value = req.headers[check.header] as string;
      if (value) {
        proxySources.push(check.platform);
        
        // For headers with comma-separated values, get the first valid IP
        const ips = value.split(',').map(ip => ip.trim());
        for (const ip of ips) {
          const cleanIP = this.normalizeIP(ip);
          if (cleanIP && this.isValidIP(cleanIP)) {
            detectedIP = cleanIP;
            break;
          }
        }
        
        if (detectedIP) break;
      }
    }

    // If no header-based IP found, check socket
    if (!detectedIP) {
      const socketIP = req.socket?.remoteAddress || 
                       req.connection?.remoteAddress;
      if (socketIP) {
        detectedIP = this.normalizeIP(socketIP);
        proxySources.push('socket.remoteAddress');
      }
    }

    // Validate the detected IP
    const finalIP = detectedIP || '127.0.0.1';
    const isRealIP = this.isPublicIP(finalIP);

    // Log IP resolution for debugging
    console.log(`[IPResolution] Resolved IP: ${finalIP}`, {
      isRealIP,
      isProxied: proxySources.length > 0,
      sources: proxySources,
      env: process.env.NODE_ENV
    });

    return {
      ip: finalIP,
      source: proxySources[0] || 'socket',
      isRealIP,
      isProxied: proxySources.length > 0,
      proxySources
    };
  }

  /**
   * Normalize IP address by removing IPv6 prefixes and cleaning format
   */
  private static normalizeIP(ip: string): string {
    if (!ip) return '';

    // Remove IPv6 mapping prefix
    if (ip.startsWith('::ffff:')) {
      ip = ip.substring(7);
    }

    // Handle IPv6 localhost
    if (ip === '::1') {
      return '127.0.0.1';
    }

    // Remove port if present
    if (ip.includes(':') && !ip.includes('.')) {
      // Pure IPv6
      return ip;
    } else if (ip.includes(':')) {
      // IPv4:port, extract IP
      const lastColon = ip.lastIndexOf(':');
      ip = ip.substring(0, lastColon);
    }

    return ip.trim();
  }

  /**
   * Check if string is a valid IP (v4 or v6)
   */
  private static isValidIP(ip: string): boolean {
    if (!ip || typeof ip !== 'string') return false;

    // IPv4 validation
    const ipv4Regex = /^(?:(?:25[0-5]|2[0-4]\d|[01]?\d\d?)\.){3}(?:25[0-5]|2[0-4]\d|[01]?\d\d?)$/;
    if (ipv4Regex.test(ip)) return true;

    // IPv6 validation (simplified)
    const ipv6Regex = /^([0-9a-fA-F]{0,4}:){2,7}([0-9a-fA-F]{0,4}|:)$/;
    if (ipv6Regex.test(ip)) return true;

    return false;
  }

  /**
   * Check if IP is a public/routable IP address
   */
  private static isPublicIP(ip: string): boolean {
    if (!this.isValidIP(ip)) return false;

    // Localhost
    if (ip === '127.0.0.1' || ip === '::1') return false;

    // Private IPv4 ranges
    if (ip.startsWith('10.')) return false;
    if (ip.startsWith('192.168.')) return false;
    if (ip.match(/^172\.(1[6-9]|2\d|3[01])\./)) return false;

    // Link-local
    if (ip.startsWith('169.254.')) return false;

    // Multicast
    if (ip.startsWith('224.') || ip.startsWith('239.')) return false;

    // Reserved ranges
    if (ip.startsWith('240.') || ip.startsWith('255.')) return false;

    // IPv6 ranges
    if (ip.startsWith('fc00:') || ip.startsWith('fd00:')) return false; // ULA
    if (ip.startsWith('fe80:')) return false; // Link-local
    if (ip === '::') return false; // Unspecified

    return true;
  }

  /**
   * Format IP for logging - includes region info if available via header
   */
  public static formatIPForLogging(req: Request): string {
    const resolution = this.getClientIP(req);
    const geoHeader = req.headers['cf-ipcountry'] || 
                     req.headers['x-vercel-ip-country'] ||
                     'unknown';
    
    return `${resolution.ip}${geoHeader && geoHeader !== 'unknown' ? ` (${geoHeader})` : ''}`;
  }

  /**
   * Check if request is from a trusted proxy
   */
  public static isTrustedProxy(req: Request): boolean {
    return (req as any).ip !== req.socket?.remoteAddress;
  }

  /**
   * Get detailed IP information for security logging
   */
  public static getIPInfo(req: Request): {
    clientIP: string;
    socketIP: string | undefined;
    proxyHeaders: Record<string, string>;
    isBehindProxy: boolean;
  } {
    const resolution = this.getClientIP(req);
    const socketIP = req.socket?.remoteAddress;
    
    const proxyHeaders: Record<string, string> = {};
    const proxyHeaderNames = [
      'x-forwarded-for', 'x-real-ip', 'x-client-ip',
      'cf-connecting-ip', 'fly-client-ip', 'x-vercel-forwarded-for',
      'x-amzn-trace-id', 'forwarded'
    ];

    for (const headerName of proxyHeaderNames) {
      const value = req.headers[headerName];
      if (value) {
        proxyHeaders[headerName] = String(value);
      }
    }

    return {
      clientIP: resolution.ip,
      socketIP,
      proxyHeaders,
      isBehindProxy: resolution.isProxied
    };
  }
}

export default IPResolution;
