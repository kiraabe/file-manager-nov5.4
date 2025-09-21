// Modern TypeScript patterns for login functionality

// Branded types for type safety
export type Email = string & { readonly __brand: unique symbol };
export type Password = string & { readonly __brand: unique symbol };
export type RecaptchaToken = string & { readonly __brand: unique symbol };

// Create branded types with validation
export const createEmail = (value: string): Email | null => {
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return emailRegex.test(value) && value.length <= 254
    ? (value as Email)
    : null;
};

export const createPassword = (value: string): Password | null => {
  return value.length >= 6 && value.length <= 128 ? (value as Password) : null;
};

export const createRecaptchaToken = (value: string): RecaptchaToken | null => {
  return value.length > 0 ? (value as RecaptchaToken) : null;
};

// Strict error types
export interface LoginError {
  readonly type:
    | "VALIDATION"
    | "NETWORK"
    | "AUTH"
    | "RATE_LIMIT"
    | "MAINTENANCE";
  readonly field?: string;
  readonly message: string;
  readonly code?: string;
  readonly retryAfter?: number; // seconds
}

// Login form state with strict typing
export interface LoginFormState {
  readonly email: string;
  readonly password: string;
  readonly rememberMe: boolean;
  readonly isLoading: boolean;
  readonly showForgotPassword: boolean;
  readonly showMaintenanceDialog: boolean;
  readonly maintenanceMessage: string;
  readonly recaptchaToken: string | null;
  readonly errors: ReadonlyMap<string, LoginError>;
  readonly attempts: number;
  readonly lastAttempt: number | null;
}

// Login action types with strict typing
export type LoginFormAction =
  | { readonly type: "SET_EMAIL"; readonly email: string }
  | { readonly type: "SET_PASSWORD"; readonly password: string }
  | { readonly type: "SET_REMEMBER_ME"; readonly rememberMe: boolean }
  | { readonly type: "SET_LOADING"; readonly isLoading: boolean }
  | { readonly type: "SET_RECAPTCHA_TOKEN"; readonly token: string | null }
  | { readonly type: "SHOW_FORGOT_PASSWORD"; readonly show: boolean }
  | {
      readonly type: "SHOW_MAINTENANCE";
      readonly message: string;
      readonly show: boolean;
    }
  | {
      readonly type: "SET_ERROR";
      readonly field: string;
      readonly error: LoginError;
    }
  | { readonly type: "CLEAR_ERROR"; readonly field: string }
  | { readonly type: "CLEAR_ALL_ERRORS" }
  | { readonly type: "INCREMENT_ATTEMPTS" }
  | { readonly type: "RESET_ATTEMPTS" }
  | { readonly type: "RESET_FORM" };

// Login result types
export interface LoginSuccess {
  readonly success: true;
  readonly user: {
    readonly id: string;
    readonly name: string;
    readonly email: string;
    readonly role: "admin" | "user";
    readonly department: string;
  };
  readonly token: string;
}

export interface LoginFailure {
  readonly success: false;
  readonly error: LoginError;
}

export type LoginResult = LoginSuccess | LoginFailure;

// Configuration types
export interface LoginConfig {
  readonly maxAttempts: number;
  readonly rateLimitWindow: number; // milliseconds
  readonly requestTimeout: number; // milliseconds
  readonly recaptchaSiteKey: string;
  readonly enableRememberMe: boolean;
  readonly enableForgotPassword: boolean;
}

// Validation result types
export interface ValidationResult {
  readonly isValid: boolean;
  readonly errors: ReadonlyArray<LoginError>;
}

// Network request types
export interface LoginRequest {
  readonly email: Email;
  readonly password: Password;
  readonly recaptchaToken: RecaptchaToken;
  readonly rememberMe: boolean;
}

// Form field validation rules
export interface ValidationRule<T> {
  readonly validate: (value: T) => ValidationResult;
  readonly message: string;
}

export interface FieldValidation {
  readonly email: ReadonlyArray<ValidationRule<string>>;
  readonly password: ReadonlyArray<ValidationRule<string>>;
  readonly recaptcha: ReadonlyArray<ValidationRule<string | null>>;
}

// Rate limiting types
export interface RateLimitState {
  readonly attempts: number;
  readonly firstAttempt: number | null;
  readonly lastAttempt: number | null;
  readonly isBlocked: boolean;
  readonly unblockTime: number | null;
}

// Analytics and monitoring types
export interface LoginAnalytics {
  readonly attemptId: string;
  readonly timestamp: number;
  readonly email: string; // hashed for privacy
  readonly isAdmin: boolean;
  readonly userAgent: string;
  readonly ipAddress?: string; // if available
  readonly success: boolean;
  readonly errorType?: LoginError["type"];
  readonly duration: number; // milliseconds
}

// Security validation types
export interface SecurityValidation {
  readonly hasSuspiciousPatterns: boolean;
  readonly patterns: ReadonlyArray<string>;
  readonly severity: "low" | "medium" | "high";
}

// Modern utility types
export type NonEmptyString = string & { readonly __nonEmpty: unique symbol };

export const createNonEmptyString = (value: string): NonEmptyString | null => {
  return value.trim().length > 0 ? (value.trim() as NonEmptyString) : null;
};

// Discriminated union for form states
export type FormStatus =
  | { readonly status: "idle" }
  | { readonly status: "validating" }
  | { readonly status: "submitting" }
  | { readonly status: "success"; readonly redirectUrl: string }
  | { readonly status: "error"; readonly error: LoginError }
  | { readonly status: "rate_limited"; readonly retryAfter: number };

// Type guards
export const isLoginSuccess = (result: LoginResult): result is LoginSuccess => {
  return result.success === true;
};

export const isLoginFailure = (result: LoginResult): result is LoginFailure => {
  return result.success === false;
};

export const isValidEmail = (value: string): value is Email => {
  return createEmail(value) !== null;
};

export const isValidPassword = (value: string): value is Password => {
  return createPassword(value) !== null;
};

// Async validation types
export interface AsyncValidationResult {
  readonly isValid: boolean;
  readonly error?: LoginError;
  readonly suggestion?: string;
}

export type AsyncValidator<T> = (value: T) => Promise<AsyncValidationResult>;

// Feature flags for progressive enhancement
export interface LoginFeatureFlags {
  readonly enableBiometric: boolean;
  readonly enableSocialLogin: boolean;
  readonly enablePasswordless: boolean;
  readonly enableAdvancedSecurity: boolean;
  readonly enableAnalytics: boolean;
}
