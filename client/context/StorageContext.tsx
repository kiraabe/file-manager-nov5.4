import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  ReactNode,
  useCallback,
  useRef,
} from "react";
import { useAuth } from "./AuthContext";
import { useNotifications } from "./NotificationContext";
import { toast } from "sonner";

interface StorageStats {
  totalStorage: number;
  storageLimit: number;
  percentage: number;
  remainingBytes: number;
  remainingMB: number;
}

interface StorageContextType {
  storageStats: StorageStats;
  isStorageFull: boolean;
  isStorageCritical: boolean;
  isStorageWarning: boolean;
  canUpload: (fileSize?: number) => boolean;
  checkStorageBeforeAction: (
    actionType: "upload" | "create",
    fileSize?: number,
  ) => boolean;
  refreshStorageStats: () => Promise<void>;
  formatBytes: (bytes: number) => string;
}

const StorageContext = createContext<StorageContextType | undefined>(undefined);

export const useStorage = () => {
  const context = useContext(StorageContext);
  if (context === undefined) {
    throw new Error("useStorage must be used within a StorageProvider");
  }
  return context;
};

interface StorageProviderProps {
  children: ReactNode;
}

export const StorageProvider: React.FC<StorageProviderProps> = ({
  children,
}) => {
  const { user, isAuthenticated } = useAuth();
  const { addNotification, addTopbarAlert } = useNotifications();
  const isRequestInProgress = useRef(false);
  const abortControllerRef = useRef<AbortController | null>(null);
  const isMountedRef = useRef(true);
  const lastRequestTime = useRef(0);

  const [storageStats, setStorageStats] = useState<StorageStats>({
    totalStorage: 0,
    storageLimit: 10 * 1024 * 1024 * 1024, // 10GB default
    percentage: 0,
    remainingBytes: 10 * 1024 * 1024 * 1024,
    remainingMB: 10240,
  });

  // Calculate storage status flags
  const isStorageFull = storageStats.percentage >= 100;
  const isStorageCritical = storageStats.percentage >= 95;
  const isStorageWarning = storageStats.percentage >= 85;

  // Format bytes helper
  const formatBytes = useCallback((bytes: number): string => {
    if (bytes === 0) return "0 Bytes";
    const k = 1024;
    const sizes = ["Bytes", "KB", "MB", "GB"];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + " " + sizes[i];
  }, []);

  // Helper: fetch with timeout, CORS and credentials (shared across context)
  const fetchWithTimeout = useCallback(
    async (input: RequestInfo, init: RequestInit = {}, ms = 10000) => {
      const controller = new AbortController();
      const id = setTimeout(() => controller.abort(), ms);
      try {
        const response = await fetch(input, {
          ...init,
          mode: init.mode ?? "cors",
          credentials: init.credentials ?? "same-origin",
          signal: (init as any).signal ?? controller.signal,
        });
        return response;
      } finally {
        clearTimeout(id);
      }
    },
    [],
  );

  // Refresh storage statistics
  const refreshStorageStats = useCallback(async () => {
    if (!isAuthenticated || !user || !isMountedRef.current) return;

    // Prevent concurrent requests
    if (isRequestInProgress.current) return;

    // Debounce requests - don't allow more than one request per 5 seconds
    const now = Date.now();
    if (now - lastRequestTime.current < 5000) {
      console.log("[StorageContext] Request debounced - too frequent");
      return;
    }

    lastRequestTime.current = now;
    isRequestInProgress.current = true;

    // Check if component is still mounted
    if (!isRequestInProgress.current) return;

    try {
      const token = localStorage.getItem("authToken");
      if (!token) {
        isRequestInProgress.current = false;
        return;
      }

      // Quick check if we're in a valid environment for API calls
      if (typeof window === "undefined" || !window.location) {
        isRequestInProgress.current = false;
        return;
      }

      // Abort any existing request
      if (
        abortControllerRef.current &&
        !abortControllerRef.current.signal.aborted
      ) {
        abortControllerRef.current.abort();
      }

      const controller = new AbortController();
      abortControllerRef.current = controller;

      let response;
      try {
        response = await fetchWithTimeout(
          "/api/dashboard/stats",
          {
            headers: {
              Authorization: `Bearer ${token}`,
              "Content-Type": "application/json",
            },
            signal: controller.signal,
          },
          10000,
        );
      } catch (fetchError: any) {
        // Handle all fetch errors gracefully to prevent propagation
        if (
          fetchError.name === "AbortError" ||
          fetchError.message?.includes("signal is aborted") ||
          fetchError.message?.includes("aborted") ||
          fetchError.message?.includes("signal is aborted without reason")
        ) {
          console.log(
            "[StorageContext] Storage stats request was aborted (timeout or cleanup)",
          );
          return;
        }

        if (
          fetchError.message?.includes("Failed to fetch") ||
          fetchError.message?.includes("fetch") ||
          fetchError.name === "TypeError" ||
          fetchError.name === "NetworkError"
        ) {
          console.log(
            "[StorageContext] Network error fetching storage stats, using defaults:",
            fetchError.message,
          );
          return;
        }

        // Log any other errors but don't throw to prevent app crashes
        console.warn("[StorageContext] Unexpected fetch error:", fetchError);
        return;
      }

      // Check if the request was aborted before processing response
      if (controller.signal.aborted) {
        console.log("Request was aborted before processing response");
        return;
      }

      if (response.ok) {
        try {
          const data = await response.json();
          if (data) {
            const totalStorage = data.usedStorage || 0;
            const storageLimit = data.totalStorage || 10 * 1024 * 1024 * 1024;
            const percentage = (totalStorage / storageLimit) * 100;
            const remainingBytes = Math.max(0, storageLimit - totalStorage);
            const remainingMB = remainingBytes / (1024 * 1024);

            // Only update state if component is still mounted
            if (isMountedRef.current) {
              setStorageStats({
                totalStorage,
                storageLimit,
                percentage,
                remainingBytes,
                remainingMB,
              });
            }

            // Send storage notifications based on usage (only if mounted)
            if (isMountedRef.current && percentage >= 100 && !isStorageFull) {
              addTopbarAlert({
                message:
                  "🚨 Storage is completely full! Cannot upload new files.",
                type: "error",
                urgent: true,
                autoExpire: 15000,
              });

              addNotification({
                title: "Storage Full",
                message:
                  "Your storage quota has been exceeded. Please delete some files to free up space.",
                type: "storage_full",
                severity: "critical",
                urgent: true,
                isRead: false,
              });
            } else if (
              isMountedRef.current &&
              percentage >= 95 &&
              !isStorageCritical
            ) {
              addTopbarAlert({
                message: `⚠️ Critical: Only ${(100 - percentage).toFixed(1)}% storage remaining`,
                type: "warning",
                urgent: true,
                autoExpire: 10000,
              });

              addNotification({
                title: "Storage Critical",
                message: `Your storage is ${percentage.toFixed(1)}% full. Consider freeing up space soon.`,
                type: "storage_full",
                severity: "high",
                urgent: true,
                isRead: false,
              });
            } else if (
              isMountedRef.current &&
              percentage >= 85 &&
              !isStorageWarning
            ) {
              addNotification({
                title: "Storage Warning",
                message: `Your storage is ${percentage.toFixed(1)}% full. You may want to clean up some files.`,
                type: "storage_full",
                severity: "medium",
                isRead: false,
              });
            }
          }
        } catch (jsonError: any) {
          // Handle JSON parsing errors (like when response is aborted)
          if (
            jsonError.name === "AbortError" ||
            jsonError.message?.includes("signal is aborted") ||
            jsonError.message?.includes("signal is aborted without reason")
          ) {
            console.log("Response parsing was aborted");
            return;
          }
          console.warn("Error parsing storage stats response:", jsonError);
        }
      }
    } catch (error: any) {
      // Comprehensive error handling to prevent any unhandled errors
      if (
        error?.name === "AbortError" ||
        error?.message?.includes("signal is aborted") ||
        error?.message?.includes("aborted") ||
        error?.message?.includes("signal is aborted without reason")
      ) {
        console.log(
          "[StorageContext] Storage stats request was aborted (timeout or cleanup)",
        );
        return;
      }

      // Handle all network and fetch errors gracefully
      if (
        error?.message?.includes("Failed to fetch") ||
        error?.message?.includes("fetch") ||
        error?.name === "TypeError" ||
        error?.name === "NetworkError"
      ) {
        console.log(
          "[StorageContext] Network error in storage stats:",
          error.message,
        );
        return;
      }

      // Log unexpected errors but don't throw to prevent app crashes
      console.warn("[StorageContext] Unexpected storage stats error:", error);
    } finally {
      isRequestInProgress.current = false;
      // Clear the controller reference after request completes
      if (
        abortControllerRef.current &&
        abortControllerRef.current.signal.aborted
      ) {
        abortControllerRef.current = null;
      }
    }
  }, [
    isAuthenticated,
    user,
    addNotification,
    addTopbarAlert,
    isStorageFull,
    isStorageCritical,
    isStorageWarning,
  ]);

  // Check if upload is allowed
  const canUpload = useCallback(
    (fileSize?: number): boolean => {
      if (isStorageFull) return false;
      if (fileSize && fileSize > storageStats.remainingBytes) return false;
      return true;
    },
    [isStorageFull, storageStats.remainingBytes],
  );

  // Check storage before performing actions
  const checkStorageBeforeAction = useCallback(
    (actionType: "upload" | "create", fileSize?: number): boolean => {
      if (actionType === "upload") {
        if (isStorageFull) {
          toast.error("Cannot upload: Storage is full", {
            description:
              "Please delete some files to free up space before uploading.",
          });
          return false;
        }

        if (fileSize && fileSize > storageStats.remainingBytes) {
          toast.error("File too large for available storage", {
            description: `File size: ${formatBytes(fileSize)}, Available: ${formatBytes(storageStats.remainingBytes)}`,
          });
          return false;
        }

        if (isStorageCritical) {
          toast.warning("Warning: Storage critically low", {
            description: `Only ${formatBytes(storageStats.remainingBytes)} remaining`,
          });
        }
      }

      if (actionType === "create") {
        if (isStorageFull) {
          toast.error("Cannot create: Storage is full", {
            description: "Please free up space before creating new folders.",
          });
          return false;
        }
      }

      return true;
    },
    [
      isStorageFull,
      isStorageCritical,
      storageStats.remainingBytes,
      formatBytes,
    ],
  );

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      // Mark component as unmounted
      isMountedRef.current = false;

      // Abort any pending request when component unmounts
      if (
        abortControllerRef.current &&
        !abortControllerRef.current.signal.aborted
      ) {
        abortControllerRef.current.abort();
      }
      isRequestInProgress.current = false;
    };
  }, []);

  // Refresh storage stats periodically - with more conservative approach
  useEffect(() => {
    if (isAuthenticated && user) {
      // Check server health first, then delay to prevent race conditions
      const healthCheck = async () => {
        try {
          // Simple ping to check if server is ready using fetchWithTimeout with CORS
          const response = await (async () => {
            // reuse fetchWithTimeout defined in the refresh function scope if available
            try {
              return await fetchWithTimeout(
                "/api/ping",
                { method: "GET" },
                5000,
              );
            } catch (e) {
              // fallback to plain fetch with AbortController
              const c = new AbortController();
              const id = setTimeout(() => c.abort(), 5000);
              try {
                return await fetch("/api/ping", {
                  method: "GET",
                  signal: c.signal,
                  mode: "cors",
                  credentials: "same-origin",
                });
              } finally {
                clearTimeout(id);
              }
            }
          })();

          if (response && response.ok) {
            // Server is ready, wait a bit more then start storage stats
            setTimeout(() => {
              if (isMountedRef.current && isAuthenticated) {
                refreshStorageStats();
              }
            }, 2000);
          }
        } catch (error) {
          // Server not ready, try again later
          console.log(
            "[StorageContext] Server not ready, will retry storage stats later",
          );
          setTimeout(() => {
            if (isMountedRef.current && isAuthenticated) {
              refreshStorageStats();
            }
          }, 10000);
        }
      };

      // Initial delay to let everything settle
      const timeoutId = setTimeout(healthCheck, 5000);

      // Refresh every 90 seconds to reduce load
      const interval = setInterval(() => {
        if (isMountedRef.current) {
          refreshStorageStats();
        }
      }, 90000);

      return () => {
        clearTimeout(timeoutId);
        clearInterval(interval);
      };
    }
  }, [isAuthenticated, user, refreshStorageStats]);

  const value = {
    storageStats,
    isStorageFull,
    isStorageCritical,
    isStorageWarning,
    canUpload,
    checkStorageBeforeAction,
    refreshStorageStats,
    formatBytes,
  };

  return (
    <StorageContext.Provider value={value}>{children}</StorageContext.Provider>
  );
};
