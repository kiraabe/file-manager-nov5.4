/**
 * Client-side Validation and Rate Limiting System
 * Provides comprehensive form validation, input sanitization,
 * and rate limiting for login attempts
 */

import { LoginError, ValidationError, RateLimitError, createInvalidCredentialsError } from '@shared/error-types';
import { securityMonitor, SecurityEventType } from './security-monitor';

// Validation Rules
export interface ValidationRule<T> {
  validate: (value: T) => boolean;
  message: string;
  severity: 'error' | 'warning' | 'info';
}

export interface ValidationResult {
  isValid: boolean;
  errors: ValidationError[];
  warnings: string[];
  sanitizedValue?: string;
}

// Rate Limiting Configuration
export interface RateLimitConfig {
  maxAttempts: number;
  windowMs: number; // Time window in milliseconds
  blockDurationMs: number; // How long to block after limit exceeded
  keyGenerator?: (identifier: string) => string; // Custom key generator
}

// Default rate limit configurations
export const RATE_LIMIT_CONFIGS = {
  login: {
    maxAttempts: 5,
    windowMs: 15 * 60 * 1000, // 15 minutes
    blockDurationMs: 30 * 60 * 1000, // 30 minutes
  },
  forgotPassword: {
    maxAttempts: 3,
    windowMs: 60 * 60 * 1000, // 1 hour
    blockDurationMs: 60 * 60 * 1000, // 1 hour
  },
  emailVerification: {
    maxAttempts: 5,
    windowMs: 60 * 60 * 1000, // 1 hour
    blockDurationMs: 24 * 60 * 60 * 1000, // 24 hours
  },
};

// Email validation rules
export const EMAIL_VALIDATION_RULES: ValidationRule<string>[] = [
  {
    validate: (email) => email.trim().length > 0,
    message: 'Email address is required',
    severity: 'error',
  },
  {
    validate: (email) => {
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      return emailRegex.test(email);
    },
    message: 'Please enter a valid email address',
    severity: 'error',
  },
  {
    validate: (email) => email.length <= 254,
    message: 'Email address is too long (maximum 254 characters)',
    severity: 'error',
  },
  {
    validate: (email) => {
      // Check for common typos in domain
      const commonDomains = ['gmail.com', 'yahoo.com', 'hotmail.com', 'outlook.com'];
      const domain = email.split('@')[1]?.toLowerCase();
      const typos = ['gmai.com', 'gmial.com', 'yahooo.com', 'hotmial.com'];
      
      return !typos.includes(domain);
    },
    message: 'Please check your email domain for typos',
    severity: 'warning',
  },
  {
    validate: (email) => {
      // Check for suspicious patterns
      const suspiciousPatterns = [
        /test@test\.com/i,
        /admin@admin\.com/i,
        /user@user\.com/i,
        /[0-9]{8,}@/,
      ];
      
      return !suspiciousPatterns.some(pattern => pattern.test(email));
    },
    message: 'Email appears to be a test or placeholder address',
    severity: 'warning',
  },
];

// Password validation rules
export const PASSWORD_VALIDATION_RULES: ValidationRule<string>[] = [
  {
    validate: (password) => password.length > 0,
    message: 'Password is required',
    severity: 'error',
  },
  {
    validate: (password) => password.length >= 6,
    message: 'Password must be at least 6 characters long',
    severity: 'error',
  },
  {
    validate: (password) => password.length <= 128,
    message: 'Password is too long (maximum 128 characters)',
    severity: 'error',
  },
  {
    validate: (password) => password.trim() === password,
    message: 'Password should not start or end with spaces',
    severity: 'warning',
  },
  {
    validate: (password) => {
      // Check for common weak passwords
      const weakPasswords = [
        'password', '123456', 'password123', 'admin', 'qwerty',
        'letmein', 'welcome', 'monkey', '1234567890'
      ];
      
      return !weakPasswords.includes(password.toLowerCase());
    },
    message: 'This password is commonly used and may be easily guessed',
    severity: 'warning',
  },
  {
    validate: (password) => {
      // Check for sequential characters
      const sequential = /(?:abc|bcd|cde|def|efg|fgh|ghi|hij|ijk|jkl|klm|lmn|mno|nop|opq|pqr|qrs|rst|stu|tuv|uvw|vwx|wxy|xyz|123|234|345|456|567|678|789|890)/i;
      
      return !sequential.test(password);
    },
    message: 'Avoid using sequential characters in your password',
    severity: 'info',
  },
];

// Input sanitization utilities
export class InputSanitizer {
  // Remove potentially dangerous characters
  static sanitizeInput(input: string): string {
    return input
      .replace(/[<>'"]/g, '') // Remove HTML/script injection chars
      .replace(/[\\]/g, '') // Remove backslashes
      .trim();
  }

  // Sanitize email input
  static sanitizeEmail(email: string): string {
    return email
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9@._-]/g, ''); // Keep only valid email characters
  }

  // Check for SQL injection patterns
  static hasSQLInjectionPattern(input: string): boolean {
    const sqlPatterns = [
      /(\b(SELECT|INSERT|UPDATE|DELETE|DROP|CREATE|ALTER|EXEC|UNION)\b)/i,
      /(--|\/\*|\*\/|;)/,
      /(\b(OR|AND)\b.*=.*)/i,
      /'[^']*'/,
    ];

    return sqlPatterns.some(pattern => pattern.test(input));
  }

  // Check for XSS patterns
  static hasXSSPattern(input: string): boolean {
    const xssPatterns = [
      /<script[^>]*>/i,
      /<iframe[^>]*>/i,
      /javascript:/i,
      /vbscript:/i,
      /onload=/i,
      /onerror=/i,
      /onclick=/i,
    ];

    return xssPatterns.some(pattern => pattern.test(input));
  }

  // Check for suspicious patterns
  static hasSuspiciousPattern(input: string): boolean {
    return this.hasSQLInjectionPattern(input) || this.hasXSSPattern(input);
  }
}

// Rate limiting class
export class RateLimiter {
  private attempts: Map<string, Array<{ timestamp: number; blocked: boolean }>> = new Map();
  private blockedUntil: Map<string, number> = new Map();

  constructor(private config: RateLimitConfig) {}

  // Check if request is allowed
  isAllowed(identifier: string): boolean {
    const key = this.config.keyGenerator ? this.config.keyGenerator(identifier) : identifier;
    
    // Check if currently blocked
    const blockedUntil = this.blockedUntil.get(key);
    if (blockedUntil && Date.now() < blockedUntil) {
      return false;
    }

    // Clean up old attempts
    this.cleanupOldAttempts(key);

    // Check attempt count
    const attempts = this.attempts.get(key) || [];
    return attempts.length < this.config.maxAttempts;
  }

  // Record an attempt
  recordAttempt(identifier: string, successful: boolean = false): void {
    const key = this.config.keyGenerator ? this.config.keyGenerator(identifier) : identifier;
    
    const attempts = this.attempts.get(key) || [];
    attempts.push({
      timestamp: Date.now(),
      blocked: false,
    });

    this.attempts.set(key, attempts);

    // If too many attempts, block the key
    if (attempts.length >= this.config.maxAttempts && !successful) {
      this.blockedUntil.set(key, Date.now() + this.config.blockDurationMs);
      
      // Mark recent attempts as blocked
      attempts.forEach(attempt => {
        if (Date.now() - attempt.timestamp < this.config.windowMs) {
          attempt.blocked = true;
        }
      });
    }

    // If successful, reset attempts
    if (successful) {
      this.attempts.delete(key);
      this.blockedUntil.delete(key);
    }
  }

  // Get remaining attempts
  getRemainingAttempts(identifier: string): number {
    const key = this.config.keyGenerator ? this.config.keyGenerator(identifier) : identifier;
    
    if (!this.isAllowed(key)) {
      return 0;
    }

    const attempts = this.attempts.get(key) || [];
    return Math.max(0, this.config.maxAttempts - attempts.length);
  }

  // Get time until unblocked
  getTimeUntilUnblocked(identifier: string): number {
    const key = this.config.keyGenerator ? this.config.keyGenerator(identifier) : identifier;
    const blockedUntil = this.blockedUntil.get(key);
    
    if (!blockedUntil) return 0;
    
    return Math.max(0, blockedUntil - Date.now());
  }

  // Get rate limit status
  getStatus(identifier: string): {
    isAllowed: boolean;
    remainingAttempts: number;
    timeUntilReset: number;
    isBlocked: boolean;
    timeUntilUnblocked: number;
  } {
    const key = this.config.keyGenerator ? this.config.keyGenerator(identifier) : identifier;
    const isAllowed = this.isAllowed(key);
    const remainingAttempts = this.getRemainingAttempts(key);
    const timeUntilUnblocked = this.getTimeUntilUnblocked(key);
    
    // Calculate time until window resets
    const attempts = this.attempts.get(key) || [];
    const oldestAttempt = attempts[0];
    const timeUntilReset = oldestAttempt 
      ? Math.max(0, oldestAttempt.timestamp + this.config.windowMs - Date.now())
      : 0;

    return {
      isAllowed,
      remainingAttempts,
      timeUntilReset,
      isBlocked: !isAllowed && timeUntilUnblocked > 0,
      timeUntilUnblocked,
    };
  }

  private cleanupOldAttempts(key: string): void {
    const attempts = this.attempts.get(key) || [];
    const cutoff = Date.now() - this.config.windowMs;
    
    const recentAttempts = attempts.filter(attempt => attempt.timestamp > cutoff);
    
    if (recentAttempts.length === 0) {
      this.attempts.delete(key);
    } else {
      this.attempts.set(key, recentAttempts);
    }
  }
}

// Validator class
export class LoginValidator {
  private emailRules: ValidationRule<string>[];
  private passwordRules: ValidationRule<string>[];

  constructor(
    emailRules: ValidationRule<string>[] = EMAIL_VALIDATION_RULES,
    passwordRules: ValidationRule<string>[] = PASSWORD_VALIDATION_RULES
  ) {
    this.emailRules = emailRules;
    this.passwordRules = passwordRules;
  }

  // Validate email
  validateEmail(email: string): ValidationResult {
    const errors: ValidationError[] = [];
    const warnings: string[] = [];
    
    // Check for suspicious patterns first
    if (InputSanitizer.hasSuspiciousPattern(email)) {
      securityMonitor.logEvent({
        eventType: SecurityEventType.SUSPICIOUS_ACTIVITY,
        severity: 'HIGH',
        userAgent: navigator.userAgent,
        details: { input: 'email', pattern: 'suspicious_characters' },
        metadata: {
          source: 'client',
          environment: process.env.NODE_ENV as any,
          version: '1.0.0',
        },
      });

      errors.push({
        type: 'VALIDATION_ERROR',
        severity: 'HIGH',
        statusCode: 400,
        message: 'Input contains suspicious characters',
        userMessage: 'Invalid characters detected in email address',
        timestamp: Date.now(),
        field: 'email',
        constraints: ['no_suspicious_patterns'],
      });

      return { isValid: false, errors, warnings };
    }

    // Sanitize email
    const sanitizedEmail = InputSanitizer.sanitizeEmail(email);

    // Run validation rules
    for (const rule of this.emailRules) {
      if (!rule.validate(sanitizedEmail)) {
        if (rule.severity === 'error') {
          errors.push({
            type: 'VALIDATION_ERROR',
            severity: 'LOW',
            statusCode: 400,
            message: rule.message,
            userMessage: rule.message,
            timestamp: Date.now(),
            field: 'email',
            constraints: [rule.message.toLowerCase().replace(/\s+/g, '_')],
          });
        } else {
          warnings.push(rule.message);
        }
      }
    }

    return {
      isValid: errors.length === 0,
      errors,
      warnings,
      sanitizedValue: sanitizedEmail,
    };
  }

  // Validate password
  validatePassword(password: string): ValidationResult {
    const errors: ValidationError[] = [];
    const warnings: string[] = [];

    // Check for suspicious patterns first
    if (InputSanitizer.hasSuspiciousPattern(password)) {
      securityMonitor.logEvent({
        eventType: SecurityEventType.SUSPICIOUS_ACTIVITY,
        severity: 'HIGH',
        userAgent: navigator.userAgent,
        details: { input: 'password', pattern: 'suspicious_characters' },
        metadata: {
          source: 'client',
          environment: process.env.NODE_ENV as any,
          version: '1.0.0',
        },
      });

      errors.push({
        type: 'VALIDATION_ERROR',
        severity: 'HIGH',
        statusCode: 400,
        message: 'Input contains suspicious characters',
        userMessage: 'Invalid characters detected in password',
        timestamp: Date.now(),
        field: 'password',
        constraints: ['no_suspicious_patterns'],
      });

      return { isValid: false, errors, warnings };
    }

    // Run validation rules
    for (const rule of this.passwordRules) {
      if (!rule.validate(password)) {
        if (rule.severity === 'error') {
          errors.push({
            type: 'VALIDATION_ERROR',
            severity: 'LOW',
            statusCode: 400,
            message: rule.message,
            userMessage: rule.message,
            timestamp: Date.now(),
            field: 'password',
            constraints: [rule.message.toLowerCase().replace(/\s+/g, '_')],
          });
        } else {
          warnings.push(rule.message);
        }
      }
    }

    return {
      isValid: errors.length === 0,
      errors,
      warnings,
    };
  }

  // Validate reCAPTCHA token
  validateRecaptcha(token: string | null): ValidationResult {
    const errors: ValidationError[] = [];

    if (!token || token.trim().length === 0) {
      errors.push({
        type: 'VALIDATION_ERROR',
        severity: 'MEDIUM',
        statusCode: 400,
        message: 'reCAPTCHA verification is required',
        userMessage: 'Please complete the reCAPTCHA verification',
        timestamp: Date.now(),
        field: 'recaptcha',
        constraints: ['required'],
      });
    }

    return {
      isValid: errors.length === 0,
      errors,
      warnings: [],
    };
  }

  // Validate complete login form
  validateLoginForm(data: {
    email: string;
    password: string;
    recaptchaToken: string | null;
  }): {
    isValid: boolean;
    errors: ValidationError[];
    warnings: string[];
    sanitizedData: {
      email: string;
      password: string;
      recaptchaToken: string | null;
    };
  } {
    const emailResult = this.validateEmail(data.email);
    const passwordResult = this.validatePassword(data.password);
    const recaptchaResult = this.validateRecaptcha(data.recaptchaToken);

    const allErrors = [
      ...emailResult.errors,
      ...passwordResult.errors,
      ...recaptchaResult.errors,
    ];

    const allWarnings = [
      ...emailResult.warnings,
      ...passwordResult.warnings,
      ...recaptchaResult.warnings,
    ];

    return {
      isValid: allErrors.length === 0,
      errors: allErrors,
      warnings: allWarnings,
      sanitizedData: {
        email: emailResult.sanitizedValue || data.email,
        password: data.password, // Don't sanitize password
        recaptchaToken: data.recaptchaToken,
      },
    };
  }
}

// Rate limiter instances
export const loginRateLimiter = new RateLimiter(RATE_LIMIT_CONFIGS.login);
export const forgotPasswordRateLimiter = new RateLimiter(RATE_LIMIT_CONFIGS.forgotPassword);
export const emailVerificationRateLimiter = new RateLimiter(RATE_LIMIT_CONFIGS.emailVerification);

// React hooks
export const useFormValidation = () => {
  const validator = new LoginValidator();

  const validateField = (field: 'email' | 'password' | 'recaptcha', value: any): ValidationResult => {
    switch (field) {
      case 'email':
        return validator.validateEmail(value);
      case 'password':
        return validator.validatePassword(value);
      case 'recaptcha':
        return validator.validateRecaptcha(value);
      default:
        return { isValid: true, errors: [], warnings: [] };
    }
  };

  const validateForm = (data: { email: string; password: string; recaptchaToken: string | null }) => {
    return validator.validateLoginForm(data);
  };

  return {
    validateField,
    validateForm,
    validator,
  };
};

export const useRateLimit = (type: 'login' | 'forgotPassword' | 'emailVerification') => {
  const rateLimiter = type === 'login' ? loginRateLimiter :
                     type === 'forgotPassword' ? forgotPasswordRateLimiter :
                     emailVerificationRateLimiter;

  const checkLimit = (identifier: string) => {
    return rateLimiter.getStatus(identifier);
  };

  const recordAttempt = (identifier: string, successful: boolean = false) => {
    rateLimiter.recordAttempt(identifier, successful);
    
    // Log to security monitor
    securityMonitor.logEvent({
      eventType: successful ? SecurityEventType.LOGIN_SUCCESS : SecurityEventType.LOGIN_FAILURE,
      severity: successful ? 'LOW' : 'MEDIUM',
      userAgent: navigator.userAgent,
      email: identifier,
      details: { rateLimitType: type, successful },
      metadata: {
        source: 'client',
        environment: process.env.NODE_ENV as any,
        version: '1.0.0',
      },
    });
  };

  const isAllowed = (identifier: string) => {
    const allowed = rateLimiter.isAllowed(identifier);
    
    if (!allowed) {
      securityMonitor.logEvent({
        eventType: SecurityEventType.RATE_LIMIT_EXCEEDED,
        severity: 'HIGH',
        userAgent: navigator.userAgent,
        email: identifier,
        details: { rateLimitType: type },
        metadata: {
          source: 'client',
          environment: process.env.NODE_ENV as any,
          version: '1.0.0',
        },
      });
    }
    
    return allowed;
  };

  return {
    checkLimit,
    recordAttempt,
    isAllowed,
    rateLimiter,
  };
};

// Utility functions
export const createRateLimitError = (
  rateLimitStatus: ReturnType<RateLimiter['getStatus']>,
  rateLimitType: string
): RateLimitError => ({
  type: 'RATE_LIMITED',
  severity: 'HIGH',
  statusCode: 429,
  message: `Rate limit exceeded for ${rateLimitType}`,
  userMessage: `Too many attempts. Please try again in ${Math.ceil(rateLimitStatus.timeUntilUnblocked / 60000)} minutes.`,
  timestamp: Date.now(),
  retryAfter: Math.ceil(rateLimitStatus.timeUntilUnblocked / 1000),
  windowSize: RATE_LIMIT_CONFIGS[rateLimitType as keyof typeof RATE_LIMIT_CONFIGS].windowMs / 1000,
  limit: RATE_LIMIT_CONFIGS[rateLimitType as keyof typeof RATE_LIMIT_CONFIGS].maxAttempts,
  remaining: rateLimitStatus.remainingAttempts,
  resetTime: Date.now() + rateLimitStatus.timeUntilReset,
});

export const formatValidationErrors = (errors: ValidationError[]): string[] => {
  return errors.map(error => error.userMessage);
};

export const hasHighSeverityErrors = (errors: ValidationError[]): boolean => {
  return errors.some(error => error.severity === 'HIGH' || error.severity === 'CRITICAL');
};
