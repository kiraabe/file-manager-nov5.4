import { Request, Response } from "express";
import { notificationTriggerService } from "../services/notificationTriggerService";

// Test all notification types at once
export const testAllNotificationTypes = async (req: Request, res: Response) => {
  try {
    const user = (req as any).user;
    if (!user) {
      return res.status(401).json({ error: "User not authenticated" });
    }

    const notifications = [];

    // 1. File Upload Notification
    const uploadNotification = await notificationTriggerService.notifyFileUploaded(
      user.id,
      'test-upload-' + Date.now(),
      'example-document.pdf',
      2048000 // 2MB
    );
    notifications.push({
      type: 'upload',
      notification: uploadNotification
    });

    // 2. File Creation Notification
    const createNotification = await notificationTriggerService.notifyFileCreated(
      user.id,
      'test-create-' + Date.now(),
      'new-spreadsheet.xlsx',
      user.id
    );
    notifications.push({
      type: 'create',
      notification: createNotification
    });

    // 3. File Received Notification (sharing)
    const receiveNotification = await notificationTriggerService.notifyFileReceived(
      user.id, // from user (sharing with self for test)
      user.id, // to user
      'test-receive-' + Date.now(),
      'shared-presentation.pptx',
      'read'
    );
    notifications.push({
      type: 'received',
      notification: receiveNotification
    });

    // 4. Storage Full Notification
    const storageFullNotification = await notificationTriggerService.notifyStorageFull(
      user.id,
      10737418240, // 10GB used
      10737418240  // 10GB total (100% full)
    );
    notifications.push({
      type: 'storage_full',
      notification: storageFullNotification
    });

    // 5. Reset Notification
    const resetNotification = await notificationTriggerService.notifyReset(
      user.id,
      'Password Reset',
      'Your password has been successfully reset for security purposes.'
    );
    notifications.push({
      type: 'reset',
      notification: resetNotification
    });

    // 6. Readonly Notification
    const readonlyNotification = await notificationTriggerService.notifyReadonly(
      user.id,
      'Account under review',
      'temporarily (24 hours)'
    );
    notifications.push({
      type: 'readonly',
      notification: readonlyNotification
    });

    res.json({
      success: true,
      message: "All notification types created successfully",
      count: notifications.length,
      notifications: notifications.map(n => ({
        type: n.type,
        id: n.notification.id,
        title: n.notification.title,
        message: n.notification.message,
        severity: n.notification.severity,
        created_at: n.notification.created_at
      }))
    });
  } catch (error) {
    console.error("Error creating comprehensive notifications:", error);
    res.status(500).json({ error: "Failed to create comprehensive notifications" });
  }
};

// Test file upload notification specifically
export const testFileUploadNotification = async (req: Request, res: Response) => {
  try {
    const user = (req as any).user;
    if (!user) {
      return res.status(401).json({ error: "User not authenticated" });
    }

    const { fileName, fileSize } = req.body;

    const notification = await notificationTriggerService.notifyFileUploaded(
      user.id,
      'upload-test-' + Date.now(),
      fileName || 'test-document.pdf',
      fileSize || 1024000 // 1MB default
    );

    // Also check storage usage
    await notificationTriggerService.checkAndNotifyStorageUsage(user.id);

    res.json({
      success: true,
      message: "File upload notification created",
      notification: {
        id: notification.id,
        title: notification.title,
        message: notification.message,
        type: notification.type,
        severity: notification.severity,
        created_at: notification.created_at
      }
    });
  } catch (error) {
    console.error("Error creating file upload notification:", error);
    res.status(500).json({ error: "Failed to create file upload notification" });
  }
};

// Test file creation notification
export const testFileCreateNotification = async (req: Request, res: Response) => {
  try {
    const user = (req as any).user;
    if (!user) {
      return res.status(401).json({ error: "User not authenticated" });
    }

    const { fileName } = req.body;

    const notification = await notificationTriggerService.notifyFileCreated(
      user.id,
      'create-test-' + Date.now(),
      fileName || 'new-file.docx',
      user.id
    );

    res.json({
      success: true,
      message: "File creation notification created",
      notification: {
        id: notification.id,
        title: notification.title,
        message: notification.message,
        type: notification.type,
        severity: notification.severity,
        created_at: notification.created_at
      }
    });
  } catch (error) {
    console.error("Error creating file creation notification:", error);
    res.status(500).json({ error: "Failed to create file creation notification" });
  }
};

// Test file received notification
export const testFileReceivedNotification = async (req: Request, res: Response) => {
  try {
    const user = (req as any).user;
    if (!user) {
      return res.status(401).json({ error: "User not authenticated" });
    }

    const { fileName, permission } = req.body;

    const notification = await notificationTriggerService.notifyFileReceived(
      user.id, // from user (sharing with self for test)
      user.id, // to user
      'receive-test-' + Date.now(),
      fileName || 'shared-file.pdf',
      permission || 'read'
    );

    res.json({
      success: true,
      message: "File received notification created",
      notification: {
        id: notification.id,
        title: notification.title,
        message: notification.message,
        type: notification.type,
        severity: notification.severity,
        created_at: notification.created_at
      }
    });
  } catch (error) {
    console.error("Error creating file received notification:", error);
    res.status(500).json({ error: "Failed to create file received notification" });
  }
};

// Test storage full notification
export const testStorageFullNotification = async (req: Request, res: Response) => {
  try {
    const user = (req as any).user;
    if (!user) {
      return res.status(401).json({ error: "User not authenticated" });
    }

    const { usagePercent } = req.body;
    const storageLimit = 10737418240; // 10GB
    const currentUsage = Math.floor((storageLimit * (usagePercent || 100)) / 100);

    let notification;
    if (usagePercent >= 100) {
      notification = await notificationTriggerService.notifyStorageFull(
        user.id,
        currentUsage,
        storageLimit
      );
    } else if (usagePercent >= 80) {
      notification = await notificationTriggerService.notifyStorageWarning(
        user.id,
        currentUsage,
        storageLimit,
        usagePercent
      );
    } else {
      // Create a custom storage info notification
      notification = await notificationTriggerService.notifySystem(
        user.id,
        'Storage Information',
        `Your current storage usage is ${usagePercent}% (${Math.round(currentUsage / 1024 / 1024 / 1024 * 100) / 100} GB of ${Math.round(storageLimit / 1024 / 1024 / 1024)} GB)`,
        'low'
      );
    }

    res.json({
      success: true,
      message: `Storage notification created (${usagePercent}% usage)`,
      notification: {
        id: notification.id,
        title: notification.title,
        message: notification.message,
        type: notification.type,
        severity: notification.severity,
        created_at: notification.created_at
      }
    });
  } catch (error) {
    console.error("Error creating storage notification:", error);
    res.status(500).json({ error: "Failed to create storage notification" });
  }
};

// Test reset notification
export const testResetNotification = async (req: Request, res: Response) => {
  try {
    const user = (req as any).user;
    if (!user) {
      return res.status(401).json({ error: "User not authenticated" });
    }

    const { resetType, message } = req.body;

    const notification = await notificationTriggerService.notifyReset(
      user.id,
      resetType || 'Password Reset',
      message || 'Your password has been successfully reset.'
    );

    res.json({
      success: true,
      message: "Reset notification created",
      notification: {
        id: notification.id,
        title: notification.title,
        message: notification.message,
        type: notification.type,
        severity: notification.severity,
        created_at: notification.created_at
      }
    });
  } catch (error) {
    console.error("Error creating reset notification:", error);
    res.status(500).json({ error: "Failed to create reset notification" });
  }
};

// Test readonly notification
export const testReadonlyNotification = async (req: Request, res: Response) => {
  try {
    const user = (req as any).user;
    if (!user) {
      return res.status(401).json({ error: "User not authenticated" });
    }

    const { reason, duration } = req.body;

    const notification = await notificationTriggerService.notifyReadonly(
      user.id,
      reason || 'Account maintenance',
      duration || 'temporarily'
    );

    res.json({
      success: true,
      message: "Readonly notification created",
      notification: {
        id: notification.id,
        title: notification.title,
        message: notification.message,
        type: notification.type,
        severity: notification.severity,
        created_at: notification.created_at
      }
    });
  } catch (error) {
    console.error("Error creating readonly notification:", error);
    res.status(500).json({ error: "Failed to create readonly notification" });
  }
};

// Clear all notifications for testing
export const clearAllTestNotifications = async (req: Request, res: Response) => {
  try {
    const user = (req as any).user;
    if (!user) {
      return res.status(401).json({ error: "User not authenticated" });
    }

    const { models } = await import("../db/postgresql-init");
    
    const deletedCount = await models.Notification.destroy({
      where: { user_id: user.id }
    });

    res.json({
      success: true,
      message: `Cleared ${deletedCount} notifications`,
      deletedCount
    });
  } catch (error) {
    console.error("Error clearing notifications:", error);
    res.status(500).json({ error: "Failed to clear notifications" });
  }
};
