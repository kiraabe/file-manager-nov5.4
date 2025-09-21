import { Request, Response } from "express";
import { z } from "zod";
import { handleSecureForgotPasswordRequest, verifyResetOtp } from "../services/secureForgotPasswordService";

// Request validation schemas
const forgotPasswordRequestSchema = z.object({
  email: z.string().min(1, "Email is required")
});

const verifyOtpRequestSchema = z.object({
  email: z.string().min(1, "Email is required"),
  otp: z.string().min(6, "OTP must be 6 digits").max(6, "OTP must be 6 digits"),
  resetToken: z.string().min(1, "Reset token is required")
});

/**
 * Helper function to get client IP address
 */
const getClientIP = (req: Request): string => {
  return (
    req.ip ||
    req.connection.remoteAddress ||
    (req.headers['x-forwarded-for'] as string)?.split(',')[0] ||
    'unknown'
  );
};

/**
 * Helper function to get user agent
 */
const getUserAgent = (req: Request): string => {
  return req.get('User-Agent') || 'unknown';
};

/**
 * STEP 1: Secure Forgot Password Request Handler
 * 
 * API Endpoint: POST /api/auth/forgot-password
 * 
 * This endpoint implements all the security requirements:
 * - Validates email format
 * - Checks against database without revealing existence
 * - Sends 6-digit OTP to valid emails
 * - Returns generic messages for security
 * - Handles email delivery failures gracefully
 */
export const handleForgotPasswordRequest = async (req: Request, res: Response) => {
  try {
    // Validate request body
    const validationResult = forgotPasswordRequestSchema.safeParse(req.body);
    
    if (!validationResult.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid request",
        error: "Email is required"
      });
    }
    
    const { email } = validationResult.data;
    const clientIP = getClientIP(req);
    const userAgent = getUserAgent(req);
    
    // Log the attempt for security monitoring
    console.log(`Forgot password request from IP: ${clientIP}, Email: ${email}, User-Agent: ${userAgent}`);
    
    // Call the secure service
    const result = await handleSecureForgotPasswordRequest(email, clientIP, userAgent);
    
    // Determine HTTP status code based on result
    const statusCode = result.success ? 200 : 
                      result.error === "Rate limit exceeded" ? 429 :
                      result.error === "Invalid email format" ? 400 : 500;
    
    // Return response (resetToken only returned on success for step 2)
    const response: any = {
      success: result.success,
      message: result.message
    };
    
    // Only include resetToken if the request was successful and we have one
    if (result.success && result.resetToken) {
      response.resetToken = result.resetToken;
    }
    
    return res.status(statusCode).json(response);
    
  } catch (error) {
    console.error('Unexpected error in forgot password endpoint:', error);
    
    // SECURITY REQUIREMENT: Never expose technical details
    return res.status(500).json({
      success: false,
      message: "Unable to send reset email. Please try again later or contact support."
    });
  }
};

/**
 * STEP 2: Verify OTP Handler
 * 
 * API Endpoint: POST /api/auth/verify-reset-otp
 * 
 * This endpoint verifies the 6-digit OTP sent to the user's email
 */
export const handleVerifyResetOtp = async (req: Request, res: Response) => {
  try {
    // Validate request body
    const validationResult = verifyOtpRequestSchema.safeParse(req.body);
    
    if (!validationResult.success) {
      const errorMessage = validationResult.error.errors[0]?.message || "Invalid request";
      return res.status(400).json({
        success: false,
        message: errorMessage,
        error: "Validation failed"
      });
    }
    
    const { email, otp, resetToken } = validationResult.data;
    const clientIP = getClientIP(req);
    
    // Log the verification attempt
    console.log(`OTP verification attempt from IP: ${clientIP}, Email: ${email}`);
    
    // Call the verification service
    const result = await verifyResetOtp(email, otp, resetToken);
    
    // Determine HTTP status code
    const statusCode = result.success ? 200 :
                      result.error === "Too many attempts" ? 429 :
                      result.error === "OTP expired" ? 410 :
                      result.error === "Invalid email format" ? 400 : 400;
    
    return res.status(statusCode).json({
      success: result.success,
      message: result.message,
      verified: result.verified || false
    });
    
  } catch (error) {
    console.error('Unexpected error in OTP verification endpoint:', error);
    
    return res.status(500).json({
      success: false,
      message: "Unable to verify reset code. Please try again."
    });
  }
};

/**
 * STEP 3: Password Reset Handler (placeholder for now)
 * 
 * API Endpoint: POST /api/auth/reset-password
 * 
 * This would be the final step to actually reset the password
 * (Implementation depends on your specific requirements for step 3)
 */
export const handlePasswordReset = async (req: Request, res: Response) => {
  try {
    // This is a placeholder - you would implement the actual password reset logic here
    // typically involving OTP re-verification and password hashing
    
    return res.status(501).json({
      success: false,
      message: "Password reset step not yet implemented",
      error: "Not implemented"
    });
    
  } catch (error) {
    console.error('Error in password reset endpoint:', error);
    
    return res.status(500).json({
      success: false,
      message: "Unable to reset password. Please try again later or contact support."
    });
  }
};

/**
 * Health check endpoint for the forgot password system
 * 
 * API Endpoint: GET /api/auth/forgot-password/health
 */
export const handleForgotPasswordHealth = async (req: Request, res: Response) => {
  try {
    const { getOtpStoreStats } = await import("../services/secureForgotPasswordService");
    const stats = getOtpStoreStats();
    
    return res.json({
      success: true,
      message: "Forgot password system is operational",
      stats: {
        activeOtps: stats.totalActive,
        expiredOtps: stats.expiredCount,
        usedOtps: stats.usedCount
      },
      timestamp: new Date().toISOString()
    });
    
  } catch (error) {
    console.error('Error in forgot password health check:', error);
    
    return res.status(500).json({
      success: false,
      message: "Health check failed"
    });
  }
};

/**
 * Cleanup endpoint for maintenance (admin only)
 * 
 * API Endpoint: POST /api/auth/forgot-password/cleanup
 */
export const handleForgotPasswordCleanup = async (req: Request, res: Response) => {
  try {
    const { cleanupExpiredOtps } = await import("../services/secureForgotPasswordService");
    const result = cleanupExpiredOtps();
    
    return res.json({
      success: true,
      message: `Cleaned up ${result.cleaned} expired OTPs`,
      cleaned: result.cleaned,
      remaining: result.remaining,
      timestamp: new Date().toISOString()
    });
    
  } catch (error) {
    console.error('Error in cleanup endpoint:', error);
    
    return res.status(500).json({
      success: false,
      message: "Cleanup failed"
    });
  }
};

export default {
  handleForgotPasswordRequest,
  handleVerifyResetOtp,
  handlePasswordReset,
  handleForgotPasswordHealth,
  handleForgotPasswordCleanup
};
