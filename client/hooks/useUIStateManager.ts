import { useState, useCallback, useEffect } from "react";
import { toast } from "sonner";

type RefreshEvent =
  | "dialog_close"
  | "file_upload"
  | "folder_create"
  | "file_rename"
  | "file_share"
  | "notification_received"
  | "auth_change"
  | "manual_refresh";

interface UIStateManagerOptions {
  onRefreshNeeded?: (event: RefreshEvent) => void;
  enableEventTracking?: boolean;
}

export function useUIStateManager(options: UIStateManagerOptions = {}) {
  const { onRefreshNeeded, enableEventTracking = true } = options;

  const [lastInteraction, setLastInteraction] = useState(Date.now());
  const [refreshEvents, setRefreshEvents] = useState<RefreshEvent[]>([]);

  // Simple interaction tracking
  const trackInteraction = useCallback(() => {
    setLastInteraction(Date.now());
  }, []);

  // Simplified trigger refresh with minimal throttling
  const triggerRefresh = useCallback(
    (event: RefreshEvent) => {
      if (!enableEventTracking) return;

      // Simple throttling: prevent more than one call per 500ms
      const now = Date.now();
      if (now - lastInteraction < 500 && event !== "notification_received") {
        console.log("Throttling refresh event:", event);
        return;
      }

      setLastInteraction(now);

      // Call the refresh handler with a small delay to prevent blocking
      setTimeout(() => {
        try {
          onRefreshNeeded?.(event);
        } catch (error) {
          console.error("Error in refresh handler:", error);
        }
      }, 10);
    },
    [enableEventTracking, onRefreshNeeded],
  );

  // Simple state reset without page refresh
  const resetState = useCallback(() => {
    setRefreshEvents([]);
    setLastInteraction(Date.now());
  }, []);

  // Clear old events periodically
  useEffect(() => {
    const cleanup = setInterval(() => {
      setRefreshEvents((prev) => prev.slice(-10)); // Keep only last 10 events
    }, 30000); // Every 30 seconds

    return () => clearInterval(cleanup);
  }, []);

  return {
    trackInteraction,
    triggerRefresh,
    resetState,
    lastInteraction,
    refreshEvents,
  };
}
