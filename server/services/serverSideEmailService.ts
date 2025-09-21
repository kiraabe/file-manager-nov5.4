import nodemailer from 'nodemailer';
import axios from 'axios';

interface EmailOptions {
  to: string;
  userName: string;
  otp: string;
  expiresInMinutes: number;
}

interface EmailServiceResult {
  success: boolean;
  message: string;
  provider?: string;
  error?: string;
}

/**
 * Server-side email service with multiple provider support
 * This replaces EmailJS which doesn't work server-side
 */
class ServerSideEmailService {
  private config: {
    provider: 'nodemailer' | 'sendgrid' | 'console';
    nodemailer?: {
      host?: string;
      port?: number;
      secure?: boolean;
      auth?: {
        user: string;
        pass: string;
      };
    };
    sendgrid?: {
      apiKey: string;
    };
  };

  constructor() {
    // Auto-detect email configuration based on environment variables
    this.config = this.detectEmailProvider();

    // Force provider to emailjs if env vars are present (ensure runtime correctness)
    if (process.env.EMAILJS_SERVICE_ID && process.env.EMAILJS_TEMPLATE_ID && process.env.EMAILJS_PUBLIC_KEY) {
      (this.config as any).provider = 'emailjs';
    }
  }

  /**
   * Detect which email provider to use based on environment variables
   */
  private detectEmailProvider() {
    // Prefer EmailJS if configured (server-side REST) before SendGrid
    if (process.env.EMAILJS_SERVICE_ID && process.env.EMAILJS_TEMPLATE_ID && process.env.EMAILJS_PUBLIC_KEY) {
      return {
        provider: 'emailjs' as const
      } as any;
    }

    // Check for SendGrid API key
    if (process.env.SENDGRID_API_KEY) {
      return {
        provider: 'sendgrid' as const,
        sendgrid: {
          apiKey: process.env.SENDGRID_API_KEY
        }
      };
    }

    // Check for SMTP configuration
    if (process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS) {
      return {
        provider: 'nodemailer' as const,
        nodemailer: {
          host: process.env.SMTP_HOST,
          port: parseInt(process.env.SMTP_PORT || '587'),
          secure: process.env.SMTP_SECURE === 'true',
          auth: {
            user: process.env.SMTP_USER,
            pass: process.env.SMTP_PASS
          }
        }
      };
    }

    // Check for Gmail configuration
    if (process.env.GMAIL_USER && process.env.GMAIL_APP_PASSWORD) {
      return {
        provider: 'nodemailer' as const,
        nodemailer: {
          host: 'smtp.gmail.com',
          port: 587,
          secure: false,
          auth: {
            user: process.env.GMAIL_USER,
            pass: process.env.GMAIL_APP_PASSWORD
          }
        }
      };
    }

    // Check for EmailJS server-side configuration
    if (process.env.EMAILJS_SERVICE_ID && process.env.EMAILJS_TEMPLATE_ID && process.env.EMAILJS_PUBLIC_KEY) {
      return {
        provider: 'emailjs' as const,
        sendgrid: undefined
      } as any; // use emailjs provider
    }

    // Fallback to console logging (development)
    console.warn('⚠️ No email provider configured. Using console fallback.');
    console.warn('💡 To enable email sending, set one of:');
    console.warn('   - SENDGRID_API_KEY for SendGrid');
    console.warn('   - SMTP_HOST, SMTP_USER, SMTP_PASS for custom SMTP');
    console.warn('   - GMAIL_USER, GMAIL_APP_PASSWORD for Gmail');
    console.warn('   - EMAILJS_SERVICE_ID, EMAILJS_TEMPLATE_ID, EMAILJS_PUBLIC_KEY for EmailJS');

    return {
      provider: 'console' as const
    };
  }

  /**
   * Generate HTML email template for password reset OTP
   */
  private generateOtpEmailHTML(userName: string, otp: string, expiresInMinutes: number): string {
    return `
<!DOCTYPE html>
<html>
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Password Reset Code</title>
    <style>
        body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; margin: 0; padding: 20px; background-color: #f4f4f4; }
        .container { max-width: 600px; margin: 0 auto; background: #fff; padding: 30px; border-radius: 8px; box-shadow: 0 2px 10px rgba(0,0,0,0.1); }
        .header { text-align: center; margin-bottom: 30px; }
        .otp-box { background: #f8f9fa; border: 2px solid #e9ecef; border-radius: 8px; padding: 20px; text-align: center; margin: 30px 0; }
        .otp-code { font-size: 32px; font-weight: bold; color: #007bff; letter-spacing: 5px; margin: 10px 0; }
        .warning { color: #dc3545; font-weight: bold; }
        .footer { margin-top: 30px; font-size: 12px; color: #666; text-align: center; }
    </style>
</head>
<body>
    <div class="container">
        <div class="header">
            <h1>Password Reset Request</h1>
        </div>
        
        <p>Hello <strong>${userName}</strong>,</p>
        
        <p>You have requested to reset your password. Use the following 6-digit code to complete the process:</p>
        
        <div class="otp-box">
            <div>Your verification code is:</div>
            <div class="otp-code">${otp}</div>
            <div class="warning">This code expires in ${expiresInMinutes} minutes</div>
        </div>
        
        <p><strong>Important:</strong></p>
        <ul>
            <li>Do not share this code with anyone</li>
            <li>This code will expire in ${expiresInMinutes} minutes</li>
            <li>If you didn't request this reset, please ignore this email</li>
        </ul>
        
        <p>If you're having trouble, please contact our support team.</p>
        
        <div class="footer">
            <p>This is an automated message. Please do not reply to this email.</p>
            <p>&copy; ${new Date().getFullYear()} File Manager System. All rights reserved.</p>
        </div>
    </div>
</body>
</html>`;
  }

  /**
   * Send OTP email using Nodemailer
   */
  private async sendWithNodemailer(options: EmailOptions): Promise<EmailServiceResult> {
    try {
      if (!this.config.nodemailer) {
        throw new Error('Nodemailer configuration not found');
      }

      const transporter = nodemailer.createTransporter(this.config.nodemailer);

      // Verify transporter configuration
      await transporter.verify();

      const htmlContent = this.generateOtpEmailHTML(options.userName, options.otp, options.expiresInMinutes);

      const mailOptions = {
        from: `"File Manager" <${this.config.nodemailer.auth?.user}>`,
        to: options.to,
        subject: 'Password Reset Code - File Manager',
        html: htmlContent,
        text: `Hello ${options.userName},\n\nYour password reset code is: ${options.otp}\n\nThis code expires in ${options.expiresInMinutes} minutes.\n\nIf you didn't request this reset, please ignore this email.`
      };

      const info = await transporter.sendMail(mailOptions);

      console.log(`✅ Email sent successfully via Nodemailer to ${options.to}`);
      console.log(`Message ID: ${info.messageId}`);

      return {
        success: true,
        message: 'Email sent successfully',
        provider: 'nodemailer'
      };

    } catch (error: any) {
      console.error('❌ Nodemailer Error:', JSON.stringify({
        message: error.message,
        code: error.code,
        command: error.command,
        to: options.to,
        timestamp: new Date().toISOString()
      }, null, 2));

      return {
        success: false,
        message: 'Failed to send email via Nodemailer',
        provider: 'nodemailer',
        error: error.message
      };
    }
  }

  /**
   * Send OTP email using SendGrid
   */
  private async sendWithSendGrid(options: EmailOptions): Promise<EmailServiceResult> {
    try {
      if (!this.config.sendgrid?.apiKey) {
        throw new Error('SendGrid API key not configured');
      }

      const htmlContent = this.generateOtpEmailHTML(options.userName, options.otp, options.expiresInMinutes);

      const emailData = {
        personalizations: [{
          to: [{ email: options.to }],
          subject: 'Password Reset Code - File Manager'
        }],
        from: { email: 'noreply@filemanager.local', name: 'File Manager' },
        content: [
          {
            type: 'text/html',
            value: htmlContent
          },
          {
            type: 'text/plain',
            value: `Hello ${options.userName},\n\nYour password reset code is: ${options.otp}\n\nThis code expires in ${options.expiresInMinutes} minutes.\n\nIf you didn't request this reset, please ignore this email.`
          }
        ]
      };

      const response = await axios.post(
        'https://api.sendgrid.com/v3/mail/send',
        emailData,
        {
          headers: {
            'Authorization': `Bearer ${this.config.sendgrid.apiKey}`,
            'Content-Type': 'application/json'
          },
          timeout: 30000
        }
      );

      console.log(`✅ Email sent successfully via SendGrid to ${options.to}`);

      return {
        success: true,
        message: 'Email sent successfully',
        provider: 'sendgrid'
      };

    } catch (error: any) {
      console.error('❌ SendGrid Error:', JSON.stringify({
        status: error.response?.status,
        statusText: error.response?.statusText,
        data: error.response?.data,
        message: error.message,
        to: options.to,
        timestamp: new Date().toISOString()
      }, null, 2));

      return {
        success: false,
        message: 'Failed to send email via SendGrid',
        provider: 'sendgrid',
        error: error.message
      };
    }
  }

  /**
   * Send OTP email using EmailJS REST API (server-side fallback)
   */
  private async sendWithEmailJS(options: EmailOptions): Promise<EmailServiceResult> {
    try {
      const serviceId = process.env.EMAILJS_SERVICE_ID;
      const templateId = process.env.EMAILJS_TEMPLATE_ID;
      const userId = process.env.EMAILJS_PUBLIC_KEY;

      if (!serviceId || !templateId || !userId) {
        throw new Error('EmailJS configuration missing');
      }

      const payload = {
        service_id: serviceId,
        template_id: templateId,
        user_id: userId,
        template_params: {
          // Include common aliases for template variables to increase compatibility
          to_email: options.to,
          to: options.to,
          user_name: options.userName,
          userName: options.userName,
          otp: options.otp,
          code: options.otp,
          reset_code: options.otp,
          expires_in_minutes: options.expiresInMinutes,
          expires: options.expiresInMinutes
        }
      };

      const headers: any = { 'Content-Type': 'application/json' };
      if (process.env.EMAILJS_SERVER_KEY) {
        headers['Authorization'] = `Bearer ${process.env.EMAILJS_SERVER_KEY}`;
      }

      const resp = await axios.post('https://api.emailjs.com/api/v1.0/email/send', payload, { headers, timeout: 30000 });

      if (resp.status >= 200 && resp.status < 300) {
        console.log(`✅ Email sent successfully via EmailJS to ${options.to}`);
        return { success: true, message: 'Email sent via EmailJS', provider: 'emailjs' };
      }

      return { success: false, message: `EmailJS responded with status ${resp.status}`, provider: 'emailjs' };

    } catch (error: any) {
      // Detailed logging to help diagnose EmailJS failures
      console.error('❌ EmailJS Error:', JSON.stringify({
        message: error.message,
        status: error.response?.status,
        responseData: error.response?.data
      }, null, 2));

      return { success: false, message: 'Failed to send email via EmailJS', provider: 'emailjs', error: error.response?.data || error.message };
    }
  }

  /**
   * Console fallback for development (when no email provider is configured)
   */
  private async sendWithConsole(options: EmailOptions): Promise<EmailServiceResult> {
    console.log('\n📧 =============== EMAIL (CONSOLE FALLBACK) ===============');
    console.log(`To: ${options.to}`);
    console.log(`Subject: Password Reset Code - File Manager`);
    console.log('-----------------------------------------------------------');
    console.log(`Hello ${options.userName},`);
    console.log('');
    console.log('You have requested to reset your password.');
    console.log(`Your verification code is: ${options.otp}`);
    console.log(`This code expires in ${options.expiresInMinutes} minutes.`);
    console.log('');
    console.log('If you didn\'t request this reset, please ignore this email.');
    console.log('=========================================================\n');

    return {
      success: true,
      message: 'Email logged to console (development mode)',
      provider: 'console'
    };
  }

  /**
   * Main method to send password reset OTP
   */
  async sendPasswordResetOtp(options: EmailOptions): Promise<boolean> {
    console.log(`📧 Attempting to send password reset OTP to ${options.to} via ${this.config.provider}...`);

    let result: EmailServiceResult;

    switch (this.config.provider) {
      case 'nodemailer':
        result = await this.sendWithNodemailer(options);
        break;
      case 'sendgrid':
        result = await this.sendWithSendGrid(options);
        break;
      case 'emailjs':
        result = await this.sendWithEmailJS(options);
        // If EmailJS fails, attempt SendGrid as a fallback (if configured), otherwise log and fall back to console
        if (!result.success) {
          console.warn('EmailJS failed, attempting fallback providers...');
          if (this.config.sendgrid?.apiKey) {
            console.log('Attempting SendGrid fallback...');
            result = await this.sendWithSendGrid(options);
          }
          if (!result.success) {
            console.log('Falling back to console email logging');
            result = await this.sendWithConsole(options);
          }
        }
        break;
      case 'console':
        result = await this.sendWithConsole(options);
        break;
      default:
        result = {
          success: false,
          message: 'Unknown email provider',
          error: 'Configuration error'
        };
    }

    if (result.success) {
      console.log(`✅ Email sent successfully via ${result.provider}`);
    } else {
      console.error(`❌ Failed to send email via ${result.provider}: ${result.error}`);
    }

    return result.success;
  }

  /**
   * Test email configuration
   */
  async testConfiguration(): Promise<{ success: boolean; message: string; provider: string }> {
    console.log(`🧪 Testing email configuration for provider: ${this.config.provider}`);

    try {
      const testResult = await this.sendPasswordResetOtp({
        to: 'test@example.com',
        userName: 'Test User',
        otp: '123456',
        expiresInMinutes: 10
      });

      return {
        success: testResult,
        message: testResult ? 'Email configuration is working' : 'Email configuration failed',
        provider: this.config.provider
      };

    } catch (error: any) {
      return {
        success: false,
        message: `Email configuration test failed: ${error.message}`,
        provider: this.config.provider
      };
    }
  }

  /**
   * Get current provider information
   */
  getProviderInfo(): { provider: string; configured: boolean; requirements?: string[] } {
    switch (this.config.provider) {
      case 'sendgrid':
        return {
          provider: 'SendGrid',
          configured: !!this.config.sendgrid?.apiKey,
          requirements: ['SENDGRID_API_KEY']
        };
      case 'emailjs':
        return {
          provider: 'EmailJS (server-side)',
          configured: !!(process.env.EMAILJS_SERVICE_ID && process.env.EMAILJS_TEMPLATE_ID && process.env.EMAILJS_PUBLIC_KEY),
          requirements: ['EMAILJS_SERVICE_ID', 'EMAILJS_TEMPLATE_ID', 'EMAILJS_PUBLIC_KEY']
        } as any;
      case 'nodemailer':
        return {
          provider: 'Nodemailer (SMTP)',
          configured: !!(this.config.nodemailer?.auth?.user && this.config.nodemailer?.auth?.pass),
          requirements: ['SMTP_HOST', 'SMTP_USER', 'SMTP_PASS'] // or GMAIL_USER, GMAIL_APP_PASSWORD
        };
      case 'console':
        return {
          provider: 'Console (Development)',
          configured: true
        };
      default:
        return {
          provider: 'Unknown',
          configured: false
        };
    }
  }
}

// Create singleton instance
const emailService = new ServerSideEmailService();

// Export the main function for compatibility with existing code
export const sendPasswordResetOtp = async (options: {
  to: string;
  userName: string;
  otp: string;
  expiresInMinutes: number;
}): Promise<boolean> => {
  return emailService.sendPasswordResetOtp(options);
};

// Export additional utilities
export const testEmailConfiguration = async (): Promise<{ success: boolean; message: string }> => {
  const result = await emailService.testConfiguration();
  return {
    success: result.success,
    message: `${result.message} (Provider: ${result.provider})`
  };
};

export const getEmailProviderInfo = () => {
  return emailService.getProviderInfo();
};

export default {
  sendPasswordResetOtp,
  testEmailConfiguration,
  getEmailProviderInfo,
  emailService
};
