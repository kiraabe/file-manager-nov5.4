import React, { useState, useEffect } from "react";
import { Button } from "./button";
import { Badge } from "./badge";
import { Progress } from "./progress";
import {
  FiX,
  FiAlertTriangle,
  FiInfo,
  FiCheckCircle,
  FiXCircle,
  FiZap,
} from "react-icons/fi";
import { cn } from "@/lib/utils";

export interface TopbarAlertAction {
  label: string;
  action: () => void;
  variant?: "default" | "destructive" | "outline";
}

export interface TopbarAlertProps {
  id: string;
  message: string;
  type: "info" | "warning" | "error" | "success";
  urgent?: boolean;
  autoExpire?: number;
  actions?: TopbarAlertAction[];
  onDismiss: (id: string) => void;
  className?: string;
}

const alertIcons = {
  info: FiInfo,
  warning: FiAlertTriangle,
  error: FiXCircle,
  success: FiCheckCircle,
};

const alertStyles = {
  info: {
    container:
      "bg-blue-50 border-blue-200 shadow-blue-100 dark:bg-blue-950/40 dark:border-blue-800 dark:shadow-blue-900/20",
    icon: "text-blue-600 dark:text-blue-400",
    text: "text-blue-900 dark:text-blue-100 font-medium",
    progress: "bg-blue-600 shadow-sm",
  },
  warning: {
    container:
      "bg-amber-50 border-amber-200 shadow-amber-100 dark:bg-amber-950/40 dark:border-amber-800 dark:shadow-amber-900/20",
    icon: "text-amber-600 dark:text-amber-400",
    text: "text-amber-900 dark:text-amber-100 font-medium",
    progress: "bg-amber-600 shadow-sm",
  },
  error: {
    container:
      "bg-red-50 border-red-200 shadow-red-100 dark:bg-red-950/40 dark:border-red-800 dark:shadow-red-900/20",
    icon: "text-red-600 dark:text-red-400",
    text: "text-red-900 dark:text-red-100 font-medium",
    progress: "bg-red-600 shadow-sm",
  },
  success: {
    container:
      "bg-green-50 border-green-200 shadow-green-100 dark:bg-green-950/40 dark:border-green-800 dark:shadow-green-900/20",
    icon: "text-green-600 dark:text-green-400",
    text: "text-green-900 dark:text-green-100 font-medium",
    progress: "bg-green-600 shadow-sm",
  },
};

export const TopbarAlert: React.FC<TopbarAlertProps> = ({
  id,
  message,
  type,
  urgent = false,
  autoExpire,
  actions,
  onDismiss,
  className,
}) => {
  const [progress, setProgress] = useState(100);
  const [isVisible, setIsVisible] = useState(false);

  const Icon = alertIcons[type];
  const styles = alertStyles[type];

  useEffect(() => {
    // Animate in
    const showTimer = setTimeout(() => setIsVisible(true), 50);

    if (autoExpire) {
      const startTime = Date.now();
      const interval = setInterval(() => {
        const elapsed = Date.now() - startTime;
        const remaining = Math.max(0, autoExpire - elapsed);
        const progressValue = (remaining / autoExpire) * 100;

        setProgress(progressValue);

        if (remaining <= 0) {
          clearInterval(interval);
          handleDismiss();
        }
      }, 50);

      return () => {
        clearTimeout(showTimer);
        clearInterval(interval);
      };
    }

    return () => clearTimeout(showTimer);
  }, [autoExpire, id]);

  const handleDismiss = () => {
    setIsVisible(false);
    setTimeout(() => onDismiss(id), 150); // Allow exit animation
  };

  return (
    <div
      className={cn(
        "transform transition-all duration-200 ease-out",
        isVisible
          ? "translate-y-0 opacity-100 scale-100"
          : "-translate-y-2 opacity-0 scale-95",
        "w-full max-w-2xl mx-auto",
        className,
      )}
    >
      <div
        className={cn(
          "relative border rounded-lg shadow-lg overflow-hidden backdrop-blur-sm",
          styles.container,
          urgent && "ring-2 ring-orange-500 ring-opacity-60 shadow-xl",
        )}
      >
        {/* Progress bar for auto-expire */}
        {autoExpire && (
          <div className="absolute top-0 left-0 right-0 h-1 bg-muted">
            <div
              className={cn(
                "h-full transition-all duration-75 ease-linear",
                styles.progress,
              )}
              style={{ width: `${progress}%` }}
            />
          </div>
        )}

        <div className="p-3 flex items-center gap-3">
          {/* Icon */}
          <div className="flex-shrink-0">
            <Icon className={cn("h-5 w-5", styles.icon)} />
          </div>

          {/* Urgent indicator */}
          {urgent && (
            <div className="flex-shrink-0">
              <FiZap className="h-4 w-4 text-orange-500 animate-pulse" />
            </div>
          )}

          {/* Message */}
          <div className={cn("flex-1 text-sm font-medium", styles.text)}>
            {message}
          </div>

          {/* Actions */}
          {actions && actions.length > 0 && (
            <div className="flex items-center gap-2">
              {actions.map((action, index) => (
                <Button
                  key={index}
                  variant={action.variant || "outline"}
                  size="sm"
                  onClick={action.action}
                  className="h-7 text-xs"
                >
                  {action.label}
                </Button>
              ))}
            </div>
          )}

          {/* Dismiss button */}
          <Button
            variant="ghost"
            size="sm"
            onClick={handleDismiss}
            className={cn(
              "h-6 w-6 p-0 flex-shrink-0",
              "hover:bg-black/10 dark:hover:bg-white/10",
            )}
          >
            <FiX className="h-4 w-4" />
          </Button>
        </div>
      </div>
    </div>
  );
};

export const TopbarAlertContainer: React.FC<{
  alerts: Array<TopbarAlertProps>;
  onDismiss: (id: string) => void;
}> = ({ alerts, onDismiss }) => {
  if (alerts.length === 0) return null;

  return (
    <div className="fixed top-16 left-0 right-0 z-40 pointer-events-none">
      <div className="pointer-events-auto">
        <div className="space-y-2 p-4">
          {alerts.map((alert) => (
            <TopbarAlert key={alert.id} {...alert} onDismiss={onDismiss} />
          ))}
        </div>
      </div>
    </div>
  );
};
