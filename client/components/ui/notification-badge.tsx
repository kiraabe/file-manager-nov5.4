import React from "react";
import { FiBell } from "react-icons/fi";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useNotifications } from "@/context/NotificationContext";

interface NotificationBadgeProps {
  onClick?: () => void;
  className?: string;
  size?: "sm" | "md" | "lg";
  variant?: "default" | "ghost" | "outline";
  showZero?: boolean;
}

export const NotificationBadge: React.FC<NotificationBadgeProps> = ({
  onClick,
  className,
  size = "md",
  variant = "ghost",
  showZero = false
}) => {
  const { unreadCount, isConnected } = useNotifications();

  const sizeClasses = {
    sm: "h-8 w-8",
    md: "h-10 w-10", 
    lg: "h-12 w-12"
  };

  const iconSizeClasses = {
    sm: "h-4 w-4",
    md: "h-5 w-5",
    lg: "h-6 w-6"
  };

  const badgeSizeClasses = {
    sm: "h-4 w-4 text-xs min-w-4",
    md: "h-5 w-5 text-xs min-w-5",
    lg: "h-6 w-6 text-sm min-w-6"
  };

  return (
    <div className="relative">
      <Button
        variant={variant}
        size="sm"
        onClick={onClick}
        className={cn(
          sizeClasses[size],
          "relative transition-all duration-200 hover:scale-105",
          !isConnected && "opacity-60",
          className
        )}
      >
        <FiBell 
          className={cn(
            iconSizeClasses[size],
            unreadCount > 0 ? "text-primary" : "text-muted-foreground",
            "transition-colors duration-200"
          )} 
        />
        
        {/* Connection indicator */}
        {!isConnected && (
          <div className="absolute -top-1 -right-1 w-2 h-2 bg-yellow-500 rounded-full animate-pulse" />
        )}
      </Button>
      
      {/* Notification counter badge */}
      {(unreadCount > 0 || showZero) && (
        <Badge
          variant={unreadCount > 0 ? "destructive" : "secondary"}
          className={cn(
            "absolute -top-2 -right-2 flex items-center justify-center font-bold",
            "animate-in zoom-in-75 duration-200",
            badgeSizeClasses[size]
          )}
        >
          {unreadCount > 99 ? "99+" : unreadCount}
        </Badge>
      )}
      
      {/* Pulse animation for new notifications */}
      {unreadCount > 0 && (
        <div className="absolute inset-0 rounded-full border-2 border-primary animate-ping opacity-20" />
      )}
    </div>
  );
};

// Compact version for use in navigation bars
export const CompactNotificationBadge: React.FC<Omit<NotificationBadgeProps, 'size'>> = (props) => {
  return <NotificationBadge {...props} size="sm" />;
};

// Large version for dashboard or main areas
export const LargeNotificationBadge: React.FC<Omit<NotificationBadgeProps, 'size'>> = (props) => {
  return <NotificationBadge {...props} size="lg" />;
};
