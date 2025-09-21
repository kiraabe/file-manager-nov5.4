import React from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "./button";
import { Badge } from "./badge";
import { ScrollArea } from "./scroll-area";
import { Separator } from "./separator";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "./dropdown-menu";
import {
  FiBell,
  FiCheck,
  FiCheckCircle,
  FiTrash2,
  FiRefreshCw,
  FiUpload,
  FiFolderPlus,
  FiShare2,
  FiHardDrive,
  FiAlertTriangle,
  FiInfo,
  FiShield,
  FiActivity,
  FiUsers,
  FiWifiOff,
  FiWifi,
  FiXCircle,
  FiDownload,
} from "react-icons/fi";
import { cn } from "@/lib/utils";
import { Notification } from "@/context/NotificationContext";
import { formatRelativeTime } from "@/utils/dateUtils";

interface NotificationPanelProps {
  notifications: Notification[];
  unreadCount: number;
  isLoading: boolean;
  isConnected: boolean;
  onMarkAsRead: (notificationIds: string[]) => void;
  onMarkAllAsRead: () => void;
  onClearAll: () => void;
  onRefresh: () => void;
}

const notificationIcons = {
  upload: FiUpload,
  download: FiDownload,
  folder_created: FiFolderPlus,
  share: FiShare2,
  storage_full: FiHardDrive,
  error: FiXCircle,
  info: FiInfo,
  success: FiCheckCircle,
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

const notificationTypeColors = {
  // Success states - Green tones
  upload: "text-green-600 dark:text-green-400",
  download: "text-green-600 dark:text-green-400",
  folder_created: "text-green-600 dark:text-green-400",
  share: "text-blue-600 dark:text-blue-400",
  success: "text-green-600 dark:text-green-400",

  // Error states - Red tones
  error: "text-red-600 dark:text-red-400",
  storage_full: "text-red-600 dark:text-red-400",

  // Warning states - Orange/Yellow tones
  security: "text-orange-600 dark:text-orange-400",
  system: "text-yellow-600 dark:text-yellow-400",

  // Info states - Blue tones
  info: "text-blue-600 dark:text-blue-400",
  user_activity: "text-purple-600 dark:text-purple-400",
};

const notificationBackgroundColors = {
  // Success states
  upload: "bg-green-50 dark:bg-green-950/20 border-l-green-500",
  download: "bg-green-50 dark:bg-green-950/20 border-l-green-500",
  folder_created: "bg-green-50 dark:bg-green-950/20 border-l-green-500",
  share: "bg-blue-50 dark:bg-blue-950/20 border-l-blue-500",
  success: "bg-green-50 dark:bg-green-950/20 border-l-green-500",

  // Error states
  error: "bg-red-50 dark:bg-red-950/20 border-l-red-500",
  storage_full: "bg-red-50 dark:bg-red-950/20 border-l-red-500",

  // Warning states
  security: "bg-orange-50 dark:bg-orange-950/20 border-l-orange-500",
  system: "bg-yellow-50 dark:bg-yellow-950/20 border-l-yellow-500",

  // Info states
  info: "bg-blue-50 dark:bg-blue-950/20 border-l-blue-500",
  user_activity: "bg-purple-50 dark:bg-purple-950/20 border-l-purple-500",
};

export const NotificationPanel: React.FC<NotificationPanelProps> = ({
  notifications,
  unreadCount,
  isLoading,
  isConnected,
  onMarkAsRead,
  onMarkAllAsRead,
  onClearAll,
  onRefresh,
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

  // Calculate notification type counts for badge styling
  const hasErrorNotifications = notifications.some(
    (n) => !n.isRead && (n.type === "error" || n.severity === "critical"),
  );
  const hasSuccessNotifications = notifications.some(
    (n) =>
      !n.isRead &&
      (n.type === "success" || n.type === "upload" || n.type === "download"),
  );

  const getBadgeStyle = () => {
    if (hasErrorNotifications) {
      return "bg-red-500 text-white border-red-600 shadow-red-500/30 shadow-lg animate-pulse";
    }
    if (hasSuccessNotifications) {
      return "bg-green-500 text-white border-green-600 shadow-green-500/30 shadow-lg animate-pulse";
    }
    return "bg-blue-500 text-white border-blue-600 shadow-blue-500/30 shadow-md animate-pulse";
  };
  const groupedNotifications = React.useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);

    const weekAgo = new Date(today);
    weekAgo.setDate(weekAgo.getDate() - 7);

    const groups = {
      today: [] as Notification[],
      yesterday: [] as Notification[],
      thisWeek: [] as Notification[],
      older: [] as Notification[],
    };

    notifications.forEach((notification) => {
      // Validate notification date before processing
      if (
        !notification.createdAt ||
        !(notification.createdAt instanceof Date) ||
        isNaN(notification.createdAt.getTime())
      ) {
        console.warn(
          "Invalid notification date for grouping:",
          notification.createdAt,
          "ID:",
          notification.id,
        );
        // Skip this notification or put it in "older" group
        groups.older.push(notification);
        return;
      }

      const notificationDate = new Date(notification.createdAt);
      notificationDate.setHours(0, 0, 0, 0);

      if (notificationDate.getTime() === today.getTime()) {
        groups.today.push(notification);
      } else if (notificationDate.getTime() === yesterday.getTime()) {
        groups.yesterday.push(notification);
      } else if (notificationDate >= weekAgo) {
        groups.thisWeek.push(notification);
      } else {
        groups.older.push(notification);
      }
    });

    return groups;
  }, [notifications]);

  const renderNotificationGroup = (
    title: string,
    notifications: Notification[],
  ) => {
    if (notifications.length === 0) return null;

    return (
      <div className="space-y-1">
        <div className="px-3 py-1">
          <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
            {title}
          </h4>
        </div>
        {notifications.map((notification) => {
          const Icon = notificationIcons[notification.type] || FiBell;
          const severityColor = notification.severity
            ? severityColors[notification.severity]
            : "text-muted-foreground";

          const typeColor =
            notificationTypeColors[notification.type] ||
            "text-muted-foreground";
          const backgroundColor =
            notificationBackgroundColors[notification.type] ||
            "bg-muted/10 border-l-muted";

          return (
            <div
              key={notification.id}
              className={cn(
                "group p-3 mx-2 rounded-lg cursor-pointer relative border-l-2 transition-all duration-200",
                !notification.isRead
                  ? cn(backgroundColor, "hover:opacity-90")
                  : "bg-muted/20 border-l-muted hover:bg-muted/30",
                notification.urgent && "ring-1 ring-primary/30 shadow-sm",
              )}
              onClick={() => handleNotificationClick(notification)}
            >
              <div className="flex items-start space-x-3">
                <div className="flex-shrink-0 mt-0.5">
                  <Icon
                    className={cn(
                      "h-4 w-4",
                      notification.severity ? severityColor : typeColor,
                    )}
                  />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center space-x-2 mb-1">
                    <p className="text-sm font-medium truncate">
                      {notification.title}
                    </p>
                    {!notification.isRead && (
                      <div className="w-2 h-2 bg-primary rounded-full flex-shrink-0" />
                    )}
                    {notification.urgent && (
                      <Badge className="h-4 text-xs px-1 bg-red-100 text-red-800 border-red-200 dark:bg-red-900/30 dark:text-red-200 dark:border-red-800 animate-pulse">
                        URGENT
                      </Badge>
                    )}
                    {notification.severity && (
                      <Badge
                        className={cn(
                          "h-4 text-xs px-1 capitalize",
                          notification.severity === "critical" &&
                            "bg-red-100 text-red-800 border-red-200 dark:bg-red-900/30 dark:text-red-200 dark:border-red-800",
                          notification.severity === "high" &&
                            "bg-orange-100 text-orange-800 border-orange-200 dark:bg-orange-900/30 dark:text-orange-200 dark:border-orange-800",
                          notification.severity === "medium" &&
                            "bg-yellow-100 text-yellow-800 border-yellow-200 dark:bg-yellow-900/30 dark:text-yellow-200 dark:border-yellow-800",
                          notification.severity === "low" &&
                            "bg-blue-100 text-blue-800 border-blue-200 dark:bg-blue-900/30 dark:text-blue-200 dark:border-blue-800",
                        )}
                      >
                        {notification.severity}
                      </Badge>
                    )}
                  </div>
                  <p className="text-sm text-muted-foreground break-words leading-relaxed">
                    {notification.message}
                  </p>
                  {(notification.relatedFile || notification.relatedUser) && (
                    <div className="mt-2 text-xs text-muted-foreground">
                      {notification.relatedFile && (
                        <span>File: {notification.relatedFile.name}</span>
                      )}
                      {notification.relatedFile && notification.relatedUser && (
                        <span> • </span>
                      )}
                      {notification.relatedUser && (
                        <span>User: {notification.relatedUser.name}</span>
                      )}
                    </div>
                  )}
                  <div className="flex items-center justify-end mt-2">
                    {!notification.isRead && (
                      <Button
                        variant="ghost"
                        size="sm"
                        className="opacity-0 group-hover:opacity-100 h-6 w-6 p-0 transition-opacity"
                        onClick={(e) => {
                          e.stopPropagation();
                          onMarkAsRead([notification.id]);
                        }}
                      >
                        <FiCheck className="h-3 w-3" />
                      </Button>
                    )}
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    );
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="sm" className="relative">
          <FiBell className="h-5 w-5" />
          {unreadCount > 0 && (
            <Badge
              className={`absolute -top-1 -right-1 h-5 w-5 rounded-full p-0 text-xs flex items-center justify-center ${getBadgeStyle()}`}
            >
              {unreadCount > 99 ? "99+" : unreadCount}
            </Badge>
          )}
          {!isConnected && (
            <div className="absolute -bottom-1 -right-1 w-3 h-3 bg-red-500 rounded-full border-2 border-background animate-pulse shadow-red-500/50 shadow-lg" />
          )}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-96 p-0">
        <div className="p-3 border-b">
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center space-x-2">
              <h4 className="font-semibold text-sm">Notifications</h4>
              {!isConnected && (
                <div className="flex items-center space-x-1 text-xs text-red-600 bg-red-50 dark:bg-red-950/30 px-2 py-1 rounded-full border border-red-200 dark:border-red-800">
                  <FiWifiOff className="h-3 w-3 animate-pulse" />
                  <span className="font-medium">Offline</span>
                </div>
              )}
              {isConnected && (
                <div className="flex items-center space-x-1 text-xs text-green-600 bg-green-50 dark:bg-green-950/30 px-2 py-1 rounded-full border border-green-200 dark:border-green-800">
                  <FiWifi className="h-3 w-3" />
                  <span className="font-medium">Live</span>
                </div>
              )}
            </div>
            <div className="flex items-center space-x-1">
              <Button
                variant="ghost"
                size="sm"
                onClick={onRefresh}
                disabled={isLoading}
                className="h-6 w-6 p-0"
              >
                <FiRefreshCw
                  className={cn("h-3 w-3", isLoading && "animate-spin")}
                />
              </Button>
            </div>
          </div>

          {notifications.length > 0 && (
            <div className="flex items-center space-x-2">
              {unreadCount > 0 && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={onMarkAllAsRead}
                  disabled={isLoading}
                  className="text-xs h-6"
                >
                  <FiCheckCircle className="h-3 w-3 mr-1" />
                  Mark all read
                </Button>
              )}
              <Button
                variant="ghost"
                size="sm"
                onClick={onClearAll}
                disabled={isLoading}
                className="text-xs h-6 text-destructive hover:text-destructive"
              >
                <FiTrash2 className="h-3 w-3 mr-1" />
                Clear all
              </Button>
            </div>
          )}
        </div>

        <ScrollArea className="h-96 max-h-96 overflow-y-auto scrollbar-thin scrollbar-thumb-muted-foreground/20 scrollbar-track-transparent hover:scrollbar-thumb-muted-foreground/40">
          {isLoading && notifications.length === 0 ? (
            <div className="p-4 space-y-2 animate-pulse">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-16 bg-muted rounded mx-2" />
              ))}
            </div>
          ) : notifications.length === 0 ? (
            <div className="p-8 text-center">
              <FiBell className="h-12 w-12 mx-auto text-muted-foreground mb-2" />
              <p className="text-sm text-muted-foreground">No notifications</p>
            </div>
          ) : (
            <div className="py-2 space-y-4 min-h-full">
              {renderNotificationGroup("Today", groupedNotifications.today)}
              {renderNotificationGroup(
                "Yesterday",
                groupedNotifications.yesterday,
              )}
              {renderNotificationGroup(
                "This Week",
                groupedNotifications.thisWeek,
              )}
              {renderNotificationGroup("Older", groupedNotifications.older)}

              {/* Scroll indicator for more content */}
              {notifications.length > 5 && (
                <div className="p-3 text-center border-t border-muted/30">
                  <p className="text-xs text-muted-foreground">
                    {notifications.length} total • Scroll to see more
                  </p>
                </div>
              )}
            </div>
          )}
        </ScrollArea>
      </DropdownMenuContent>
    </DropdownMenu>
  );
};
