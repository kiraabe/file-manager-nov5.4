import crypto from "crypto";
import bcrypt from "bcryptjs";

// Password security configuration
export const PASSWORD_CONFIG = {
  MIN_LENGTH: 8,
  MAX_LENGTH: 128,
  REQUIRE_UPPERCASE: true,
  REQUIRE_LOWERCASE: true,
  REQUIRE_NUMBERS: true,
  REQUIRE_SPECIAL_CHARS: true,
  PREVENT_COMMON_PASSWORDS: true,
  PASSWORD_HISTORY_COUNT: 5, // Remember last 5 passwords
  MIN_PASSWORD_AGE_HOURS: 1, // Minimum 1 hour between password changes
  MAX_PASSWORD_AGE_DAYS: 90, // Force password change every 90 days
  LOCKOUT_ATTEMPTS: 5,
  LOCKOUT_DURATION_MINUTES: 30,
};

// Character sets for password generation
const CHAR_SETS = {
  UPPERCASE: "ABCDEFGHIJKLMNOPQRSTUVWXYZ",
  LOWERCASE: "abcdefghijklmnopqrstuvwxyz",
  NUMBERS: "0123456789",
  SPECIAL: "!@#$%^&*()_+-=[]{}|;:,.<>?",
  // Exclude ambiguous characters for better UX
  SAFE_SPECIAL: "!@#$%^&*-+=<>?",
  SAFE_ALPHANUMERIC: "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789",
};

// Common passwords to reject (in production, use a larger dictionary)
const COMMON_PASSWORDS = new Set([
  "password",
  "password123",
  "admin",
  "admin123",
  "123456",
  "qwerty",
  "letmein",
  "welcome",
  "monkey",
  "dragon",
  "master",
  "shadow",
  "12345678",
  "password1",
  "123456789",
  "football",
  "iloveyou",
  "admin",
  "welcome123",
  "password!",
  "P@ssw0rd",
  "Password1",
  "Password123",
]);

/**
 * Generate a cryptographically secure password
 */
export function generateSecurePassword(
  length: number = PASSWORD_CONFIG.MIN_LENGTH,
  options: {
    includeUppercase?: boolean;
    includeLowercase?: boolean;
    includeNumbers?: boolean;
    includeSpecial?: boolean;
    excludeAmbiguous?: boolean;
  } = {},
): string {
  const {
    includeUppercase = true,
    includeLowercase = true,
    includeNumbers = true,
    includeSpecial = true,
    excludeAmbiguous = true,
  } = options;

  if (length < PASSWORD_CONFIG.MIN_LENGTH) {
    throw new Error(
      `Password must be at least ${PASSWORD_CONFIG.MIN_LENGTH} characters long`,
    );
  }

  if (length > PASSWORD_CONFIG.MAX_LENGTH) {
    throw new Error(
      `Password cannot exceed ${PASSWORD_CONFIG.MAX_LENGTH} characters`,
    );
  }

  // Build character set
  let charset = "";
  const requiredChars: string[] = [];

  if (includeUppercase) {
    charset += CHAR_SETS.UPPERCASE;
    // Ensure at least one uppercase character
    requiredChars.push(getRandomChar(CHAR_SETS.UPPERCASE));
  }

  if (includeLowercase) {
    charset += CHAR_SETS.LOWERCASE;
    // Ensure at least one lowercase character
    requiredChars.push(getRandomChar(CHAR_SETS.LOWERCASE));
  }

  if (includeNumbers) {
    charset += CHAR_SETS.NUMBERS;
    // Ensure at least one number
    requiredChars.push(getRandomChar(CHAR_SETS.NUMBERS));
  }

  if (includeSpecial) {
    const specialChars = excludeAmbiguous
      ? CHAR_SETS.SAFE_SPECIAL
      : CHAR_SETS.SPECIAL;
    charset += specialChars;
    // Ensure at least one special character
    requiredChars.push(getRandomChar(specialChars));
  }

  if (!charset) {
    throw new Error("At least one character type must be enabled");
  }

  // Generate password ensuring required character types
  const password: string[] = [...requiredChars];

  // Fill remaining length with random characters
  for (let i = requiredChars.length; i < length; i++) {
    password.push(getRandomChar(charset));
  }

  // Shuffle the password array using Fisher-Yates algorithm
  for (let i = password.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [password[i], password[j]] = [password[j], password[i]];
  }

  return password.join("");
}

/**
 * Get a cryptographically secure random character from a charset
 */
function getRandomChar(charset: string): string {
  const randomBytes = crypto.randomBytes(1);
  const randomIndex = randomBytes[0] % charset.length;
  return charset[randomIndex];
}

/**
 * Validate password strength according to security policies
 */
export function validatePasswordStrength(password: string): {
  isValid: boolean;
  score: number; // 0-100
  errors: string[];
  suggestions: string[];
} {
  const errors: string[] = [];
  const suggestions: string[] = [];
  let score = 0;

  // Length validation
  if (password.length < PASSWORD_CONFIG.MIN_LENGTH) {
    errors.push(
      `Password must be at least ${PASSWORD_CONFIG.MIN_LENGTH} characters long`,
    );
  } else if (password.length >= PASSWORD_CONFIG.MIN_LENGTH) {
    score += 20;
  }

  if (password.length > PASSWORD_CONFIG.MAX_LENGTH) {
    errors.push(
      `Password cannot exceed ${PASSWORD_CONFIG.MAX_LENGTH} characters`,
    );
  }

  // Character type validation
  const hasUppercase = /[A-Z]/.test(password);
  const hasLowercase = /[a-z]/.test(password);
  const hasNumbers = /[0-9]/.test(password);
  const hasSpecial = /[!@#$%^&*()_+\-=\[\]{}|;:,.<>?]/.test(password);

  if (PASSWORD_CONFIG.REQUIRE_UPPERCASE && !hasUppercase) {
    errors.push("Password must contain at least one uppercase letter");
  } else if (hasUppercase) {
    score += 15;
  }

  if (PASSWORD_CONFIG.REQUIRE_LOWERCASE && !hasLowercase) {
    errors.push("Password must contain at least one lowercase letter");
  } else if (hasLowercase) {
    score += 15;
  }

  if (PASSWORD_CONFIG.REQUIRE_NUMBERS && !hasNumbers) {
    errors.push("Password must contain at least one number");
  } else if (hasNumbers) {
    score += 15;
  }

  if (PASSWORD_CONFIG.REQUIRE_SPECIAL_CHARS && !hasSpecial) {
    errors.push("Password must contain at least one special character");
  } else if (hasSpecial) {
    score += 15;
  }

  // Common password check
  if (PASSWORD_CONFIG.PREVENT_COMMON_PASSWORDS) {
    if (COMMON_PASSWORDS.has(password.toLowerCase())) {
      errors.push("Password is too common and easily guessable");
      score = Math.max(0, score - 30);
    }
  }

  // Pattern analysis
  if (hasConsecutiveChars(password)) {
    suggestions.push("Avoid consecutive characters (e.g., abc, 123)");
    score -= 10;
  }

  if (hasRepeatingChars(password)) {
    suggestions.push("Avoid repeating characters (e.g., aaa, 111)");
    score -= 10;
  }

  if (hasKeyboardPatterns(password)) {
    suggestions.push("Avoid keyboard patterns (e.g., qwerty, asdf)");
    score -= 15;
  }

  // Bonus points for length
  if (password.length >= 16) {
    score += 10;
  }
  if (password.length >= 20) {
    score += 10;
  }

  // Character diversity bonus
  const uniqueChars = new Set(password).size;
  if (uniqueChars / password.length > 0.7) {
    score += 10;
  }

  // Ensure score is within bounds
  score = Math.max(0, Math.min(100, score));

  return {
    isValid: errors.length === 0,
    score,
    errors,
    suggestions,
  };
}

/**
 * Check for consecutive characters
 */
function hasConsecutiveChars(password: string): boolean {
  for (let i = 0; i < password.length - 2; i++) {
    const char1 = password.charCodeAt(i);
    const char2 = password.charCodeAt(i + 1);
    const char3 = password.charCodeAt(i + 2);

    if (char2 === char1 + 1 && char3 === char2 + 1) {
      return true;
    }

    if (char2 === char1 - 1 && char3 === char2 - 1) {
      return true;
    }
  }
  return false;
}

/**
 * Check for repeating characters
 */
function hasRepeatingChars(password: string): boolean {
  for (let i = 0; i < password.length - 2; i++) {
    if (password[i] === password[i + 1] && password[i] === password[i + 2]) {
      return true;
    }
  }
  return false;
}

/**
 * Check for common keyboard patterns
 */
function hasKeyboardPatterns(password: string): boolean {
  const patterns = [
    "qwerty",
    "asdf",
    "zxcv",
    "1234",
    "abcd",
    "qwertyuiop",
    "asdfghjkl",
    "zxcvbnm",
    "098765",
    "87654321",
    "12345678",
  ];

  const lowerPassword = password.toLowerCase();

  return patterns.some(
    (pattern) =>
      lowerPassword.includes(pattern) ||
      lowerPassword.includes(pattern.split("").reverse().join("")),
  );
}

/**
 * Generate multiple secure password options
 */
export function generatePasswordOptions(count: number = 3): Array<{
  password: string;
  strength: ReturnType<typeof validatePasswordStrength>;
}> {
  const options = [];

  for (let i = 0; i < count; i++) {
    const length = 12 + Math.floor(Math.random() * 5); // 12-16 characters
    const password = generateSecurePassword(length, {
      excludeAmbiguous: true,
    });

    const strength = validatePasswordStrength(password);

    options.push({
      password,
      strength,
    });
  }

  // Sort by strength score (highest first)
  return options.sort((a, b) => b.strength.score - a.strength.score);
}

/**
 * Hash password with secure settings
 */
export async function hashPassword(password: string): Promise<string> {
  const saltRounds = 12; // Higher than default for better security
  return bcrypt.hash(password, saltRounds);
}

/**
 * Verify password against hash
 */
export async function verifyPassword(
  password: string,
  hash: string,
): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

/**
 * Generate a secure password reset token
 */
export function generatePasswordResetToken(): {
  token: string;
  hashedToken: string;
  expiresAt: Date;
} {
  const token = crypto.randomBytes(32).toString("hex");
  const hashedToken = crypto.createHash("sha256").update(token).digest("hex");
  const expiresAt = new Date(Date.now() + 15 * 60 * 1000); // 15 minutes

  return {
    token,
    hashedToken,
    expiresAt,
  };
}

/**
 * Generate a secure verification code for 2FA/email verification
 */
export function generateVerificationCode(length: number = 6): string {
  const numbers = "0123456789";
  let code = "";

  for (let i = 0; i < length; i++) {
    code += getRandomChar(numbers);
  }

  return code;
}

export default {
  generateSecurePassword,
  validatePasswordStrength,
  generatePasswordOptions,
  hashPassword,
  verifyPassword,
  generatePasswordResetToken,
  generateVerificationCode,
  PASSWORD_CONFIG,
};
