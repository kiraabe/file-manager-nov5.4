import { Request, Response } from "express";

// Mock geolocation data for development
const mockGeoData: { [key: string]: { country: string; city: string; } } = {
  '192.168.1.101': { country: 'United States', city: 'New York' },
  '192.168.1.102': { country: 'United States', city: 'Los Angeles' },
  '192.168.1.103': { country: 'Canada', city: 'Toronto' },
  '10.0.0.15': { country: 'Germany', city: 'Berlin' },
  '203.0.113.45': { country: 'United Kingdom', city: 'London' },
  '127.0.0.1': { country: 'Local', city: 'Localhost' },
  'localhost': { country: 'Local', city: 'Localhost' }
};

// Get geolocation for a single IP address
export const getGeolocation = async (req: Request, res: Response) => {
  try {
    const { ip } = req.params;
    
    console.log(`🌍 Geolocation lookup for IP: ${ip}`);
    
    if (!ip || ip === 'unknown' || ip === 'null' || ip === 'undefined') {
      return res.json({
        country: 'Unknown',
        city: 'Unknown',
        ip: ip
      });
    }
    
    // Check if it's a private/local IP
    if (isPrivateIP(ip) || ip === '127.0.0.1' || ip === 'localhost') {
      return res.json({
        country: 'Local Network',
        city: 'Private IP',
        ip: ip
      });
    }
    
    // For development, use mock data
    const geoData = mockGeoData[ip] || getRandomGeoData();
    
    console.log(`✅ Geolocation result for ${ip}:`, geoData);
    
    res.json({
      country: geoData.country,
      city: geoData.city,
      ip: ip
    });
    
  } catch (error) {
    console.error('Error in geolocation lookup:', error);
    res.status(500).json({
      error: 'Geolocation lookup failed',
      country: 'Unknown',
      city: 'Unknown',
      ip: req.params.ip
    });
  }
};

// Get geolocation for multiple IP addresses (bulk lookup)
export const getBulkGeolocation = async (req: Request, res: Response) => {
  try {
    const { ips } = req.body;
    
    if (!Array.isArray(ips)) {
      return res.status(400).json({ error: 'IPs must be an array' });
    }
    
    console.log(`🌍 Bulk geolocation lookup for ${ips.length} IPs`);
    
    const results: { [key: string]: { country: string; city: string; } } = {};
    
    for (const ip of ips) {
      if (!ip || ip === 'unknown' || ip === 'null' || ip === 'undefined') {
        results[ip] = { country: 'Unknown', city: 'Unknown' };
        continue;
      }
      
      // Check if it's a private/local IP
      if (isPrivateIP(ip) || ip === '127.0.0.1' || ip === 'localhost') {
        results[ip] = { country: 'Local Network', city: 'Private IP' };
        continue;
      }
      
      // For development, use mock data
      results[ip] = mockGeoData[ip] || getRandomGeoData();
    }
    
    console.log(`✅ Bulk geolocation completed for ${Object.keys(results).length} IPs`);
    
    res.json(results);
    
  } catch (error) {
    console.error('Error in bulk geolocation lookup:', error);
    res.status(500).json({ error: 'Bulk geolocation lookup failed' });
  }
};

// Helper function to check if IP is private
function isPrivateIP(ip: string): boolean {
  const privateIPRegex = /^(10\.|172\.(1[6-9]|2[0-9]|3[01])\.|192\.168\.)/;
  return privateIPRegex.test(ip);
}

// Helper function to generate random geolocation data for unknown IPs
function getRandomGeoData(): { country: string; city: string; } {
  const locations = [
    { country: 'United States', city: 'San Francisco' },
    { country: 'United States', city: 'Seattle' },
    { country: 'United States', city: 'Chicago' },
    { country: 'United Kingdom', city: 'Manchester' },
    { country: 'Germany', city: 'Munich' },
    { country: 'France', city: 'Paris' },
    { country: 'Japan', city: 'Tokyo' },
    { country: 'Australia', city: 'Sydney' },
    { country: 'Canada', city: 'Vancouver' },
    { country: 'Netherlands', city: 'Amsterdam' }
  ];
  
  return locations[Math.floor(Math.random() * locations.length)];
}

// Health check endpoint for geolocation service
export const getGeolocationHealth = async (req: Request, res: Response) => {
  res.json({
    status: 'healthy',
    service: 'geolocation',
    version: '1.0.0',
    endpoints: [
      'GET /api/geolocation/:ip',
      'POST /api/geolocation/bulk'
    ]
  });
};
