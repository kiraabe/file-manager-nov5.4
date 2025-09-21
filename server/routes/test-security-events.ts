import { Request, Response } from "express";
import { SecurityAudit } from "../db/connection";

/**
 * Generate test security audit events for testing purposes
 * Admin only endpoint
 */
export const generateTestSecurityEvents = async (req: Request, res: Response) => {
  try {
    console.log("🧪 Generating test security events...");
    
    const testEvents = [
      {
        email: "test.user@example.com",
        event_type: "failed_login",
        details: "Failed login attempt - invalid password",
        severity: "medium",
        ip_address: "192.168.1.100",
        user_agent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
      },
      {
        email: "admin@example.com",
        event_type: "successful_login",
        details: "Successful admin login",
        severity: "low",
        ip_address: "192.168.1.50",
        user_agent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
      },
      {
        email: "suspicious.user@example.com",
        event_type: "failed_login",
        details: "Multiple failed login attempts from suspicious IP",
        severity: "high",
        ip_address: "10.0.0.1",
        user_agent: "curl/7.68.0",
      },
      {
        email: "locked.user@example.com",
        event_type: "account_locked",
        details: "Account locked due to 5 failed login attempts",
        severity: "critical",
        ip_address: "203.0.113.1",
        user_agent: "Mozilla/5.0 (compatible; Bot/1.0)",
      },
      {
        email: "locked.user@example.com",
        event_type: "account_unlocked",
        details: "Account unlocked by admin after security review",
        severity: "medium",
        ip_address: "192.168.1.10",
        user_agent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36",
      },
      {
        email: "admin@example.com",
        event_type: "suspicious_activity",
        details: "Admin account accessed from unusual location",
        severity: "critical",
        ip_address: "203.0.113.100",
        user_agent: "Python-requests/2.25.1",
      },
    ];

    // Create test events with random timestamps in the last 24 hours
    const createdEvents = [];
    for (const event of testEvents) {
      const randomHoursAgo = Math.floor(Math.random() * 24);
      const created_at = new Date(Date.now() - randomHoursAgo * 60 * 60 * 1000);
      
      const createdEvent = await SecurityAudit.create({
        ...event,
        created_at,
      });
      createdEvents.push(createdEvent);
    }

    console.log(`✅ Generated ${createdEvents.length} test security events`);
    res.json({
      message: `Successfully generated ${createdEvents.length} test security events`,
      events: createdEvents.map(event => ({
        id: event.id,
        email: event.email,
        event_type: event.event_type,
        severity: event.severity,
        created_at: event.created_at,
      })),
    });
  } catch (error) {
    console.error("❌ Error generating test security events:", error);
    res.status(500).json({ error: "Failed to generate test security events" });
  }
};
