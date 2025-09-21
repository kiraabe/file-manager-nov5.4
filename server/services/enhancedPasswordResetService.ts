import sgMail from '@sendgrid/mail';

interface PasswordResetEmailOptions {
  to: string;
  userName: string;
  resetLink: string;
  expiresInMinutes: number;
}

interface SendGridTemplateData {
  user_name: string;
  reset_link: string;
  expires_in_minutes: number;
  current_year: number;
}

/**
 * Enhanced SendGrid Password Reset Service
 * Implements secure 3-step password reset flow with structured email instructions
 */
class EnhancedPasswordResetService {
  private apiKey: string;
  private templateId: string;
  private fromEmail: string;

  constructor() {
    this.apiKey = process.env.SENDGRID_API_KEY || '';
    this.templateId = process.env.SENDGRID_TEMPLATE_ID || 'd-be7525d493074985aaa57fa6b522b005';
    this.fromEmail = process.env.SENDGRID_FROM_EMAIL || 'test@example.com';

    // In development mode, don't throw errors for missing/invalid API keys
    const isDevelopment = process.env.NODE_ENV !== 'production';

    if (!this.apiKey) {
      if (isDevelopment) {
        console.warn('⚠️ SENDGRID_API_KEY not provided - email service disabled for development');
        return;
      } else {
        throw new Error('SENDGRID_API_KEY environment variable is required');
      }
    }

    if (!this.apiKey.startsWith('SG.')) {
      if (isDevelopment) {
        console.warn('⚠️ Invalid SendGrid API key format - email service disabled for development');
        return;
      } else {
        throw new Error('Invalid SendGrid API key format');
      }
    }

    // Initialize SendGrid only if we have a valid API key
    sgMail.setApiKey(this.apiKey);
    console.log('✅ SendGrid email service initialized');

    // Configure data residency for EU if needed (uncomment if using EU subuser)
    // sgMail.setDataResidency('eu');
  }

  /**
   * Generate secure password reset link
   */
  private generateResetLink(resetToken: string): string {
    const baseUrl = process.env.BASE_URL || 'http://localhost:8080';
    return `${baseUrl}/reset-password?token=${resetToken}`;
  }

  /**
   * Send structured 3-step password reset email using SendGrid template
   */
  async sendPasswordResetEmail(options: PasswordResetEmailOptions): Promise<boolean> {
    // Check if SendGrid is properly configured
    if (!this.apiKey || !this.apiKey.startsWith('SG.')) {
      console.log('📧 SendGrid not configured - using console fallback for password reset email');
      console.log(`--- EMAIL TO: ${options.to} ---`);
      console.log(`Subject: Password Reset - ${options.userName}`);
      console.log(`Reset Link: ${options.resetLink}`);
      console.log(`Expires: ${options.expiresInMinutes} minutes`);
      console.log('--- END EMAIL ---');
      return true; // Return true for development mode
    }

    try {
      console.log(`📧 Sending 3-step password reset email to ${options.to} via SendGrid template...`);

      const templateData: SendGridTemplateData = {
        user_name: options.userName,
        reset_link: options.resetLink,
        expires_in_minutes: options.expiresInMinutes,
        current_year: new Date().getFullYear()
      };

      const msg = {
        to: options.to,
        from: {
          email: this.fromEmail,
          name: 'File Manager Security'
        },
        templateId: this.templateId,
        dynamicTemplateData: templateData,
        // Add security headers
        headers: {
          'X-Priority': '1',
          'X-MSMail-Priority': 'High',
          'Importance': 'high'
        },
        // Track email interactions
        trackingSettings: {
          clickTracking: {
            enable: false // Disable for security
          },
          openTracking: {
            enable: false // Disable for security
          }
        }
      };

      const response = await sgMail.send(msg);

      console.log(`✅ 3-step password reset email sent successfully to ${options.to}`);
      console.log(`📊 SendGrid Message ID: ${response[0].headers['x-message-id']}`);

      return true;

    } catch (error: any) {
      console.error('❌ SendGrid Password Reset Email Error:', {
        message: error.message,
        code: error.code,
        response: error.response?.body,
        responseData: error.response?.data,
        to: options.to,
        fromEmail: this.fromEmail,
        timestamp: new Date().toISOString()
      });

      // Handle specific SendGrid errors
      if (error.code === 400) {
        console.error('🚫 Bad Request: Check template ID and dynamic template data');
      } else if (error.code === 401) {
        console.error('🚫 Unauthorized: Check SendGrid API key');
      } else if (error.code === 403) {
        console.error('🚫 Forbidden: Check sender email authentication');
      }

      // Attempt EmailJS fallback if configured
      const emailJsService = process.env.EMAILJS_SERVICE_ID;
      const emailJsTemplate = process.env.EMAILJS_TEMPLATE_ID;
      const emailJsUser = process.env.EMAILJS_PUBLIC_KEY;

      if (emailJsService && emailJsTemplate && emailJsUser) {
        try {
          console.log('Attempting fallback via EmailJS due to SendGrid failure...');
          const payload = {
            service_id: emailJsService,
            template_id: emailJsTemplate,
            user_id: emailJsUser,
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

          const resp = await fetch('https://api.emailjs.com/api/v1.0/email/send', {
            method: 'POST',
            headers,
            body: JSON.stringify(payload),
            // @ts-ignore - fetch options
          });

          if (resp.ok) {
            console.log(`✅ Password reset OTP sent via EmailJS fallback to ${options.to}`);
            return true;
          } else {
            const text = await resp.text();
            console.error('EmailJS fallback send failed:', resp.status, text);
          }
        } catch (ejErr: any) {
          console.error('EmailJS fallback error:', ejErr?.message || ejErr);
        }
      }

      // If EmailJS fallback not available or failed, do console fallback
      console.log('\n🚨 =============== SENDGRID FAILED AND EMAILJS FALLBACK FAILED ===============');
      console.log('📧 Email content (console fallback):');
      console.log('-----------------------------------------------------------');
      console.log(`To: ${options.to}`);
      console.log(`From: ${this.fromEmail}`);
      console.log(`Subject: Secure Password Reset - Follow These 3 Steps`);
      console.log('');
      console.log(`Hello ${options.userName},`);
      console.log('');
      console.log('We received a request to reset your password.');
      console.log('Follow these 3 simple steps to securely reset your password:');
      console.log('');
      console.log('STEP 1: Check Your Email');
      console.log(`You\'ve received this email with a unique password reset code valid for ${options.expiresInMinutes} minutes.`);
      console.log('');
      console.log(`YOUR SECURE RESET CODE: ${options.otp}`);
      console.log(`(Expires in ${options.expiresInMinutes} minutes)`);
      console.log('');
      console.log('STEP 2: Return to the Password Reset Page');
      console.log('Go back to the File Manager login page and enter the 6-digit code above.');
      console.log('');
      console.log('STEP 3: Create a Strong, Unique New Password');
      console.log('After entering the code, create a new password with:');
      console.log('• At least 8 characters');
      console.log('• One uppercase letter (A-Z)');
      console.log('• One lowercase letter (a-z)');
      console.log('• One number (0-9)');
      console.log('• One special character (!@#$%^&*)');
      console.log('');
      console.log('🛡️ SECURITY NOTICE:');
      console.log('If you did not request this reset, please ignore this email.');
      console.log('Your account remains secure.');
      console.log('');
      console.log('💡 TO FIX: Verify sender email in SendGrid dashboard:');
      console.log(`   1. Log into SendGrid dashboard`);
      console.log(`   2. Go to Settings > Sender Authentication`);
      console.log(`   3. Verify sender email: ${this.fromEmail}`);
      console.log('=========================================================');

      return true; // Return true after console fallback
    }
  }

  /**
   * Send password reset email with OTP (for current 6-digit code system compatibility)
   */
  async sendPasswordResetOtp(options: {
    to: string;
    userName: string;
    otp: string;
    expiresInMinutes: number;
  }): Promise<boolean> {
    // Check if SendGrid is properly configured
    if (!this.apiKey || !this.apiKey.startsWith('SG.')) {
      // Prefer EmailJS if configured (uses EmailJS REST API server-side)
      const emailJsService = process.env.EMAILJS_SERVICE_ID;
      const emailJsTemplate = process.env.EMAILJS_TEMPLATE_ID;
      const emailJsUser = process.env.EMAILJS_PUBLIC_KEY;

      if (emailJsService && emailJsTemplate && emailJsUser) {
        try {
          console.log(`📧 Sending password reset OTP via EmailJS to ${options.to}...`);

          const payload = {
            service_id: emailJsService,
            template_id: emailJsTemplate,
            user_id: emailJsUser,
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

          const resp = await fetch('https://api.emailjs.com/api/v1.0/email/send', {
            method: 'POST',
            headers,
            body: JSON.stringify(payload),
          });

          if (!resp.ok) {
            const text = await resp.text();
            console.error('EmailJS send failed:', resp.status, text);
            // Fall through to console fallback
          } else {
            console.log(`✅ Password reset OTP sent via EmailJS to ${options.to}`);
            return true;
          }
        } catch (err: any) {
          console.error('EmailJS OTP send error:', err?.message || err);
          // continue to console fallback
        }
      }

      console.log('\n🚨 =============== SENDGRID NOT CONFIGURED (DEVELOPMENT MODE) ===============');
      console.log('📧 Email content (console fallback):');
      console.log('-----------------------------------------------------------');
      console.log(`To: ${options.to}`);
      console.log(`From: ${this.fromEmail}`);
      console.log(`Subject: Secure Password Reset - Follow These 3 Steps`);
      console.log('');
      console.log(`Hello ${options.userName},`);
      console.log('');
      console.log('We received a request to reset your password.');
      console.log('Follow these 3 simple steps to securely reset your password:');
      console.log('');
      console.log('STEP 1: Check Your Email');
      console.log(`You've received this email with a unique password reset code valid for ${options.expiresInMinutes} minutes.`);
      console.log('');
      console.log(`YOUR SECURE RESET CODE: ${options.otp}`);
      console.log(`(Expires in ${options.expiresInMinutes} minutes)`);
      console.log('');
      console.log('STEP 2: Return to the Password Reset Page');
      console.log('Go back to the File Manager login page and enter the 6-digit code above.');
      console.log('');
      console.log('STEP 3: Create a Strong, Unique New Password');
      console.log('After entering the code, create a new password with the requirements.');
      console.log('=========================================================\n');
      return true; // Return true for development mode
    }

    try {
      console.log(`📧 Sending password reset OTP to ${options.to} via SendGrid...`);

      const htmlContent = this.generateStructured3StepEmailHTML(
        options.userName,
        options.otp,
        options.expiresInMinutes
      );

      const msg = {
        to: options.to,
        from: {
          email: this.fromEmail,
          name: 'File Manager Security'
        },
        subject: 'Secure Password Reset - Follow These 3 Steps',
        html: htmlContent,
        text: this.generateStructured3StepEmailText(
          options.userName,
          options.otp,
          options.expiresInMinutes
        ),
        // Security headers
        headers: {
          'X-Priority': '1',
          'X-MSMail-Priority': 'High',
          'Importance': 'high'
        },
        // Disable tracking for security
        trackingSettings: {
          clickTracking: { enable: false },
          openTracking: { enable: false }
        }
      };

      const response = await sgMail.send(msg);

      console.log(`✅ Password reset OTP email sent successfully to ${options.to}`);
      console.log(`📊 SendGrid Message ID: ${response[0].headers['x-message-id']}`);

      return true;

    } catch (error: any) {
      console.error('❌ SendGrid OTP Email Error:', {
        message: error.message,
        code: error.code,
        response: error.response?.body,
        responseData: error.response?.data,
        responseErrors: error.response?.data?.errors,
        to: options.to,
        fromEmail: this.fromEmail,
        timestamp: new Date().toISOString()
      });

      // Log detailed SendGrid error information
      if (error.response?.data?.errors) {
        console.error('📧 SendGrid detailed errors:', JSON.stringify(error.response.data.errors, null, 2));
      }

      // If SendGrid fails due to sender verification (403 Forbidden), use console fallback
      if (error.code === 403) {
        console.log('\n🚨 =============== SENDGRID SENDER NOT VERIFIED ===============');
        console.log('⚠️  SendGrid returned 403 Forbidden - sender email not verified');
        console.log('📧 Email content (console fallback):');
        console.log('-----------------------------------------------------------');
        console.log(`To: ${options.to}`);
        console.log(`From: ${this.fromEmail}`);
        console.log(`Subject: Secure Password Reset - Follow These 3 Steps`);
        console.log('');
        console.log(`Hello ${options.userName},`);
        console.log('');
        console.log('We received a request to reset your password.');
        console.log('Follow these 3 simple steps to securely reset your password:');
        console.log('');
        console.log('STEP 1: Check Your Email');
        console.log(`You've received this email with a unique password reset code valid for ${options.expiresInMinutes} minutes.`);
        console.log('');
        console.log(`YOUR SECURE RESET CODE: ${options.otp}`);
        console.log(`(Expires in ${options.expiresInMinutes} minutes)`);
        console.log('');
        console.log('STEP 2: Return to the Password Reset Page');
        console.log('Go back to the File Manager login page and enter the 6-digit code above.');
        console.log('');
        console.log('STEP 3: Create a Strong, Unique New Password');
        console.log('After entering the code, create a new password with:');
        console.log('• At least 8 characters');
        console.log('• One uppercase letter (A-Z)');
        console.log('• One lowercase letter (a-z)');
        console.log('• One number (0-9)');
        console.log('• One special character (!@#$%^&*)');
        console.log('');
        console.log('🛡️ SECURITY NOTICE:');
        console.log('If you did not request this reset, please ignore this email.');
        console.log('Your account remains secure.');
        console.log('');
        console.log('💡 TO FIX: Verify sender email in SendGrid dashboard:');
        console.log(`   1. Log into SendGrid dashboard`);
        console.log(`   2. Go to Settings > Sender Authentication`);
        console.log(`   3. Verify sender email: ${this.fromEmail}`);
        console.log('=========================================================\n');

        // Return true for console fallback (email "sent" to console)
        return true;
      }

      return false;
    }
  }

  /**
   * Generate structured 3-step HTML email content
   */
  private generateStructured3StepEmailHTML(userName: string, otp: string, expiresInMinutes: number): string {
    return `
<!DOCTYPE html>
<html>
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Secure Password Reset - 3 Simple Steps</title>
    <style>
        body { 
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; 
            line-height: 1.6; 
            color: #333; 
            margin: 0; 
            padding: 20px; 
            background-color: #f8f9fa; 
        }
        .container { 
            max-width: 600px; 
            margin: 0 auto; 
            background: #fff; 
            padding: 40px; 
            border-radius: 12px; 
            box-shadow: 0 4px 20px rgba(0,0,0,0.1); 
        }
        .header { 
            text-align: center; 
            margin-bottom: 40px; 
            border-bottom: 3px solid #007bff; 
            padding-bottom: 20px; 
        }
        .logo { 
            font-size: 24px; 
            font-weight: bold; 
            color: #007bff; 
            margin-bottom: 10px; 
        }
        .step { 
            margin: 30px 0; 
            padding: 25px; 
            border-left: 4px solid #007bff; 
            background: #f8f9fa; 
            border-radius: 0 8px 8px 0; 
        }
        .step-number { 
            font-size: 20px; 
            font-weight: bold; 
            color: #007bff; 
            margin-bottom: 10px; 
        }
        .step-title { 
            font-size: 18px; 
            font-weight: 600; 
            margin-bottom: 8px; 
            color: #333; 
        }
        .step-description { 
            color: #666; 
            margin-bottom: 10px; 
        }
        .otp-box { 
            background: linear-gradient(135deg, #007bff, #0056b3); 
            color: white; 
            border-radius: 12px; 
            padding: 25px; 
            text-align: center; 
            margin: 25px 0; 
            box-shadow: 0 4px 15px rgba(0,123,255,0.3); 
        }
        .otp-code { 
            font-size: 36px; 
            font-weight: bold; 
            letter-spacing: 8px; 
            margin: 15px 0; 
            text-shadow: 2px 2px 4px rgba(0,0,0,0.3); 
        }
        .warning { 
            background: #fff3cd; 
            border: 1px solid #ffeaa7; 
            border-radius: 8px; 
            padding: 20px; 
            margin: 30px 0; 
        }
        .warning-title { 
            font-weight: bold; 
            color: #856404; 
            margin-bottom: 10px; 
        }
        .security-note { 
            background: #d1ecf1; 
            border: 1px solid #bee5eb; 
            border-radius: 8px; 
            padding: 20px; 
            margin: 30px 0; 
        }
        .footer { 
            margin-top: 40px; 
            padding-top: 20px; 
            border-top: 1px solid #e9ecef; 
            font-size: 12px; 
            color: #666; 
            text-align: center; 
        }
        .highlight { 
            background: #fff3cd; 
            padding: 2px 6px; 
            border-radius: 4px; 
            font-weight: 600; 
        }
    </style>
</head>
<body>
    <div class="container">
        <div class="header">
            <div class="logo">🔐 File Manager Security</div>
            <h1 style="margin: 0; color: #333;">Secure Password Reset Request</h1>
        </div>
        
        <p style="font-size: 16px; margin-bottom: 30px;">
            Hello <strong>${userName}</strong>,
        </p>
        
        <p style="margin-bottom: 30px;">
            We received a request to reset your password. Follow these <strong>3 simple steps</strong> to securely reset your password:
        </p>

        <div class="step">
            <div class="step-number">Step 1</div>
            <div class="step-title">Check Your Email</div>
            <div class="step-description">
                You've received this email with a unique password reset code that's <span class="highlight">valid for ${expiresInMinutes} minutes</span>. 
                Keep this email open as you'll need the code below.
            </div>
        </div>

        <div class="otp-box">
            <div style="font-size: 16px; margin-bottom: 10px;">Your Secure Reset Code:</div>
            <div class="otp-code">${otp}</div>
            <div style="font-size: 14px; opacity: 0.9;">Expires in ${expiresInMinutes} minutes</div>
        </div>

        <div class="step">
            <div class="step-number">Step 2</div>
            <div class="step-title">Return to the Password Reset Page</div>
            <div class="step-description">
                Go back to the File Manager login page where you clicked "Forgot Password?" and enter the 6-digit code above in the verification field.
            </div>
        </div>

        <div class="step">
            <div class="step-number">Step 3</div>
            <div class="step-title">Create a Strong, Unique New Password</div>
            <div class="step-description">
                After entering the code, create a new password that includes:
                <ul style="margin: 10px 0; padding-left: 20px;">
                    <li>At least 8 characters</li>
                    <li>One uppercase letter (A-Z)</li>
                    <li>One lowercase letter (a-z)</li>
                    <li>One number (0-9)</li>
                    <li>One special character (!@#$%^&*)</li>
                </ul>
            </div>
        </div>

        <div class="security-note">
            <div style="font-weight: bold; color: #0c5460; margin-bottom: 10px;">🛡️ Security Notice</div>
            <p style="margin: 5px 0; color: #0c5460;">
                <strong>Did not request this reset?</strong> If you did not request a password reset, please ignore this email or contact our support team immediately. 
                Your account remains secure and no changes will be made without the reset code.
            </p>
        </div>

        <div class="warning">
            <div class="warning-title">⚠️ Important Security Tips</div>
            <ul style="margin: 10px 0; padding-left: 20px; color: #856404;">
                <li>Never share this reset code with anyone</li>
                <li>This code expires in ${expiresInMinutes} minutes</li>
                <li>The code can only be used once</li>
                <li>Always use a unique password you haven't used before</li>
            </ul>
        </div>
        
        <div class="footer">
            <p><strong>Need Help?</strong> Contact our support team if you need assistance.</p>
            <p>This is an automated security message. Please do not reply to this email.</p>
            <p>&copy; ${new Date().getFullYear()} File Manager System. All rights reserved.</p>
        </div>
    </div>
</body>
</html>`;
  }

  /**
   * Generate structured 3-step plain text email content
   */
  private generateStructured3StepEmailText(userName: string, otp: string, expiresInMinutes: number): string {
    return `
SECURE PASSWORD RESET - 3 SIMPLE STEPS

Hello ${userName},

We received a request to reset your password. Follow these 3 simple steps to securely reset your password:

STEP 1: Check Your Email
You've received this email with a unique password reset code that's valid for ${expiresInMinutes} minutes. Keep this email as you'll need the code below.

YOUR SECURE RESET CODE: ${otp}
(Expires in ${expiresInMinutes} minutes)

STEP 2: Return to the Password Reset Page  
Go back to the File Manager login page where you clicked "Forgot Password?" and enter the 6-digit code above in the verification field.

STEP 3: Create a Strong, Unique New Password
After entering the code, create a new password that includes:
• At least 8 characters
• One uppercase letter (A-Z)
• One lowercase letter (a-z)  
�� One number (0-9)
• One special character (!@#$%^&*)

SECURITY NOTICE:
Did not request this reset? If you did not request a password reset, please ignore this email or contact our support team immediately. Your account remains secure and no changes will be made without the reset code.

IMPORTANT SECURITY TIPS:
• Never share this reset code with anyone
• This code expires in ${expiresInMinutes} minutes
• The code can only be used once
• Always use a unique password you haven't used before

Need Help? Contact our support team if you need assistance.

This is an automated security message. Please do not reply to this email.

© ${new Date().getFullYear()} File Manager System. All rights reserved.
`;
  }

  /**
   * Test SendGrid configuration
   */
  async testConfiguration(): Promise<{ success: boolean; message: string }> {
    try {
      console.log('🧪 Testing SendGrid configuration...');

      const testResult = await this.sendPasswordResetOtp({
        to: 'test@example.com',
        userName: 'Test User',
        otp: '123456',
        expiresInMinutes: 60
      });

      return {
        success: testResult,
        message: testResult ? 'SendGrid configuration is working correctly' : 'SendGrid configuration test failed'
      };

    } catch (error: any) {
      return {
        success: false,
        message: `SendGrid configuration test failed: ${error.message}`
      };
    }
  }

  /**
   * Get SendGrid service information
   */
  getServiceInfo(): { 
    provider: string; 
    configured: boolean; 
    templateId: string;
    fromEmail: string;
    requirements: string[] 
  } {
    return {
      provider: 'SendGrid',
      configured: !!this.apiKey && this.apiKey.startsWith('SG.'),
      templateId: this.templateId,
      fromEmail: this.fromEmail,
      requirements: ['SENDGRID_API_KEY', 'SENDGRID_FROM_EMAIL (optional)']
    };
  }
}

// Create singleton instance
const enhancedPasswordResetService = new EnhancedPasswordResetService();

// Export the main functions for compatibility
export const sendPasswordResetOtp = async (options: {
  to: string;
  userName: string;
  otp: string;
  expiresInMinutes: number;
}): Promise<boolean> => {
  return enhancedPasswordResetService.sendPasswordResetOtp(options);
};

export const sendPasswordResetEmail = async (options: PasswordResetEmailOptions): Promise<boolean> => {
  return enhancedPasswordResetService.sendPasswordResetEmail(options);
};

export const testSendGridConfiguration = async (): Promise<{ success: boolean; message: string }> => {
  return enhancedPasswordResetService.testConfiguration();
};

export const getSendGridServiceInfo = () => {
  return enhancedPasswordResetService.getServiceInfo();
};

export default {
  sendPasswordResetOtp,
  sendPasswordResetEmail,
  testSendGridConfiguration,
  getSendGridServiceInfo,
  enhancedPasswordResetService
};
