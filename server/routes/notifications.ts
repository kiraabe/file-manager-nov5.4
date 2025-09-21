import { Request, Response } from "express";
import { models } from "../db/postgresql-init";
import { Op } from "sequelize";
import { notificationService } from "../services/notificationService";
import { socketService } from "../services/socketService";

const { Notification } = models;

// Get notifications for current user with enhanced filtering
export const getNotifications = async (req: Request, res: Response) => {
  try {
    const user = (req as any).user;
    if (!user) {
      return res.status(401).json({ error: "User not authenticated" });
    }

    const filters = {
      userId: user.id,
      limit: parseInt(req.query.limit as string) || 50,
      offset: parseInt(req.query.offset as string) || 0,
      unreadOnly: req.query.unreadOnly === 'true',
      type: req.query.type as string,
      urgent: req.query.urgent ? req.query.urgent === 'true' : undefined,
      severity: req.query.severity as string,
      startDate: req.query.startDate ? new Date(req.query.startDate as string) : undefined,
      endDate: req.query.endDate ? new Date(req.query.endDate as string) : undefined
    };

    const result = await notificationService.getNotifications(filters);
    res.json(result);
  } catch (error) {
    console.error("Error fetching notifications:", error);
    res.status(500).json({ 
      error: "Unable to load notifications at the moment. Please try again later." 
    });
  }
};

// Mark notification as read - handles both single ID and array of IDs
export const markNotificationRead = async (req: Request, res: Response) => {
  try {
    const { notificationId, notificationIds } = req.body;
    const user = (req as any).user;

    if (!user) {
      return res.status(401).json({ error: "User not authenticated" });
    }

    // Handle both single notificationId and array notificationIds
    let idsToUpdate: string[] = [];

    if (notificationIds && Array.isArray(notificationIds)) {
      idsToUpdate = notificationIds;
    } else if (notificationId) {
      idsToUpdate = [notificationId];
    } else {
      return res.status(400).json({ error: "Either notificationId or notificationIds must be provided" });
    }

    if (idsToUpdate.length === 0) {
      return res.status(400).json({ error: "No notification IDs provided" });
    }

    const result = await notificationService.markAsRead(user.id, idsToUpdate);

    res.json({
      success: true,
      message: `${result.updatedCount} notification(s) marked as read`,
      updatedCount: result.updatedCount,
      unreadCount: result.unreadCount
    });
  } catch (error) {
    console.error("Error marking notification as read:", error);
    res.status(500).json({
      error: "Unable to mark notification as read. Please try again later."
    });
  }
};

// Mark multiple notifications as read
export const markNotificationsRead = async (req: Request, res: Response) => {
  try {
    const { notificationIds } = req.body;
    const user = (req as any).user;

    if (!user) {
      return res.status(401).json({ error: "User not authenticated" });
    }

    if (!Array.isArray(notificationIds)) {
      return res.status(400).json({ error: "notificationIds must be an array" });
    }

    const result = await notificationService.markAsRead(user.id, notificationIds);

    res.json({ 
      success: true, 
      message: "Notifications marked as read",
      updatedCount: result.updatedCount,
      unreadCount: result.unreadCount
    });
  } catch (error) {
    console.error("Error marking notifications as read:", error);
    res.status(500).json({ 
      error: "Unable to mark notifications as read. Please try again later." 
    });
  }
};

// Mark all notifications as read
export const markAllNotificationsRead = async (req: Request, res: Response) => {
  try {
    const user = (req as any).user;

    if (!user) {
      return res.status(401).json({ error: "User not authenticated" });
    }

    const result = await notificationService.markAllAsRead(user.id);

    res.json({ 
      success: true, 
      message: "All notifications marked as read",
      updatedCount: result.updatedCount,
      unreadCount: result.unreadCount
    });
  } catch (error) {
    console.error("Error marking all notifications as read:", error);
    res.status(500).json({ 
      error: "Unable to mark all notifications as read. Please try again later." 
    });
  }
};

// Clear notifications (supports clearing specific IDs or all)
export const clearAllNotifications = async (req: Request, res: Response) => {
  try {
    const user = (req as any).user;
    const { notificationIds } = req.body;

    if (!user) {
      return res.status(401).json({ error: "User not authenticated" });
    }

    const result = await notificationService.clearNotifications(
      user.id, 
      notificationIds && Array.isArray(notificationIds) ? notificationIds : undefined
    );

    res.json({ 
      success: true, 
      message: notificationIds ? `${result.deletedCount} notifications cleared` : "All notifications cleared",
      deletedCount: result.deletedCount,
      unreadCount: result.unreadCount
    });
  } catch (error) {
    console.error("Error clearing notifications:", error);
    res.status(500).json({ 
      error: "Unable to clear notifications. Please try again later." 
    });
  }
};

// Get unread notification count
export const getUnreadCount = async (req: Request, res: Response) => {
  try {
    const user = (req as any).user;

    if (!user) {
      return res.status(401).json({ error: "User not authenticated" });
    }

    const unreadCount = await notificationService.getUnreadCount(user.id);
    res.json({ unreadCount });
  } catch (error) {
    console.error("Error fetching unread count:", error);
    res.status(500).json({ 
      error: "Unable to load notification count. Please try again later." 
    });
  }
};

// Legacy function - now uses the notification service
export const createNotification = async (
  userId: string,
  type: string,
  title: string,
  message: string,
  severity: string = 'medium',
  relatedFileId?: string,
  relatedUserId?: string,
  metadata?: any
) => {
  try {
    const notification = await notificationService.createNotification({
      userId,
      type: type as any,
      title,
      message,
      severity: severity as any,
      relatedFileId,
      relatedUserId,
      metadata
    });

    return notification;
  } catch (error) {
    console.error("Error creating notification:", error);
    throw error;
  }
};

// Demo notification endpoint
export const sendDemoNotification = async (req: Request, res: Response) => {
  try {
    const user = (req as any).user;

    if (!user) {
      return res.status(401).json({ error: "User not authenticated" });
    }

    const notification = await notificationService.sendTestNotification(user.id, 'basic');

    res.json({ 
      success: true, 
      message: "Demo notification sent",
      notification: {
        id: notification?.id,
        title: notification?.title,
        message: notification?.message,
        type: notification?.type,
        createdAt: notification?.createdAt
      }
    });
  } catch (error) {
    console.error("Error sending demo notification:", error);
    res.status(500).json({ 
      error: "Failed to send demo notification" 
    });
  }
};

// Urgent notification endpoint
export const sendUrgentNotification = async (req: Request, res: Response) => {
  try {
    const user = (req as any).user;
    const { title, message } = req.body;

    if (!user) {
      return res.status(401).json({ error: "User not authenticated" });
    }

    const notification = await notificationService.createNotification({
      userId: user.id,
      type: 'system',
      title: title || 'Urgent Notification',
      message: message || 'This is an urgent notification',
      severity: 'critical',
      urgent: true
    });

    res.json({ 
      success: true, 
      message: "Urgent notification sent",
      notification: {
        id: notification?.id,
        title: notification?.title,
        message: notification?.message,
        type: notification?.type,
        severity: notification?.severity,
        urgent: notification?.urgent,
        createdAt: notification?.createdAt
      }
    });
  } catch (error) {
    console.error("Error sending urgent notification:", error);
    res.status(500).json({ 
      error: "Failed to send urgent notification" 
    });
  }
};

// Test realtime notification
export const testRealtimeNotification = async (req: Request, res: Response) => {
  try {
    const user = (req as any).user;
    const { type = 'basic' } = req.body;

    if (!user) {
      return res.status(401).json({ error: "User not authenticated" });
    }

    const notification = await notificationService.sendTestNotification(user.id, type);

    res.json({ 
      success: true, 
      message: "Real-time notification test triggered",
      notification: {
        id: notification?.id,
        title: notification?.title,
        message: notification?.message,
        type: notification?.type,
        urgent: notification?.urgent,
        createdAt: notification?.createdAt
      }
    });
  } catch (error) {
    console.error("Error testing real-time notification:", error);
    res.status(500).json({ 
      error: "Failed to test real-time notification" 
    });
  }
};

// Get notification statistics for the current user
export const getNotificationStats = async (req: Request, res: Response) => {
  try {
    const user = (req as any).user;

    if (!user) {
      return res.status(401).json({ error: "User not authenticated" });
    }

    const stats = await notificationService.getNotificationStats(user.id);
    res.json({ success: true, stats });
  } catch (error) {
    console.error("Error fetching notification stats:", error);
    res.status(500).json({ 
      error: "Unable to load notification statistics. Please try again later." 
    });
  }
};

// Get a specific notification by ID
export const getNotificationById = async (req: Request, res: Response) => {
  try {
    const user = (req as any).user;
    const { notificationId } = req.params;

    if (!user) {
      return res.status(401).json({ error: "User not authenticated" });
    }

    const notification = await notificationService.getNotificationById(notificationId);
    
    if (!notification) {
      return res.status(404).json({ error: "Notification not found" });
    }

    // Verify the notification belongs to the current user
    if (notification.user_id !== user.id) {
      return res.status(403).json({ error: "Access denied" });
    }

    res.json({ success: true, notification });
  } catch (error) {
    console.error("Error fetching notification by ID:", error);
    res.status(500).json({ 
      error: "Unable to load notification. Please try again later." 
    });
  }
};

// Cleanup old notifications (admin endpoint or maintenance job)
export const cleanupOldNotifications = async (req: Request, res: Response) => {
  try {
    const { daysOld = 30 } = req.body;
    
    const deletedCount = await notificationService.cleanupOldNotifications(daysOld);
    const expiredCount = await notificationService.cleanupExpiredNotifications();

    res.json({
      success: true,
      message: `Cleanup completed: ${deletedCount} old notifications and ${expiredCount} expired notifications removed`,
      deletedCount,
      expiredCount
    });
  } catch (error) {
    console.error("Error cleaning up notifications:", error);
    res.status(500).json({ 
      error: "Failed to cleanup notifications" 
    });
  }
};
