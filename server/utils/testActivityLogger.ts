/**
 * Test script to verify activity logger functionality
 * This demonstrates the improved IP, user agent, and timestamp capture
 */

import { Request } from "express";
import { getClientIP, getUserAgent, logActivity } from "./activityLogger";

// Mock request object for testing
function createMockRequest(overrides: Partial<Request> = {}): Request {
  const mockRequest: Partial<Request> = {
    headers: {
      'x-forwarded-for': '203.0.113.195, 198.51.100.178',
      'x-real-ip': '203.0.113.195',
      'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
      'accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8',
      'accept-language': 'en-US,en;q=0.5',
      'accept-encoding': 'gzip, deflate, br',
    },
    ip: '127.0.0.1',
    connection: {
      remoteAddress: '127.0.0.1',
    },
    socket: {
      remoteAddress: '127.0.0.1',
    },
    get: function(name: string) {
      return this.headers?.[name.toLowerCase()] as string;
    },
    ...overrides,
  };

  return mockRequest as Request;
}

export function testActivityLogger() {
  console.log('\n=== Testing Activity Logger Utility ===\n');

  // Test 1: Basic IP extraction
  console.log('1. Testing IP Address Extraction:');
  
  const req1 = createMockRequest();
  const ip1 = getClientIP(req1);
  console.log(`   X-Forwarded-For: ${req1.headers?.['x-forwarded-for']}`);
  console.log(`   X-Real-IP: ${req1.headers?.['x-real-ip']}`);
  console.log(`   req.ip: ${req1.ip}`);
  console.log(`   → Extracted IP: ${ip1}`);

  // Test 2: User Agent extraction
  console.log('\n2. Testing User Agent Extraction:');
  
  const userAgent1 = getUserAgent(req1);
  console.log(`   User-Agent header: ${req1.headers?.['user-agent']}`);
  console.log(`   → Extracted User Agent: ${userAgent1.substring(0, 80)}...`);

  // Test 3: Multiple IP scenarios
  console.log('\n3. Testing Various IP Scenarios:');
  
  const scenarios = [
    {
      name: 'Behind Cloudflare',
      headers: { 'cf-connecting-ip': '192.0.2.146' }
    },
    {
      name: 'Multiple proxies',
      headers: { 'x-forwarded-for': '203.0.113.195, 198.51.100.178, 192.0.2.146' }
    },
    {
      name: 'Direct connection',
      headers: {},
      ip: '198.51.100.42'
    },
    {
      name: 'Load balancer',
      headers: { 'x-client-ip': '203.0.113.83' }
    }
  ];

  scenarios.forEach(scenario => {
    const req = createMockRequest({
      headers: scenario.headers,
      ip: scenario.ip || '127.0.0.1'
    });
    const extractedIP = getClientIP(req);
    console.log(`   ${scenario.name}: ${extractedIP}`);
  });

  // Test 4: Timestamp precision
  console.log('\n4. Testing Timestamp Precision:');
  
  const timestamps = [];
  for (let i = 0; i < 5; i++) {
    timestamps.push(new Date());
    // Small delay to ensure different timestamps
    const start = Date.now();
    while (Date.now() - start < 2) { /* busy wait */ }
  }
  
  console.log('   Generated timestamps:');
  timestamps.forEach((ts, index) => {
    console.log(`   ${index + 1}. ${ts.toISOString()} (${ts.getTime()})`);
  });

  // Test 5: Real activity logging (if database is available)
  console.log('\n5. Testing Real Activity Logging:');
  console.log('   Note: This would require database connection and valid user ID');
  console.log('   Example call:');
  console.log(`   await logActivity({
     req: mockRequest,
     userId: 'user-123',
     action: 'login',
     details: 'Test login activity'
   });`);

  console.log('\n=== Activity Logger Test Complete ===\n');
}

// Export for potential usage in development
export { createMockRequest };
