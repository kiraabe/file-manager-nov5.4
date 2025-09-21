import { models } from '../db/postgresql-init';
import { socketService } from './socketService';
import { Op } from 'sequelize';

interface CreateNotificationOptions {
  userId: string;
  type: 'upload' | 'share' | 'folder_created' | 'download' | 'error' | 'info' | 'warning' | 'success' | 'file_received' | 'storage_warning' | 'storage_full' | 'system' | 'security' | 'user_activity' | 'reset' | 'readonly';
  title: string;
  message: string;
  severity?: 'low' | 'medium' | 'high' | 'critical';
  urgent?: boolean;
  relatedFileId?: string;
  relatedUserId?: string;
  metadata?: Record<string, any>;
  expiresAt?: Date;
}

interface NotificationFilters {
  userId: string;
  type?: string;
  unreadOnly?: boolean;
  urgent?: boolean;
  severity?: string;
  startDate?: Date;
  endDate?: Date;
  limit?: number;
  offset?: number;
}

class NotificationService {

  /**
   * Create a new notification and broadcast it in real-time
   */
  async createNotification(options: CreateNotificationOptions) {
    try {
      // Create notification in database
      const notification = await models.Notification.create({
        user_id: options.userId,
        type: options.type,
        title: options.title,
        message: options.message,
        severity: options.severity || 'medium',
        urgent: options.urgent || false,
        related_file_id: options.relatedFileId || null,
        related_user_id: options.relatedUserId || null,
        metadata: options.metadata ? JSON.stringify(options.metadata) : null,
        expires_at: options.expiresAt || null,
        is_read: false
      });

      // Fetch related data for complete notification object
      const completeNotification = await this.getNotificationById(notification.id);

      // Broadcast real-time notification
      if (completeNotification) {
        await this.broadcastNotification(completeNotification);
      }

      console.log(`📨 Created ${options.urgent ? 'URGENT ' : ''}${options.type} notification for user ${options.userId}: ${options.title}`);
      
      return completeNotification;
    } catch (error) {
      console.error('Error creating notification:', error);
      throw error;
    }
  }

  /**
   * Get notification by ID with related data
   */
  async getNotificationById(notificationId: string) {
    try {
      const notification = await models.Notification.findByPk(notificationId, {
        include: [
          {
            model: models.File,
            as: 'related_file',
            required: false,
            attributes: ['id', 'name', 'size', 'mime_type']
          },
          {
            model: models.User,
            as: 'related_user',
            required: false,
            attributes: ['id', 'name', 'email']
          }
        ]
      });

      if (!notification) return null;

      return this.formatNotificationForFrontend(notification);
    } catch (error) {
      console.error('Error fetching notification by ID:', error);
      throw error;
    }
  }

  /**
   * Get notifications for a user with advanced filtering
   */
  async getNotifications(filters: NotificationFilters) {
    try {
      const whereClause: any = { user_id: filters.userId };

      // Apply filters
      if (filters.type) {
        whereClause.type = filters.type;
      }

      if (filters.unreadOnly) {
        whereClause.is_read = false;
      }

      if (filters.urgent !== undefined) {
        whereClause.urgent = filters.urgent;
      }

      if (filters.severity) {
        whereClause.severity = filters.severity;
      }

      if (filters.startDate || filters.endDate) {
        whereClause.created_at = {};
        if (filters.startDate) {
          whereClause.created_at[Op.gte] = filters.startDate;
        }
        if (filters.endDate) {
          whereClause.created_at[Op.lte] = filters.endDate;
        }
      }

      // Remove expired notifications before fetching
      await this.cleanupExpiredNotifications();

      const { count, rows } = await models.Notification.findAndCountAll({
        where: whereClause,
        limit: filters.limit || 50,
        offset: filters.offset || 0,
        order: [['created_at', 'DESC']],
        include: [
          {
            model: models.File,
            as: 'related_file',
            required: false,
            attributes: ['id', 'name', 'size', 'mime_type']
          },
          {
            model: models.User,
            as: 'related_user',
            required: false,
            attributes: ['id', 'name', 'email']
          }
        ]
      });

      const formattedNotifications = rows.map(notification => 
        this.formatNotificationForFrontend(notification)
      );

      // Get unread count
      const unreadCount = await this.getUnreadCount(filters.userId);

      return {
        notifications: formattedNotifications,
        total: count,
        unreadCount,
        hasMore: (filters.offset || 0) + (filters.limit || 50) < count
      };
    } catch (error) {
      console.error('Error fetching notifications:', error);
      throw error;
    }
  }

  /**
   * Get unread notification count for a user
   */
  async getUnreadCount(userId: string): Promise<number> {
    try {
      return await models.Notification.count({
        where: {
          user_id: userId,
          is_read: false,
          [Op.or]: [
            { expires_at: null },
            { expires_at: { [Op.gt]: new Date() } }
          ]
        }
      });
    } catch (error) {
      console.error('Error getting unread count:', error);
      return 0;
    }
  }

  /**
   * Mark notifications as read
   */
  async markAsRead(userId: string, notificationIds: string[]) {
    try {
      const [updatedCount] = await models.Notification.update(
        { is_read: true },
        {
          where: {
            id: { [Op.in]: notificationIds },
            user_id: userId
          }
        }
      );

      // Broadcast read status update
      if (updatedCount > 0) {
        const unreadCount = await this.getUnreadCount(userId);
        
        notificationIds.forEach(notificationId => {
          socketService.getIO()?.to(`user:${userId}`).emit('notification_read', { notificationId });
        });

        socketService.getIO()?.to(`user:${userId}`).emit('unread_count', { count: unreadCount });
      }

      return { updatedCount, unreadCount: await this.getUnreadCount(userId) };
    } catch (error) {
      console.error('Error marking notifications as read:', error);
      throw error;
    }
  }

  /**
   * Mark all notifications as read for a user
   */
  async markAllAsRead(userId: string) {
    try {
      const [updatedCount] = await models.Notification.update(
        { is_read: true },
        {
          where: {
            user_id: userId,
            is_read: false
          }
        }
      );

      // Broadcast all read update
      if (updatedCount > 0) {
        socketService.getIO()?.to(`user:${userId}`).emit('all_notifications_read');
        socketService.getIO()?.to(`user:${userId}`).emit('unread_count', { count: 0 });
      }

      return { updatedCount, unreadCount: 0 };
    } catch (error) {
      console.error('Error marking all notifications as read:', error);
      throw error;
    }
  }

  /**
   * Clear (delete) notifications for a user
   */
  async clearNotifications(userId: string, notificationIds?: string[]) {
    try {
      const whereClause: any = { user_id: userId };

      if (notificationIds && notificationIds.length > 0) {
        whereClause.id = { [Op.in]: notificationIds };
      }

      const deletedCount = await models.Notification.destroy({
        where: whereClause
      });

      // Broadcast unread count update
      const unreadCount = await this.getUnreadCount(userId);
      socketService.getIO()?.to(`user:${userId}`).emit('unread_count', { count: unreadCount });

      return { deletedCount, unreadCount };
    } catch (error) {
      console.error('Error clearing notifications:', error);
      throw error;
    }
  }

  /**
   * Get notification statistics for a user
   */
  async getNotificationStats(userId: string) {
    try {
      const stats = await models.Notification.findAll({
        where: { user_id: userId },
        attributes: [
          'type',
          'severity',
          [models.sequelize.fn('COUNT', models.sequelize.col('id')), 'count'],
          [models.sequelize.fn('SUM', models.sequelize.literal('CASE WHEN is_read = false THEN 1 ELSE 0 END')), 'unread_count']
        ],
        group: ['type', 'severity'],
        raw: true
      });

      const totalNotifications = await models.Notification.count({
        where: { user_id: userId }
      });

      const unreadTotal = await this.getUnreadCount(userId);

      const urgentCount = await models.Notification.count({
        where: {
          user_id: userId,
          urgent: true,
          is_read: false
        }
      });

      return {
        total: totalNotifications,
        unread: unreadTotal,
        urgent: urgentCount,
        byType: stats.reduce((acc: any, stat: any) => {
          const key = `${stat.type}_${stat.severity}`;
          acc[key] = {
            type: stat.type,
            severity: stat.severity,
            total: parseInt(stat.count),
            unread: parseInt(stat.unread_count)
          };
          return acc;
        }, {}),
        byTypeSimple: stats.reduce((acc: any, stat: any) => {
          if (!acc[stat.type]) {
            acc[stat.type] = { total: 0, unread: 0 };
          }
          acc[stat.type].total += parseInt(stat.count);
          acc[stat.type].unread += parseInt(stat.unread_count);
          return acc;
        }, {})
      };
    } catch (error) {
      console.error('Error getting notification stats:', error);
      throw error;
    }
  }

  /**
   * Broadcast notification to user via WebSocket
   */
  private async broadcastNotification(notification: any) {
    try {
      const isUrgent = notification.urgent || 
        notification.type === 'upload' ||
        notification.type === 'file_received' ||
        notification.type === 'storage_full' ||
        notification.severity === 'critical';

      // Send notification with priority flag
      await socketService.sendNotificationToUser(notification.user_id, {
        ...notification,
        priority: isUrgent ? 'high' : 'normal',
        deliveredAt: new Date().toISOString()
      });

      console.log(`📡 Broadcasted ${isUrgent ? 'URGENT ' : ''}notification ${notification.id} to user ${notification.user_id}`);
    } catch (error) {
      console.error('Error broadcasting notification:', error);
    }
  }

  /**
   * Format notification for frontend consumption
   */
  private formatNotificationForFrontend(notification: any) {
    return {
      id: notification.id,
      title: notification.title,
      message: notification.message,
      type: notification.type,
      severity: notification.severity,
      urgent: notification.urgent,
      isRead: notification.is_read,
      createdAt: notification.created_at,
      updatedAt: notification.updated_at,
      expiresAt: notification.expires_at,
      relatedFile: notification.related_file ? {
        id: notification.related_file.id,
        name: notification.related_file.name,
        size: notification.related_file.size,
        mimeType: notification.related_file.mime_type
      } : null,
      relatedUser: notification.related_user ? {
        id: notification.related_user.id,
        name: notification.related_user.name,
        email: notification.related_user.email
      } : null,
      metadata: notification.metadata ? JSON.parse(notification.metadata) : null
    };
  }

  /**
   * Clean up expired notifications
   */
  async cleanupExpiredNotifications() {
    try {
      const deletedCount = await models.Notification.destroy({
        where: {
          expires_at: {
            [Op.lt]: new Date()
          }
        }
      });

      if (deletedCount > 0) {
        console.log(`🧹 Cleaned up ${deletedCount} expired notifications`);
      }

      return deletedCount;
    } catch (error) {
      console.error('Error cleaning up expired notifications:', error);
      return 0;
    }
  }

  /**
   * Clean up old read notifications (older than specified days)
   */
  async cleanupOldNotifications(daysOld: number = 30) {
    try {
      const cutoffDate = new Date();
      cutoffDate.setDate(cutoffDate.getDate() - daysOld);

      const deletedCount = await models.Notification.destroy({
        where: {
          is_read: true,
          created_at: {
            [Op.lt]: cutoffDate
          }
        }
      });

      if (deletedCount > 0) {
        console.log(`🧹 Cleaned up ${deletedCount} old read notifications (older than ${daysOld} days)`);
      }

      return deletedCount;
    } catch (error) {
      console.error('Error cleaning up old notifications:', error);
      return 0;
    }
  }

  /**
   * Send test notification for debugging
   */
  async sendTestNotification(userId: string, type: 'basic' | 'urgent' | 'file_upload' | 'file_share' | 'storage_warning' = 'basic') {
    const testNotifications = {
      basic: {
        type: 'info' as const,
        title: '🧪 Test Notification',
        message: 'This is a test notification to verify the system is working correctly.',
        severity: 'low' as const,
        urgent: false
      },
      urgent: {
        type: 'system' as const,
        title: '🚨 Urgent Test Notification',
        message: 'This is an urgent test notification with high priority delivery.',
        severity: 'critical' as const,
        urgent: true
      },
      file_upload: {
        type: 'upload' as const,
        title: '✅ Test File Upload',
        message: 'Test file "example.pdf" (2.5 MB) has been uploaded successfully.',
        severity: 'low' as const,
        urgent: true,
        metadata: {
          fileName: 'example.pdf',
          fileSize: 2621440,
          action: 'upload'
        }
      },
      file_share: {
        type: 'file_received' as const,
        title: '📨 Test File Shared',
        message: 'Test User has shared "document.docx" with you (read access).',
        severity: 'medium' as const,
        urgent: true,
        metadata: {
          fileName: 'document.docx',
          permission: 'read',
          senderName: 'Test User'
        }
      },
      storage_warning: {
        type: 'storage_warning' as const,
        title: '⚠️ Test Storage Warning',
        message: 'Your storage is 85% full. Consider cleaning up files to avoid reaching your storage limit.',
        severity: 'high' as const,
        urgent: false,
        metadata: {
          usagePercent: 85,
          action: 'storage_warning'
        }
      }
    };

    const testConfig = testNotifications[type];
    
    return await this.createNotification({
      userId,
      ...testConfig
    });
  }
}

export const notificationService = new NotificationService();
