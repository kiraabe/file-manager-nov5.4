import { Request, Response } from "express";
import { getClientIP } from "../utils/activityLogger";

/**
 * Test endpoint to demonstrate improved IP address detection
 * Shows the real client IP and debugging information
 */
export const handleGetIPInfo = (req: Request, res: Response) => {
  try {
    // Get the real client IP using our improved function
    const clientIP = getClientIP(req);
    
    // Collect all IP-related headers for debugging
    const headers = {
      'x-forwarded-for': req.headers['x-forwarded-for'],
      'x-real-ip': req.headers['x-real-ip'],
      'cf-connecting-ip': req.headers['cf-connecting-ip'],
      'x-client-ip': req.headers['x-client-ip'],
      'forwarded': req.headers['forwarded'],
    };
    
    // Response with comprehensive IP information
    const ipInfo = {
      // Primary result
      detectedIP: clientIP,
      
      // Technical details for debugging
      debug: {
        // Express built-in (after trust proxy enabled)
        expressIP: req.ip,
        
        // Raw connection info
        connectionRemoteAddress: req.connection?.remoteAddress,
        socketRemoteAddress: req.socket?.remoteAddress,
        
        // All relevant headers
        headers: headers,
        
        // Environment info
        environment: process.env.NODE_ENV,
        trustProxy: true, // We enabled this
      },
      
      // Security assessment
      security: {
        isLocalhost: clientIP === '127.0.0.1' || clientIP === '::1',
        isPrivateNetwork: (
          clientIP.startsWith('10.') ||
          clientIP.startsWith('192.168.') ||
          clientIP.match(/^172\.(1[6-9]|2[0-9]|3[0-1])\./)
        ),
        isKnownProxy: !!(headers['x-forwarded-for'] || headers['x-real-ip']),
        isCloudflare: !!headers['cf-connecting-ip'],
      }
    };
    
    res.json({
      success: true,
      data: ipInfo,
      message: "IP information retrieved successfully"
    });
    
  } catch (error) {
    console.error("Error getting IP info:", error);
    res.status(500).json({
      success: false,
      error: "Failed to retrieve IP information",
      details: error instanceof Error ? error.message : "Unknown error"
    });
  }
};
