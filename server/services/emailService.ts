import nodemailer from 'nodemailer';

interface PasswordResetEmailOptions {
  to: string;
  userName: string;
  newPassword: string;
  resetBy: string;
  subject?: string;
  customMessage?: string;
}

// Create email transporter (configure based on your email provider)
const createTransporter = () => {
  // Check if SendGrid is configured
  if (process.env.SENDGRID_API_KEY) {
    return nodemailer.createTransporter({
      service: 'SendGrid',
      auth: {
        user: 'apikey',
        pass: process.env.SENDGRID_API_KEY
      }
    });
  }
  
  // Check if SMTP is configured
  if (process.env.SMTP_HOST) {
    return nodemailer.createTransporter({
      host: process.env.SMTP_HOST,
      port: parseInt(process.env.SMTP_PORT || '587'),
      secure: process.env.SMTP_SECURE === 'true',
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS
      }
    });
  }

  // Fallback to console logging for development
  if (process.env.NODE_ENV === 'development') {
    console.warn('⚠️ No email service configured. Using console logging for development.');
    return null;
  }

  throw new Error('No email service configured. Please set up SendGrid or SMTP credentials.');
};

const generatePasswordResetEmailHTML = (options: PasswordResetEmailOptions): string => {
  const { userName, newPassword, resetBy, customMessage } = options;
  
  return `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Password Reset - Addis Ababa City Admin</title>
  <style>
    body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px; }
    .header { background: linear-gradient(135deg, #1e40af, #3b82f6); color: white; padding: 30px 20px; border-radius: 8px 8px 0 0; text-align: center; }
    .content { background: #f8fafc; padding: 30px 20px; border-radius: 0 0 8px 8px; }
    .credentials-box { background: white; border: 2px solid #e5e7eb; border-radius: 8px; padding: 20px; margin: 20px 0; }
    .warning { background: #fef3c7; border: 1px solid #f59e0b; border-radius: 6px; padding: 15px; margin: 20px 0; }
    .security-notice { background: #fee2e2; border: 1px solid #ef4444; border-radius: 6px; padding: 15px; margin: 20px 0; }
    .footer { text-align: center; color: #6b7280; font-size: 12px; margin-top: 30px; }
    .password { font-family: 'Courier New', monospace; font-size: 16px; font-weight: bold; background: #f3f4f6; padding: 10px; border-radius: 4px; word-break: break-all; }
    .btn { display: inline-block; background: #1e40af; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px; margin: 10px 0; }
  </style>
</head>
<body>
  <div class="header">
    <h1>🏛️ Addis Ababa City Admin</h1>
    <p>Landholding Registration and Information Agency</p>
    <h2>Password Reset Notification</h2>
  </div>
  
  <div class="content">
    <p>Dear <strong>${userName}</strong>,</p>
    
    <p>Your password has been reset by system administrator <strong>${resetBy}</strong>.</p>
    
    ${customMessage ? `<div class="warning"><strong>Administrator Message:</strong><br>${customMessage}</div>` : ''}
    
    <div class="credentials-box">
      <h3>🔐 Your New Login Credentials</h3>
      <p><strong>Email:</strong> ${options.to}</p>
      <p><strong>New Password:</strong></p>
      <div class="password">${newPassword}</div>
    </div>
    
    <div class="security-notice">
      <h4>🚨 IMPORTANT SECURITY REQUIREMENTS</h4>
      <ul>
        <li><strong>You MUST change this password immediately after logging in</strong></li>
        <li>This is a temporary password for security purposes</li>
        <li>The system will force you to create a new secure password</li>
        <li>Do not share these credentials with anyone</li>
        <li>Delete this email after logging in successfully</li>
      </ul>
    </div>
    
    <div class="warning">
      <h4>📋 Next Steps</h4>
      <ol>
        <li>Log in to the system using the credentials above</li>
        <li>You will be prompted to change your password immediately</li>
        <li>Choose a strong password that meets security requirements</li>
        <li>Contact IT support if you encounter any issues</li>
      </ol>
    </div>
    
    <p>If you did not request this password reset or have concerns about account security, please contact your system administrator immediately.</p>
    
    <p>Best regards,<br>
    <strong>Addis Ababa City Admin System</strong></p>
  </div>
  
  <div class="footer">
    <p>This is an automated message from Addis Ababa City Admin System</p>
    <p>Landholding Registration and Information Agency</p>
    <p>© ${new Date().getFullYear()} - All rights reserved</p>
    <p><em>Please do not reply to this email</em></p>
  </div>
</body>
</html>`;
};

const generatePasswordResetEmailText = (options: PasswordResetEmailOptions): string => {
  const { userName, newPassword, resetBy, customMessage } = options;
  
  return `
ADDIS ABABA CITY ADMIN - PASSWORD RESET NOTIFICATION
====================================================

Dear ${userName},

Your password has been reset by system administrator ${resetBy}.

${customMessage ? `Administrator Message: ${customMessage}\n` : ''}

YOUR NEW LOGIN CREDENTIALS:
--------------------------
Email: ${options.to}
New Password: ${newPassword}

IMPORTANT SECURITY REQUIREMENTS:
-------------------------------
⚠️  You MUST change this password immediately after logging in
⚠️  This is a temporary password for security purposes
⚠️  The system will force you to create a new secure password
⚠️  Do not share these credentials with anyone
⚠️  Delete this email after logging in successfully

NEXT STEPS:
----------
1. Log in to the system using the credentials above
2. You will be prompted to change your password immediately
3. Choose a strong password that meets security requirements
4. Contact IT support if you encounter any issues

If you did not request this password reset or have concerns about account security, 
please contact your system administrator immediately.

Best regards,
Addis Ababa City Admin System
Landholding Registration and Information Agency

© ${new Date().getFullYear()} - All rights reserved
Please do not reply to this email
`;
};

export const sendPasswordResetEmail = async (options: PasswordResetEmailOptions) => {
  const transporter = createTransporter();
  
  // If no transporter (development mode), simulate email sending
  if (!transporter) {
    console.log('\n📧 EMAIL SIMULATION (Development Mode)');
    console.log('=====================================');
    console.log(`To: ${options.to}`);
    console.log(`Subject: ${options.subject || 'Password Reset - Addis Ababa City Admin'}`);
    console.log('Email prepared successfully (content not logged for security)');
    console.log('=====================================\n');

    return {
      messageId: `dev-simulation-${Date.now()}`,
      response: 'Email simulated successfully (development mode)'
    };
  }

  const mailOptions = {
    from: process.env.EMAIL_FROM || 'noreply@aa.gov.et',
    to: options.to,
    subject: options.subject || 'Password Reset - Addis Ababa City Admin',
    text: generatePasswordResetEmailText(options),
    html: generatePasswordResetEmailHTML(options)
  };

  try {
    const result = await transporter.sendMail(mailOptions);
    console.log(`✅ Password reset email sent to ${options.to}`);
    return result;
  } catch (error) {
    console.error(`❌ Failed to send email to ${options.to}:`, error);
    throw error;
  }
};

// Test email configuration
export const testEmailConfiguration = async () => {
  const transporter = createTransporter();
  
  if (!transporter) {
    return {
      success: false,
      message: 'No email service configured'
    };
  }

  try {
    await transporter.verify();
    return {
      success: true,
      message: 'Email service configured successfully'
    };
  } catch (error) {
    return {
      success: false,
      message: `Email configuration error: ${error.message}`
    };
  }
};

export default {
  sendPasswordResetEmail,
  testEmailConfiguration
};
