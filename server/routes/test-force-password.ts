import { Request, Response } from 'express';
import { models } from '../db/connection';

export const setTestForcePasswordChange = async (req: Request, res: Response) => {
  try {
    // Only allow this in development mode
    if (process.env.NODE_ENV === 'production') {
      return res.status(403).json({ error: 'Test endpoint not available in production' });
    }

    const { email = 'admin@example.com' } = req.body;

    console.log(`🧪 Setting force_password_change=true for user: ${email}`);

    // Find and update the user
    const user = await models.User.findOne({
      where: { email }
    });

    if (!user) {
      return res.status(404).json({ 
        error: `User with email ${email} not found`,
        suggestion: 'Make sure the database has been initialized with test users'
      });
    }

    // Update force_password_change
    await user.update({
      force_password_change: true
    });

    console.log(`✅ Updated ${user.name} (${user.email}) - force_password_change: true`);

    res.json({
      success: true,
      message: 'Force password change flag set successfully',
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        force_password_change: true
      },
      testInstructions: {
        step1: 'Go to the login page',
        step2: `Login with email: ${email}`,
        step3: 'Use the existing password (admin123 for admin@example.com)',
        step4: 'You should immediately see the Force Password Change dialog',
        step5: 'Change the password and verify the flow works correctly'
      }
    });

  } catch (error) {
    console.error('❌ Error setting force password change:', error);
    res.status(500).json({
      error: 'Failed to set force password change',
      details: error.message
    });
  }
};

export const resetTestForcePasswordChange = async (req: Request, res: Response) => {
  try {
    // Only allow this in development mode
    if (process.env.NODE_ENV === 'production') {
      return res.status(403).json({ error: 'Test endpoint not available in production' });
    }

    const { email = 'admin@example.com' } = req.body;

    console.log(`🔄 Resetting force_password_change=false for user: ${email}`);

    // Find and update the user
    const user = await models.User.findOne({
      where: { email }
    });

    if (!user) {
      return res.status(404).json({ 
        error: `User with email ${email} not found`
      });
    }

    // Reset force_password_change
    await user.update({
      force_password_change: false
    });

    console.log(`✅ Reset ${user.name} (${user.email}) - force_password_change: false`);

    res.json({
      success: true,
      message: 'Force password change flag reset successfully',
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        force_password_change: false
      }
    });

  } catch (error) {
    console.error('❌ Error resetting force password change:', error);
    res.status(500).json({
      error: 'Failed to reset force password change',
      details: error.message
    });
  }
};
