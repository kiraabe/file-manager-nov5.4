import { Request, Response } from "express";
import IPResolution from "../utils/ipResolution";

/**
 * IP Resolution Diagnostics
 * Provides detailed information about how IP addresses are being resolved
 * Useful for debugging proxy configuration issues
 */

export const handleIPDiagnostics = async (req: Request, res: Response) => {
  try {
    const ipInfo = IPResolution.getIPInfo(req);
    const ipResolution = IPResolution.getClientIP(req);

    const diagnosticData = {
      timestamp: new Date().toISOString(),
      environment: {
        nodeEnv: process.env.NODE_ENV || "development",
        trustProxy: (req as any).app?.settings?.["trust proxy"] || "unknown",
        protocol: req.protocol,
        hostname: req.hostname,
        originalUrl: req.originalUrl,
      },
      ipResolution: {
        detectedIP: ipResolution.ip,
        source: ipResolution.source,
        isRealIP: ipResolution.isRealIP,
        isProxied: ipResolution.isProxied,
        proxySources: ipResolution.proxySources,
      },
      detailedIPInfo: ipInfo,
      rawHeaders: {
        "user-agent": req.headers["user-agent"],
        "x-forwarded-for": req.headers["x-forwarded-for"],
        "x-real-ip": req.headers["x-real-ip"],
        "x-client-ip": req.headers["x-client-ip"],
        "cf-connecting-ip": req.headers["cf-connecting-ip"],
        "fly-client-ip": req.headers["fly-client-ip"],
        "x-vercel-forwarded-for": req.headers["x-vercel-forwarded-for"],
        "x-vercel-ip": req.headers["x-vercel-ip"],
        "x-amzn-trace-id": req.headers["x-amzn-trace-id"],
        forwarded: req.headers["forwarded"],
      },
      socketInfo: {
        remoteAddress: req.socket?.remoteAddress,
        remotePort: req.socket?.remotePort,
        localAddress: req.socket?.localAddress,
        localPort: req.socket?.localPort,
      },
      recommendation: getRecommendation(
        ipResolution,
        process.env.NODE_ENV || "development",
      ),
    };

    res.json(diagnosticData);
  } catch (error) {
    console.error("[IP Diagnostics] Error:", error);
    res.status(500).json({
      error: "Failed to run IP diagnostics",
      message: error instanceof Error ? error.message : "Unknown error",
    });
  }
};

function getRecommendation(ipResolution: any, nodeEnv: string): string {
  if (nodeEnv === "development") {
    if (ipResolution.ip === "127.0.0.1" || ipResolution.ip === "::1") {
      return "Development environment - localhost IP is expected. When deployed, real IPs should appear.";
    }
    return `Development environment - detected IP ${ipResolution.ip} from ${ipResolution.source}`;
  }

  if (!ipResolution.isRealIP) {
    return `⚠️  Production environment - received private/local IP (${ipResolution.ip}). This suggests proxy headers are not configured correctly. Ensure your reverse proxy (Fly.io, Vercel, etc.) is properly configured to forward client IP headers.`;
  }

  if (!ipResolution.isProxied) {
    return `⚠️  Production environment - no proxy headers detected. If behind a proxy/CDN, ensure it's configured to forward client IP in headers like X-Forwarded-For, CF-Connecting-IP, or Fly-Client-IP.`;
  }

  return `✅ Production environment - real client IP (${ipResolution.ip}) properly detected from ${ipResolution.source}`;
}

export const handleIPDiagnosticsAdminOnly = async (
  req: Request,
  res: Response,
) => {
  // This is the same as handleIPDiagnostics but can be protected by admin middleware
  return handleIPDiagnostics(req, res);
};

/**
 * Test endpoint to simulate login IP logging
 */
export const handleTestLoginIPLogging = async (req: Request, res: Response) => {
  try {
    const ipInfo = IPResolution.getIPInfo(req);
    const ipResolution = IPResolution.getClientIP(req);

    // Simulate what would be logged in a real login scenario
    const simulatedLoginLog = {
      event_type: "successful_login",
      email: "test@example.com",
      ip_address: ipResolution.ip,
      ip_source: ipResolution.source,
      timestamp: new Date().toISOString(),
      isRealIP: ipResolution.isRealIP,
      isBehindProxy: ipInfo.isBehindProxy,
      details: {
        user_agent: req.headers["user-agent"],
        socket_ip: ipInfo.socketIP,
        detected_via: ipResolution.source,
        proxy_headers_present: Object.keys(ipInfo.proxyHeaders),
      },
    };

    res.json({
      message: "This is what would be logged during login",
      simulatedLog: simulatedLoginLog,
      recommendations: {
        if_development:
          "In development, localhost IPs (127.0.0.1) are expected",
        if_production:
          "In production, ensure your deployment platform (Fly.io, Vercel, etc.) is configured to forward the X-Forwarded-For or equivalent header",
        testing:
          "To test real IP logging in production, access this endpoint from your deployed application URL",
      },
    });
  } catch (error) {
    console.error("[Test Login IP Logging] Error:", error);
    res.status(500).json({
      error: "Failed to test login IP logging",
      message: error instanceof Error ? error.message : "Unknown error",
    });
  }
};
