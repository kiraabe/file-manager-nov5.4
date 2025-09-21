import { Request, Response } from "express";
import { getCurrentUser } from "../auth";
import { handleCreateNotification } from "./notifications";

export const handleCreateDemoNotifications = async (
  req: Request,
  res: Response,
) => {
  try {
    const user = getCurrentUser(req);
    if (!user) {
      return res.status(401).json({ error: "Not authenticated" });
    }

    // Create sample notifications for testing
    const demoNotifications = [
      {
        title: "Account Setup Complete",
        message:
          "Welcome to the Addis Ababa Landholding Registration system. Your account has been successfully configured.",
        type: "success" as const,
      },
      {
        title: "File Upload Successful",
        message:
          "Your document 'Property_Registration_Form.pdf' has been uploaded successfully.",
        type: "upload" as const,
      },
      {
        title: "Download Complete",
        message: "Property certificate has been downloaded successfully.",
        type: "download" as const,
      },
      {
        title: "New Folder Created",
        message:
          "Folder 'Land Registration Documents' has been created successfully.",
        type: "folder_created" as const,
      },
      {
        title: "File Shared Successfully",
        message:
          "Document 'Ownership_Certificate.pdf' has been shared with the Legal Department.",
        type: "share" as const,
      },
      {
        title: "System Maintenance Notice",
        message:
          "Scheduled maintenance will occur this weekend from 2:00 AM to 6:00 AM EAT.",
        type: "system" as const,
      },
      {
        title: "Security Alert",
        message:
          "Unusual login activity detected. Please verify your recent access.",
        type: "security" as const,
      },
      {
        title: "Storage Warning",
        message:
          "Your storage is 85% full. Consider archiving old files or contact IT for more space.",
        type: "storage_full" as const,
      },
      {
        title: "Connection Failed",
        message:
          "Unable to connect to the server. Please check your internet connection and try again.",
        type: "error" as const,
      },
    ];

    // Create notifications with some variety
    const createdNotifications = [];
    for (let i = 0; i < demoNotifications.length; i++) {
      const demo = demoNotifications[i];
      try {
        const notification = await handleCreateNotification(
          user.id,
          demo.title,
          demo.message,
          demo.type,
        );

        // Update notification with specific varied timestamps to ensure different relative times
        let pastDate: Date;
        switch (i) {
          case 0:
            pastDate = new Date(Date.now() - 5 * 60 * 1000);
            break; // 5 minutes ago
          case 1:
            pastDate = new Date(Date.now() - 30 * 60 * 1000);
            break; // 30 minutes ago
          case 2:
            pastDate = new Date(Date.now() - 2 * 60 * 60 * 1000);
            break; // 2 hours ago
          case 3:
            pastDate = new Date(Date.now() - 24 * 60 * 60 * 1000);
            break; // 1 day ago
          case 4:
            pastDate = new Date(Date.now() - 3 * 24 * 60 * 60 * 1000);
            break; // 3 days ago
          case 5:
            pastDate = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
            break; // 1 week ago
          case 6:
            pastDate = new Date(Date.now() - 14 * 24 * 60 * 60 * 1000);
            break; // 2 weeks ago
          default:
            pastDate = new Date(Date.now() - (i + 1) * 60 * 60 * 1000); // Variable hours ago
        }
        await notification.update({ created_at: pastDate });

        console.log(
          `Updated notification ${i} with timestamp: ${pastDate.toISOString()}, relative: ${Math.floor((Date.now() - pastDate.getTime()) / 60000)} minutes ago`,
        );

        createdNotifications.push(notification);
      } catch (error) {
        console.error(`Failed to create demo notification ${i}:`, error);
      }
    }

    res.json({
      message: `Created ${createdNotifications.length} demo notifications`,
      notifications: createdNotifications,
    });
  } catch (error) {
    console.error("Create demo notifications error:", error);
    res.status(500).json({ error: "Internal server error" });
  }
};

export const handleCreateUrgentNotification = async (
  req: Request,
  res: Response,
) => {
  try {
    const user = getCurrentUser(req);
    if (!user) {
      return res.status(401).json({ error: "Not authenticated" });
    }

    const { title, message, type = "system", severity = "high" } = req.body;

    if (!title || !message) {
      return res.status(400).json({ error: "Title and message are required" });
    }

    // Create urgent notification (this would be handled by the notification system)
    const notification = await handleCreateNotification(
      user.id,
      title,
      message,
      type,
    );

    res.json({
      message: "Urgent notification created",
      notification,
    });
  } catch (error) {
    console.error("Create urgent notification error:", error);
    res.status(500).json({ error: "Internal server error" });
  }
};

export const handleTestRealTimeNotification = async (
  req: Request,
  res: Response,
) => {
  try {
    const user = getCurrentUser(req);
    if (!user) {
      return res.status(401).json({ error: "Not authenticated" });
    }

    const testNotifications = [
      {
        title: "Critical System Alert",
        message:
          "Database connection lost. IT team has been notified and is working on a solution.",
        type: "system" as const,
        severity: "critical",
        urgent: true,
      },
      {
        title: "Large File Upload",
        message:
          "A 500MB file 'Property_Survey_Plans.zip' is being processed. This may take a few minutes.",
        type: "upload" as const,
        severity: "medium",
      },
      {
        title: "New User Joined",
        message:
          "Mohammed Ali from the Land Registration Department has joined the system.",
        type: "user_activity" as const,
        severity: "low",
      },
      {
        title: "Security Update",
        message:
          "New security policies have been implemented. Please review the updated guidelines.",
        type: "security" as const,
        severity: "high",
        urgent: true,
      },
    ];

    const randomNotification =
      testNotifications[Math.floor(Math.random() * testNotifications.length)];

    const notification = await handleCreateNotification(
      user.id,
      randomNotification.title,
      randomNotification.message,
      randomNotification.type,
    );

    res.json({
      message: "Test real-time notification created",
      notification,
      metadata: {
        severity: randomNotification.severity,
        urgent: randomNotification.urgent,
      },
    });
  } catch (error) {
    console.error("Test real-time notification error:", error);
    res.status(500).json({ error: "Internal server error" });
  }
};
