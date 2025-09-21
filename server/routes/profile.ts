import { Request, Response } from "express";
import { z } from "zod";
import bcrypt from "bcryptjs";
import {
  User,
  File,
  Folder,
  SharedFile,
  FileActivity,
  Department,
} from "../db/connection";
import { getCurrentUser } from "../auth";

// Validation schemas
const updateProfileSchema = z.object({
  name: z.string().min(1, "Name is required"),
  email: z.string().email("Invalid email address"),
  department_id: z
    .union([z.string(), z.number()])
    .optional()
    .transform((val) => {
      if (val === undefined || val === null || val === "") return undefined;
      const numVal = typeof val === "string" ? parseInt(val, 10) : val;
      return isNaN(numVal) ? undefined : numVal;
    }),
  bio: z.string().optional(),
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, "Current password is required"),
  newPassword: z.string()
    .min(8, "New password must be at least 8 characters")
    .regex(/^(?=.*[a-z])/, "Password must contain at least one lowercase letter")
    .regex(/^(?=.*[A-Z])/, "Password must contain at least one uppercase letter")
    .regex(/^(?=.*\d)/, "Password must contain at least one number")
    .regex(/^(?=.*[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?])/, "Password must contain at least one special character")
    .refine(
      (password) => !['password123', 'admin123', 'user123', '12345678', 'password', 'qwerty', 'abc123'].includes(password.toLowerCase()),
      "Password cannot be a commonly used password"
    ),
  forceChange: z.boolean().optional(),
});

const settingsSchema = z.object({
  emailNotifications: z.boolean().optional(),
  shareNotifications: z.boolean().optional(),
  uploadNotifications: z.boolean().optional(),
  activityDigest: z.boolean().optional(),
  securityAlerts: z.boolean().optional(),
  profileVisible: z.boolean().optional(),
  activityVisible: z.boolean().optional(),
  allowFileSharing: z.boolean().optional(),
  showOnlineStatus: z.boolean().optional(),
  autoDeleteOldFiles: z.boolean().optional(),
  autoDeleteDays: z.number().optional(),
  maxFileSize: z.number().optional(),
  compressionEnabled: z.boolean().optional(),
});

export const handleUpdateProfile = async (req: Request, res: Response) => {
  try {
    const currentUser = getCurrentUser(req);
    if (!currentUser) {
      return res.status(401).json({ error: "Not authenticated" });
    }

    const { name, email, department_id, bio } = updateProfileSchema.parse(
      req.body,
    );

    // Fetch the full user model from database
    const user = await User.findByPk(currentUser.id);
    if (!user) {
      return res.status(404).json({ error: "User not found" });
    }

    // Check if email is already taken by another user
    if (email !== user.email) {
      const { Op } = require("sequelize");
      const existingUser = await User.findOne({
        where: {
          email,
          id: { [Op.ne]: user.id },
        },
      });
      if (existingUser) {
        return res.status(400).json({ error: "Email already in use" });
      }
    }

    // Verify department exists if provided
    if (department_id) {
      const department = await Department.findByPk(department_id);
      if (!department) {
        return res.status(400).json({ error: "Invalid department" });
      }
    }

    // Prepare update data - only include department_id if provided and valid
    const updateData: any = {
      name,
      email,
      bio: bio || null,
    };

    // Only update department_id if a valid department is provided
    if (department_id) {
      updateData.department_id = department_id;
    }
    // If no department_id provided, keep the current value (don't update it)

    // Track what changes were made
    const changes = [];
    const originalUser = await User.findByPk(user.id);

    if (name !== originalUser.name) changes.push(`Name: "${originalUser.name}" → "${name}"`);
    if (email !== originalUser.email) changes.push(`Email: "${originalUser.email}" → "${email}"`);
    if (department_id && department_id !== originalUser.department_id) {
      const oldDept = await Department.findByPk(originalUser.department_id);
      const newDept = await Department.findByPk(department_id);
      changes.push(`Department: "${oldDept?.name || 'Unknown'}" → "${newDept?.name || 'Unknown'}"`);
    }
    if (bio !== originalUser.bio) changes.push(`Bio updated`);

    // Update user
    await user.update(updateData);

    // Log profile change activity with specific changes
    try {
      // Log profile change activity with proper IP and user agent
    const { logActivity } = await import("../utils/activityLogger");
    await logActivity({
      req,
      userId: user.id,
      action: "profile_change",
      details: changes.length > 0 ? changes.join('; ') : null,
    });
    } catch (activityError) {
      console.warn("Failed to log profile change activity:", activityError);
    }

    // Fetch updated user with department
    const updatedUser = await User.findByPk(user.id, {
      include: [{ model: Department, as: "Department" }],
    });

    // Convert to JSON to ensure all associations are included
    const userJson = updatedUser.toJSON();

    res.json({
      message: "Profile updated successfully",
      user: userJson,
    });
  } catch (error) {
    console.error("Update profile error:", error);
    if (error instanceof z.ZodError) {
      return res.status(400).json({ error: error.errors[0].message });
    }
    res.status(500).json({ error: "Internal server error" });
  }
};

export const handleChangePassword = async (req: Request, res: Response) => {
  try {
    const user = getCurrentUser(req);
    if (!user) {
      return res.status(401).json({ error: "Not authenticated" });
    }

    const { currentPassword, newPassword, forceChange } =
      changePasswordSchema.parse(req.body);

    // Fetch user with password field for verification
    const userWithPassword = await User.findByPk(user.id, {
      attributes: ["id", "password_hash", "force_password_change"], // Only fetch what we need
    });

    if (!userWithPassword) {
      return res.status(404).json({ error: "User not found" });
    }

    // Verify current password
    const isCurrentPasswordValid = await bcrypt.compare(
      currentPassword,
      userWithPassword.password_hash,
    );
    if (!isCurrentPasswordValid) {
      return res.status(400).json({ error: "Current password is incorrect" });
    }

    // Additional security checks
    if (currentPassword === newPassword) {
      return res.status(400).json({ error: "New password must be different from current password" });
    }

    // Check if the new password is a default/common password
    const defaultPasswords = ['password123', 'admin123', 'user123', '12345678', 'password', 'qwerty', 'abc123', '123456'];
    if (defaultPasswords.includes(newPassword.toLowerCase())) {
      return res.status(400).json({ error: "Please choose a more secure password that is not commonly used" });
    }

    // Check for sequential or repeated characters
    if (/(.)\1{2,}/.test(newPassword)) {
      return res.status(400).json({ error: "Password should not contain repeated characters" });
    }

    if (/123456|abcdef|qwerty/i.test(newPassword)) {
      return res.status(400).json({ error: "Password should not contain sequential patterns" });
    }

    // Hash the new password manually
    const saltRounds = 12;
    const hashedPassword = await bcrypt.hash(newPassword, saltRounds);

    // Prepare update data
    const updateData: any = {
      password_hash: hashedPassword,
    };

    // If this is a forced password change, clear the flag
    if (forceChange) {
      updateData.force_password_change = false;
    }

    // Update password
    await userWithPassword.update(updateData);

    // Log password change activity
    try {
      // Log password change activity with proper IP and user agent
      const { logActivity } = await import("../utils/activityLogger");
      await logActivity({
        req,
        userId: user.id,
        action: "password_change",
        details: forceChange ? "Forced password change completed" : "Password changed by user",
      });
    } catch (activityError) {
      console.warn("Failed to log password change activity:", activityError);
    }

    console.log(
      `Password changed successfully for user: ${user.email}${forceChange ? " (forced change)" : ""}`,
    );
    res.json({
      message: "Password changed successfully",
      force_password_change_cleared: forceChange || false,
    });
  } catch (error) {
    console.error("Change password error:", error);
    if (error instanceof z.ZodError) {
      return res.status(400).json({ error: error.errors[0].message });
    }
    res.status(500).json({ error: "Internal server error" });
  }
};

export const handleGetSettings = async (req: Request, res: Response) => {
  try {
    const user = getCurrentUser(req);
    if (!user) {
      return res.status(401).json({ error: "Not authenticated" });
    }

    // For now, return default settings (in a real app, you'd store these in the database)
    const settings = {
      notifications: {
        emailNotifications: user.email_notifications ?? true,
        shareNotifications: user.share_notifications ?? true,
        uploadNotifications: user.upload_notifications ?? false,
        activityDigest: user.activity_digest ?? true,
        securityAlerts: user.security_alerts ?? true,
      },
      privacy: {
        profileVisible: user.profile_visible ?? true,
        activityVisible: user.activity_visible ?? false,
        allowFileSharing: user.allow_file_sharing ?? true,
        showOnlineStatus: user.show_online_status ?? true,
      },
      storage: {
        autoDeleteOldFiles: user.auto_delete_old_files ?? false,
        autoDeleteDays: user.auto_delete_days ?? 30,
        maxFileSize: user.max_file_size ?? 10,
        compressionEnabled: user.compression_enabled ?? true,
      },
    };

    res.json(settings);
  } catch (error) {
    console.error("Get settings error:", error);
    res.status(500).json({ error: "Internal server error" });
  }
};

export const handleUpdateSettings = async (req: Request, res: Response) => {
  try {
    const user = getCurrentUser(req);
    if (!user) {
      return res.status(401).json({ error: "Not authenticated" });
    }

    const { type } = req.params;
    const settings = settingsSchema.parse(req.body);

    // Update user settings based on type
    const updateData: any = {};

    if (type === "notifications") {
      if (settings.emailNotifications !== undefined)
        updateData.email_notifications = settings.emailNotifications;
      if (settings.shareNotifications !== undefined)
        updateData.share_notifications = settings.shareNotifications;
      if (settings.uploadNotifications !== undefined)
        updateData.upload_notifications = settings.uploadNotifications;
      if (settings.activityDigest !== undefined)
        updateData.activity_digest = settings.activityDigest;
      if (settings.securityAlerts !== undefined)
        updateData.security_alerts = settings.securityAlerts;
    } else if (type === "privacy") {
      if (settings.profileVisible !== undefined)
        updateData.profile_visible = settings.profileVisible;
      if (settings.activityVisible !== undefined)
        updateData.activity_visible = settings.activityVisible;
      if (settings.allowFileSharing !== undefined)
        updateData.allow_file_sharing = settings.allowFileSharing;
      if (settings.showOnlineStatus !== undefined)
        updateData.show_online_status = settings.showOnlineStatus;
    } else if (type === "storage") {
      if (settings.autoDeleteOldFiles !== undefined)
        updateData.auto_delete_old_files = settings.autoDeleteOldFiles;
      if (settings.autoDeleteDays !== undefined)
        updateData.auto_delete_days = settings.autoDeleteDays;
      if (settings.maxFileSize !== undefined)
        updateData.max_file_size = settings.maxFileSize;
      if (settings.compressionEnabled !== undefined)
        updateData.compression_enabled = settings.compressionEnabled;
    } else {
      return res.status(400).json({ error: "Invalid settings type" });
    }

    await user.update(updateData);

    res.json({ message: `${type} settings updated successfully` });
  } catch (error) {
    console.error("Update settings error:", error);
    if (error instanceof z.ZodError) {
      return res.status(400).json({ error: error.errors[0].message });
    }
    res.status(500).json({ error: "Internal server error" });
  }
};

export const handleDeleteAccount = async (req: Request, res: Response) => {
  try {
    const user = getCurrentUser(req);
    if (!user) {
      return res.status(401).json({ error: "Not authenticated" });
    }

    // Delete user's files and folders (cascade should handle this, but let's be explicit)
    await File.destroy({ where: { user_id: user.id } });
    await Folder.destroy({ where: { user_id: user.id } });
    await SharedFile.destroy({ where: { from_user_id: user.id } });
    await SharedFile.destroy({ where: { to_user_id: user.id } });
    await FileActivity.destroy({ where: { user_id: user.id } });

    // Delete the user
    await user.destroy();

    res.json({ message: "Account deleted successfully" });
  } catch (error) {
    console.error("Delete account error:", error);
    res.status(500).json({ error: "Internal server error" });
  }
};

export const handleExportUserData = async (req: Request, res: Response) => {
  try {
    const user = getCurrentUser(req);
    if (!user) {
      return res.status(401).json({ error: "Not authenticated" });
    }

    res.json({
      message:
        "Data export is currently unavailable. Please contact your administrator for assistance with data export requests.",
      contact:
        "For data export requests, please reach out to your system administrator or IT support team.",
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error("Export user data error:", error);
    res.status(500).json({ error: "Internal server error" });
  }
};
