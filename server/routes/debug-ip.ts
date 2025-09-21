import { Request, Response } from 'express';
import GeolocationService from '../services/geolocationService';
import requestIp from 'request-ip';

export const debugIpDetection = async (req: Request, res: Response) => {
  try {
    // Original socket IP
    const socketIp = req.socket.remoteAddress;
    
    // Enhanced IP detection
    const enhancedIp = GeolocationService.getClientIp(req);
    
    // Request-ip package result
    const requestIpResult = requestIp.getClientIp(req);
    
    // All headers related to IP
    const ipHeaders = {
      'x-forwarded-for': req.headers['x-forwarded-for'],
      'x-real-ip': req.headers['x-real-ip'],
      'cf-connecting-ip': req.headers['cf-connecting-ip'],
      'x-client-ip': req.headers['x-client-ip'],
      'x-cluster-client-ip': req.headers['x-cluster-client-ip'],
      'forwarded': req.headers['forwarded'],
      'forwarded-for': req.headers['forwarded-for']
    };
    
    // Get geolocation for the enhanced IP
    const geolocation = await GeolocationService.getGeoLocationEnhanced(enhancedIp);
    
    const debugInfo = {
      timestamp: new Date().toISOString(),
      detectedIps: {
        socket: socketIp,
        enhanced: enhancedIp,
        requestIp: requestIpResult
      },
      headers: ipHeaders,
      geolocation: geolocation,
      environment: process.env.NODE_ENV || 'development'
    };
    
    console.log('🔍 IP Detection Debug:', JSON.stringify(debugInfo, null, 2));
    
    res.json({
      success: true,
      message: 'IP detection debug info',
      data: debugInfo
    });
  } catch (error) {
    console.error('Error in IP debug endpoint:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to debug IP detection',
      details: error instanceof Error ? error.message : 'Unknown error'
    });
  }
};
