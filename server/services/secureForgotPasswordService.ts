import { z } from "zod";
import crypto from "crypto";
import { User } from "../db/connection";
import { sendPasswordResetOtp } from "./serverSideEmailService";

// Validation schema for email input
const emailSchema = z.object({
  email: z.string().email("Invalid email format").transform(val => val.toLowerCase().trim()),
});

// In-memory store for OTP codes (in production, use Redis with TTL)
interface SecureOtpData {
  otp: string;
  email: string;
  expires: Date;
  attempts: number;
  resetToken: string;
  isUsed: boolean;
  clientIP: string;
  userAgent: string;
  createdAt: Date;
}

const secureOtpStore = new Map<string, SecureOtpData>();

// Security configuration
const SECURITY_CONFIG = {
  OTP_EXPIRY_MINUTES: 10,
  MAX_ATTEMPTS_PER_EMAIL: 3,
  MAX_ATTEMPTS_PER_IP: 5,
  RATE_LIMIT_WINDOW_MINUTES: 15,
  OTP_LENGTH: 6,
  MAX_OTP_VERIFICATION_ATTEMPTS: 5
};

/**
 * Generate a secure 6-digit OTP
 */
const generateSecureOtp = (): string => {
  // Use crypto.randomInt for cryptographically secure random generation
  const otp = crypto.randomInt(100000, 999999).toString();
  return otp.padStart(SECURITY_CONFIG.OTP_LENGTH, '0');
};

/**
 * Generate a secure reset token
 */
const generateSecureResetToken = (): string => {
  return crypto.randomBytes(32).toString('hex');
};

/**
 * Clean up expired OTPs from memory
 */
const cleanExpiredOtps = (): void => {
  const now = new Date();
  for (const [key, data] of secureOtpStore.entries()) {
    if (data.expires < now) {
      secureOtpStore.delete(key);
    }
  }
};

/**
 * Check rate limiting for email requests
 */
const checkEmailRateLimit = (email: string): boolean => {
  const now = new Date();
  const windowStart = new Date(now.getTime() - (SECURITY_CONFIG.RATE_LIMIT_WINDOW_MINUTES * 60 * 1000));
  
  const recentRequests = Array.from(secureOtpStore.values()).filter(
    data => data.email === email && data.createdAt > windowStart
  );
  
  return recentRequests.length < SECURITY_CONFIG.MAX_ATTEMPTS_PER_EMAIL;
};

/**
 * Check rate limiting for IP address
 */
const checkIPRateLimit = (clientIP: string): boolean => {
  const now = new Date();
  const windowStart = new Date(now.getTime() - (SECURITY_CONFIG.RATE_LIMIT_WINDOW_MINUTES * 60 * 1000));
  
  const recentRequests = Array.from(secureOtpStore.values()).filter(
    data => data.clientIP === clientIP && data.createdAt > windowStart
  );
  
  return recentRequests.length < SECURITY_CONFIG.MAX_ATTEMPTS_PER_IP;
};

/**
 * Validate email format using Zod schema
 */
export const validateEmailFormat = (email: string): { isValid: boolean; email?: string; error?: string } => {
  try {
    const validatedData = emailSchema.parse({ email });
    return {
      isValid: true,
      email: validatedData.email
    };
  } catch (error) {
    if (error instanceof z.ZodError) {
      return {
        isValid: false,
        error: error.errors[0]?.message || "Invalid email format"
      };
    }
    return {
      isValid: false,
      error: "Invalid email format"
    };
  }
};

/**
 * Check if user exists in database (internal function - never expose this result to frontend)
 */
const checkUserExists = async (email: string): Promise<{ exists: boolean; user?: any }> => {
  try {
    const user = await User.findOne({ 
      where: { email },
      attributes: ['id', 'email', 'name', 'status']
    });
    
    return {
      exists: !!user,
      user: user || undefined
    };
  } catch (error) {
    console.error('Database error checking user existence:', error);
    return { exists: false };
  }
};

/**
 * Send OTP with comprehensive error handling
 */
const sendOtpSecurely = async (user: any, otp: string): Promise<boolean> => {
  try {
    const emailSent = await sendPasswordResetOtp({
      to: user.email,
      userName: user.name,
      otp: otp,
      expiresInMinutes: SECURITY_CONFIG.OTP_EXPIRY_MINUTES
    });
    
    if (emailSent) {
      console.log(`✅ Password reset OTP sent successfully to user: ${user.email}`);
      return true;
    } else {
      console.error(`❌ Failed to send OTP email to: ${user.email}`);
      return false;
    }
  } catch (error) {
    console.error(`❌ Error sending OTP email to ${user.email}:`, error);
    return false;
  }
};

/**
 * STEP 1: Secure Forgot Password Request Handler
 * 
 * This function implements the security requirements:
 * - Always returns generic message (doesn't reveal if email exists)
 * - Comprehensive error handling for email delivery
 * - No technical details exposed to users
 */
export const handleSecureForgotPasswordRequest = async (
  email: string,
  clientIP: string,
  userAgent: string
): Promise<{
  success: boolean;
  message: string;
  error?: string;
  resetToken?: string;
}> => {
  try {
    // Clean up expired OTPs first
    cleanExpiredOtps();
    
    // Validate email format
    const emailValidation = validateEmailFormat(email);
    if (!emailValidation.isValid) {
      return {
        success: false,
        message: "Invalid email format",
        error: emailValidation.error
      };
    }
    
    const validatedEmail = emailValidation.email!;
    
    // Check rate limiting for email
    if (!checkEmailRateLimit(validatedEmail)) {
      console.warn(`Rate limit exceeded for email: ${validatedEmail}`);
      return {
        success: false,
        message: "Too many requests. Please wait before trying again.",
        error: "Rate limit exceeded"
      };
    }
    
    // Check rate limiting for IP
    if (!checkIPRateLimit(clientIP)) {
      console.warn(`Rate limit exceeded for IP: ${clientIP}`);
      return {
        success: false,
        message: "Too many requests. Please wait before trying again.",
        error: "Rate limit exceeded"
      };
    }
    
    // Check if user exists (internal only - never expose this to frontend)
    const userCheck = await checkUserExists(validatedEmail);
    
    if (!userCheck.exists) {
      // SECURITY REQUIREMENT: Return generic message even if user doesn't exist
      console.log(`Password reset requested for non-existent email: ${validatedEmail}`);
      return {
        success: true,
        message: "If the email exists in our system, a reset code has been sent."
      };
    }
    
    const user = userCheck.user;
    
    // Check if user account is active
    if (user.status !== 'active') {
      // SECURITY REQUIREMENT: Don't reveal account status, return generic message
      console.log(`Password reset requested for inactive account: ${validatedEmail}`);
      return {
        success: true,
        message: "If the email exists in our system, a reset code has been sent."
      };
    }
    
    // Generate secure OTP and reset token
    const otp = generateSecureOtp();
    const resetToken = generateSecureResetToken();
    
    // Store OTP data securely
    const otpKey = `${validatedEmail}_${resetToken}`;
    const expiryTime = new Date(Date.now() + (SECURITY_CONFIG.OTP_EXPIRY_MINUTES * 60 * 1000));
    
    secureOtpStore.set(otpKey, {
      otp,
      email: validatedEmail,
      expires: expiryTime,
      attempts: 0,
      resetToken,
      isUsed: false,
      clientIP,
      userAgent,
      createdAt: new Date()
    });
    
    // Attempt to send OTP email
    const emailSent = await sendOtpSecurely(user, otp);
    
    if (!emailSent) {
      // SECURITY REQUIREMENT: Specific error message for email delivery failure
      // Clean up the stored OTP since email failed
      secureOtpStore.delete(otpKey);
      
      return {
        success: false,
        message: "Unable to send reset email. Please try again later or contact support.",
        error: "Email delivery failed"
      };
    }
    
    // Success - OTP generated and email sent
    console.log(`Password reset OTP generated and sent for: ${validatedEmail}`);
    
    return {
      success: true,
      message: "If the email exists in our system, a reset code has been sent.",
      resetToken // This can be returned since it's needed for the next step
    };
    
  } catch (error) {
    console.error('Unexpected error in secure forgot password request:', error);
    
    // SECURITY REQUIREMENT: Don't expose technical details
    return {
      success: false,
      message: "Unable to send reset email. Please try again later or contact support.",
      error: "Internal server error"
    };
  }
};

/**
 * Verify OTP for password reset (Step 2)
 */
export const verifyResetOtp = async (
  email: string,
  otp: string,
  resetToken: string
): Promise<{
  success: boolean;
  message: string;
  error?: string;
  verified?: boolean;
}> => {
  try {
    cleanExpiredOtps();
    
    const emailValidation = validateEmailFormat(email);
    if (!emailValidation.isValid) {
      return {
        success: false,
        message: "Invalid email format",
        error: emailValidation.error
      };
    }
    
    const validatedEmail = emailValidation.email!;
    const otpKey = `${validatedEmail}_${resetToken}`;
    const otpData = secureOtpStore.get(otpKey);
    
    if (!otpData) {
      return {
        success: false,
        message: "Invalid or expired reset request. Please start over.",
        error: "OTP not found"
      };
    }
    
    // Check if OTP has expired
    if (new Date() > otpData.expires) {
      secureOtpStore.delete(otpKey);
      return {
        success: false,
        message: "Reset code has expired. Please request a new one.",
        error: "OTP expired"
      };
    }
    
    // Check if OTP has been used
    if (otpData.isUsed) {
      return {
        success: false,
        message: "Reset code has already been used",
        error: "OTP already used"
      };
    }
    
    // Rate limiting for OTP attempts
    otpData.attempts++;
    if (otpData.attempts > SECURITY_CONFIG.MAX_OTP_VERIFICATION_ATTEMPTS) {
      secureOtpStore.delete(otpKey);
      return {
        success: false,
        message: "Too many failed attempts. Please request a new reset code.",
        error: "Too many attempts"
      };
    }
    
    // Verify OTP
    if (otpData.otp !== otp) {
      const remainingAttempts = SECURITY_CONFIG.MAX_OTP_VERIFICATION_ATTEMPTS - otpData.attempts;
      return {
        success: false,
        message: `Invalid reset code. ${remainingAttempts} attempts remaining.`,
        error: "Invalid OTP"
      };
    }
    
    // OTP verified successfully
    otpData.attempts = 0; // Reset attempts on successful verification
    
    return {
      success: true,
      message: "Reset code verified successfully",
      verified: true
    };
    
  } catch (error) {
    console.error('Error verifying OTP:', error);
    return {
      success: false,
      message: "Unable to verify reset code. Please try again.",
      error: "Verification failed"
    };
  }
};

/**
 * Get OTP store statistics (for debugging/monitoring)
 */
export const getOtpStoreStats = (): {
  totalActive: number;
  expiredCount: number;
  usedCount: number;
} => {
  const now = new Date();
  let expiredCount = 0;
  let usedCount = 0;
  
  for (const [key, data] of secureOtpStore.entries()) {
    if (data.expires < now) {
      expiredCount++;
    }
    if (data.isUsed) {
      usedCount++;
    }
  }
  
  return {
    totalActive: secureOtpStore.size,
    expiredCount,
    usedCount
  };
};

/**
 * Manual cleanup function for maintenance
 */
export const cleanupExpiredOtps = (): { cleaned: number; remaining: number } => {
  const sizeBefore = secureOtpStore.size;
  cleanExpiredOtps();
  const sizeAfter = secureOtpStore.size;
  
  return {
    cleaned: sizeBefore - sizeAfter,
    remaining: sizeAfter
  };
};

export default {
  handleSecureForgotPasswordRequest,
  verifyResetOtp,
  validateEmailFormat,
  getOtpStoreStats,
  cleanupExpiredOtps
};
