import { Request, Response } from 'express';
import { EmailVerificationService } from '../services/emailVerificationService';
import { models } from '../db/connection';
import { getClientIP, getUserAgent } from '../utils/activityLogger';

// Send verification email
export const sendVerificationEmail = async (req: Request, res: Response) => {
  try {
    const { email } = req.body;

    if (!email) {
      return res.status(400).json({
        error: 'Email is required'
      });
    }

    // Validate email format
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      return res.status(400).json({
        error: 'Invalid email format'
      });
    }

    // Check if user exists (optional, depending on your use case)
    const user = await models.User.findOne({
      where: { email: email.toLowerCase() }
    });

    const userName = user ? user.name : undefined;

    // Check if there's already an active verification code
    const remainingTime = await EmailVerificationService.getRemainingTime(email);
    
    if (remainingTime.hasActiveCode) {
      return res.status(429).json({
        error: 'Verification code already sent',
        remainingSeconds: remainingTime.remainingSeconds,
        message: `Please wait ${Math.ceil(remainingTime.remainingSeconds / 60)} minutes before requesting a new code`
      });
    }

    // Send verification email
    const result = await EmailVerificationService.sendVerificationEmail(email, userName);

    if (!result.success) {
      return res.status(500).json({
        error: result.error || 'Failed to send verification email'
      });
    }

    // Log the activity
    if (user) {
      await models.FileActivity.create({
        user_id: user.id,
        action: 'email_verification_sent',
        ip_address: getClientIP(req),
        user_agent: getUserAgent(req),
        details: JSON.stringify({
          email,
          verification_id: result.verificationId
        })
      });
    }

    res.json({
      success: true,
      message: 'Verification code sent successfully',
      expiresIn: result.expiresIn,
      verificationId: result.verificationId
    });

  } catch (error: any) {
    console.error('Error in sendVerificationEmail:', error);
    res.status(500).json({
      error: 'Internal server error'
    });
  }
};

// Verify email code
export const verifyEmailCode = async (req: Request, res: Response) => {
  try {
    const { email, code } = req.body;

    if (!email || !code) {
      return res.status(400).json({
        error: 'Email and verification code are required'
      });
    }

    // Verify the code
    const result = await EmailVerificationService.verifyCode(email, code);

    if (!result.success) {
      // Log failed verification attempt
      const user = await models.User.findOne({
        where: { email: email.toLowerCase() }
      });

      if (user) {
        await models.FileActivity.create({
          user_id: user.id,
          action: 'email_verification_failed',
          ip_address: getClientIP(req),
          user_agent: getUserAgent(req),
          details: JSON.stringify({
            email,
            code,
            error: result.error,
            expired: result.expired
          })
        });
      }

      const status = result.expired ? 410 : 400; // 410 Gone for expired, 400 Bad Request for invalid
      return res.status(status).json({
        error: result.error,
        expired: result.expired
      });
    }

    // Update user email verification status if user exists
    const user = await models.User.findOne({
      where: { email: email.toLowerCase() }
    });

    if (user) {
      await user.update({
        email_verified: true,
        email_verified_at: new Date()
      });

      // Log successful verification
      await models.FileActivity.create({
        user_id: user.id,
        action: 'email_verified',
        ip_address: getClientIP(req),
        user_agent: getUserAgent(req),
        details: JSON.stringify({
          email,
          verified_at: new Date().toISOString()
        })
      });
    }

    res.json({
      success: true,
      message: 'Email verified successfully',
      user: user ? {
        id: user.id,
        email: user.email,
        name: user.name,
        email_verified: true
      } : null
    });

  } catch (error: any) {
    console.error('Error in verifyEmailCode:', error);
    res.status(500).json({
      error: 'Internal server error'
    });
  }
};

// Get verification status
export const getVerificationStatus = async (req: Request, res: Response) => {
  try {
    const { email } = req.params;

    if (!email) {
      return res.status(400).json({
        error: 'Email is required'
      });
    }

    // Get remaining time for active verification code
    const remainingTime = await EmailVerificationService.getRemainingTime(email);

    // Check if user exists and their verification status
    const user = await models.User.findOne({
      where: { email: email.toLowerCase() },
      attributes: ['id', 'email', 'name', 'email_verified', 'email_verified_at']
    });

    res.json({
      email,
      user_exists: !!user,
      email_verified: user ? user.email_verified || false : false,
      email_verified_at: user ? user.email_verified_at : null,
      has_active_code: remainingTime.hasActiveCode,
      remaining_seconds: remainingTime.remainingSeconds,
      can_request_new_code: !remainingTime.hasActiveCode
    });

  } catch (error: any) {
    console.error('Error in getVerificationStatus:', error);
    res.status(500).json({
      error: 'Internal server error'
    });
  }
};

// Resend verification code
export const resendVerificationCode = async (req: Request, res: Response) => {
  try {
    const { email } = req.body;

    if (!email) {
      return res.status(400).json({
        error: 'Email is required'
      });
    }

    // Check remaining time (enforce cooldown)
    const remainingTime = await EmailVerificationService.getRemainingTime(email);
    
    if (remainingTime.hasActiveCode && remainingTime.remainingSeconds > 300) { // 5 minutes cooldown
      return res.status(429).json({
        error: 'Please wait before requesting a new code',
        remainingSeconds: remainingTime.remainingSeconds,
        message: `You can request a new code in ${Math.ceil((remainingTime.remainingSeconds - 300) / 60)} minutes`
      });
    }

    // Use the same send verification logic
    return sendVerificationEmail(req, res);

  } catch (error: any) {
    console.error('Error in resendVerificationCode:', error);
    res.status(500).json({
      error: 'Internal server error'
    });
  }
};

// Test SendGrid connection
export const testSendGridConnection = async (req: Request, res: Response) => {
  try {
    const testEmail = req.body.email || 'test@example.com';
    
    const result = await EmailVerificationService.sendVerificationEmail(testEmail, 'Test User');

    if (result.success) {
      res.json({
        success: true,
        message: 'SendGrid connection test successful',
        verification_id: result.verificationId
      });
    } else {
      res.status(500).json({
        success: false,
        error: result.error,
        message: 'SendGrid connection test failed'
      });
    }

  } catch (error: any) {
    console.error('SendGrid test error:', error);
    res.status(500).json({
      success: false,
      error: error.message,
      message: 'SendGrid connection test failed'
    });
  }
};
