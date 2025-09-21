import React, { useState, useEffect, useRef } from "react";
import { 
  FiBell, 
  FiCheck, 
  FiCheckCircle, 
  FiTrash2, 
  FiRefreshCw,
  FiX,
  FiAlertTriangle,
  FiInfo,
  FiUpload,
  FiShare2,
  FiFolderPlus,
  FiHardDrive,
  FiShield,
  FiUser,
  FiSettings,
  FiEye,
  FiExternalLink
} from "react-icons/fi";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuLabel,
} from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Skeleton } from "@/components/ui/skeleton";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { useNotifications, Notification } from "@/context/NotificationContext";
import { NotificationBadge } from "./notification-badge";
import { formatRelativeTime } from "@/utils/dateUtils";

interface NotificationDropdownProps {
  className?: string;
  onNotificationClick?: (notification: Notification) => void;
  showHeader?: boolean;
  showActions?: boolean;
  size?: "sm" | "md" | "lg";
  scrollHeight?: "sm" | "md" | "lg" | "xl";
}

const notificationIcons = {
  upload: FiUpload,
  share: FiShare2,
  folder_created: FiFolderPlus,
  download: FiUpload,
  error: FiAlertTriangle,
  info: FiInfo,
  warning: FiAlertTriangle,
  success: FiCheckCircle,
  file_received: FiShare2,
  storage_warning: FiHardDrive,
  storage_full: FiHardDrive,
  system: FiSettings,
  security: FiShield,
  user_activity: FiUser,
  reset: FiSettings,
  readonly: FiEye,
};

const severityColors = {
  low: "text-blue-600 dark:text-blue-400",
  medium: "text-yellow-600 dark:text-yellow-400", 
  high: "text-orange-600 dark:text-orange-400",
  critical: "text-red-600 dark:text-red-400",
};

const typeColors = {
  upload: "text-green-600 dark:text-green-400",
  share: "text-blue-600 dark:text-blue-400",
  folder_created: "text-purple-600 dark:text-purple-400",
  file_received: "text-indigo-600 dark:text-indigo-400",
  storage_warning: "text-orange-600 dark:text-orange-400",
  storage_full: "text-red-600 dark:text-red-400",
  system: "text-gray-600 dark:text-gray-400",
  security: "text-red-600 dark:text-red-400",
  error: "text-red-600 dark:text-red-400",
  success: "text-green-600 dark:text-green-400",
  info: "text-blue-600 dark:text-blue-400",
  warning: "text-orange-600 dark:text-orange-400",
  user_activity: "text-purple-600 dark:text-purple-400",
  reset: "text-yellow-600 dark:text-yellow-400",
  readonly: "text-gray-600 dark:text-gray-400",
};

export const NotificationDropdown: React.FC<NotificationDropdownProps> = ({
  className,
  onNotificationClick,
  showHeader = true,
  showActions = true,
  size = "md",
  scrollHeight = "md"
}) => {
  const {
    notifications,
    unreadCount,
    isLoading,
    markAsRead,
    markAllAsRead,
    clearAll,
    refreshNotifications,
    isConnected
  } = useNotifications();

  const [isOpen, setIsOpen] = useState(false);
  const [loadingActions, setLoadingActions] = useState<Set<string>>(new Set());
  const scrollRef = useRef<HTMLDivElement>(null);

  // Auto-refresh when dropdown opens
  useEffect(() => {
    if (isOpen && isConnected) {
      refreshNotifications();
    }
  }, [isOpen, isConnected, refreshNotifications]);

  const handleMarkAsRead = async (notification: Notification, e: React.MouseEvent) => {
    e.stopPropagation();
    if (notification.isRead) return;

    setLoadingActions(prev => new Set(prev).add(notification.id));
    try {
      await markAsRead([notification.id]);
    } catch (error) {
      console.error('Failed to mark notification as read:', error);
    } finally {
      setLoadingActions(prev => {
        const newSet = new Set(prev);
        newSet.delete(notification.id);
        return newSet;
      });
    }
  };

  const handleMarkAllAsRead = async () => {
    if (unreadCount === 0) return;
    
    setLoadingActions(prev => new Set(prev).add('mark-all'));
    try {
      await markAllAsRead();
    } catch (error) {
      console.error('Failed to mark all as read:', error);
    } finally {
      setLoadingActions(prev => {
        const newSet = new Set(prev);
        newSet.delete('mark-all');
        return newSet;
      });
    }
  };

  const handleClearAll = async () => {
    setLoadingActions(prev => new Set(prev).add('clear-all'));
    try {
      await clearAll();
    } catch (error) {
      console.error('Failed to clear notifications:', error);
    } finally {
      setLoadingActions(prev => {
        const newSet = new Set(prev);
        newSet.delete('clear-all');
        return newSet;
      });
    }
  };

  const handleNotificationClick = (notification: Notification) => {
    // Auto-mark as read when clicked
    if (!notification.isRead) {
      markAsRead([notification.id]);
    }
    
    // Call custom handler if provided
    if (onNotificationClick) {
      onNotificationClick(notification);
    }
  };

  const getNotificationIcon = (notification: Notification) => {
    const Icon = notificationIcons[notification.type] || FiBell;
    const colorClass = typeColors[notification.type] || "text-muted-foreground";
    
    return (
      <Icon 
        className={cn(
          "h-4 w-4 flex-shrink-0",
          colorClass,
          notification.urgent && "animate-pulse"
        )} 
      />
    );
  };

  const renderNotificationItem = (notification: Notification) => {
    const isActionLoading = loadingActions.has(notification.id);
    
    return (
      <div
        key={notification.id}
        className={cn(
          "group flex items-start space-x-3 p-3 hover:bg-accent/50 transition-colors cursor-pointer border-l-2",
          !notification.isRead 
            ? "bg-primary/5 border-l-primary" 
            : "bg-transparent border-l-transparent",
          notification.urgent && "ring-1 ring-orange-200 dark:ring-orange-800"
        )}
        onClick={() => handleNotificationClick(notification)}
      >
        {/* Icon */}
        <div className="flex-shrink-0 mt-0.5">
          {getNotificationIcon(notification)}
        </div>

        {/* Content */}
        <div className="flex-1 min-w-0 space-y-1">
          <div className="flex items-start justify-between">
            <p className={cn(
              "text-sm font-medium truncate",
              !notification.isRead && "font-semibold"
            )}>
              {notification.title}
              {notification.urgent && (
                <Badge variant="outline" className="ml-2 text-xs border-orange-300 text-orange-600">
                  Urgent
                </Badge>
              )}
            </p>
            
            {/* Actions */}
            <div className="flex items-center space-x-1 opacity-0 group-hover:opacity-100 transition-opacity">
              {!notification.isRead && (
                <TooltipProvider>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-6 w-6 p-0"
                        onClick={(e) => handleMarkAsRead(notification, e)}
                        disabled={isActionLoading}
                      >
                        {isActionLoading ? (
                          <FiRefreshCw className="h-3 w-3 animate-spin" />
                        ) : (
                          <FiCheck className="h-3 w-3" />
                        )}
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent>Mark as read</TooltipContent>
                  </Tooltip>
                </TooltipProvider>
              )}
              
              {notification.relatedFile && (
                <TooltipProvider>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-6 w-6 p-0"
                        onClick={(e) => {
                          e.stopPropagation();
                          // Handle file navigation
                        }}
                      >
                        <FiExternalLink className="h-3 w-3" />
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent>View file</TooltipContent>
                  </Tooltip>
                </TooltipProvider>
              )}
            </div>
          </div>

          <p className="text-xs text-muted-foreground line-clamp-2">
            {notification.message}
          </p>

          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>{formatRelativeTime(notification.createdAt)}</span>
            {notification.severity && (
              <Badge 
                variant="outline" 
                className={cn(
                  "text-xs",
                  severityColors[notification.severity]
                )}
              >
                {notification.severity}
              </Badge>
            )}
          </div>

          {/* Related entities */}
          {(notification.relatedFile || notification.relatedUser) && (
            <div className="flex items-center space-x-2 text-xs text-muted-foreground">
              {notification.relatedFile && (
                <span className="flex items-center space-x-1">
                  <FiUpload className="h-3 w-3" />
                  <span>{notification.relatedFile.name}</span>
                </span>
              )}
              {notification.relatedUser && (
                <span className="flex items-center space-x-1">
                  <FiUser className="h-3 w-3" />
                  <span>{notification.relatedUser.name}</span>
                </span>
              )}
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <DropdownMenu open={isOpen} onOpenChange={setIsOpen}>
      <DropdownMenuTrigger asChild>
        <div>
          <NotificationBadge 
            size={size}
            className={className}
          />
        </div>
      </DropdownMenuTrigger>
      
      <DropdownMenuContent 
        className="w-80 p-0" 
        align="end"
        sideOffset={5}
      >
        {/* Header */}
        {showHeader && (
          <>
            <div className="flex items-center justify-between p-4 border-b">
              <div className="flex items-center space-x-2">
                <FiBell className="h-4 w-4" />
                <span className="font-semibold">Notifications</span>
                {unreadCount > 0 && (
                  <Badge variant="secondary">{unreadCount}</Badge>
                )}
              </div>
              
              <div className="flex items-center space-x-1">
                {!isConnected && (
                  <div className="w-2 h-2 bg-yellow-500 rounded-full animate-pulse" />
                )}
                
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={refreshNotifications}
                  disabled={isLoading}
                  className="h-8 w-8 p-0"
                >
                  <FiRefreshCw className={cn("h-4 w-4", isLoading && "animate-spin")} />
                </Button>
              </div>
            </div>

            {/* Action buttons */}
            {showActions && notifications.length > 0 && (
              <div className="flex items-center justify-between p-2 border-b bg-muted/30">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={handleMarkAllAsRead}
                  disabled={unreadCount === 0 || loadingActions.has('mark-all')}
                  className="text-xs"
                >
                  {loadingActions.has('mark-all') ? (
                    <FiRefreshCw className="h-3 w-3 mr-1 animate-spin" />
                  ) : (
                    <FiCheckCircle className="h-3 w-3 mr-1" />
                  )}
                  Mark All Read
                </Button>
                
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={handleClearAll}
                  disabled={notifications.length === 0 || loadingActions.has('clear-all')}
                  className="text-xs text-destructive hover:text-destructive"
                >
                  {loadingActions.has('clear-all') ? (
                    <FiRefreshCw className="h-3 w-3 mr-1 animate-spin" />
                  ) : (
                    <FiTrash2 className="h-3 w-3 mr-1" />
                  )}
                  Clear All
                </Button>
              </div>
            )}
          </>
        )}

        {/* Notification list */}
        <ScrollArea
          className={cn(
            "overflow-y-auto scrollbar-thin scrollbar-thumb-muted-foreground/20 scrollbar-track-transparent hover:scrollbar-thumb-muted-foreground/40",
            scrollHeight === "sm" && "h-64 max-h-64",
            scrollHeight === "md" && "h-80 max-h-80",
            scrollHeight === "lg" && "h-96 max-h-96",
            scrollHeight === "xl" && "h-[32rem] max-h-[32rem]"
          )}
          ref={scrollRef}
        >
          {isLoading && notifications.length === 0 ? (
            // Loading skeleton
            <div className="space-y-1">
              {[1, 2, 3].map((i) => (
                <div key={i} className="flex items-start space-x-3 p-3">
                  <Skeleton className="h-4 w-4 rounded-full" />
                  <div className="flex-1 space-y-2">
                    <Skeleton className="h-4 w-3/4" />
                    <Skeleton className="h-3 w-1/2" />
                  </div>
                </div>
              ))}
            </div>
          ) : notifications.length === 0 ? (
            // Empty state
            <div className="flex flex-col items-center justify-center p-8 text-center">
              <FiBell className="h-12 w-12 text-muted-foreground mb-3" />
              <p className="text-sm font-medium text-muted-foreground mb-1">
                No notifications
              </p>
              <p className="text-xs text-muted-foreground">
                You're all caught up!
              </p>
            </div>
          ) : (
            // Notification items
            <div className="divide-y min-h-full">
              {notifications.map(renderNotificationItem)}

              {/* Scroll indicator for more content */}
              {notifications.length > 8 && (
                <div className="p-3 text-center border-t border-muted/30">
                  <p className="text-xs text-muted-foreground">
                    {notifications.length} total notifications • Scroll to see more
                  </p>
                </div>
              )}
            </div>
          )}
        </ScrollArea>

        {/* Footer */}
        {notifications.length > 10 && (
          <div className="border-t p-2">
            <Button 
              variant="ghost" 
              size="sm" 
              className="w-full text-xs"
              onClick={() => {
                // Navigate to full notifications page
                setIsOpen(false);
              }}
            >
              View All Notifications
            </Button>
          </div>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
};
