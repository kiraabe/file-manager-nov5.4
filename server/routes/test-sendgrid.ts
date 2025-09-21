import { Request, Response } from "express";
import { 
  testSendGridConfiguration, 
  getSendGridServiceInfo,
  sendPasswordResetOtp 
} from "../services/enhancedPasswordResetService";

/**
 * Test SendGrid configuration endpoint
 */
export const handleTestSendGrid = async (req: Request, res: Response) => {
  try {
    console.log('🧪 Testing SendGrid configuration...');
    
    // Get service info
    const serviceInfo = getSendGridServiceInfo();
    
    if (!serviceInfo.configured) {
      return res.status(400).json({
        error: 'SendGrid not configured',
        serviceInfo,
        message: 'Missing required environment variables'
      });
    }

    // Test the configuration
    const testResult = await testSendGridConfiguration();
    
    res.json({
      success: testResult.success,
      message: testResult.message,
      serviceInfo,
      timestamp: new Date().toISOString()
    });

  } catch (error: any) {
    console.error('❌ SendGrid test error:', error);
    res.status(500).json({
      error: 'SendGrid test failed',
      message: error.message
    });
  }
};

/**
 * Send test password reset email
 */
export const handleTestPasswordResetEmail = async (req: Request, res: Response) => {
  try {
    const { email, name } = req.body;

    if (!email || !name) {
      return res.status(400).json({
        error: 'Email and name are required'
      });
    }

    console.log(`🧪 Sending test password reset email to ${email}...`);

    // Generate test OTP
    const testOtp = Math.floor(100000 + Math.random() * 900000).toString();

    // Send test email
    const emailSent = await sendPasswordResetOtp({
      to: email,
      userName: name,
      otp: testOtp,
      expiresInMinutes: 60
    });

    if (emailSent) {
      res.json({
        success: true,
        message: 'Test password reset email sent successfully',
        testData: {
          email,
          name,
          otp: testOtp, // Only for testing - remove in production
          expiresInMinutes: 60
        },
        timestamp: new Date().toISOString()
      });
    } else {
      res.status(500).json({
        success: false,
        error: 'Failed to send test email',
        message: 'Check SendGrid configuration and logs'
      });
    }

  } catch (error: any) {
    console.error('❌ Test email error:', error);
    res.status(500).json({
      error: 'Test email failed',
      message: error.message
    });
  }
};

export default {
  handleTestSendGrid,
  handleTestPasswordResetEmail
};
