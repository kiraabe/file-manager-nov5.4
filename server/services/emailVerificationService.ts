import sgMail from '@sendgrid/mail';
import crypto from 'crypto';
import { models, sequelize } from '../db/connection';
import { QueryTypes } from 'sequelize';

// Initialize SendGrid
sgMail.setApiKey(process.env.SENDGRID_API_KEY || '');

// Set data residency for EU if needed
// sgMail.setDataResidency('eu');

interface VerificationCode {
  id: string;
  email: string;
  code: string;
  expires_at: Date;
  verified: boolean;
  created_at: Date;
}

export class EmailVerificationService {
  private static readonly CODE_LENGTH = 6;
  private static readonly CODE_EXPIRY_MINUTES = 15;
  private static readonly FROM_EMAIL = process.env.SENDGRID_FROM_EMAIL || 'verify@aacalria.com';

  /**
   * Generate a random 6-digit verification code
   */
  private static generateVerificationCode(): string {
    return crypto.randomInt(100000, 999999).toString();
  }

  /**
   * Create verification code entry in database
   */
  private static async storeVerificationCode(email: string, code: string): Promise<string> {
    const id = crypto.randomUUID();
    const expiresAt = new Date();
    expiresAt.setMinutes(expiresAt.getMinutes() + this.CODE_EXPIRY_MINUTES);

    // Create verification_codes table if it doesn't exist
    await sequelize.query(`
      CREATE TABLE IF NOT EXISTS verification_codes (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        email VARCHAR(255) NOT NULL,
        code VARCHAR(10) NOT NULL,
        expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
        verified BOOLEAN DEFAULT FALSE,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
      );
    `);

    // Clean up expired codes for this email
    await sequelize.query(`
      DELETE FROM verification_codes 
      WHERE email = :email AND (expires_at < NOW() OR verified = true)
    `, {
      replacements: { email },
      type: QueryTypes.DELETE
    });

    // Insert new verification code
    await sequelize.query(`
      INSERT INTO verification_codes (id, email, code, expires_at, verified, created_at)
      VALUES (:id, :email, :code, :expires_at, false, NOW())
    `, {
      replacements: {
        id,
        email: email.toLowerCase(),
        code,
        expires_at: expiresAt
      },
      type: QueryTypes.INSERT
    });

    return id;
  }

  /**
   * Send verification email using SendGrid
   */
  public static async sendVerificationEmail(userEmail: string, userName?: string): Promise<{
    success: boolean;
    verificationId: string;
    expiresIn: number;
    error?: string;
  }> {
    try {
      console.log(`📧 Sending verification email to: ${userEmail}`);

      // Generate verification code
      const verificationCode = this.generateVerificationCode();
      
      // Store in database
      const verificationId = await this.storeVerificationCode(userEmail, verificationCode);

      // Prepare email content
      const msg = {
        to: userEmail,
        from: {
          email: this.FROM_EMAIL,
          name: 'AACALRIA Verification'
        },
        subject: 'Verify Your Email Address - AACALRIA',
        text: `Hello ${userName || 'User'},

Your verification code is: ${verificationCode}

This code will expire in ${this.CODE_EXPIRY_MINUTES} minutes.

If you didn't request this verification, please ignore this email.

Best regards,
AACALRIA Team`,
        html: `
          <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
            <div style="background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); padding: 30px; text-align: center; border-radius: 10px 10px 0 0;">
              <h1 style="color: white; margin: 0; font-size: 28px;">AACALRIA</h1>
              <p style="color: #f0f0f0; margin: 10px 0 0 0;">Email Verification</p>
            </div>
            
            <div style="background: #ffffff; padding: 40px; border-radius: 0 0 10px 10px; box-shadow: 0 4px 6px rgba(0,0,0,0.1);">
              <h2 style="color: #333; margin-bottom: 20px;">Hello ${userName || 'User'}!</h2>
              
              <p style="color: #666; font-size: 16px; line-height: 1.6; margin-bottom: 30px;">
                To complete your email verification, please use the following code:
              </p>
              
              <div style="background: #f8f9fa; border: 2px dashed #667eea; border-radius: 10px; padding: 25px; text-align: center; margin: 30px 0;">
                <div style="font-size: 32px; font-weight: bold; letter-spacing: 8px; color: #667eea; font-family: 'Courier New', monospace;">
                  ${verificationCode}
                </div>
                <p style="color: #888; font-size: 14px; margin: 10px 0 0 0;">
                  This code expires in ${this.CODE_EXPIRY_MINUTES} minutes
                </p>
              </div>
              
              <div style="background: #fff3cd; border: 1px solid #ffeaa7; border-radius: 5px; padding: 15px; margin: 20px 0;">
                <p style="color: #856404; margin: 0; font-size: 14px;">
                  <strong>Security Note:</strong> If you didn't request this verification, please ignore this email. Never share this code with anyone.
                </p>
              </div>
              
              <p style="color: #666; font-size: 14px; margin-top: 30px;">
                Best regards,<br>
                <strong>AACALRIA Team</strong>
              </p>
            </div>
            
            <div style="text-align: center; padding: 20px; color: #888; font-size: 12px;">
              © 2025 AACALRIA. All rights reserved.
            </div>
          </div>
        `
      };

      // Send email
      await sgMail.send(msg);

      console.log(`✅ Verification email sent successfully to: ${userEmail}`);
      
      return {
        success: true,
        verificationId,
        expiresIn: this.CODE_EXPIRY_MINUTES * 60 // in seconds
      };

    } catch (error: any) {
      console.error('❌ Error sending verification email:', error);
      
      return {
        success: false,
        verificationId: '',
        expiresIn: 0,
        error: error.message || 'Failed to send verification email'
      };
    }
  }

  /**
   * Verify the submitted code
   */
  public static async verifyCode(email: string, code: string): Promise<{
    success: boolean;
    expired?: boolean;
    error?: string;
  }> {
    try {
      console.log(`🔍 Verifying code for email: ${email}`);

      // Check if code exists and is valid
      const result = await sequelize.query(`
        SELECT id, expires_at, verified 
        FROM verification_codes 
        WHERE email = :email AND code = :code
        ORDER BY created_at DESC
        LIMIT 1
      `, {
        replacements: { email: email.toLowerCase(), code },
        type: QueryTypes.SELECT
      }) as VerificationCode[];

      if (result.length === 0) {
        console.log(`❌ Invalid verification code for: ${email}`);
        return {
          success: false,
          error: 'Invalid verification code'
        };
      }

      const verificationRecord = result[0];

      // Check if already verified
      if (verificationRecord.verified) {
        console.log(`⚠️ Verification code already used for: ${email}`);
        return {
          success: false,
          error: 'Verification code already used'
        };
      }

      // Check if expired
      if (new Date() > new Date(verificationRecord.expires_at)) {
        console.log(`⏰ Verification code expired for: ${email}`);
        return {
          success: false,
          expired: true,
          error: 'Verification code has expired'
        };
      }

      // Mark as verified
      await sequelize.query(`
        UPDATE verification_codes 
        SET verified = true 
        WHERE id = :id
      `, {
        replacements: { id: verificationRecord.id },
        type: QueryTypes.UPDATE
      });

      console.log(`✅ Email verified successfully for: ${email}`);
      
      return { success: true };

    } catch (error: any) {
      console.error('❌ Error verifying code:', error);
      return {
        success: false,
        error: error.message || 'Failed to verify code'
      };
    }
  }

  /**
   * Clean up expired verification codes
   */
  public static async cleanupExpiredCodes(): Promise<void> {
    try {
      const result = await sequelize.query(`
        DELETE FROM verification_codes 
        WHERE expires_at < NOW() OR verified = true
      `, { type: QueryTypes.DELETE });

      console.log(`🧹 Cleaned up expired verification codes`);
    } catch (error) {
      console.error('❌ Error cleaning up expired codes:', error);
    }
  }

  /**
   * Get remaining time for verification code
   */
  public static async getRemainingTime(email: string): Promise<{
    hasActiveCode: boolean;
    remainingSeconds: number;
  }> {
    try {
      const result = await sequelize.query(`
        SELECT expires_at 
        FROM verification_codes 
        WHERE email = :email AND verified = false AND expires_at > NOW()
        ORDER BY created_at DESC
        LIMIT 1
      `, {
        replacements: { email: email.toLowerCase() },
        type: QueryTypes.SELECT
      }) as { expires_at: string }[];

      if (result.length === 0) {
        return { hasActiveCode: false, remainingSeconds: 0 };
      }

      const expiresAt = new Date(result[0].expires_at);
      const now = new Date();
      const remainingSeconds = Math.max(0, Math.floor((expiresAt.getTime() - now.getTime()) / 1000));

      return {
        hasActiveCode: remainingSeconds > 0,
        remainingSeconds
      };

    } catch (error) {
      console.error('❌ Error getting remaining time:', error);
      return { hasActiveCode: false, remainingSeconds: 0 };
    }
  }
}

export default EmailVerificationService;
