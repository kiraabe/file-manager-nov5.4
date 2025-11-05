import { Request } from "express";
import { FileActivity } from "../db/connection";
import requestIp from "request-ip";
import {
  getPreciseTimestamp,
  prepareEventData,
  EventWithRequestContext,
} from "./eventTimestamps";
import GeolocationService from "../services/geolocationService";
import IPResolution from "./ipResolution";

/**
 * Utility functions for capturing accurate activity log data
 */

/**
 * Get the real client IP address from the request
 * Uses both IPResolution for multi-proxy support and GeolocationService for geolocation
 */
export function getClientIP(req: Request): string {
  // Use IPResolution for comprehensive proxy detection
  const ipInfo = IPResolution.getClientIP(req);

  // Log if we're behind a proxy and it's a real IP
  if (ipInfo.isProxied && ipInfo.isRealIP) {
    console.log(
      `[ActivityLogger] Real client IP detected via ${ipInfo.source}: ${ipInfo.ip}`,
    );
  } else if (!ipInfo.isRealIP) {
    console.log(
      `[ActivityLogger] Local/private IP detected (${ipInfo.source}): ${ipInfo.ip} - might need proxy configuration`,
    );
  }

  return ipInfo.ip;
}

/**
 * Get the complete and exact user agent string from the request
 * Captures the full browser identification string without truncation, normalization, or substitution
 */
export function getUserAgent(req: Request): string {
  // Get the exact user-agent string from headers - do not truncate or modify
  const userAgent = req.headers["user-agent"];

  if (typeof userAgent === "string" && userAgent.trim() !== "") {
    // Return the complete, exact user agent string without any modification
    return userAgent;
  }

  // Fallback to req.get() method
  const fallbackAgent = req.get("User-Agent");
  if (typeof fallbackAgent === "string" && fallbackAgent.trim() !== "") {
    return fallbackAgent;
  }

  // Only return 'unknown' if no user agent is available at all
  return "unknown";
}

/**
 * Create an activity log entry with proper IP and user agent capture
 */
export async function logActivity({
  req,
  fileId,
  userId,
  action,
  details,
}: {
  req: Request;
  fileId?: string | null;
  userId: string;
  action:
    | "uploaded"
    | "shared"
    | "renamed"
    | "deleted"
    | "downloaded"
    | "login"
    | "logout"
    | "profile_change"
    | "password_change";
  details?: string;
}): Promise<void> {
  try {
    // Use the new precise timestamp function for consistency with database triggers
    const timestamp = getPreciseTimestamp();

    const ip_address = getClientIP(req);
    const user_agent = getUserAgent(req); // Complete, unmodified user agent string

    console.log(
      `[ActivityLogger] Logging ${action} activity for user ${userId} at ${timestamp}`,
    );
    console.log(`[ActivityLogger] IP: ${ip_address}`);
    console.log(`[ActivityLogger] User-Agent: ${user_agent}`); // Log complete user agent without truncation

    const activity = await FileActivity.create({
      file_id: fileId || null,
      user_id: userId,
      action,
      ip_address,
      user_agent, // Store complete, exact user agent string
      details,
      created_at: timestamp, // Use precise timestamp for consistency
    });

    console.log(
      `[ActivityLogger] Successfully logged activity ${activity.id} with precise timestamp: ${activity.created_at}`,
    );

    // Also log to the general events table for comprehensive tracking
    await logToEventsTable({
      event_name: `file_${action}`,
      category: "file_management",
      severity: action === "deleted" ? "medium" : "low",
      event_data: {
        file_id: fileId,
        action,
        details: details || null,
      },
      user_id: userId,
      ip_address,
      user_agent,
      created_at: timestamp,
    });
  } catch (error) {
    console.error("Failed to log activity:", error);
    // Don't throw to avoid breaking the main request
  }
}

/**
 * Log an event to the general events table
 * This provides a centralized event log across all application activities
 */
export async function logToEventsTable(eventData: {
  event_name: string;
  category?: string;
  severity?: "low" | "medium" | "high" | "critical";
  event_data?: Record<string, any>;
  user_id?: string;
  ip_address?: string;
  user_agent?: string;
  created_at?: string;
}): Promise<void> {
  try {
    const { sequelize } = await import("../db/connection");

    const timestamp = eventData.created_at || getPreciseTimestamp();
    const eventDataString = eventData.event_data
      ? JSON.stringify(eventData.event_data)
      : null;

    await sequelize.query(
      `INSERT INTO events (event_name, event_data, user_id, ip_address, user_agent, severity, category, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      {
        replacements: [
          eventData.event_name,
          eventDataString,
          eventData.user_id || null,
          eventData.ip_address || null,
          eventData.user_agent || null,
          eventData.severity || "low",
          eventData.category || "general",
          timestamp,
        ],
      },
    );

    console.log(
      `[EventLogger] Logged event '${eventData.event_name}' to events table`,
    );
  } catch (error) {
    console.error("Failed to log to events table:", error);
    // Don't throw to avoid breaking the main request
  }
}

/**
 * Batch create multiple activity log entries with proper timestamps
 */
export async function logMultipleActivities({
  req,
  userId,
  activities,
}: {
  req: Request;
  userId: string;
  activities: Array<{
    fileId?: string | null;
    action:
      | "uploaded"
      | "shared"
      | "renamed"
      | "deleted"
      | "downloaded"
      | "login"
      | "logout"
      | "profile_change"
      | "password_change";
    details?: string;
  }>;
}): Promise<void> {
  try {
    // Capture precise server timestamp at moment of processing
    const baseTimestamp = new Date();
    const ip_address = getClientIP(req);
    const user_agent = getUserAgent(req); // Complete, exact user agent string

    const activityEntries = activities.map((activity, index) => ({
      file_id: activity.fileId || null,
      user_id: userId,
      action: activity.action,
      ip_address,
      user_agent, // Store complete, exact user agent string for each activity
      details: activity.details,
      created_at: new Date(baseTimestamp.getTime() + index * 10), // Ensure unique timestamps with 10ms increments for precise ordering
    }));

    console.log(
      `[ActivityLogger] Batch logging ${activities.length} activities for user ${userId}`,
    );
    console.log(
      `[ActivityLogger] Base timestamp: ${baseTimestamp.toISOString()}`,
    );
    console.log(`[ActivityLogger] IP: ${ip_address}`);
    console.log(`[ActivityLogger] User-Agent: ${user_agent}`); // Log complete user agent

    const createdActivities = await FileActivity.bulkCreate(activityEntries);
    console.log(
      `[ActivityLogger] Successfully batch logged ${createdActivities.length} activities with precise timestamps`,
    );
  } catch (error) {
    console.error("Failed to batch log activities:", error);
    // Don't throw to avoid breaking the main request
  }
}
