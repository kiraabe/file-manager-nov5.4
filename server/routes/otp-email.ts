import { Request, Response } from "express";
import { z } from "zod";

// Validation schema for OTP email request
const sendOtpSchema = z.object({
  email: z.string().email(),
  otp: z.string().length(6),
  type: z.enum(['registration', 'admin_user_creation']).optional().default('registration')
});

// Simple in-memory store for OTP codes (in production, use Redis or database)
const otpStore = new Map<string, { code: string; expires: Date; attempts: number }>();

// Rate limiting store
const rateLimitStore = new Map<string, { lastSent: Date; count: number }>();

export const handleSendOtp = async (req: Request, res: Response) => {
  try {
    const { email, otp, type } = sendOtpSchema.parse(req.body);

    // Rate limiting: max 3 OTPs per email per 5 minutes
    const rateKey = email.toLowerCase();
    const now = new Date();
    const fiveMinutesAgo = new Date(now.getTime() - 5 * 60 * 1000);
    
    const rateLimit = rateLimitStore.get(rateKey);
    if (rateLimit && rateLimit.lastSent > fiveMinutesAgo) {
      if (rateLimit.count >= 3) {
        return res.status(429).json({ 
          error: "Too many OTP requests. Please wait 5 minutes before trying again." 
        });
      }
      rateLimit.count += 1;
      rateLimit.lastSent = now;
    } else {
      rateLimitStore.set(rateKey, { lastSent: now, count: 1 });
    }

    // Store OTP with 10-minute expiration
    const expires = new Date(Date.now() + 10 * 60 * 1000);
    otpStore.set(email.toLowerCase(), { code: otp, expires, attempts: 0 });

    // Attempt to send email using a mail service
    let emailSent = false;
    try {
      // Here you would integrate with your preferred email service
      // For now, we'll simulate email sending
      // Replace this with actual email service integration (SendGrid, Nodemailer, etc.)

      // Example: await sendOtpEmail(email, otp, expires);
      // For demo purposes, we'll assume email sending succeeds
      emailSent = true;

      // Log security event (without OTP)
      console.log(`📧 [${type.toUpperCase()}] OTP email sent to: ${email} at ${new Date().toISOString()}`);

    } catch (emailError) {
      console.error(`Failed to send OTP email to ${email}:`, emailError.message);
      emailSent = false;
    }

    if (!emailSent) {
      // Clean up the stored OTP if email couldn't be sent
      otpStore.delete(email.toLowerCase());
      return res.status(500).json({
        error: "Unable to send OTP email. Please try again later or contact support."
      });
    }

    res.json({ 
      message: "OTP sent successfully",
      success: true,
      expiresAt: expires.toISOString()
    });

  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ 
        error: "Invalid request data",
        details: error.errors
      });
    }
    
    console.error("Send OTP error:", error);
    res.status(500).json({ 
      error: "Failed to send OTP. Please try again." 
    });
  }
};

export const handleVerifyOtp = async (req: Request, res: Response) => {
  try {
    const { email, otp } = z.object({
      email: z.string().email(),
      otp: z.string().length(6)
    }).parse(req.body);

    const storedOtp = otpStore.get(email.toLowerCase());
    
    if (!storedOtp) {
      return res.status(400).json({ 
        error: "No OTP found for this email address" 
      });
    }

    // Check if expired
    if (new Date() > storedOtp.expires) {
      otpStore.delete(email.toLowerCase());
      return res.status(400).json({ 
        error: "OTP has expired. Please request a new one." 
      });
    }

    // Check attempts (max 5 attempts)
    if (storedOtp.attempts >= 5) {
      otpStore.delete(email.toLowerCase());
      return res.status(400).json({ 
        error: "Too many failed attempts. Please request a new OTP." 
      });
    }

    // Verify OTP
    if (storedOtp.code !== otp) {
      storedOtp.attempts += 1;
      return res.status(400).json({ 
        error: "Invalid OTP code",
        attemptsRemaining: 5 - storedOtp.attempts
      });
    }

    // Success - remove from store
    otpStore.delete(email.toLowerCase());
    
    res.json({ 
      message: "OTP verified successfully",
      success: true
    });

  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ 
        error: "Invalid request data",
        details: error.errors
      });
    }
    
    console.error("Verify OTP error:", error);
    res.status(500).json({ 
      error: "Failed to verify OTP. Please try again." 
    });
  }
};

// Cleanup expired OTPs (run periodically)
setInterval(() => {
  const now = new Date();
  for (const [email, data] of otpStore.entries()) {
    if (now > data.expires) {
      otpStore.delete(email);
    }
  }
  
  // Cleanup rate limiting (older than 5 minutes)
  const fiveMinutesAgo = new Date(now.getTime() - 5 * 60 * 1000);
  for (const [email, data] of rateLimitStore.entries()) {
    if (data.lastSent < fiveMinutesAgo) {
      rateLimitStore.delete(email);
    }
  }
}, 60000); // Run every minute
