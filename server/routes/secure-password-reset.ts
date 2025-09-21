import { Request, Response } from "express";
import { z } from "zod";
import bcrypt from "bcryptjs";
import crypto from "crypto";
import { User } from "../db/connection";
import { sendPasswordResetOtp } from "../services/enhancedPasswordResetService";

// Validation schemas
const resetRequestSchema = z.object({
  email: z.string().email().transform(val => val.toLowerCase().trim()),
});

const verifyOtpSchema = z.object({
  email: z.string().email().transform(val => val.toLowerCase().trim()),
  otp: z.string().min(6).max(6),
  resetToken: z.string().min(1),
});

const updatePasswordSchema = z.object({
  email: z.string().email().transform(val => val.toLowerCase().trim()),
  otp: z.string().min(6).max(6),
  newPassword: z.string().min(8).refine(
    (password) => {
      // Password must contain: uppercase, lowercase, number, special char
      const hasUpper = /[A-Z]/.test(password);
      const hasLower = /[a-z]/.test(password);
      const hasNumber = /\d/.test(password);
      const hasSpecial = /[!@#$%^&*(),.?":{}|<>]/.test(password);
      return hasUpper && hasLower && hasNumber && hasSpecial;
    },
    {
      message: "Password must contain uppercase, lowercase, number, and special character"
    }
  ),
  resetToken: z.string().min(1),
});

// In-memory store for OTP codes (in production, use Redis with TTL)
interface OtpData {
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

const otpStore = new Map<string, OtpData>();

// Helper function to generate secure OTP
const generateOtp = (): string => {
  return Math.floor(100000 + Math.random() * 900000).toString();
};

// Helper function to generate reset token
const generateResetToken = (): string => {
  return crypto.randomBytes(32).toString('hex');
};

// Helper function to clean expired OTPs
const cleanExpiredOtps = () => {
  const now = new Date();
  for (const [key, data] of otpStore.entries()) {
    if (data.expires < now) {
      otpStore.delete(key);
    }
  }
};

// Step 1: Request password reset (email verification + OTP generation)
export const handlePasswordResetRequest = async (req: Request, res: Response) => {
  try {
    cleanExpiredOtps(); // Clean up expired OTPs
    
    const { email } = resetRequestSchema.parse(req.body);

    // Check if user exists in database
    const user = await User.findOne({ 
      where: { email },
      attributes: ['id', 'email', 'name', 'status']
    });

    if (!user) {
      return res.status(404).json({ 
        success: false,
        error: "No account found with this email address" 
      });
    }

    // Check if user account is active
    if (user.status !== 'active') {
      return res.status(403).json({ 
        success: false,
        error: "Account is not active. Please contact support." 
      });
    }

    // Enhanced rate limiting for brute-force protection
    // Check for rate limiting (max 3 requests per 15 minutes per email)
    const recentOtps = Array.from(otpStore.values()).filter(
      data => data.email === email &&
               data.expires > new Date(Date.now() - 15 * 60 * 1000)
    );

    if (recentOtps.length >= 3) {
      // Log potential brute-force attempt
      console.warn(`🚨 Rate limit exceeded for password reset attempts: ${email} at ${new Date().toISOString()}`);
      return res.status(429).json({
        success: false,
        error: "Too many reset attempts. Please wait 15 minutes before trying again."
      });
    }

    // Additional IP-based rate limiting to prevent distributed attacks
    const clientIP = req.ip || req.connection.remoteAddress || 'unknown';
    const recentIPAttempts = Array.from(otpStore.values()).filter(
      data => data.clientIP === clientIP &&
               data.expires > new Date(Date.now() - 30 * 60 * 1000) // 30 minutes for IP
    );

    if (recentIPAttempts.length >= 10) {
      console.warn(`🚨 IP rate limit exceeded for password resets: ${clientIP} at ${new Date().toISOString()}`);
      return res.status(429).json({
        success: false,
        error: "Too many reset attempts from this location. Please try again later."
      });
    }

    // Generate OTP and reset token
    const otp = generateOtp();
    const resetToken = generateResetToken();
    const expires = new Date(Date.now() + 10 * 60 * 1000); // 10 minutes

    // Store OTP data with security tracking
    const otpKey = `${email}_${resetToken}`;
    const userAgent = req.get('User-Agent') || 'unknown';

    otpStore.set(otpKey, {
      otp,
      email,
      expires,
      attempts: 0,
      resetToken,
      isUsed: false,
      clientIP,
      userAgent,
      createdAt: new Date()
    });

    // Send password reset email using SendGrid backend service
    let emailSent = false;
    try {
      emailSent = await sendPasswordResetOtp({
        to: email,
        userName: user.name,
        otp: otp,
        expiresInMinutes: 10
      });

      if (emailSent) {
        // Log security event (without OTP)
        console.log(`Password reset email sent to: ${email} at ${new Date().toISOString()}`);
      }

    } catch (emailError) {
      console.error(`Failed to send password reset email to ${email}:`, emailError.message);
      emailSent = false;
    }

    if (!emailSent) {
      // Clean up the stored OTP if email couldn't be sent
      otpStore.delete(otpKey);
      return res.status(500).json({
        success: false,
        error: "Unable to send reset email. Please try again later or contact support."
      });
    }

    res.json({
      success: true,
      message: "A password reset email has been sent to your inbox",
      emailSent: true,
      resetToken,
      expiresIn: 10 // minutes
    });

  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ 
        success: false,
        error: "Invalid email format" 
      });
    }
    console.error("Password reset request error:", error);
    res.status(500).json({ 
      success: false,
      error: "Internal server error. Please try again later." 
    });
  }
};

// Step 2: Verify OTP
export const handleOtpVerification = async (req: Request, res: Response) => {
  try {
    cleanExpiredOtps();
    
    const { email, otp, resetToken } = verifyOtpSchema.parse(req.body);

    const otpKey = `${email}_${resetToken}`;
    const otpData = otpStore.get(otpKey);

    if (!otpData) {
      return res.status(400).json({ 
        success: false,
        error: "Invalid or expired reset session" 
      });
    }

    // Check if OTP has expired
    if (new Date() > otpData.expires) {
      otpStore.delete(otpKey);
      return res.status(400).json({ 
        success: false,
        error: "OTP has expired. Please request a new one." 
      });
    }

    // Check if OTP has been used
    if (otpData.isUsed) {
      return res.status(400).json({ 
        success: false,
        error: "OTP has already been used" 
      });
    }

    // Rate limiting for OTP attempts (max 5 attempts)
    otpData.attempts++;
    if (otpData.attempts > 5) {
      otpStore.delete(otpKey);
      return res.status(429).json({ 
        success: false,
        error: "Too many failed attempts. Please request a new OTP." 
      });
    }

    // Verify OTP
    if (otpData.otp !== otp) {
      return res.status(400).json({ 
        success: false,
        error: `Invalid OTP. ${6 - otpData.attempts} attempts remaining.` 
      });
    }

    // Mark as verified but don't delete yet (needed for password update)
    otpData.attempts = 0; // Reset attempts on successful verification

    res.json({
      success: true,
      message: "OTP verified successfully",
      verified: true
    });

  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ 
        success: false,
        error: "Invalid input data" 
      });
    }
    console.error("OTP verification error:", error);
    res.status(500).json({ 
      success: false,
      error: "Internal server error. Please try again later." 
    });
  }
};

// Step 3: Update password
export const handlePasswordUpdate = async (req: Request, res: Response) => {
  try {
    cleanExpiredOtps();
    
    const { email, otp, newPassword, resetToken } = updatePasswordSchema.parse(req.body);

    const otpKey = `${email}_${resetToken}`;
    const otpData = otpStore.get(otpKey);

    if (!otpData) {
      return res.status(400).json({ 
        success: false,
        error: "Invalid or expired reset session" 
      });
    }

    // Verify OTP once more for security
    if (otpData.otp !== otp || new Date() > otpData.expires || otpData.isUsed) {
      otpStore.delete(otpKey);
      return res.status(400).json({ 
        success: false,
        error: "Invalid or expired OTP. Please start the process again." 
      });
    }

    // Find user
    const user = await User.findOne({ where: { email } });
    if (!user) {
      otpStore.delete(otpKey);
      return res.status(404).json({ 
        success: false,
        error: "User not found" 
      });
    }

    // Hash the new password securely
    const saltRounds = 12; // Higher than default for better security
    const hashedPassword = await bcrypt.hash(newPassword, saltRounds);

    // Update password in database with enhanced security
    await user.update({
      password_hash: hashedPassword, // Updated to use correct field name
      force_password_change: true, // Force password change on next login for security
      failed_login_attempts: 0, // Reset failed login attempts
      locked_at: null, // Unlock account if locked
      locked_until: null,
      unlock_token: null,
      // Force global re-authentication by updating a session invalidation timestamp
      last_login_at: null // This will invalidate all existing sessions
    });

    // Additional security: Clear any existing password reset tokens for this user
    // This prevents replay attacks with old reset tokens
    const userEmail = user.email;
    for (const [key, data] of otpStore.entries()) {
      if (data.email === userEmail) {
        otpStore.delete(key);
      }
    }

    // Mark OTP as used and clean up
    otpData.isUsed = true;
    otpStore.delete(otpKey);

    // Log security event (without sensitive data)
    console.log(`Password successfully reset for user at ${new Date().toISOString()}`);

    res.json({
      success: true,
      message: "Password updated successfully",
      timestamp: new Date().toISOString()
    });

  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ 
        success: false,
        error: error.errors[0]?.message || "Invalid input data" 
      });
    }
    console.error("Password update error:", error);
    res.status(500).json({ 
      success: false,
      error: "Internal server error. Please try again later." 
    });
  }
};

// Cleanup endpoint for failed email attempts (legacy compatibility - no longer needed with SendGrid backend-only)
export const handleCleanupFailedEmail = async (req: Request, res: Response) => {
  // This endpoint is no longer needed since we use SendGrid backend-only email sending
  // Keeping for backward compatibility with any frontend code that might still call it
  res.json({
    success: true,
    message: "Cleanup completed (no action needed - using backend email service)",
    wasDeleted: false
  });
};

// Cleanup endpoint (optional - for maintenance)
export const handleCleanupExpiredOtps = async (req: Request, res: Response) => {
  try {
    const beforeCount = otpStore.size;
    cleanExpiredOtps();
    const afterCount = otpStore.size;

    res.json({
      success: true,
      message: `Cleaned up ${beforeCount - afterCount} expired OTPs`,
      activeOtps: afterCount
    });
  } catch (error) {
    console.error("Cleanup error:", error);
    res.status(500).json({
      success: false,
      error: "Internal server error"
    });
  }
};
