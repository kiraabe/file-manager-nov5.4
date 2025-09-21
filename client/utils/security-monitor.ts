/**
 * Security Logging and Monitoring System for Login
 * Provides comprehensive security event tracking, anomaly detection,
 * and threat monitoring capabilities
 */

import { LoginError, LoginErrorType, ErrorSeverity } from '@shared/error-types';

// Security Event Types
export enum SecurityEventType {
  LOGIN_ATTEMPT = 'login_attempt',
  LOGIN_SUCCESS = 'login_success',
  LOGIN_FAILURE = 'login_failure',
  ACCOUNT_LOCKOUT = 'account_lockout',
  SUSPICIOUS_ACTIVITY = 'suspicious_activity',
  BRUTE_FORCE_DETECTED = 'brute_force_detected',
  RATE_LIMIT_EXCEEDED = 'rate_limit_exceeded',
  CREDENTIAL_STUFFING = 'credential_stuffing',
  SESSION_HIJACK_ATTEMPT = 'session_hijack_attempt',
  UNUSUAL_LOCATION = 'unusual_location',
  DEVICE_FINGERPRINT_MISMATCH = 'device_fingerprint_mismatch',
  PASSWORD_SPRAY_ATTACK = 'password_spray_attack',
  CAPTCHA_BYPASS_ATTEMPT = 'captcha_bypass_attempt',
  MAINTENANCE_MODE_BYPASS = 'maintenance_mode_bypass',
}

// Security Event Structure
export interface SecurityEvent {
  eventId: string;
  timestamp: number;
  eventType: SecurityEventType;
  severity: ErrorSeverity;
  userId?: string;
  email?: string; // Hashed for privacy
  ipAddress?: string;
  userAgent: string;
  sessionId?: string;
  deviceFingerprint?: string;
  geolocation?: {
    country?: string;
    region?: string;
    city?: string;
    coordinates?: {
      latitude: number;
      longitude: number;
    };
  };
  details: Record<string, unknown>;
  metadata: {
    requestId?: string;
    correlationId?: string;
    source: 'client' | 'server';
    environment: 'development' | 'staging' | 'production';
    version: string;
  };
  riskScore: number; // 0-100, higher is riskier
  blockedByPolicy?: boolean;
  mitigationAction?: 'none' | 'throttle' | 'block' | 'require_verification' | 'escalate';
}

// Risk Assessment Configuration
interface RiskAssessmentConfig {
  failedLoginThreshold: number;
  suspiciousPatternWindow: number; // milliseconds
  unusualLocationWeight: number;
  deviceFingerprintWeight: number;
  velocityCheckWeight: number;
  timeOfDayWeight: number;
  geoVelocityThreshold: number; // km/h
  maxRiskScore: number;
}

// Default risk configuration
const DEFAULT_RISK_CONFIG: RiskAssessmentConfig = {
  failedLoginThreshold: 3,
  suspiciousPatternWindow: 5 * 60 * 1000, // 5 minutes
  unusualLocationWeight: 25,
  deviceFingerprintWeight: 20,
  velocityCheckWeight: 30,
  timeOfDayWeight: 10,
  geoVelocityThreshold: 800, // Faster than commercial flight
  maxRiskScore: 100,
};

// Security Monitor Class
export class SecurityMonitor {
  private static instance: SecurityMonitor;
  private events: SecurityEvent[] = [];
  private config: RiskAssessmentConfig;
  private userSessions: Map<string, SecurityEvent[]> = new Map();
  private ipAddressSessions: Map<string, SecurityEvent[]> = new Map();
  private deviceFingerprints: Map<string, SecurityEvent[]> = new Map();

  private constructor(config: Partial<RiskAssessmentConfig> = {}) {
    this.config = { ...DEFAULT_RISK_CONFIG, ...config };
  }

  static getInstance(config?: Partial<RiskAssessmentConfig>): SecurityMonitor {
    if (!this.instance) {
      this.instance = new SecurityMonitor(config);
    }
    return this.instance;
  }

  // Log security event
  logEvent(event: Omit<SecurityEvent, 'eventId' | 'timestamp' | 'riskScore'>): SecurityEvent {
    const securityEvent: SecurityEvent = {
      ...event,
      eventId: this.generateEventId(),
      timestamp: Date.now(),
      riskScore: this.calculateRiskScore(event),
    };

    // Store event
    this.events.push(securityEvent);
    this.updateUserSession(securityEvent);
    this.updateIPSession(securityEvent);
    this.updateDeviceSession(securityEvent);

    // Check for immediate threats
    this.performRealTimeAnalysis(securityEvent);

    // Trim old events to prevent memory leaks
    this.trimOldEvents();

    return securityEvent;
  }

  // Calculate risk score for an event
  private calculateRiskScore(event: Omit<SecurityEvent, 'eventId' | 'timestamp' | 'riskScore'>): number {
    let riskScore = 0;

    // Base risk by event type
    const baseRisk = this.getBaseRiskScore(event.eventType);
    riskScore += baseRisk;

    // Failed login frequency
    if (event.eventType === SecurityEventType.LOGIN_FAILURE) {
      const recentFailures = this.getRecentFailedLogins(event.email || event.ipAddress || '');
      riskScore += Math.min(recentFailures * 15, 60);
    }

    // Unusual location
    if (event.geolocation && event.email) {
      const locationRisk = this.assessLocationRisk(event.email, event.geolocation);
      riskScore += locationRisk * this.config.unusualLocationWeight / 100;
    }

    // Device fingerprint mismatch
    if (event.deviceFingerprint && event.email) {
      const deviceRisk = this.assessDeviceRisk(event.email, event.deviceFingerprint);
      riskScore += deviceRisk * this.config.deviceFingerprintWeight / 100;
    }

    // Velocity check
    const velocityRisk = this.assessVelocityRisk(event);
    riskScore += velocityRisk * this.config.velocityCheckWeight / 100;

    // Time of day anomaly
    const timeRisk = this.assessTimeOfDayRisk(event.email || '');
    riskScore += timeRisk * this.config.timeOfDayWeight / 100;

    return Math.min(riskScore, this.config.maxRiskScore);
  }

  private getBaseRiskScore(eventType: SecurityEventType): number {
    const riskMap: Record<SecurityEventType, number> = {
      [SecurityEventType.LOGIN_ATTEMPT]: 0,
      [SecurityEventType.LOGIN_SUCCESS]: 0,
      [SecurityEventType.LOGIN_FAILURE]: 10,
      [SecurityEventType.ACCOUNT_LOCKOUT]: 25,
      [SecurityEventType.SUSPICIOUS_ACTIVITY]: 40,
      [SecurityEventType.BRUTE_FORCE_DETECTED]: 70,
      [SecurityEventType.RATE_LIMIT_EXCEEDED]: 30,
      [SecurityEventType.CREDENTIAL_STUFFING]: 80,
      [SecurityEventType.SESSION_HIJACK_ATTEMPT]: 90,
      [SecurityEventType.UNUSUAL_LOCATION]: 35,
      [SecurityEventType.DEVICE_FINGERPRINT_MISMATCH]: 25,
      [SecurityEventType.PASSWORD_SPRAY_ATTACK]: 75,
      [SecurityEventType.CAPTCHA_BYPASS_ATTEMPT]: 60,
      [SecurityEventType.MAINTENANCE_MODE_BYPASS]: 85,
    };
    return riskMap[eventType] || 0;
  }

  private getRecentFailedLogins(identifier: string): number {
    const cutoffTime = Date.now() - this.config.suspiciousPatternWindow;
    return this.events.filter(event => 
      event.timestamp > cutoffTime &&
      event.eventType === SecurityEventType.LOGIN_FAILURE &&
      (event.email === identifier || event.ipAddress === identifier)
    ).length;
  }

  private assessLocationRisk(email: string, location: SecurityEvent['geolocation']): number {
    if (!location) return 0;

    const userEvents = this.userSessions.get(email) || [];
    const recentLocations = userEvents
      .filter(event => event.timestamp > Date.now() - 24 * 60 * 60 * 1000) // Last 24 hours
      .map(event => event.geolocation)
      .filter(Boolean);

    if (recentLocations.length === 0) return 0;

    // Check if location is significantly different from recent ones
    const isUnusual = recentLocations.every(recentLoc => {
      if (!recentLoc?.country || !location.country) return false;
      return recentLoc.country !== location.country;
    });

    return isUnusual ? 50 : 0;
  }

  private assessDeviceRisk(email: string, deviceFingerprint: string): number {
    const userEvents = this.userSessions.get(email) || [];
    const recentDevices = userEvents
      .filter(event => event.timestamp > Date.now() - 7 * 24 * 60 * 60 * 1000) // Last 7 days
      .map(event => event.deviceFingerprint)
      .filter(Boolean);

    if (recentDevices.length === 0) return 0;

    const isNewDevice = !recentDevices.includes(deviceFingerprint);
    return isNewDevice ? 40 : 0;
  }

  private assessVelocityRisk(event: Omit<SecurityEvent, 'eventId' | 'timestamp' | 'riskScore'>): number {
    if (!event.geolocation?.coordinates || !event.email) return 0;

    const userEvents = this.userSessions.get(event.email) || [];
    const recentEvent = userEvents
      .filter(e => e.timestamp > Date.now() - 60 * 60 * 1000) // Last hour
      .filter(e => e.geolocation?.coordinates)
      .sort((a, b) => b.timestamp - a.timestamp)[0];

    if (!recentEvent?.geolocation?.coordinates) return 0;

    const distance = this.calculateDistance(
      event.geolocation.coordinates,
      recentEvent.geolocation.coordinates
    );

    const timeDiff = (Date.now() - recentEvent.timestamp) / (1000 * 60 * 60); // hours
    const velocity = distance / timeDiff; // km/h

    return velocity > this.config.geoVelocityThreshold ? 80 : 0;
  }

  private assessTimeOfDayRisk(email: string): number {
    if (!email) return 0;

    const userEvents = this.userSessions.get(email) || [];
    const recentLogins = userEvents
      .filter(event => 
        event.eventType === SecurityEventType.LOGIN_SUCCESS &&
        event.timestamp > Date.now() - 30 * 24 * 60 * 60 * 1000 // Last 30 days
      );

    if (recentLogins.length < 5) return 0; // Need enough data

    const currentHour = new Date().getHours();
    const usualHours = recentLogins.map(event => new Date(event.timestamp).getHours());
    const averageHour = usualHours.reduce((sum, hour) => sum + hour, 0) / usualHours.length;

    const hourDifference = Math.abs(currentHour - averageHour);
    const normalizedDifference = Math.min(hourDifference, 12); // Max 12 hours difference

    return normalizedDifference > 6 ? 30 : 0; // Unusual if more than 6 hours difference
  }

  private calculateDistance(coord1: { latitude: number; longitude: number }, coord2: { latitude: number; longitude: number }): number {
    const R = 6371; // Earth's radius in km
    const dLat = this.toRadians(coord2.latitude - coord1.latitude);
    const dLon = this.toRadians(coord2.longitude - coord1.longitude);
    const a = 
      Math.sin(dLat/2) * Math.sin(dLat/2) +
      Math.cos(this.toRadians(coord1.latitude)) * Math.cos(this.toRadians(coord2.latitude)) * 
      Math.sin(dLon/2) * Math.sin(dLon/2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
    return R * c;
  }

  private toRadians(degrees: number): number {
    return degrees * (Math.PI / 180);
  }

  private performRealTimeAnalysis(event: SecurityEvent): void {
    // Check for brute force attacks
    if (this.detectBruteForce(event)) {
      this.logEvent({
        ...event,
        eventType: SecurityEventType.BRUTE_FORCE_DETECTED,
        severity: ErrorSeverity.HIGH,
        mitigationAction: 'block',
      });
    }

    // Check for credential stuffing
    if (this.detectCredentialStuffing(event)) {
      this.logEvent({
        ...event,
        eventType: SecurityEventType.CREDENTIAL_STUFFING,
        severity: ErrorSeverity.HIGH,
        mitigationAction: 'require_verification',
      });
    }

    // Check for password spray attack
    if (this.detectPasswordSpray(event)) {
      this.logEvent({
        ...event,
        eventType: SecurityEventType.PASSWORD_SPRAY_ATTACK,
        severity: ErrorSeverity.HIGH,
        mitigationAction: 'throttle',
      });
    }

    // Alert on high-risk events
    if (event.riskScore > 70) {
      this.escalateSecurityEvent(event);
    }
  }

  private detectBruteForce(event: SecurityEvent): boolean {
    if (event.eventType !== SecurityEventType.LOGIN_FAILURE) return false;

    const identifier = event.email || event.ipAddress || '';
    const recentFailures = this.getRecentFailedLogins(identifier);
    
    return recentFailures >= this.config.failedLoginThreshold;
  }

  private detectCredentialStuffing(event: SecurityEvent): boolean {
    if (event.eventType !== SecurityEventType.LOGIN_FAILURE) return false;

    const ipEvents = this.ipAddressSessions.get(event.ipAddress || '') || [];
    const recentAttempts = ipEvents.filter(e => 
      e.timestamp > Date.now() - this.config.suspiciousPatternWindow &&
      e.eventType === SecurityEventType.LOGIN_FAILURE
    );

    // Different emails from same IP in short time
    const uniqueEmails = new Set(recentAttempts.map(e => e.email).filter(Boolean));
    return uniqueEmails.size > 5 && recentAttempts.length > 10;
  }

  private detectPasswordSpray(event: SecurityEvent): boolean {
    if (event.eventType !== SecurityEventType.LOGIN_FAILURE) return false;

    const ipEvents = this.ipAddressSessions.get(event.ipAddress || '') || [];
    const recentAttempts = ipEvents.filter(e => 
      e.timestamp > Date.now() - 60 * 60 * 1000 && // 1 hour window
      e.eventType === SecurityEventType.LOGIN_FAILURE
    );

    // Many different emails, few attempts per email (typical of password spray)
    const emailAttempts = new Map<string, number>();
    recentAttempts.forEach(attempt => {
      if (attempt.email) {
        emailAttempts.set(attempt.email, (emailAttempts.get(attempt.email) || 0) + 1);
      }
    });

    const averageAttemptsPerEmail = Array.from(emailAttempts.values())
      .reduce((sum, count) => sum + count, 0) / emailAttempts.size;

    return emailAttempts.size > 10 && averageAttemptsPerEmail < 3;
  }

  private escalateSecurityEvent(event: SecurityEvent): void {
    console.warn('🚨 High-risk security event detected:', {
      eventId: event.eventId,
      eventType: event.eventType,
      riskScore: event.riskScore,
      email: event.email,
      ipAddress: event.ipAddress,
    });

    // In a real application, this would:
    // 1. Send alerts to security team
    // 2. Create tickets in incident management system
    // 3. Trigger automated responses
    // 4. Update threat intelligence feeds
  }

  // Update session tracking
  private updateUserSession(event: SecurityEvent): void {
    if (!event.email) return;

    const sessions = this.userSessions.get(event.email) || [];
    sessions.push(event);
    
    // Keep only recent events (last 30 days)
    const cutoff = Date.now() - 30 * 24 * 60 * 60 * 1000;
    const recentSessions = sessions.filter(s => s.timestamp > cutoff);
    
    this.userSessions.set(event.email, recentSessions);
  }

  private updateIPSession(event: SecurityEvent): void {
    if (!event.ipAddress) return;

    const sessions = this.ipAddressSessions.get(event.ipAddress) || [];
    sessions.push(event);
    
    // Keep only recent events (last 7 days)
    const cutoff = Date.now() - 7 * 24 * 60 * 60 * 1000;
    const recentSessions = sessions.filter(s => s.timestamp > cutoff);
    
    this.ipAddressSessions.set(event.ipAddress, recentSessions);
  }

  private updateDeviceSession(event: SecurityEvent): void {
    if (!event.deviceFingerprint) return;

    const sessions = this.deviceFingerprints.get(event.deviceFingerprint) || [];
    sessions.push(event);
    
    // Keep only recent events (last 30 days)
    const cutoff = Date.now() - 30 * 24 * 60 * 60 * 1000;
    const recentSessions = sessions.filter(s => s.timestamp > cutoff);
    
    this.deviceFingerprints.set(event.deviceFingerprint, recentSessions);
  }

  private trimOldEvents(): void {
    const cutoff = Date.now() - 7 * 24 * 60 * 60 * 1000; // Keep 7 days
    this.events = this.events.filter(event => event.timestamp > cutoff);
  }

  private generateEventId(): string {
    return `sec_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }

  // Public API methods
  getSecurityEvents(filters?: {
    eventType?: SecurityEventType;
    email?: string;
    ipAddress?: string;
    severity?: ErrorSeverity;
    timeRange?: { start: number; end: number };
  }): SecurityEvent[] {
    let filteredEvents = [...this.events];

    if (filters) {
      if (filters.eventType) {
        filteredEvents = filteredEvents.filter(e => e.eventType === filters.eventType);
      }
      if (filters.email) {
        filteredEvents = filteredEvents.filter(e => e.email === filters.email);
      }
      if (filters.ipAddress) {
        filteredEvents = filteredEvents.filter(e => e.ipAddress === filters.ipAddress);
      }
      if (filters.severity) {
        filteredEvents = filteredEvents.filter(e => e.severity === filters.severity);
      }
      if (filters.timeRange) {
        filteredEvents = filteredEvents.filter(e => 
          e.timestamp >= filters.timeRange!.start && 
          e.timestamp <= filters.timeRange!.end
        );
      }
    }

    return filteredEvents.sort((a, b) => b.timestamp - a.timestamp);
  }

  getSecuritySummary(): {
    totalEvents: number;
    highRiskEvents: number;
    blockedAttempts: number;
    topEventTypes: Array<{ type: SecurityEventType; count: number }>;
    riskDistribution: Array<{ range: string; count: number }>;
  } {
    const events = this.events;
    const highRiskEvents = events.filter(e => e.riskScore > 70);
    const blockedAttempts = events.filter(e => e.mitigationAction === 'block');

    // Count event types
    const eventTypeCounts = new Map<SecurityEventType, number>();
    events.forEach(event => {
      eventTypeCounts.set(event.eventType, (eventTypeCounts.get(event.eventType) || 0) + 1);
    });

    const topEventTypes = Array.from(eventTypeCounts.entries())
      .map(([type, count]) => ({ type, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 5);

    // Risk distribution
    const riskRanges = [
      { range: '0-25', min: 0, max: 25 },
      { range: '26-50', min: 26, max: 50 },
      { range: '51-75', min: 51, max: 75 },
      { range: '76-100', min: 76, max: 100 },
    ];

    const riskDistribution = riskRanges.map(range => ({
      range: range.range,
      count: events.filter(e => e.riskScore >= range.min && e.riskScore <= range.max).length,
    }));

    return {
      totalEvents: events.length,
      highRiskEvents: highRiskEvents.length,
      blockedAttempts: blockedAttempts.length,
      topEventTypes,
      riskDistribution,
    };
  }

  // Check if user should be blocked
  shouldBlockUser(email: string, ipAddress?: string): boolean {
    const userEvents = this.userSessions.get(email) || [];
    const recentHighRisk = userEvents.filter(e => 
      e.timestamp > Date.now() - 60 * 60 * 1000 && // Last hour
      e.riskScore > 80
    );

    return recentHighRisk.length > 2;
  }

  // Generate security report
  generateSecurityReport(timeRange: { start: number; end: number }): string {
    const events = this.getSecurityEvents({ timeRange });
    const summary = this.getSecuritySummary();

    return `
Security Report (${new Date(timeRange.start).toISOString()} - ${new Date(timeRange.end).toISOString()})

Summary:
- Total Events: ${summary.totalEvents}
- High Risk Events: ${summary.highRiskEvents}
- Blocked Attempts: ${summary.blockedAttempts}

Top Event Types:
${summary.topEventTypes.map(et => `- ${et.type}: ${et.count}`).join('\n')}

Risk Distribution:
${summary.riskDistribution.map(rd => `- ${rd.range}: ${rd.count} events`).join('\n')}

Recent High-Risk Events:
${events.filter(e => e.riskScore > 70).slice(0, 10).map(e => 
  `- ${new Date(e.timestamp).toISOString()}: ${e.eventType} (Risk: ${e.riskScore})`
).join('\n')}
    `.trim();
  }
}

// Device fingerprinting utilities
export const generateDeviceFingerprint = (): string => {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.textBaseline = 'top';
    ctx.font = '14px Arial';
    ctx.fillText('Device fingerprint', 2, 2);
  }

  const fingerprint = [
    navigator.userAgent,
    navigator.language,
    screen.width + 'x' + screen.height,
    screen.colorDepth,
    new Date().getTimezoneOffset(),
    navigator.platform,
    navigator.cookieEnabled,
    canvas.toDataURL(),
  ].join('|');

  // Simple hash function
  let hash = 0;
  for (let i = 0; i < fingerprint.length; i++) {
    const char = fingerprint.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash = hash & hash; // Convert to 32-bit integer
  }

  return Math.abs(hash).toString(36);
};

// React hook for security monitoring
export const useSecurityMonitor = () => {
  const monitor = SecurityMonitor.getInstance();

  const logSecurityEvent = (
    eventType: SecurityEventType,
    details: Record<string, unknown> = {},
    severity: ErrorSeverity = ErrorSeverity.MEDIUM
  ) => {
    return monitor.logEvent({
      eventType,
      severity,
      userAgent: navigator.userAgent,
      deviceFingerprint: generateDeviceFingerprint(),
      details,
      metadata: {
        source: 'client',
        environment: process.env.NODE_ENV as 'development' | 'staging' | 'production',
        version: '1.0.0',
      },
    });
  };

  const checkUserRisk = (email: string, ipAddress?: string) => {
    return monitor.shouldBlockUser(email, ipAddress);
  };

  const getSecuritySummary = () => {
    return monitor.getSecuritySummary();
  };

  return {
    logSecurityEvent,
    checkUserRisk,
    getSecuritySummary,
    monitor,
  };
};

// Export singleton instance
export const securityMonitor = SecurityMonitor.getInstance();
