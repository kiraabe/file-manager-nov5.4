import React from "react";
import { useNavigate } from "react-router-dom";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Progress } from "@/components/ui/progress";
import {
  FiBell,
  FiAlertTriangle,
  FiCheckCircle,
  FiClock,
  FiActivity,
  FiZap,
  FiShield,
  FiUsers,
  FiHardDrive,
  FiTrendingUp,
  FiEye,
  FiExternalLink,
} from "react-icons/fi";
import { cn } from "@/lib/utils";
import { Notification } from "@/context/NotificationContext";
import { formatRelativeTime } from "@/utils/dateUtils";

interface NotificationWidgetsProps {
  notifications: Notification[];
  unreadCount: number;
  isLoading: boolean;
  onMarkAsRead: (notificationIds: string[]) => void;
  onNavigateToNotifications: () => void;
}

const notificationIcons = {
  upload: FiActivity,
  folder_created: FiActivity,
  share: FiUsers,
  storage_full: FiHardDrive,
  error: FiAlertTriangle,
  info: FiBell,
  system: FiActivity,
  security: FiShield,
  user_activity: FiUsers,
};

const severityColors = {
  low: "text-blue-600 dark:text-blue-400",
  medium: "text-yellow-600 dark:text-yellow-400",
  high: "text-orange-600 dark:text-orange-400",
  critical: "text-red-600 dark:text-red-400",
};

export const NotificationWidgets: React.FC<NotificationWidgetsProps> = ({
  notifications,
  unreadCount,
  isLoading,
  onMarkAsRead,
  onNavigateToNotifications,
}) => {
  const navigate = useNavigate();

  const handleNotificationClick = (notification: Notification) => {
    // Mark as read first
    if (!notification.isRead) {
      onMarkAsRead([notification.id]);
    }

    // Navigate based on notification type
    if (
      notification.type === "user_activity" ||
      notification.type === "security"
    ) {
      // Navigate to admin dashboard for admin-related notifications
      navigate("/admin");
    } else {
      // Navigate to main dashboard for all other notifications
      navigate("/dashboard");
    }
  };

  const recentNotifications = notifications.slice(0, 5);
  const urgentNotifications = notifications.filter(
    (n) => n.urgent && !n.isRead,
  );
  const criticalAlerts = notifications.filter(
    (n) => n.severity === "critical" && !n.isRead,
  );

  const notificationStats = React.useMemo(() => {
    const types = notifications.reduce(
      (acc, notification) => {
        acc[notification.type] = (acc[notification.type] || 0) + 1;
        return acc;
      },
      {} as Record<string, number>,
    );

    return {
      total: notifications.length,
      unread: unreadCount,
      urgent: urgentNotifications.length,
      critical: criticalAlerts.length,
      types,
    };
  }, [notifications, unreadCount, urgentNotifications, criticalAlerts]);

  if (isLoading && notifications.length === 0) {
    return (
      <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
        {[1, 2, 3].map((i) => (
          <Card key={i} className="animate-pulse">
            <CardHeader className="space-y-0 pb-2">
              <div className="h-4 bg-muted rounded w-1/2" />
            </CardHeader>
            <CardContent>
              <div className="space-y-2">
                <div className="h-8 bg-muted rounded w-1/3" />
                <div className="h-3 bg-muted rounded w-2/3" />
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Notification Stats Overview */}
      <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">
              Active Notifications
            </CardTitle>
            <FiBell className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{notificationStats.unread}</div>
            <p className="text-xs text-muted-foreground">
              {notificationStats.total} total notifications
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Urgent Alerts</CardTitle>
            <FiZap className="h-4 w-4 text-orange-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-orange-600">
              {notificationStats.urgent}
            </div>
            <p className="text-xs text-muted-foreground">
              {notificationStats.critical} critical alerts
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">System Health</CardTitle>
            <FiShield className="h-4 w-4 text-green-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-green-600">
              {criticalAlerts.length === 0 ? "Good" : "Alert"}
            </div>
            <p className="text-xs text-muted-foreground">
              {criticalAlerts.length === 0
                ? "All systems operational"
                : `${criticalAlerts.length} issues detected`}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">
              Activity Score
            </CardTitle>
            <FiTrendingUp className="h-4 w-4 text-blue-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {Math.max(0, 100 - notificationStats.unread * 5)}%
            </div>
            <p className="text-xs text-muted-foreground">
              Based on notification activity
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Urgent Notifications Alert */}
      {urgentNotifications.length > 0 && (
        <Card className="border-orange-200 bg-orange-50/50 dark:border-orange-800 dark:bg-orange-950/20">
          <CardHeader>
            <div className="flex items-center space-x-2">
              <FiZap className="h-5 w-5 text-orange-600" />
              <CardTitle className="text-orange-800 dark:text-orange-200">
                Urgent Notifications
              </CardTitle>
              <Badge variant="destructive">{urgentNotifications.length}</Badge>
            </div>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {urgentNotifications.slice(0, 3).map((notification) => {
                const Icon = notificationIcons[notification.type] || FiBell;
                return (
                  <div
                    key={notification.id}
                    className="flex items-start space-x-3 p-3 bg-white/50 dark:bg-black/20 rounded-lg border border-orange-200 dark:border-orange-800 cursor-pointer hover:bg-white/70 dark:hover:bg-black/30 transition-colors"
                    onClick={() => handleNotificationClick(notification)}
                  >
                    <Icon className="h-4 w-4 text-orange-600 mt-0.5" />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-orange-800 dark:text-orange-200">
                        {notification.title}
                      </p>
                      <p className="text-xs text-orange-600 dark:text-orange-300 mt-1">
                        {notification.message}
                      </p>
                    </div>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => onMarkAsRead([notification.id])}
                      className="h-6 w-6 p-0 text-orange-600 hover:bg-orange-100 dark:hover:bg-orange-900/50"
                    >
                      <FiCheckCircle className="h-3 w-3" />
                    </Button>
                  </div>
                );
              })}
              {urgentNotifications.length > 3 && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={onNavigateToNotifications}
                  className="w-full border-orange-200 text-orange-700 hover:bg-orange-100 dark:border-orange-800 dark:text-orange-300"
                >
                  View {urgentNotifications.length - 3} more urgent
                  notifications
                </Button>
              )}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Recent Activity Feed */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-2">
                <FiClock className="h-5 w-5 text-muted-foreground" />
                <CardTitle>Recent Activity</CardTitle>
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={onNavigateToNotifications}
              >
                <FiEye className="h-4 w-4 mr-2" />
                View All
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            <ScrollArea className="h-80 overflow-y-auto scrollbar-thin scrollbar-thumb-muted-foreground/20 scrollbar-track-transparent hover:scrollbar-thumb-muted-foreground/40">
              {recentNotifications.length === 0 ? (
                <div className="text-center py-8">
                  <FiBell className="h-8 w-8 mx-auto text-muted-foreground mb-2" />
                  <p className="text-sm text-muted-foreground">
                    No recent activity
                  </p>
                </div>
              ) : (
                <div className="space-y-3 min-h-full">
                  {recentNotifications.map((notification) => {
                    const Icon = notificationIcons[notification.type] || FiBell;
                    const severityColor = notification.severity
                      ? severityColors[notification.severity]
                      : "text-muted-foreground";

                    return (
                      <div
                        key={notification.id}
                        className={cn(
                          "flex items-start space-x-3 p-3 rounded-lg border transition-colors cursor-pointer hover:bg-accent/50",
                          !notification.isRead
                            ? "bg-primary/5 border-primary/20"
                            : "bg-muted/30 border-transparent",
                        )}
                        onClick={() => handleNotificationClick(notification)}
                      >
                        <Icon className={cn("h-4 w-4 mt-0.5", severityColor)} />
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center space-x-2 mb-1">
                            <p className="text-sm font-medium">
                              {notification.title}
                            </p>
                            {!notification.isRead && (
                              <div className="w-2 h-2 bg-primary rounded-full" />
                            )}
                          </div>
                          <p className="text-xs text-muted-foreground break-words">
                            {notification.message}
                          </p>
                          <p className="text-xs text-muted-foreground/60 mt-1">
                            {formatRelativeTime(notification.createdAt)}
                          </p>
                        </div>
                        {!notification.isRead && (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={(e) => {
                              e.stopPropagation();
                              onMarkAsRead([notification.id]);
                            }}
                            className="h-6 w-6 p-0"
                          >
                            <FiCheckCircle className="h-3 w-3" />
                          </Button>
                        )}
                      </div>
                    );
                  })}

                  {/* Scroll indicator for more content */}
                  {notifications.length > recentNotifications.length && (
                    <div className="p-3 text-center border-t border-muted/30 mt-4">
                      <p className="text-xs text-muted-foreground">
                        Showing {recentNotifications.length} of {notifications.length} notifications
                      </p>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={onNavigateToNotifications}
                        className="mt-2 text-xs"
                      >
                        <FiExternalLink className="h-3 w-3 mr-1" />
                        View all notifications
                      </Button>
                    </div>
                  )}
                </div>
              )}
            </ScrollArea>
          </CardContent>
        </Card>

        {/* Notification Types Breakdown */}
        <Card>
          <CardHeader>
            <div className="flex items-center space-x-2">
              <FiActivity className="h-5 w-5 text-muted-foreground" />
              <CardTitle>Notification Types</CardTitle>
            </div>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              {Object.entries(notificationStats.types)
                .sort(([, a], [, b]) => b - a)
                .slice(0, 6)
                .map(([type, count]) => {
                  const Icon = notificationIcons[type] || FiBell;
                  const percentage = notificationStats.total
                    ? (count / notificationStats.total) * 100
                    : 0;

                  return (
                    <div key={type} className="space-y-2">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center space-x-2">
                          <Icon className="h-4 w-4 text-muted-foreground" />
                          <span className="text-sm font-medium capitalize">
                            {type.replace("_", " ")}
                          </span>
                        </div>
                        <div className="flex items-center space-x-2">
                          <span className="text-sm text-muted-foreground">
                            {count}
                          </span>
                          <Badge variant="secondary" className="text-xs">
                            {percentage.toFixed(0)}%
                          </Badge>
                        </div>
                      </div>
                      <Progress value={percentage} className="h-2" />
                    </div>
                  );
                })}

              {Object.keys(notificationStats.types).length === 0 && (
                <div className="text-center py-4">
                  <p className="text-sm text-muted-foreground">
                    No notification data available
                  </p>
                </div>
              )}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
};
