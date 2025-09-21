import { useEffect, useRef } from "react";
import { toast } from "sonner";

interface UseAdminRealTimeOptions {
  refreshInterval?: number; // in milliseconds
  onRefresh?: () => void;
  enabled?: boolean;
}

export const useAdminRealTime = ({
  refreshInterval = 30000, // 30 seconds default
  onRefresh,
  enabled = true,
}: UseAdminRealTimeOptions) => {
  const intervalRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    if (!enabled || !onRefresh) {
      return;
    }

    // Start polling for real-time updates
    intervalRef.current = setInterval(() => {
      console.log(
        `[Admin Real-time] Refreshing data every ${refreshInterval}ms`,
      );
      onRefresh();
    }, refreshInterval);

    return () => {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
    };
  }, [refreshInterval, onRefresh, enabled]);

  const forceRefresh = () => {
    if (onRefresh) {
      console.log("[Admin Real-time] Force refresh triggered");
      onRefresh();
    }
  };

  const stopRealTime = () => {
    if (intervalRef.current) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
      console.log("[Admin Real-time] Real-time updates stopped");
    }
  };

  const startRealTime = () => {
    if (!intervalRef.current && enabled && onRefresh) {
      intervalRef.current = setInterval(() => {
        onRefresh();
      }, refreshInterval);
      console.log("[Admin Real-time] Real-time updates started");
    }
  };

  return {
    forceRefresh,
    stopRealTime,
    startRealTime,
    isRunning: intervalRef.current !== null,
  };
};
