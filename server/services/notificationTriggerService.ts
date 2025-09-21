import { models } from '../db/postgresql-init';
import { socketService } from './socketService';

interface NotificationData {
  userId: string;
  type: 'upload' | 'share' | 'folder_created' | 'storage_full' | 'storage_warning' | 'file_received' | 'system' | 'security' | 'reset' | 'readonly';
  title: string;
  message: string;
  severity?: 'low' | 'medium' | 'high' | 'critical';
  relatedFileId?: string;
  relatedUserId?: string;
  metadata?: any;
}

class NotificationTriggerService {
  
  // Helper function to format file sizes
  private formatFileSize(bytes: number): string {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  }

  private async createAndEmitNotification(data: NotificationData, urgent: boolean = false) {
    try {
      // For urgent notifications, emit immediately before DB write for fastest delivery
      const quickNotificationData = {
        id: `temp-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
        title: data.title,
        message: data.message,
        type: data.type,
        severity: data.severity || 'medium',
        isRead: false,
        createdAt: new Date(),
        urgent: urgent,
        relatedFile: data.relatedFileId ? {
          id: data.relatedFileId,
          name: data.metadata?.fileName || 'Unknown'
        } : null,
        relatedUser: data.relatedUserId ? {
          id: data.relatedUserId,
          name: data.metadata?.userName || 'Unknown'
        } : null,
        metadata: data.metadata
      };

      // Emit immediately for urgent notifications (upload, file received, storage full)
      if (urgent) {
        console.log(`🚀 URGENT: Immediately emitting ${data.type} notification for user ${data.userId}`);
        await socketService.sendNotificationToUser(data.userId, quickNotificationData);
      }

      // Create notification in database
      const notification = await models.Notification.create({
        user_id: data.userId,
        type: data.type,
        title: data.title,
        message: data.message,
        severity: data.severity || 'medium',
        related_file_id: data.relatedFileId || null,
        related_user_id: data.relatedUserId || null,
        metadata: data.metadata ? JSON.stringify(data.metadata) : null,
        is_read: false
      });

      // Update the quick notification with the real DB ID and emit again for non-urgent or as confirmation
      const finalNotificationData = {
        id: notification.id,
        title: notification.title,
        message: notification.message,
        type: notification.type,
        severity: notification.severity,
        isRead: notification.is_read,
        createdAt: notification.created_at,
        urgent: urgent,
        relatedFile: data.relatedFileId ? {
          id: data.relatedFileId,
          name: data.metadata?.fileName || 'Unknown'
        } : null,
        relatedUser: data.relatedUserId ? {
          id: data.relatedUserId,
          name: data.metadata?.userName || 'Unknown'
        } : null,
        metadata: data.metadata
      };

      // Emit with real DB ID (or for non-urgent notifications)
      if (!urgent) {
        console.log(`📡 Emitting ${data.type} notification for user ${data.userId}`);
        await socketService.sendNotificationToUser(data.userId, finalNotificationData);
      } else {
        // For urgent notifications, also send update with real ID
        console.log(`✅ Confirming ${data.type} notification with DB ID for user ${data.userId}`);
        await socketService.sendNotificationToUser(data.userId, finalNotificationData);
      }

      return notification;
    } catch (error) {
      console.error('Error creating notification:', error);
      throw error;
    }
  }

  // File upload notification - URGENT for immediate feedback
  async notifyFileUploaded(userId: string, fileId: string, fileName: string, fileSize: number) {
    console.log(`🚀 URGENT FILE UPLOAD: Creating immediate notification for user ${userId}, file: ${fileName}`);
    return this.createAndEmitNotification({
      userId,
      type: 'upload',
      title: '✅ File Uploaded Successfully',
      message: `Your file "${fileName}" (${this.formatFileSize(fileSize)}) has been uploaded successfully.`,
      severity: 'low',
      relatedFileId: fileId,
      metadata: {
        fileName,
        fileSize,
        action: 'upload',
        timestamp: new Date().toISOString()
      }
    }, true); // URGENT = true for immediate delivery
  }

  // File creation notification (different from upload - for files created within the system)
  async notifyFileCreated(userId: string, fileId: string, fileName: string, createdBy?: string) {
    return this.createAndEmitNotification({
      userId,
      type: 'upload',
      title: 'New File Created',
      message: `A new file "${fileName}" has been created in your account.`,
      severity: 'low',
      relatedFileId: fileId,
      relatedUserId: createdBy,
      metadata: {
        fileName,
        action: 'create',
        createdBy,
        userName: createdBy
      }
    });
  }

  // File sharing notification (for the sender)
  async notifyFileShared(fromUserId: string, toUserId: string, fileId: string, fileName: string, permission: string) {
    const toUser = await models.User.findByPk(toUserId);
    
    return this.createAndEmitNotification({
      userId: fromUserId,
      type: 'share',
      title: 'File Shared Successfully',
      message: `You have shared "${fileName}" with ${toUser?.name || 'another user'}.`,
      severity: 'low',
      relatedFileId: fileId,
      relatedUserId: toUserId,
      metadata: {
        fileName,
        permission,
        action: 'share_sent',
        recipientName: toUser?.name,
        userName: toUser?.name
      }
    });
  }

  // File received notification (for the recipient) - URGENT for immediate awareness
  async notifyFileReceived(fromUserId: string, toUserId: string, fileId: string, fileName: string, permission: string) {
    const fromUser = await models.User.findByPk(fromUserId);
    console.log(`🚀 URGENT FILE RECEIVED: Creating immediate notification for user ${toUserId}, file: ${fileName} from ${fromUser?.name}`);
    
    return this.createAndEmitNotification({
      userId: toUserId,
      type: 'file_received',
      title: '📨 New File Shared With You',
      message: `${fromUser?.name || 'Someone'} has shared "${fileName}" with you (${permission} access).`,
      severity: 'medium',
      relatedFileId: fileId,
      relatedUserId: fromUserId,
      metadata: {
        fileName,
        permission,
        action: 'share_received',
        senderName: fromUser?.name,
        userName: fromUser?.name,
        timestamp: new Date().toISOString()
      }
    }, true); // URGENT = true for immediate delivery
  }

  // Folder creation notification
  async notifyFolderCreated(userId: string, folderId: string, folderName: string, parentPath?: string) {
    return this.createAndEmitNotification({
      userId,
      type: 'folder_created',
      title: 'Folder Created',
      message: `Folder "${folderName}" has been created successfully.`,
      severity: 'low',
      metadata: {
        folderName,
        folderId,
        parentPath,
        action: 'folder_create'
      }
    });
  }

  // Storage full notification - URGENT for immediate action required
  async notifyStorageFull(userId: string, currentUsage: number, storageLimit: number) {
    const usagePercent = Math.round((currentUsage / storageLimit) * 100);
    console.log(`🚀 URGENT STORAGE FULL: Creating immediate notification for user ${userId}, usage: ${usagePercent}%`);
    
    return this.createAndEmitNotification({
      userId,
      type: 'storage_full',
      title: '🚨 Storage Limit Reached',
      message: `Your storage is ${usagePercent}% full (${this.formatFileSize(currentUsage)} of ${this.formatFileSize(storageLimit)}). Please delete some files or contact an administrator to increase your storage limit.`,
      severity: 'critical',
      metadata: {
        currentUsage,
        storageLimit,
        usagePercent,
        action: 'storage_full',
        timestamp: new Date().toISOString()
      }
    }, true); // URGENT = true for immediate delivery
  }

  // Storage warning notification (e.g., 80% full) - Enhanced with urgency for 90%+
  async notifyStorageWarning(userId: string, currentUsage: number, storageLimit: number, warningThreshold: number = 80) {
    const usagePercent = Math.round((currentUsage / storageLimit) * 100);
    const isUrgent = usagePercent >= 90; // 90%+ warnings are urgent
    
    if (isUrgent) {
      console.log(`🚀 URGENT STORAGE WARNING: Creating immediate notification for user ${userId}, usage: ${usagePercent}%`);
    }
    
    return this.createAndEmitNotification({
      userId,
      type: 'storage_warning',
      title: `⚠️ Storage Warning (${usagePercent}% full)`,
      message: `Your storage is ${usagePercent}% full (${this.formatFileSize(currentUsage)} of ${this.formatFileSize(storageLimit)}). Consider cleaning up files to avoid reaching your storage limit.`,
      severity: usagePercent >= 95 ? 'critical' : usagePercent >= 90 ? 'high' : 'medium',
      metadata: {
        currentUsage,
        storageLimit,
        usagePercent,
        warningThreshold,
        action: 'storage_warning',
        timestamp: new Date().toISOString()
      }
    }, isUrgent); // URGENT for 90%+ storage usage
  }

  // System notification
  async notifySystem(userId: string, title: string, message: string, severity: 'low' | 'medium' | 'high' | 'critical' = 'medium', metadata?: any) {
    return this.createAndEmitNotification({
      userId,
      type: 'system',
      title,
      message,
      severity,
      metadata: {
        ...metadata,
        action: 'system_notification'
      }
    });
  }

  // Security notification
  async notifySecurity(userId: string, title: string, message: string, severity: 'low' | 'medium' | 'high' | 'critical' = 'high', metadata?: any) {
    return this.createAndEmitNotification({
      userId,
      type: 'security',
      title,
      message,
      severity,
      metadata: {
        ...metadata,
        action: 'security_notification'
      }
    }, severity === 'critical'); // Critical security notifications are urgent
  }

  // Password reset notification
  async notifyReset(userId: string, title: string, message: string, metadata?: any) {
    return this.createAndEmitNotification({
      userId,
      type: 'reset',
      title,
      message,
      severity: 'medium',
      metadata: {
        ...metadata,
        action: 'password_reset'
      }
    });
  }

  // Read-only mode notification
  async notifyReadonly(userId: string, title: string, message: string, metadata?: any) {
    return this.createAndEmitNotification({
      userId,
      type: 'readonly',
      title,
      message,
      severity: 'medium',
      metadata: {
        ...metadata,
        action: 'readonly_mode'
      }
    });
  }

  // Enhanced storage checking with better thresholds and immediate notifications
  async checkAndNotifyStorageUsage(userId: string) {
    try {
      const user = await models.User.findByPk(userId);
      if (!user) return;

      // Calculate current storage usage
      const storageUsage = await models.File.sum('size', {
        where: { user_id: userId }
      }) || 0;

      const storageLimit = user.storage_limit;
      const usagePercent = (storageUsage / storageLimit) * 100;

      console.log(`📊 Storage check for user ${userId}: ${usagePercent.toFixed(1)}% (${this.formatFileSize(storageUsage)} / ${this.formatFileSize(storageLimit)})`);

      // Check for recent notifications to avoid spam
      const recentStorageNotifications = await models.Notification.count({
        where: {
          user_id: userId,
          type: ['storage_full', 'storage_warning'],
          created_at: {
            [models.Sequelize.Op.gte]: new Date(Date.now() - 30 * 60 * 1000) // Last 30 minutes
          }
        }
      });

      // Only send notifications if none sent recently (prevent spam)
      if (recentStorageNotifications === 0) {
        // Trigger notifications based on usage with more granular thresholds
        if (usagePercent >= 100) {
          await this.notifyStorageFull(userId, storageUsage, storageLimit);
        } else if (usagePercent >= 95) {
          await this.notifyStorageWarning(userId, storageUsage, storageLimit, 95);
        } else if (usagePercent >= 90) {
          await this.notifyStorageWarning(userId, storageUsage, storageLimit, 90);
        } else if (usagePercent >= 80) {
          await this.notifyStorageWarning(userId, storageUsage, storageLimit, 80);
        }
      } else {
        console.log(`⏭️ Skipping storage notification for user ${userId} - notification sent recently`);
      }

      return { storageUsage, storageLimit, usagePercent };
    } catch (error) {
      console.error('Error checking storage usage:', error);
      throw error;
    }
  }

  // Batch notification for multiple users (optimized for performance)
  async notifyMultipleUsers(userIds: string[], notificationData: Omit<NotificationData, 'userId'>, urgent: boolean = false) {
    try {
      const promises = userIds.map(userId => 
        this.createAndEmitNotification({ ...notificationData, userId }, urgent)
      );
      
      return await Promise.all(promises);
    } catch (error) {
      console.error('Error creating batch notifications:', error);
      throw error;
    }
  }
}

export const notificationTriggerService = new NotificationTriggerService();
