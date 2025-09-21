import { Server as HttpServer } from 'http';
import { Server as SocketIOServer, Socket } from 'socket.io';
import jwt from 'jsonwebtoken';
import { models } from '../db/connection';

interface AuthenticatedSocket extends Socket {
  userId?: string;
  userRole?: string;
}

class SocketService {
  private io: SocketIOServer | null = null;
  private connectedUsers = new Map<string, Set<string>>(); // userId -> Set of socketIds

  initialize(httpServer: HttpServer) {
    // Ensure we have a proper HTTP server instance
    if (!httpServer || typeof httpServer.listen !== 'function') {
      throw new Error('Invalid HTTP server instance provided to Socket.IO');
    }

    this.io = new SocketIOServer(httpServer, {
      cors: {
        origin: process.env.FRONTEND_URL || "http://localhost:8080",
        methods: ["GET", "POST"],
        credentials: true
      },
      transports: ['websocket', 'polling']
    });

    this.io.use(this.authenticateSocket.bind(this));
    this.io.on('connection', this.handleConnection.bind(this));

    console.log('✅ Socket.IO server initialized');
    return this.io;
  }

  private async authenticateSocket(socket: AuthenticatedSocket, next: (err?: Error) => void) {
    try {
      const token = socket.handshake.auth.token || socket.handshake.headers.authorization?.replace('Bearer ', '');
      
      if (!token) {
        return next(new Error('Authentication token required'));
      }

      const decoded = jwt.verify(token, process.env.JWT_SECRET || 'fallback-secret') as any;
      
      // Verify user exists and is active
      const user = await models.User.findOne({
        where: { id: decoded.userId, status: 'active' }
      });

      if (!user) {
        return next(new Error('User not found or inactive'));
      }

      socket.userId = user.id;
      socket.userRole = user.role;
      next();
    } catch (error) {
      console.error('Socket authentication error:', error);
      next(new Error('Invalid authentication token'));
    }
  }

  private handleConnection(socket: AuthenticatedSocket) {
    const userId = socket.userId!;
    console.log(`📱 User ${userId} connected via Socket.IO (${socket.id})`);

    // Join user-specific room
    socket.join(`user:${userId}`);

    // Track connected user
    if (!this.connectedUsers.has(userId)) {
      this.connectedUsers.set(userId, new Set());
    }
    this.connectedUsers.get(userId)!.add(socket.id);

    // Handle disconnection
    socket.on('disconnect', () => {
      console.log(`📱 User ${userId} disconnected (${socket.id})`);
      
      const userSockets = this.connectedUsers.get(userId);
      if (userSockets) {
        userSockets.delete(socket.id);
        if (userSockets.size === 0) {
          this.connectedUsers.delete(userId);
        }
      }
    });

    // Handle mark notification as read
    socket.on('mark_notification_read', async (data) => {
      try {
        const { notificationId } = data;
        await models.Notification.update(
          { is_read: true },
          { where: { id: notificationId, user_id: userId } }
        );

        // Broadcast to all user's connected sockets
        this.io?.to(`user:${userId}`).emit('notification_read', { notificationId });
      } catch (error) {
        console.error('Error marking notification as read:', error);
        socket.emit('error', { message: 'Failed to mark notification as read' });
      }
    });

    // Handle mark all notifications as read
    socket.on('mark_all_notifications_read', async () => {
      try {
        await models.Notification.update(
          { is_read: true },
          { where: { user_id: userId, is_read: false } }
        );

        // Broadcast to all user's connected sockets
        this.io?.to(`user:${userId}`).emit('all_notifications_read');
      } catch (error) {
        console.error('Error marking all notifications as read:', error);
        socket.emit('error', { message: 'Failed to mark all notifications as read' });
      }
    });

    // Handle request for unread count
    socket.on('get_unread_count', async () => {
      try {
        const unreadCount = await models.Notification.count({
          where: { user_id: userId, is_read: false }
        });

        socket.emit('unread_count', { count: unreadCount });
      } catch (error) {
        console.error('Error getting unread count:', error);
        socket.emit('error', { message: 'Failed to get unread count' });
      }
    });

    // Send current unread count on connection
    this.sendUnreadCount(userId);
  }

  // Public methods for sending notifications with priority handling
  async sendNotificationToUser(userId: string, notification: any) {
    if (!this.io) {
      console.warn('Socket.IO not initialized');
      return;
    }

    const isUrgent = notification.urgent ||
      notification.type === 'upload' ||
      notification.type === 'file_received' ||
      notification.type === 'storage_full' ||
      notification.severity === 'critical';

    if (isUrgent) {
      console.log(`🚀 PRIORITY: Sending urgent ${notification.type} notification to user ${userId}`);
    }

    // Send to all user's connected devices with priority flag
    this.io.to(`user:${userId}`).emit('notification', {
      ...notification,
      priority: isUrgent ? 'high' : 'normal',
      deliveredAt: new Date().toISOString()
    });

    // Also update unread count immediately
    this.sendUnreadCount(userId);

    // For urgent notifications, also emit a special urgent event
    if (isUrgent) {
      this.io.to(`user:${userId}`).emit('urgent_notification', {
        ...notification,
        deliveredAt: new Date().toISOString()
      });
    }
  }

  async sendNotificationToAllUsers(notification: any, excludeUserId?: string) {
    if (!this.io) {
      console.warn('Socket.IO not initialized');
      return;
    }

    for (const [userId] of this.connectedUsers) {
      if (excludeUserId && userId === excludeUserId) continue;
      this.io.to(`user:${userId}`).emit('notification', notification);
    }
  }

  async sendUnreadCount(userId: string) {
    if (!this.io) return;

    try {
      const unreadCount = await models.Notification.count({
        where: { user_id: userId, is_read: false }
      });

      this.io.to(`user:${userId}`).emit('unread_count', { count: unreadCount });
    } catch (error) {
      console.error('Error sending unread count:', error);
    }
  }

  // Get connected users
  getConnectedUsers(): string[] {
    return Array.from(this.connectedUsers.keys());
  }

  isUserConnected(userId: string): boolean {
    return this.connectedUsers.has(userId) && this.connectedUsers.get(userId)!.size > 0;
  }

  // Get Socket.IO instance for external use
  getIO(): SocketIOServer | null {
    return this.io;
  }
}

export const socketService = new SocketService();
