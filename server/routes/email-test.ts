import { Request, Response } from "express";
import { testEmailConfiguration, getEmailProviderInfo } from "../services/serverSideEmailService";

/**
 * Test email configuration endpoint
 * GET /api/email/test
 */
export const handleEmailTest = async (req: Request, res: Response) => {
  try {
    console.log('🧪 Testing email configuration...');
    
    const result = await testEmailConfiguration();
    const providerInfo = getEmailProviderInfo();
    
    return res.json({
      success: result.success,
      message: result.message,
      provider: providerInfo.provider,
      configured: providerInfo.configured,
      requirements: providerInfo.requirements,
      timestamp: new Date().toISOString()
    });
    
  } catch (error: any) {
    console.error('❌ Email test error:', error);
    
    return res.status(500).json({
      success: false,
      message: 'Email test failed',
      error: error.message,
      timestamp: new Date().toISOString()
    });
  }
};

/**
 * Get email provider information
 * GET /api/email/provider-info
 */
export const handleEmailProviderInfo = async (req: Request, res: Response) => {
  try {
    const providerInfo = getEmailProviderInfo();
    
    return res.json({
      success: true,
      provider: providerInfo.provider,
      configured: providerInfo.configured,
      requirements: providerInfo.requirements || [],
      environmentVariables: {
        sendgrid: {
          required: ['SENDGRID_API_KEY'],
          example: 'SENDGRID_API_KEY=SG.xxxxxx'
        },
        smtp: {
          required: ['SMTP_HOST', 'SMTP_USER', 'SMTP_PASS'],
          optional: ['SMTP_PORT', 'SMTP_SECURE'],
          example: 'SMTP_HOST=smtp.gmail.com SMTP_USER=your@gmail.com SMTP_PASS=your-app-password'
        },
        gmail: {
          required: ['GMAIL_USER', 'GMAIL_APP_PASSWORD'],
          example: 'GMAIL_USER=your@gmail.com GMAIL_APP_PASSWORD=your-16-char-app-password'
        }
      },
      timestamp: new Date().toISOString()
    });
    
  } catch (error: any) {
    console.error('❌ Error getting provider info:', error);
    
    return res.status(500).json({
      success: false,
      message: 'Failed to get provider information',
      error: error.message,
      timestamp: new Date().toISOString()
    });
  }
};

/**
 * Send test OTP email (admin only)
 * POST /api/email/send-test-otp
 */
export const handleSendTestOtp = async (req: Request, res: Response) => {
  try {
    const { email, userName } = req.body;
    
    if (!email) {
      return res.status(400).json({
        success: false,
        message: 'Email address is required'
      });
    }
    
    const { sendPasswordResetOtp } = await import("../services/serverSideEmailService");
    
    const result = await sendPasswordResetOtp({
      to: email,
      userName: userName || 'Test User',
      otp: '123456',
      expiresInMinutes: 10
    });
    
    return res.json({
      success: result,
      message: result ? 'Test OTP email sent successfully' : 'Failed to send test OTP email',
      email: email,
      timestamp: new Date().toISOString()
    });
    
  } catch (error: any) {
    console.error('❌ Error sending test OTP:', error);
    
    return res.status(500).json({
      success: false,
      message: 'Failed to send test OTP',
      error: error.message,
      timestamp: new Date().toISOString()
    });
  }
};

export default {
  handleEmailTest,
  handleEmailProviderInfo,
  handleSendTestOtp
};
