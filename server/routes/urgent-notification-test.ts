import { Request, Response } from "express";
import { notificationTriggerService } from "../services/notificationTriggerService";

// Test urgent file upload notification
export const testFileUploadNotification = async (req: Request, res: Response) => {
  try {
    const user = (req as any).user;

    if (!user) {
      return res.status(401).json({ error: "User not authenticated" });
    }

    const { fileName = "test-upload.pdf", fileSize = 1024576, fileType = "application/pdf" } = req.body;

    console.log(`🧪 TESTING: Urgent file upload notification for user ${user.id}`);

    // Create test file upload notification
    const notification = await notificationTriggerService.notifyFileUploaded(
      user.id,
      `test-file-${Date.now()}`, // Mock file ID
      fileName,
      fileSize
    );

    res.json({ 
      success: true, 
      message: "Urgent file upload notification sent",
      notification: {
        id: notification.id,
        title: notification.title,
        message: notification.message,
        type: notification.type,
        urgent: true,
        created_at: notification.created_at
      }
    });
  } catch (error) {
    console.error("Error sending urgent file upload notification:", error);
    res.status(500).json({ 
      error: "Failed to send urgent file upload notification" 
    });
  }
};

// Test urgent file received notification
export const testFileReceivedNotification = async (req: Request, res: Response) => {
  try {
    const user = (req as any).user;

    if (!user) {
      return res.status(401).json({ error: "User not authenticated" });
    }

    const { 
      fileName = "shared-document.docx", 
      senderName = "Test Sender", 
      permission = "read" 
    } = req.body;

    console.log(`🧪 TESTING: Urgent file received notification for user ${user.id}`);

    // Create test file received notification (simulate receiving from another user)
    const notification = await notificationTriggerService.notifyFileReceived(
      `test-sender-${Date.now()}`, // Mock sender ID
      user.id,
      `test-shared-file-${Date.now()}`, // Mock file ID
      fileName,
      permission
    );

    res.json({ 
      success: true, 
      message: "Urgent file received notification sent",
      notification: {
        id: notification.id,
        title: notification.title,
        message: notification.message,
        type: notification.type,
        urgent: true,
        created_at: notification.created_at
      }
    });
  } catch (error) {
    console.error("Error sending urgent file received notification:", error);
    res.status(500).json({ 
      error: "Failed to send urgent file received notification" 
    });
  }
};

// Test urgent storage full notification
export const testStorageFullNotification = async (req: Request, res: Response) => {
  try {
    const user = (req as any).user;

    if (!user) {
      return res.status(401).json({ error: "User not authenticated" });
    }

    const { forceUrgent = true } = req.body;

    console.log(`🧪 TESTING: Urgent storage full notification for user ${user.id}`);

    // Simulate storage full scenario
    const mockCurrentUsage = user.storage_limit * 0.98; // 98% full
    const mockStorageLimit = user.storage_limit;

    const notification = await notificationTriggerService.notifyStorageFull(
      user.id,
      mockCurrentUsage,
      mockStorageLimit
    );

    res.json({ 
      success: true, 
      message: "Urgent storage full notification sent",
      notification: {
        id: notification.id,
        title: notification.title,
        message: notification.message,
        type: notification.type,
        urgent: true,
        created_at: notification.created_at
      },
      mockData: {
        currentUsage: mockCurrentUsage,
        storageLimit: mockStorageLimit,
        usagePercent: Math.round((mockCurrentUsage / mockStorageLimit) * 100)
      }
    });
  } catch (error) {
    console.error("Error sending urgent storage full notification:", error);
    res.status(500).json({ 
      error: "Failed to send urgent storage full notification" 
    });
  }
};

// Test urgent storage warning notification
export const testStorageWarningNotification = async (req: Request, res: Response) => {
  try {
    const user = (req as any).user;

    if (!user) {
      return res.status(401).json({ error: "User not authenticated" });
    }

    const { warningLevel = 90 } = req.body;

    console.log(`🧪 TESTING: Urgent storage warning notification for user ${user.id}`);

    // Simulate storage warning scenario
    const mockCurrentUsage = user.storage_limit * (warningLevel / 100);
    const mockStorageLimit = user.storage_limit;

    const notification = await notificationTriggerService.notifyStorageWarning(
      user.id,
      mockCurrentUsage,
      mockStorageLimit,
      warningLevel
    );

    res.json({ 
      success: true, 
      message: "Urgent storage warning notification sent",
      notification: {
        id: notification.id,
        title: notification.title,
        message: notification.message,
        type: notification.type,
        urgent: warningLevel >= 90,
        created_at: notification.created_at
      },
      mockData: {
        currentUsage: mockCurrentUsage,
        storageLimit: mockStorageLimit,
        usagePercent: warningLevel
      }
    });
  } catch (error) {
    console.error("Error sending urgent storage warning notification:", error);
    res.status(500).json({ 
      error: "Failed to send urgent storage warning notification" 
    });
  }
};
