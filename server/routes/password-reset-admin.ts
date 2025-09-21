import { Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import { User, Department } from '../db/connection';
import { logUserActivity } from './admin';

// Generate secure random password
const generateSecurePassword = (length: number = 12): string => {
  const charset = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!@#$%^&*";
  let password = "";
  
  // Ensure at least one character from each required set
  const lowercase = "abcdefghijklmnopqrstuvwxyz";
  const uppercase = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  const numbers = "0123456789";
  const special = "!@#$%^&*";
  
  password += lowercase[Math.floor(Math.random() * lowercase.length)];
  password += uppercase[Math.floor(Math.random() * uppercase.length)];
  password += numbers[Math.floor(Math.random() * numbers.length)];
  password += special[Math.floor(Math.random() * special.length)];
  
  // Fill the rest with random characters
  for (let i = 4; i < length; i++) {
    password += charset[Math.floor(Math.random() * charset.length)];
  }
  
  // Shuffle the password
  return password.split('').sort(() => Math.random() - 0.5).join('');
};

// Generate credentials file content
const generateCredentialsFile = (user: any, newPassword: string): string => {
  const resetDate = new Date().toISOString();
  const content = `
===========================================
ADDIS ABABA CITY ADMIN - LOGIN CREDENTIALS
===========================================

Account Details:
----------------
Name: ${user.name}
Email: ${user.email}
Role: ${user.role}
Department: ${user.department || 'Not assigned'}

Login Credentials:
------------------
Username: ${user.email}
Password: ${newPassword}

IMPORTANT SECURITY NOTICE:
--------------------------
1. Change this password immediately after your first login
2. Do not share these credentials with anyone
3. Store this information securely
4. Delete this file after logging in successfully

System Information:
-------------------
Password Reset Date: ${resetDate}
Valid Until: First Login (then must be changed)
Reset By: System Administrator

===========================================
Addis Ababa City Admin
Landholding Registration and Information Agency
© ${new Date().getFullYear()} - All rights reserved
===========================================
`;
  return content.trim();
};

/**
 * Reset user password and generate downloadable credentials with email option
 */
export const resetPasswordWithCredentials = async (req: Request, res: Response) => {
  try {
    const { userId } = req.params;
    const { sendEmail = false, emailSubject, emailMessage } = req.body;
    
    // Verify admin permissions
    const adminUser = (req as any).user;
    if (!adminUser || adminUser.role !== 'admin') {
      return res.status(403).json({ error: 'Admin access required' });
    }

    // Find the user
    const user = await User.findByPk(userId, {
      include: [{
        model: Department,
        as: 'Department',
        attributes: ['name']
      }]
    });

    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    // Generate secure password
    const newPassword = generateSecurePassword(14);

    // Hash the password
    const hashedPassword = await bcrypt.hash(newPassword, 12);
    
    // Update user with new password and force password change
    await user.update({
      password_hash: hashedPassword,
      force_password_change: true, // Force user to change on next login
      failed_login_attempts: 0, // Reset failed attempts
      locked_at: null,
      locked_until: null,
      unlock_token: null
    });

    // Generate credentials file content
    const credentialsContent = generateCredentialsFile({
      name: user.name,
      email: user.email,
      role: user.role,
      department: (user as any).Department?.name || 'Not assigned'
    }, newPassword);

    // Log the password reset activity
    try {
      await logUserActivity(
        user.id,
        adminUser.name,
        'password_reset',
        `Password reset by admin ${adminUser.name}. Credentials ${sendEmail ? 'sent via email and' : ''} prepared for download.`,
        {
          reset_by: adminUser.name,
          reset_for: user.name,
          email_sent: sendEmail,
          download_prepared: true,
          force_password_change: true
        },
        req
      );
    } catch (logError) {
      console.warn('Failed to log password reset activity:', logError);
    }

    // Prepare response
    const response: any = {
      success: true,
      message: 'Password reset successfully',
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role
      },
      newPassword: newPassword, // Include the generated password for admin reference and credential download
      credentials: {
        filename: `credentials-${user.email.replace('@', '-')}-${Date.now()}.txt`,
        content: credentialsContent,
        size: Buffer.byteLength(credentialsContent, 'utf8')
      },
      security: {
        force_password_change: true,
        password_strength: 'Strong (14 characters)',
        valid_until: 'First login'
      }
    };

    // Handle email sending if requested
    if (sendEmail) {
      try {
        // Import email service (assuming it exists)
        const { sendPasswordResetEmail } = await import('../services/emailService');
        
        const emailResult = await sendPasswordResetEmail({
          to: user.email,
          userName: user.name,
          newPassword: newPassword,
          resetBy: adminUser.name,
          subject: emailSubject || 'Password Reset - Addis Ababa City Admin',
          customMessage: emailMessage || ''
        });

        response.email = {
          sent: true,
          recipient: user.email,
          messageId: emailResult.messageId || 'N/A'
        };
      } catch (emailError) {
        console.error('Failed to send email:', emailError);
        response.email = {
          sent: false,
          error: 'Failed to send email notification'
        };
      }
    }

    res.json(response);

  } catch (error) {
    console.error('Error resetting password:', error);
    res.status(500).json({ 
      error: 'Internal server error',
      details: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
};

/**
 * Download credentials file directly (requires password from recent reset)
 */
export const downloadCredentials = async (req: Request, res: Response) => {
  try {
    const { userId } = req.params;
    const { password } = req.body; // Password should be passed from the reset response

    // Verify admin permissions
    const adminUser = (req as any).user;
    if (!adminUser || adminUser.role !== 'admin') {
      return res.status(403).json({ error: 'Admin access required' });
    }

    // Find the user
    const user = await User.findByPk(userId, {
      include: [{
        model: Department,
        as: 'Department',
        attributes: ['name']
      }]
    });

    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    // Check if password is provided
    if (!password) {
      return res.status(400).json({
        error: 'Password required for credential generation. Please reset password first and use the returned password.'
      });
    }

    // Generate credentials file content
    const credentialsContent = generateCredentialsFile({
      name: user.name,
      email: user.email,
      role: user.role,
      department: (user as any).Department?.name || 'Not assigned'
    }, password);

    // Set headers for file download
    const filename = `credentials-${user.email.replace('@', '-')}-${Date.now()}.txt`;
    res.setHeader('Content-Type', 'text/plain');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Content-Length', Buffer.byteLength(credentialsContent, 'utf8'));

    // Send the file
    res.send(credentialsContent);

    // Log the download activity
    try {
      await logUserActivity(
        user.id,
        adminUser.name,
        'credentials_download',
        `Login credentials downloaded by admin ${adminUser.name}`,
        {
          downloaded_by: adminUser.name,
          download_for: user.name,
          filename: filename
        },
        req
      );
    } catch (logError) {
      console.warn('Failed to log credentials download:', logError);
    }

  } catch (error) {
    console.error('Error downloading credentials:', error);
    res.status(500).json({ 
      error: 'Internal server error',
      details: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
};

export default {
  resetPasswordWithCredentials,
  downloadCredentials
};
