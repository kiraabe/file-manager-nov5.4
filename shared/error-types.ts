/**
 * Comprehensive Login Error Handling System
 * Provides type-safe error handling for all login scenarios
 */

// HTTP Status Code Enums
export enum LoginErrorStatus {
  // Client errors
  BAD_REQUEST = 400,
  UNAUTHORIZED = 401, // Invalid credentials
  FORBIDDEN = 403,    // Account disabled/suspended
  NOT_FOUND = 404,
  REQUEST_TIMEOUT = 408, // Connection timeout
  LOCKED = 423,       // Account lockout
  TOO_MANY_REQUESTS = 429, // Rate limiting
  
  // Server errors
  INTERNAL_ERROR = 500,
  BAD_GATEWAY = 502,
  SERVICE_UNAVAILABLE = 503, // Maintenance mode
  GATEWAY_TIMEOUT = 504,
}

// Error Types for Different Scenarios
export enum LoginErrorType {
  // Authentication errors
  INVALID_CREDENTIALS = 'INVALID_CREDENTIALS',
  ACCOUNT_DISABLED = 'ACCOUNT_DISABLED',
  ACCOUNT_SUSPENDED = 'ACCOUNT_SUSPENDED',
  ACCOUNT_LOCKED = 'ACCOUNT_LOCKED',
  PASSWORD_EXPIRED = 'PASSWORD_EXPIRED',
  FORCE_PASSWORD_CHANGE = 'FORCE_PASSWORD_CHANGE',
  
  // Network/Connection errors
  CONNECTION_TIMEOUT = 'CONNECTION_TIMEOUT',
  NETWORK_ERROR = 'NETWORK_ERROR',
  SERVER_ERROR = 'SERVER_ERROR',
  
  // Maintenance and availability
  MAINTENANCE_MODE = 'MAINTENANCE_MODE',
  SERVICE_UNAVAILABLE = 'SERVICE_UNAVAILABLE',
  
  // Rate limiting and security
  RATE_LIMITED = 'RATE_LIMITED',
  TOO_MANY_ATTEMPTS = 'TOO_MANY_ATTEMPTS',
  SUSPICIOUS_ACTIVITY = 'SUSPICIOUS_ACTIVITY',
  
  // Validation errors
  VALIDATION_ERROR = 'VALIDATION_ERROR',
  RECAPTCHA_FAILED = 'RECAPTCHA_FAILED',
  CSRF_TOKEN_INVALID = 'CSRF_TOKEN_INVALID',
  
  // Unknown/Generic
  UNKNOWN_ERROR = 'UNKNOWN_ERROR',
}

// Error Severity Levels
export enum ErrorSeverity {
  LOW = 'low',      // Minor validation errors
  MEDIUM = 'medium', // Authentication failures
  HIGH = 'high',    // Security threats, account lockouts
  CRITICAL = 'critical', // System failures, maintenance
}

// Base Error Interface
export interface BaseLoginError {
  readonly type: LoginErrorType;
  readonly severity: ErrorSeverity;
  readonly message: string;
  readonly userMessage: string; // User-friendly message
  readonly statusCode: LoginErrorStatus;
  readonly timestamp: number;
  readonly requestId?: string;
  readonly field?: string; // For field-specific errors
  readonly code?: string;   // Internal error code
}

// Invalid Credentials Error
export interface InvalidCredentialsError extends BaseLoginError {
  readonly type: LoginErrorType.INVALID_CREDENTIALS;
  readonly severity: ErrorSeverity.MEDIUM;
  readonly statusCode: LoginErrorStatus.UNAUTHORIZED;
  readonly preserveEmail: boolean; // Whether to preserve email input
  readonly showForgotPassword: boolean;
  readonly attemptsRemaining?: number;
  readonly lockoutThreshold: number;
}

// Account Lockout Error
export interface AccountLockoutError extends BaseLoginError {
  readonly type: LoginErrorType.ACCOUNT_LOCKED;
  readonly severity: ErrorSeverity.HIGH;
  readonly statusCode: LoginErrorStatus.LOCKED;
  readonly lockoutDuration: number; // in milliseconds
  readonly lockedUntil: number; // timestamp
  readonly attemptsMade: number;
  readonly maxAttempts: number;
  readonly supportContact?: {
    readonly email: string;
    readonly phone?: string;
    readonly hours?: string;
  };
}

// Maintenance Mode Error
export interface MaintenanceModeError extends BaseLoginError {
  readonly type: LoginErrorType.MAINTENANCE_MODE;
  readonly severity: ErrorSeverity.CRITICAL;
  readonly statusCode: LoginErrorStatus.SERVICE_UNAVAILABLE;
  readonly estimatedCompletion?: number; // timestamp
  readonly maintenanceType: 'scheduled' | 'emergency' | 'security';
  readonly affectedServices: readonly string[];
  readonly supportContact: {
    readonly email: string;
    readonly phone?: string;
    readonly status_page?: string;
  };
  readonly updates?: {
    readonly url: string;
    readonly lastUpdate: number;
  };
}

// Connection Timeout Error
export interface ConnectionTimeoutError extends BaseLoginError {
  readonly type: LoginErrorType.CONNECTION_TIMEOUT;
  readonly severity: ErrorSeverity.MEDIUM;
  readonly statusCode: LoginErrorStatus.REQUEST_TIMEOUT;
  readonly timeoutDuration: number; // in milliseconds
  readonly retryable: boolean;
  readonly retryCount: number;
  readonly maxRetries: number;
  readonly backoffDelay: number; // for exponential backoff
  readonly troubleshooting: {
    readonly checkConnection: boolean;
    readonly checkFirewall: boolean;
    readonly checkProxy: boolean;
    readonly contactSupport: boolean;
  };
}

// Rate Limiting Error
export interface RateLimitError extends BaseLoginError {
  readonly type: LoginErrorType.RATE_LIMITED;
  readonly severity: ErrorSeverity.HIGH;
  readonly statusCode: LoginErrorStatus.TOO_MANY_REQUESTS;
  readonly retryAfter: number; // seconds until next attempt allowed
  readonly windowSize: number; // rate limit window in seconds
  readonly limit: number; // max attempts per window
  readonly remaining: number; // attempts remaining in current window
  readonly resetTime: number; // timestamp when window resets
}

// Validation Error
export interface ValidationError extends BaseLoginError {
  readonly type: LoginErrorType.VALIDATION_ERROR;
  readonly severity: ErrorSeverity.LOW;
  readonly statusCode: LoginErrorStatus.BAD_REQUEST;
  readonly field: string;
  readonly value?: string; // The invalid value (sanitized)
  readonly constraints: readonly string[]; // Validation rules that failed
  readonly suggestions?: readonly string[]; // Helpful suggestions
}

// Union type for all login errors
export type LoginError = 
  | InvalidCredentialsError
  | AccountLockoutError 
  | MaintenanceModeError
  | ConnectionTimeoutError
  | RateLimitError
  | ValidationError
  | BaseLoginError;

// Error Context for Additional Information
export interface ErrorContext {
  readonly userAgent: string;
  readonly ipAddress?: string;
  readonly sessionId?: string;
  readonly deviceFingerprint?: string;
  readonly geolocation?: {
    readonly country: string;
    readonly region: string;
  };
  readonly previousAttempts: readonly {
    readonly timestamp: number;
    readonly success: boolean;
    readonly errorType?: LoginErrorType;
  }[];
}

// Security Alert Information
export interface SecurityAlert {
  readonly alertId: string;
  readonly severity: ErrorSeverity;
  readonly type: 'failed_login' | 'account_lockout' | 'suspicious_pattern' | 'brute_force';
  readonly timestamp: number;
  readonly userEmail: string;
  readonly ipAddress?: string;
  readonly userAgent: string;
  readonly action: 'monitor' | 'block' | 'notify_admin' | 'require_verification';
  readonly metadata: Record<string, unknown>;
}

// Retry Configuration
export interface RetryConfig {
  readonly enabled: boolean;
  readonly maxAttempts: number;
  readonly initialDelay: number; // milliseconds
  readonly maxDelay: number; // milliseconds
  readonly backoffMultiplier: number; // for exponential backoff
  readonly jitter: boolean; // add random delay variation
}

// User Guidance Information
export interface UserGuidance {
  readonly title: string;
  readonly message: string;
  readonly actions: readonly {
    readonly label: string;
    readonly action: 'retry' | 'reset_password' | 'contact_support' | 'check_status' | 'dismiss';
    readonly primary: boolean;
    readonly disabled?: boolean;
    readonly url?: string;
  }[];
  readonly tips?: readonly string[];
  readonly estimatedResolution?: number; // minutes
}

// Visual Feedback Configuration
export interface VisualFeedback {
  readonly showFieldErrors: boolean;
  readonly fieldErrorStyle: 'border' | 'background' | 'icon' | 'all';
  readonly showToast: boolean;
  readonly showModal: boolean;
  readonly preserveInputs: readonly string[]; // fields to preserve on error
  readonly clearInputs: readonly string[];   // fields to clear on error
  readonly focusField?: string; // field to focus after error
}

// Internationalization Support
export interface I18nConfig {
  readonly locale: string;
  readonly fallbackLocale: string;
  readonly dateFormat: string;
  readonly timeFormat: string;
  readonly timezone: string;
}

// Accessibility Configuration
export interface A11yConfig {
  readonly announceErrors: boolean;
  readonly announceSuccess: boolean;
  readonly announceLoading: boolean;
  readonly announceRetry: boolean;
  readonly keyboardNavigation: boolean;
  readonly highContrast: boolean;
  readonly reducedMotion: boolean;
  readonly screenReaderOptimized: boolean;
}

// Logging Configuration
export interface LoggingConfig {
  readonly enabled: boolean;
  readonly level: 'debug' | 'info' | 'warn' | 'error';
  readonly includeStackTrace: boolean;
  readonly includeSensitiveData: boolean; // be careful with this
  readonly remoteLogging: boolean;
  readonly logRetention: number; // days
}

// Complete Error Handling Configuration
export interface ErrorHandlingConfig {
  readonly retry: RetryConfig;
  readonly visual: VisualFeedback;
  readonly i18n: I18nConfig;
  readonly a11y: A11yConfig;
  readonly logging: LoggingConfig;
  readonly security: {
    readonly maxLoginAttempts: number;
    readonly lockoutDuration: number; // minutes
    readonly rateLimitWindow: number; // minutes
    readonly rateLimitMax: number;
    readonly suspiciousPatternDetection: boolean;
    readonly geoLocationValidation: boolean;
  };
}

// Error Factory Functions
export const createInvalidCredentialsError = (
  attemptsRemaining?: number,
  lockoutThreshold: number = 5
): InvalidCredentialsError => ({
  type: LoginErrorType.INVALID_CREDENTIALS,
  severity: ErrorSeverity.MEDIUM,
  statusCode: LoginErrorStatus.UNAUTHORIZED,
  message: 'Authentication failed: invalid credentials provided',
  userMessage: 'Invalid email or password. Please check your credentials and try again.',
  timestamp: Date.now(),
  preserveEmail: true,
  showForgotPassword: true,
  attemptsRemaining,
  lockoutThreshold,
});

export const createMaintenanceModeError = (
  estimatedCompletion?: number,
  maintenanceType: 'scheduled' | 'emergency' | 'security' = 'scheduled'
): MaintenanceModeError => ({
  type: LoginErrorType.MAINTENANCE_MODE,
  severity: ErrorSeverity.CRITICAL,
  statusCode: LoginErrorStatus.SERVICE_UNAVAILABLE,
  message: 'System is currently undergoing maintenance',
  userMessage: maintenanceType === 'emergency' 
    ? 'System is temporarily unavailable due to emergency maintenance. Please try again later.'
    : 'System is currently undergoing scheduled maintenance. Please try again later.',
  timestamp: Date.now(),
  estimatedCompletion,
  maintenanceType,
  affectedServices: ['authentication', 'user_portal'],
  supportContact: {
    email: 'support@aacalria.gov.et',
    phone: '+251-11-XXX-XXXX',
    status_page: 'https://status.aacalria.gov.et'
  }
});

export const createConnectionTimeoutError = (
  retryCount: number = 0,
  maxRetries: number = 3
): ConnectionTimeoutError => ({
  type: LoginErrorType.CONNECTION_TIMEOUT,
  severity: ErrorSeverity.MEDIUM,
  statusCode: LoginErrorStatus.REQUEST_TIMEOUT,
  message: 'Request timed out while attempting to authenticate',
  userMessage: 'Connection timed out. Please check your internet connection and try again.',
  timestamp: Date.now(),
  timeoutDuration: 15000, // 15 seconds
  retryable: retryCount < maxRetries,
  retryCount,
  maxRetries,
  backoffDelay: Math.min(1000 * Math.pow(2, retryCount), 30000), // exponential backoff, max 30s
  troubleshooting: {
    checkConnection: true,
    checkFirewall: true,
    checkProxy: false,
    contactSupport: retryCount >= maxRetries
  }
});

export const createAccountLockoutError = (
  lockoutDuration: number,
  attemptsMade: number,
  maxAttempts: number = 5
): AccountLockoutError => ({
  type: LoginErrorType.ACCOUNT_LOCKED,
  severity: ErrorSeverity.HIGH,
  statusCode: LoginErrorStatus.LOCKED,
  message: `Account locked due to ${attemptsMade} failed login attempts`,
  userMessage: `Account temporarily locked due to multiple failed attempts. Please try again in ${Math.ceil(lockoutDuration / 60000)} minutes.`,
  timestamp: Date.now(),
  lockoutDuration,
  lockedUntil: Date.now() + lockoutDuration,
  attemptsMade,
  maxAttempts,
  supportContact: {
    email: 'support@aacalria.gov.et',
    phone: '+251-11-XXX-XXXX',
    hours: 'Monday-Friday 8:00 AM - 6:00 PM EAT'
  }
});

// Type Guards
export const isInvalidCredentialsError = (error: LoginError): error is InvalidCredentialsError => 
  error.type === LoginErrorType.INVALID_CREDENTIALS;

export const isMaintenanceModeError = (error: LoginError): error is MaintenanceModeError => 
  error.type === LoginErrorType.MAINTENANCE_MODE;

export const isConnectionTimeoutError = (error: LoginError): error is ConnectionTimeoutError => 
  error.type === LoginErrorType.CONNECTION_TIMEOUT;

export const isAccountLockoutError = (error: LoginError): error is AccountLockoutError => 
  error.type === LoginErrorType.ACCOUNT_LOCKED;

export const isRateLimitError = (error: LoginError): error is RateLimitError => 
  error.type === LoginErrorType.RATE_LIMITED;

export const isValidationError = (error: LoginError): error is ValidationError => 
  error.type === LoginErrorType.VALIDATION_ERROR;

// Utility Functions
export const isRetryableError = (error: LoginError): boolean => {
  return error.type === LoginErrorType.CONNECTION_TIMEOUT || 
         error.type === LoginErrorType.NETWORK_ERROR ||
         error.type === LoginErrorType.SERVER_ERROR;
};

export const requiresUserAction = (error: LoginError): boolean => {
  return error.type === LoginErrorType.INVALID_CREDENTIALS ||
         error.type === LoginErrorType.PASSWORD_EXPIRED ||
         error.type === LoginErrorType.FORCE_PASSWORD_CHANGE ||
         error.type === LoginErrorType.VALIDATION_ERROR;
};

export const isSecurityRelated = (error: LoginError): boolean => {
  return error.type === LoginErrorType.ACCOUNT_LOCKED ||
         error.type === LoginErrorType.RATE_LIMITED ||
         error.type === LoginErrorType.SUSPICIOUS_ACTIVITY ||
         error.type === LoginErrorType.TOO_MANY_ATTEMPTS;
};
