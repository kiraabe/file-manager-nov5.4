import { Request, Response } from "express";
import { notificationTriggerService } from "../services/notificationTriggerService";

// Test notification creation
export const testCreateNotification = async (req: Request, res: Response) => {
  try {
    const user = (req as any).user;
    if (!user) {
      return res.status(401).json({ error: "User not authenticated" });
    }

    const { type, title, message } = req.body;

    let notification;
    
    switch (type) {
      case 'upload':
        notification = await notificationTriggerService.notifyFileUploaded(
          user.id,
          'test-file-id',
          'test-file.pdf',
          1024000
        );
        break;
        
      case 'share':
        notification = await notificationTriggerService.notifyFileShared(
          user.id,
          user.id, // sharing with self for testing
          'test-file-id',
          'shared-document.pdf',
          'read'
        );
        break;
        
      case 'folder':
        notification = await notificationTriggerService.notifyFolderCreated(
          user.id,
          'test-folder-id',
          'New Test Folder',
          '/Documents/New Test Folder'
        );
        break;
        
      case 'storage':
        notification = await notificationTriggerService.notifyStorageWarning(
          user.id,
          8589934592, // 8GB
          10737418240, // 10GB
          80
        );
        break;
        
      case 'storage_full':
        notification = await notificationTriggerService.notifyStorageFull(
          user.id,
          10737418240, // 10GB
          10737418240  // 10GB (100% full)
        );
        break;
        
      default:
        notification = await notificationTriggerService.notifySystem(
          user.id,
          title || 'Test Notification',
          message || 'This is a test notification',
          'low'
        );
    }

    res.json({
      success: true,
      message: `${type || 'system'} notification created`,
      notification: {
        id: notification.id,
        title: notification.title,
        message: notification.message,
        type: notification.type,
        created_at: notification.created_at
      }
    });
  } catch (error) {
    console.error("Error creating test notification:", error);
    res.status(500).json({ error: "Failed to create test notification" });
  }
};

// Test file upload notification
export const testFileUploadNotification = async (req: Request, res: Response) => {
  try {
    const user = (req as any).user;
    if (!user) {
      return res.status(401).json({ error: "User not authenticated" });
    }

    const notification = await notificationTriggerService.notifyFileUploaded(
      user.id,
      'test-upload-' + Date.now(),
      'test-document.pdf',
      2048000 // 2MB
    );

    // Also check storage and potentially trigger storage warnings
    await notificationTriggerService.checkAndNotifyStorageUsage(user.id);

    res.json({
      success: true,
      message: "File upload notification sent",
      notification: {
        id: notification.id,
        title: notification.title,
        message: notification.message,
        type: notification.type,
        created_at: notification.created_at
      }
    });
  } catch (error) {
    console.error("Error creating file upload notification:", error);
    res.status(500).json({ error: "Failed to create file upload notification" });
  }
};

// Test file sharing notifications
export const testFileShareNotification = async (req: Request, res: Response) => {
  try {
    const user = (req as any).user;
    if (!user) {
      return res.status(401).json({ error: "User not authenticated" });
    }

    // Create notification for file shared (sender)
    const shareNotification = await notificationTriggerService.notifyFileShared(
      user.id,
      user.id, // sharing with self for testing
      'test-share-' + Date.now(),
      'shared-presentation.pptx',
      'read'
    );

    // Create notification for file received (recipient - same user for test)
    const receiveNotification = await notificationTriggerService.notifyFileReceived(
      user.id, // from user
      user.id, // to user (same for testing)
      'test-share-' + Date.now(),
      'received-document.pdf',
      'write'
    );

    res.json({
      success: true,
      message: "File sharing notifications sent",
      notifications: [
        {
          id: shareNotification.id,
          title: shareNotification.title,
          message: shareNotification.message,
          type: shareNotification.type,
          created_at: shareNotification.created_at
        },
        {
          id: receiveNotification.id,
          title: receiveNotification.title,
          message: receiveNotification.message,
          type: receiveNotification.type,
          created_at: receiveNotification.created_at
        }
      ]
    });
  } catch (error) {
    console.error("Error creating file share notifications:", error);
    res.status(500).json({ error: "Failed to create file share notifications" });
  }
};

// Test storage notifications
export const testStorageNotifications = async (req: Request, res: Response) => {
  try {
    const user = (req as any).user;
    if (!user) {
      return res.status(401).json({ error: "User not authenticated" });
    }

    // Test storage warning (80%)
    const warningNotification = await notificationTriggerService.notifyStorageWarning(
      user.id,
      8589934592, // 8GB used
      10737418240, // 10GB total
      80
    );

    // Test storage full (100%)
    const fullNotification = await notificationTriggerService.notifyStorageFull(
      user.id,
      10737418240, // 10GB used
      10737418240  // 10GB total
    );

    res.json({
      success: true,
      message: "Storage notifications sent",
      notifications: [
        {
          id: warningNotification.id,
          title: warningNotification.title,
          message: warningNotification.message,
          type: warningNotification.type,
          severity: warningNotification.severity,
          created_at: warningNotification.created_at
        },
        {
          id: fullNotification.id,
          title: fullNotification.title,
          message: fullNotification.message,
          type: fullNotification.type,
          severity: fullNotification.severity,
          created_at: fullNotification.created_at
        }
      ]
    });
  } catch (error) {
    console.error("Error creating storage notifications:", error);
    res.status(500).json({ error: "Failed to create storage notifications" });
  }
};
