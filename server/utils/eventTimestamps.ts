import { Request } from "express";
import { getClientIP, getUserAgent } from "./activityLogger";

/**
 * Event Timestamp Utilities for PostgreSQL
 * Provides centralized functions for handling event timestamps with high precision
 */

/**
 * Get current timestamp with millisecond precision for PostgreSQL
 * Uses PostgreSQL's timestamp functions for consistency with database triggers
 */
export function getPreciseTimestamp(): string {
  // PostgreSQL timestamp format: 'YYYY-MM-DD HH:MM:SS.fff'
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  const hours = String(now.getHours()).padStart(2, '0');
  const minutes = String(now.getMinutes()).padStart(2, '0');
  const seconds = String(now.getSeconds()).padStart(2, '0');
  const milliseconds = String(now.getMilliseconds()).padStart(3, '0');
  
  return `${year}-${month}-${day} ${hours}:${minutes}:${seconds}.${milliseconds}`;
}

/**
 * Get current UTC timestamp for consistent timezone handling
 */
export function getUTCTimestamp(): string {
  const now = new Date();
  return now.toISOString();
}

/**
 * Base interface for all events
 */
export interface BaseEventData {
  event_name: string;
  user_id?: string;
  ip_address?: string;
  user_agent?: string;
  severity?: 'low' | 'medium' | 'high' | 'critical';
  category?: string;
  event_data?: Record<string, any>;
  created_at?: string;
}

/**
 * Enhanced event data with request context
 */
export interface EventWithRequestContext extends BaseEventData {
  req?: Request;
}

/**
 * Prepare event data with proper timestamps and request context
 */
export function prepareEventData(eventData: EventWithRequestContext): BaseEventData {
  const { req, ...baseData } = eventData;
  
  // Prepare the event with proper context
  const preparedEvent: BaseEventData = {
    ...baseData,
    created_at: baseData.created_at || getPreciseTimestamp(),
    severity: baseData.severity || 'low',
    category: baseData.category || 'general'
  };

  // Add request context if available
  if (req) {
    preparedEvent.ip_address = preparedEvent.ip_address || getClientIP(req);
    preparedEvent.user_agent = preparedEvent.user_agent || getUserAgent(req);
    
    // Try to get user_id from request if not provided
    if (!preparedEvent.user_id && (req as any).user?.id) {
      preparedEvent.user_id = (req as any).user.id;
    }
  }

  // Serialize event_data if it's an object
  if (preparedEvent.event_data && typeof preparedEvent.event_data === 'object') {
    preparedEvent.event_data = JSON.stringify(preparedEvent.event_data) as any;
  }

  return preparedEvent;
}

/**
 * Create a unique event ID with timestamp for deduplication
 */
export function createEventId(eventName: string, userId?: string): string {
  const timestamp = Date.now();
  const userPart = userId ? userId.slice(-6) : 'anon';
  return `${eventName}_${userPart}_${timestamp}`;
}

/**
 * Validate timestamp format for PostgreSQL compatibility
 */
export function isValidPostgreSQLTimestamp(timestamp: string): boolean {
  // PostgreSQL accepts multiple formats, but we prefer: YYYY-MM-DD HH:MM:SS.fff
  const patterns = [
    /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}(\.\d{3})?$/,  // Our preferred format
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{3})?Z?$/ // ISO format
  ];
  
  return patterns.some(pattern => pattern.test(timestamp));
}

/**
 * Convert JavaScript Date to PostgreSQL timestamp format
 */
export function dateToPostgreSQLTimestamp(date: Date): string {
  return getPreciseTimestamp();
}

/**
 * Event categories for better organization
 */
export const EVENT_CATEGORIES = {
  AUTH: 'authentication',
  FILE: 'file_management', 
  ADMIN: 'administration',
  SECURITY: 'security',
  SYSTEM: 'system',
  USER: 'user_activity',
  BACKUP: 'backup',
  NOTIFICATION: 'notification'
} as const;

/**
 * Event severity levels
 */
export const EVENT_SEVERITIES = {
  LOW: 'low',
  MEDIUM: 'medium', 
  HIGH: 'high',
  CRITICAL: 'critical'
} as const;

/**
 * Common event names for consistency
 */
export const EVENT_NAMES = {
  // Authentication events
  LOGIN_SUCCESS: 'login_success',
  LOGIN_FAILED: 'login_failed',
  LOGOUT: 'logout',
  PASSWORD_CHANGED: 'password_changed',
  ACCOUNT_LOCKED: 'account_locked',
  
  // File events
  FILE_UPLOADED: 'file_uploaded',
  FILE_DOWNLOADED: 'file_downloaded',
  FILE_SHARED: 'file_shared',
  FILE_DELETED: 'file_deleted',
  FILE_RENAMED: 'file_renamed',
  
  // Admin events
  USER_CREATED: 'user_created',
  USER_UPDATED: 'user_updated',
  USER_DELETED: 'user_deleted',
  SETTINGS_CHANGED: 'settings_changed',
  
  // Security events
  SUSPICIOUS_ACTIVITY: 'suspicious_activity',
  IP_BLOCKED: 'ip_blocked',
  MULTIPLE_FAILED_LOGINS: 'multiple_failed_logins',
  
  // System events
  SYSTEM_STARTUP: 'system_startup',
  SYSTEM_SHUTDOWN: 'system_shutdown',
  DATABASE_BACKUP: 'database_backup',
  MAINTENANCE_MODE: 'maintenance_mode'
} as const;

/**
 * Helper function to create standardized event data
 */
export function createStandardEvent(
  eventName: string,
  category: string,
  severity: 'low' | 'medium' | 'high' | 'critical' = 'low',
  eventData?: Record<string, any>,
  req?: Request
): BaseEventData {
  return prepareEventData({
    event_name: eventName,
    category,
    severity,
    event_data: eventData,
    req
  });
}

/**
 * Batch event creation helper
 */
export function createEventBatch(events: EventWithRequestContext[]): BaseEventData[] {
  return events.map(event => prepareEventData(event));
}

/**
 * Event timing utilities for performance monitoring
 */
export class EventTimer {
  private startTime: number;
  private eventName: string;
  
  constructor(eventName: string) {
    this.eventName = eventName;
    this.startTime = Date.now();
  }
  
  /**
   * Complete the timer and return event data with duration
   */
  complete(additionalData?: Record<string, any>): BaseEventData {
    const duration = Date.now() - this.startTime;
    
    return createStandardEvent(
      `${this.eventName}_completed`,
      EVENT_CATEGORIES.SYSTEM,
      'low',
      {
        duration_ms: duration,
        ...additionalData
      }
    );
  }
}

/**
 * Export types for use in other modules
 */
export type EventCategory = typeof EVENT_CATEGORIES[keyof typeof EVENT_CATEGORIES];
export type EventSeverity = typeof EVENT_SEVERITIES[keyof typeof EVENT_SEVERITIES];
export type EventName = typeof EVENT_NAMES[keyof typeof EVENT_NAMES];
