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
import { NotificationErrorBoundary } from "../components/ui/notification-error-boundary";
import { io, Socket } from "socket.io-client";
import { NetworkErrorHandler } from "../utils/networkErrorHandler";

// Import network error test utility in development
if (process.env.NODE_ENV === "development") {
  import("../utils/networkErrorTest").catch(() => {
    // Ignore import errors in development
  });
}

export interface Notification {
  id: string;
  title: string;
  message: string;
  type:
    | "share"
    | "upload"
    | "download"
    | "error"
    | "info"
    | "success"
    | "folder_created"
    | "storage_full"
    | "storage_warning"
    | "file_received"
    | "system"
    | "security"
    | "user_activity"
    | "reset"
    | "readonly";
  severity?: "low" | "medium" | "high" | "critical";
  isRead: boolean;
  createdAt: Date;
  relatedFile?: {
    id: string;
    name: string;
  };
  relatedUser?: {
    id: string;
    name: string;
  };
  urgent?: boolean;
  autoExpire?: number; // milliseconds until auto-dismiss
  actions?: NotificationAction[];
}

export interface NotificationAction {
  label: string;
  action: () => void;
  variant?: "default" | "destructive" | "outline";
}

export interface TopbarAlert {
  id: string;
  message: string;
  type: "info" | "warning" | "error" | "success";
  urgent: boolean;
  autoExpire?: number;
  actions?: NotificationAction[];
}

interface NotificationContextType {
  notifications: Notification[];
  topbarAlerts: TopbarAlert[];
  unreadCount: number;
  isLoading: boolean;
  addNotification: (
    notification: Omit<Notification, "id" | "createdAt">,
  ) => void;
  addTopbarAlert: (alert: Omit<TopbarAlert, "id">) => void;
  markAsRead: (notificationIds: string[]) => Promise<void>;
  markAllAsRead: () => Promise<void>;
  clearAll: () => Promise<void>;
  dismissTopbarAlert: (alertId: string) => void;
  refreshNotifications: () => Promise<void>;
  isConnected: boolean;
}

const NotificationContext = createContext<NotificationContextType | undefined>(
  undefined,
);

export const useNotifications = () => {
  const context = useContext(NotificationContext);
  if (context === undefined) {
    throw new Error(
      "useNotifications must be used within a NotificationProvider",
    );
  }
  return context;
};

interface NotificationProviderProps {
  children: ReactNode;
}

const NotificationProviderInternal: React.FC<NotificationProviderProps> = ({
  children,
}) => {
  const { user, isAuthenticated, token } = useAuth();
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [topbarAlerts, setTopbarAlerts] = useState<TopbarAlert[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [socket, setSocket] = useState<Socket | null>(null);
  const [isConnected, setIsConnected] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  const pollingIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const lastFetchTimeRef = useRef<number>(0);
  const componentControllerRef = useRef<AbortController | null>(null);
  const isRequestInProgressRef = useRef<boolean>(false);
  const reconnectAttempts = useRef(0);
  const maxReconnectAttempts = 5;

  // Socket.IO connection management
  const connectSocket = useCallback(() => {
    if (!isAuthenticated || !token || socket?.connected) {
      return;
    }

    console.log("����� Connecting to Socket.IO server...");

    const newSocket = io(window.location.origin, {
      auth: {
        token: token,
      },
      transports: ["websocket", "polling"],
      reconnection: true,
      reconnectionAttempts: maxReconnectAttempts,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 5000,
      timeout: 20000,
    });

    newSocket.on("connect", () => {
      console.log("✅ Socket.IO connected");
      setIsConnected(true);
      reconnectAttempts.current = 0;

      // Stop polling when connected via Socket.IO
      stopPolling();
    });

    newSocket.on("disconnect", (reason) => {
      console.log("❌ Socket.IO disconnected:", reason);
      setIsConnected(false);

      // Start polling as fallback
      startPolling();
    });

    newSocket.on("connect_error", (error) => {
      console.error("🔌 Socket.IO connection error:", error);
      setIsConnected(false);
      reconnectAttempts.current++;

      if (reconnectAttempts.current >= maxReconnectAttempts) {
        console.log(
          "🔄 Max reconnection attempts reached, falling back to polling",
        );
        startPolling();
      }
    });

    // Listen for real-time notifications
    newSocket.on("notification", (notificationData) => {
      console.log("📨 Received real-time notification:", notificationData);

      const newNotification: Notification = {
        id: notificationData.id,
        title: notificationData.title,
        message: notificationData.message,
        type: notificationData.type,
        severity: notificationData.severity,
        isRead: notificationData.isRead,
        createdAt: new Date(notificationData.createdAt),
        relatedFile: notificationData.relatedFile,
        relatedUser: notificationData.relatedUser,
        urgent: notificationData.urgent || notificationData.priority === "high",
      };

      // Add to notifications list (check for duplicates based on temp ID handling)
      setNotifications((prev) => {
        // Remove any temporary notification with similar content
        const filtered = prev.filter(
          (n) =>
            !(
              n.id.startsWith("temp-") &&
              n.title === newNotification.title &&
              n.message === newNotification.message
            ),
        );
        return [newNotification, ...filtered];
      });

      // Update unread count if notification is unread
      if (!newNotification.isRead) {
        setUnreadCount((prev) => prev + 1);
      }

      // Show urgent notifications as topbar alerts with enhanced styling
      if (newNotification.urgent || notificationData.priority === "high") {
        const alertType =
          newNotification.type === "storage_full"
            ? "error"
            : newNotification.type === "file_received"
              ? "info"
              : "success";

        addTopbarAlert({
          message: `🚀 ${notificationData.title}: ${notificationData.message}`,
          type: alertType,
          urgent: true,
          autoExpire: 8000,
        });
      }
    });

    // Listen for urgent notifications (high priority channel)
    newSocket.on("urgent_notification", (notificationData) => {
      console.log("🚨 URGENT NOTIFICATION:", notificationData);

      // Show browser notification if permission granted
      if ("Notification" in window && Notification.permission === "granted") {
        new Notification(notificationData.title, {
          body: notificationData.message,
          icon: "/favicon.ico",
          badge: "/favicon.ico",
          tag: "urgent-notification",
        });
      }

      // Show prominent topbar alert
      addTopbarAlert({
        message: `🚨 URGENT: ${notificationData.title}`,
        type: "error",
        urgent: true,
        autoExpire: 12000,
      });
    });

    // Listen for unread count updates
    newSocket.on("unread_count", (data) => {
      setUnreadCount(data.count);
    });

    // Listen for notification read confirmations
    newSocket.on("notification_read", (data) => {
      setNotifications((prev) =>
        prev.map((notification) =>
          notification.id === data.notificationId
            ? { ...notification, isRead: true }
            : notification,
        ),
      );
    });

    // Listen for all notifications read
    newSocket.on("all_notifications_read", () => {
      setNotifications((prev) =>
        prev.map((notification) => ({ ...notification, isRead: true })),
      );
      setUnreadCount(0);
    });

    // Listen for maintenance mode events
    newSocket.on("maintenance_mode_enabled", (data) => {
      console.log("🛠�� Maintenance mode enabled:", data);

      // Show maintenance notification to all users
      addTopbarAlert({
        message: `🛠️ ${data.message || "System is under maintenance. Please check back later."}`,
        type: "warning",
        urgent: true,
        autoExpire: undefined, // Don't auto-expire maintenance alerts
      });

      // Store maintenance state in localStorage for persistence
      localStorage.setItem(
        "maintenance_mode",
        JSON.stringify({
          enabled: true,
          message: data.message,
          timestamp: data.timestamp,
        }),
      );
    });

    // Listen for maintenance mode disabled
    newSocket.on("maintenance_mode_disabled", (data) => {
      console.log("✅ Maintenance mode disabled:", data);

      // Show system back online notification
      addTopbarAlert({
        message: `✅ ${data.message || "System maintenance completed. Welcome back!"}`,
        type: "success",
        urgent: false,
        autoExpire: 8000,
      });

      // Clear maintenance state from localStorage
      localStorage.removeItem("maintenance_mode");
    });

    // Listen for force logout events (non-admin users during maintenance)
    newSocket.on("force_logout", (data) => {
      console.log("🚪 Force logout received:", data);

      // Show logout message
      addTopbarAlert({
        message: `🔒 ${data.message || "Session terminated for maintenance."}`,
        type: "error",
        urgent: true,
        autoExpire: 5000,
      });

      // Force logout after a brief delay to show the message
      setTimeout(() => {
        // Clear all auth data
        localStorage.removeItem("authToken");
        sessionStorage.removeItem("authToken");
        localStorage.removeItem("user");

        // Redirect to login page
        window.location.href = "/login";
      }, 2000);
    });

    setSocket(newSocket);
  }, [isAuthenticated, token, socket]);

  const disconnectSocket = useCallback(() => {
    if (socket) {
      console.log("🔌 Disconnecting Socket.IO...");
      socket.disconnect();
      setSocket(null);
      setIsConnected(false);
    }
  }, [socket]);

  // Enhanced polling with backoff for real-time updates (fallback)
  const startPolling = useCallback(() => {
    if (pollingIntervalRef.current) {
      clearInterval(pollingIntervalRef.current);
    }

    console.log("🔄 Starting polling fallback...");
    // Poll every 30 seconds when Socket.IO is not connected
    pollingIntervalRef.current = setInterval(() => {
      if (isAuthenticated && user && !isConnected) {
        fetchNotifications(false); // Silent fetch for polling
      }
    }, 30000);
  }, [isAuthenticated, user, isConnected]);

  const stopPolling = useCallback(() => {
    if (pollingIntervalRef.current) {
      clearInterval(pollingIntervalRef.current);
      pollingIntervalRef.current = null;
    }
  }, []);

  // Check if notifications API is available
  const checkNotificationsAPI = useCallback(async () => {
    try {
      const token = localStorage.getItem("authToken");
      if (!token) {
        console.log("[Notifications] No auth token available");
        return false;
      }

      // Check if component is still mounted before making request
      if (componentControllerRef.current?.signal.aborted) {
        console.log("[Notifications] Component unmounted, skipping API check");
        return false;
      }

      // Check if we're in a valid environment for API calls
      if (typeof window === "undefined" || !window.location) {
        console.log("[Notifications] Invalid environment for API calls");
        return false;
      }

      // Quick connectivity test first
      try {
        const pingController = new AbortController();
        const pingTimeout = setTimeout(() => pingController.abort(), 3000);

        const pingResult = await NetworkErrorHandler.safeFetch(
          "/api/ping",
          {
            method: "GET",
            headers: { "Content-Type": "application/json" },
            signal: pingController.signal,
          },
          "ping-check",
        );

        if (!pingResult.success) {
          console.log(
            "[Notifications] Server ping failed:",
            pingResult.error?.message,
          );
          return false;
        }

        const pingResponse = pingResult.response!;

        clearTimeout(pingTimeout);

        if (!pingResponse.ok) {
          console.log(
            `[Notifications] Server ping failed with status ${pingResponse.status}`,
          );
          return false;
        }
        console.log("[Notifications] Server ping successful");
      } catch (pingError) {
        if (pingError instanceof Error && pingError.name === "AbortError") {
          console.log("[Notifications] Server ping timed out");
        } else {
          console.log(
            "[Notifications] Server ping failed:",
            pingError instanceof Error ? pingError.message : "Unknown error",
          );
        }
        return false;
      }

      const controller = new AbortController();
      const timeoutId = setTimeout(() => {
        if (
          !controller.signal.aborted &&
          !componentControllerRef.current?.signal.aborted
        ) {
          console.log("[Notifications] API check timeout, aborting...");
          controller.abort();
        }
      }, 8000); // Increased timeout

      try {
        console.log("[Notifications] Checking API availability...");
        const result = await NetworkErrorHandler.safeFetch(
          "/api/notifications?limit=1",
          {
            headers: {
              Authorization: `Bearer ${token}`,
              "Content-Type": "application/json",
            },
            signal: controller.signal,
          },
          "api-availability-check",
        );

        if (!result.success) {
          console.log(
            "[Notifications] API availability check failed:",
            result.error?.message,
          );
          return false;
        }

        const response = result.response!;

        clearTimeout(timeoutId);

        // Check if component was unmounted during request
        if (componentControllerRef.current?.signal.aborted) {
          console.log("[Notifications] Component unmounted during API check");
          return false;
        }

        const isAvailable = response.status !== 404;
        console.log(
          `[Notifications] API check result: ${isAvailable ? "available" : "not available"} (status: ${response.status})`,
        );
        return isAvailable;
      } catch (fetchError) {
        clearTimeout(timeoutId);

        // Handle specific fetch errors
        if (fetchError instanceof Error) {
          if (
            fetchError.name === "AbortError" ||
            fetchError.message.includes("signal is aborted") ||
            fetchError.message.includes("aborted") ||
            fetchError.message.includes("The operation was aborted") ||
            fetchError.message.includes("signal timed out") ||
            fetchError.message.includes("signal is aborted without reason")
          ) {
            console.log("[Notifications] API check aborted");
            return false;
          }
          if (
            fetchError.message.includes("Failed to fetch") ||
            fetchError.message.includes("NetworkError") ||
            fetchError.name === "TypeError"
          ) {
            console.log(
              "[Notifications] Network error during API check:",
              fetchError.message,
            );
            return false;
          }
        }
        throw fetchError;
      }
    } catch (error) {
      // Handle any remaining AbortErrors that might bubble up
      if (
        error instanceof Error &&
        (error.name === "AbortError" ||
          error.message.includes("signal is aborted") ||
          error.message.includes("aborted") ||
          error.message.includes("The operation was aborted") ||
          error.message.includes("signal is aborted without reason"))
      ) {
        console.log("[Notifications] API check aborted in catch block");
        return false;
      }

      console.log(
        "[Notifications] API not available:",
        error instanceof Error ? error.message : "Unknown error",
      );
      return false;
    }
  }, []);

  // Fetch notifications with retry logic
  const fetchNotifications = useCallback(
    async (showLoading = true) => {
      if (!isAuthenticated || !user) {
        setNotifications([]);
        setUnreadCount(0);
        return;
      }

      // Quick check if we're in a valid environment for API calls
      if (typeof window === "undefined" || !window.location) return;

      // Prevent concurrent requests and check if component is still mounted
      if (
        isRequestInProgressRef.current ||
        componentControllerRef.current?.signal.aborted
      ) {
        if (componentControllerRef.current?.signal.aborted) {
          console.log("[Notifications] Component unmounted, skipping request");
        } else {
          console.log(
            "[Notifications] Request already in progress, skipping...",
          );
        }
        return;
      }

      // Additional check to ensure we don't start requests on unmounted components
      if (
        !componentControllerRef.current ||
        componentControllerRef.current.signal.aborted
      ) {
        console.log(
          "[Notifications] Component controller not available or aborted",
        );
        return;
      }

      try {
        isRequestInProgressRef.current = true;
        if (showLoading) setIsLoading(true);

        const token = localStorage.getItem("authToken");
        if (!token) {
          setIsConnected(false);
          return;
        }

        const controller = new AbortController();
        let timeoutId: NodeJS.Timeout | null = null;
        let abortHandler: (() => void) | null = null;
        const componentSignal = componentControllerRef.current?.signal;
        let handlerAttached = false;

        timeoutId = setTimeout(() => {
          if (
            !controller.signal.aborted &&
            !componentControllerRef.current?.signal.aborted
          ) {
            console.log(
              "[Notifications] Request timeout after 15s, aborting...",
            );
            try {
              controller.abort();
            } catch (e) {
              // Silently ignore abort errors
            }
          }
        }, 15000);

        // Listen for component unmount during request
        abortHandler = () => {
          if (!controller.signal.aborted) {
            try {
              controller.abort();
            } catch (e) {
              // Silently ignore abort errors
            }
          }
        };

        if (componentSignal && !componentSignal.aborted) {
          try {
            componentSignal.addEventListener("abort", abortHandler);
            handlerAttached = true;
          } catch (e) {
            // Ignore if listener cannot be added
          }
        }

        try {
          console.log(
            "[Notifications] Making fetch request to /api/notifications",
          );
          const result = await NetworkErrorHandler.safeFetch(
            "/api/notifications?limit=50",
            {
              headers: {
                Authorization: `Bearer ${token}`,
                "Content-Type": "application/json",
              },
              signal: controller.signal,
            },
            "fetch-notifications",
          );

          if (!result.success) {
            // Handle network errors gracefully
            if (result.error?.isNetworkError) {
              NetworkErrorHandler.handleNotificationError(
                new Error(result.error.message),
                "fetch-notifications",
                () => {
                  setIsConnected(false);
                  setNotifications([]);
                  setUnreadCount(0);
                },
                stopPolling,
              );
            }
            return;
          }

          const response = result.response!;

          // Always clear timeout and cleanup on successful response
          if (timeoutId) {
            clearTimeout(timeoutId);
            timeoutId = null;
          }
          if (handlerAttached && componentSignal && abortHandler) {
            try {
              componentSignal.removeEventListener("abort", abortHandler);
            } catch (e) {
              // Ignore cleanup errors
            }
            abortHandler = null;
            handlerAttached = false;
          }

          // Check if component was unmounted during response processing
          if (componentControllerRef.current?.signal.aborted) {
            console.log(
              "[Notifications] Component unmounted during response processing",
            );
            return;
          }

          console.log(
            `[Notifications] Fetch response status: ${response.status}`,
          );

          if (response.ok) {
            const data = await response.json();
            const fetchedNotifications = (data.notifications || []).map(
              (n: any) => {
                // Parse timestamp with validation
                const timestamp = n.createdAt || n.created_at;
                let createdAt: Date;

                if (timestamp) {
                  createdAt = new Date(timestamp);
                  // If invalid, use current time as fallback
                  if (isNaN(createdAt.getTime())) {
                    console.warn(
                      "Invalid notification timestamp:",
                      timestamp,
                      "for notification:",
                      n.id,
                    );
                    createdAt = new Date();
                  }
                } else {
                  console.warn("Missing timestamp for notification:", n.id);
                  createdAt = new Date();
                }

                return {
                  ...n,
                  createdAt,
                };
              },
            );

            setNotifications(fetchedNotifications);
            setUnreadCount(data.unreadCount || 0);
            setIsConnected(true);
            lastFetchTimeRef.current = Date.now();

            // Check for urgent notifications and show as topbar alerts
            const urgentNotifications = fetchedNotifications.filter(
              (n: Notification) => n.urgent && !n.isRead,
            );

            urgentNotifications.forEach((notification: Notification) => {
              addTopbarAlert({
                message: `${notification.title}: ${notification.message}`,
                type:
                  notification.severity === "critical" ? "error" : "warning",
                urgent: true,
                autoExpire: notification.autoExpire || 10000,
              });
            });
          } else {
            setIsConnected(false);
          }
        } catch (fetchError) {
          // Handle AbortError silently - don't throw or log
          if (
            fetchError instanceof Error &&
            (fetchError.name === "AbortError" ||
              fetchError.message.includes("signal is aborted") ||
              fetchError.message.includes("aborted") ||
              fetchError.message.includes("The operation was aborted") ||
              fetchError.message.includes("signal is aborted without reason"))
          ) {
            console.log("[Notifications] Fetch request was aborted");
            return;
          }

          // Handle fetch failures gracefully
          if (
            fetchError instanceof Error &&
            (fetchError.message.includes("Failed to fetch") ||
              fetchError.message.includes("NetworkError") ||
              fetchError.name === "TypeError")
          ) {
            console.log("[Notifications] Network error detected:", {
              message: fetchError.message,
              name: fetchError.name,
              stack: fetchError.stack?.substring(0, 200),
            });
            console.log(
              "[Notifications] Setting offline mode due to network error",
            );
            setIsConnected(false);
            setNotifications([]);
            setUnreadCount(0);
            return;
          }

          console.error("[Notifications] Unexpected fetch error:", fetchError);
          setIsConnected(false);
          // Continue to the main catch block for other errors
          throw fetchError;
        } finally {
          // Always clear timeout and cleanup to prevent memory leaks
          if (timeoutId) {
            clearTimeout(timeoutId);
            timeoutId = null;
          }
          if (handlerAttached && componentSignal && abortHandler) {
            try {
              componentSignal.removeEventListener("abort", abortHandler);
            } catch (cleanupError) {
              // Ignore cleanup errors - listener might already be removed
            }
            abortHandler = null;
            handlerAttached = false;
          }
        }
      } catch (error) {
        // Handle AbortError silently - don't log errors for aborted requests
        if (
          error instanceof Error &&
          (error.name === "AbortError" ||
            error.message.includes("signal is aborted") ||
            error.message.includes("aborted") ||
            error.message.includes("The operation was aborted") ||
            error.message.includes("signal is aborted without reason"))
        ) {
          // Silent return for aborted requests - this is expected behavior
          return;
        }
        setIsConnected(false);

        // Handle specific network errors more gracefully
        if (
          error instanceof Error &&
          (error.message.includes("Failed to fetch") ||
            error.message.includes("NetworkError") ||
            error.name === "TypeError")
        ) {
          // Network error - fail silently, don't spam console
          console.log(
            "[Notifications] Network error, disabling notifications polling",
          );
          setNotifications([]);
          setUnreadCount(0);
          // Stop polling on network errors to prevent spam
          stopPolling();
          return;
        }

        // Silent error handling for polling requests
        if (showLoading) {
          console.warn("Failed to fetch notifications:", error);
        }
      } finally {
        if (showLoading) setIsLoading(false);
        isRequestInProgressRef.current = false;
      }
    },
    [isAuthenticated, user],
  );

  // Add local notification (for real-time updates)
  const addNotification = useCallback(
    (notificationData: Omit<Notification, "id" | "createdAt">) => {
      const newNotification: Notification = {
        ...notificationData,
        id: crypto.randomUUID(),
        createdAt: new Date(),
      };

      setNotifications((prev) => [newNotification, ...prev]);
      if (!newNotification.isRead) {
        setUnreadCount((prev) => prev + 1);
      }

      // Show urgent notifications as topbar alerts
      if (newNotification.urgent) {
        addTopbarAlert({
          message: `${newNotification.title}: ${newNotification.message}`,
          type: newNotification.severity === "critical" ? "error" : "warning",
          urgent: true,
          autoExpire: newNotification.autoExpire || 8000,
        });
      }
    },
    [],
  );

  // Add topbar alert
  const addTopbarAlert = useCallback((alertData: Omit<TopbarAlert, "id">) => {
    const newAlert: TopbarAlert = {
      ...alertData,
      id: crypto.randomUUID(),
    };

    setTopbarAlerts((prev) => [newAlert, ...prev.slice(0, 2)]); // Max 3 alerts

    // Auto-dismiss after specified time
    if (newAlert.autoExpire) {
      setTimeout(() => {
        dismissTopbarAlert(newAlert.id);
      }, newAlert.autoExpire);
    }
  }, []);

  // Dismiss topbar alert
  const dismissTopbarAlert = useCallback((alertId: string) => {
    setTopbarAlerts((prev) => prev.filter((alert) => alert.id !== alertId));
  }, []);

  // Mark notifications as read
  const markAsRead = useCallback(
    async (notificationIds: string[]) => {
      if (componentControllerRef.current?.signal.aborted) return; // Don't attempt if unmounted

      // Try Socket.IO first if connected
      if (socket?.connected) {
        try {
          if (notificationIds.length === 1) {
            socket.emit("mark_notification_read", {
              notificationId: notificationIds[0],
            });
          } else {
            // For multiple notifications, fall back to REST API
            for (const id of notificationIds) {
              socket.emit("mark_notification_read", { notificationId: id });
            }
          }

          // Optimistically update local state
          setNotifications((prev) =>
            prev.map((notification) =>
              notificationIds.includes(notification.id)
                ? { ...notification, isRead: true }
                : notification,
            ),
          );

          setUnreadCount((prev) => Math.max(0, prev - notificationIds.length));
          return;
        } catch (socketError) {
          console.warn(
            "Socket.IO markAsRead failed, falling back to REST:",
            socketError,
          );
        }
      }

      // Fallback to REST API
      if (!isConnected) return;

      try {
        const token = localStorage.getItem("authToken");
        if (!token) return;

        const controller = new AbortController();
        const componentSignal = componentControllerRef.current?.signal;
        let abortHandler: (() => void) | null = null;

        // Abort this request if component unmounts
        if (componentSignal && !componentSignal.aborted) {
          abortHandler = () => {
            if (!controller.signal.aborted) {
              controller.abort();
            }
          };
          componentSignal.addEventListener("abort", abortHandler);
        }

        const result = await NetworkErrorHandler.safeFetch(
          "/api/notifications/mark-read",
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({ notificationIds }),
            signal: controller.signal,
          },
          "mark-notifications-read",
        );

        if (!result.success) {
          if (result.error?.isNetworkError) {
            console.log(
              "[Notifications] Network error marking notifications as read",
            );
            setIsConnected(false);
          }
          return;
        }

        const response = result.response!;

        if (response.ok) {
          const data = await response.json();
          setUnreadCount(data.unreadCount || 0);
          setNotifications((prev) =>
            prev.map((n) =>
              notificationIds.includes(n.id) ? { ...n, isRead: true } : n,
            ),
          );
        } else {
          // If request fails, mark as disconnected
          setIsConnected(false);
        }
      } catch (error) {
        // Handle AbortError silently
        if (
          error instanceof Error &&
          (error.name === "AbortError" ||
            error.message.includes("signal is aborted") ||
            error.message.includes("aborted") ||
            error.message.includes("The operation was aborted"))
        ) {
          return;
        }

        console.warn("Failed to mark notifications as read:", error);
        if (
          error instanceof Error &&
          error.message.includes("Failed to fetch")
        ) {
          setIsConnected(false);
        }
      }
    },
    [isConnected],
  );

  // Mark all notifications as read
  const markAllAsRead = useCallback(async () => {
    if (componentControllerRef.current?.signal.aborted) return; // Don't attempt if unmounted

    // Try Socket.IO first if connected
    if (socket?.connected) {
      try {
        socket.emit("mark_all_notifications_read");

        // Optimistically update local state
        setNotifications((prev) =>
          prev.map((notification) => ({ ...notification, isRead: true })),
        );
        setUnreadCount(0);
        return;
      } catch (socketError) {
        console.warn(
          "Socket.IO markAllAsRead failed, falling back to REST:",
          socketError,
        );
      }
    }

    // Fallback to REST API
    if (!isConnected) return;

    try {
      const token = localStorage.getItem("authToken");
      if (!token) return;

      const controller = new AbortController();
      const componentSignal = componentControllerRef.current?.signal;
      let abortHandler: (() => void) | null = null;

      // Abort this request if component unmounts
      if (componentSignal && !componentSignal.aborted) {
        abortHandler = () => {
          if (!controller.signal.aborted) {
            controller.abort();
          }
        };
        componentSignal.addEventListener("abort", abortHandler);
      }

      const result = await NetworkErrorHandler.safeFetch(
        "/api/notifications/mark-all-read",
        {
          method: "POST",
          headers: { Authorization: `Bearer ${token}` },
          signal: controller.signal,
        },
        "mark-all-notifications-read",
      );

      if (!result.success) {
        if (result.error?.isNetworkError) {
          console.log(
            "[Notifications] Network error marking all notifications as read",
          );
          setIsConnected(false);
        }
        return;
      }

      const response = result.response!;

      if (response.ok) {
        setUnreadCount(0);
        setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
      } else {
        setIsConnected(false);
      }
    } catch (error) {
      // Handle AbortError silently
      if (
        error instanceof Error &&
        (error.name === "AbortError" ||
          error.message.includes("signal is aborted") ||
          error.message.includes("aborted") ||
          error.message.includes("The operation was aborted"))
      ) {
        return;
      }

      console.warn("Failed to mark all notifications as read:", error);
      if (error instanceof Error && error.message.includes("Failed to fetch")) {
        setIsConnected(false);
      }
    }
  }, [isConnected]);

  // Clear all notifications
  const clearAll = useCallback(async () => {
    if (!isConnected || componentControllerRef.current?.signal.aborted) return; // Don't attempt if disconnected or unmounted

    try {
      const token = localStorage.getItem("authToken");
      if (!token) return;

      const controller = new AbortController();
      const componentSignal = componentControllerRef.current?.signal;
      let abortHandler: (() => void) | null = null;

      // Abort this request if component unmounts
      if (componentSignal && !componentSignal.aborted) {
        abortHandler = () => {
          if (!controller.signal.aborted) {
            controller.abort();
          }
        };
        componentSignal.addEventListener("abort", abortHandler);
      }

      const result = await NetworkErrorHandler.safeFetch(
        "/api/notifications/clear-all",
        {
          method: "DELETE",
          headers: { Authorization: `Bearer ${token}` },
          signal: controller.signal,
        },
        "clear-all-notifications",
      );

      if (!result.success) {
        if (result.error?.isNetworkError) {
          console.log(
            "[Notifications] Network error clearing all notifications",
          );
          setIsConnected(false);
        }
        return;
      }

      const response = result.response!;

      if (response.ok) {
        setNotifications([]);
        setUnreadCount(0);
      } else {
        setIsConnected(false);
      }
    } catch (error) {
      // Handle AbortError silently
      if (
        error instanceof Error &&
        (error.name === "AbortError" ||
          error.message.includes("signal is aborted") ||
          error.message.includes("aborted") ||
          error.message.includes("The operation was aborted"))
      ) {
        return;
      }

      console.warn("Failed to clear notifications:", error);
      if (error instanceof Error && error.message.includes("Failed to fetch")) {
        setIsConnected(false);
      }
    }
  }, [isConnected]);

  // Refresh notifications manually
  const refreshNotifications = useCallback(async () => {
    await fetchNotifications(true);
  }, [fetchNotifications]);

  // Initialize and start polling when user is authenticated
  useEffect(() => {
    // Create component-level AbortController
    componentControllerRef.current = new AbortController();

    // Request browser notification permission for urgent notifications
    if ("Notification" in window && Notification.permission === "default") {
      Notification.requestPermission()
        .then((permission) => {
          console.log(
            "[Notifications] Browser notification permission:",
            permission,
          );
        })
        .catch((error) => {
          console.log(
            "[Notifications] Failed to request notification permission:",
            error,
          );
        });
    }

    if (isAuthenticated && user) {
      console.log(
        "[Notifications] Initializing notification system for user:",
        user.id,
      );

      // Add delay to prevent race conditions with auth and check API availability
      const timeoutId = setTimeout(async () => {
        // Check if component was unmounted during the timeout
        if (componentControllerRef.current?.signal.aborted) {
          console.log(
            "[Notifications] Component unmounted during initialization timeout",
          );
          return;
        }

        console.log("[Notifications] Starting API availability check");

        try {
          // Check if notifications API is available
          const apiAvailable = await checkNotificationsAPI();

          // Check again if component was unmounted during API check
          if (componentControllerRef.current?.signal.aborted) {
            console.log("[Notifications] Component unmounted during API check");
            return;
          }

          if (apiAvailable) {
            console.log(
              "[Notifications] API available, starting notification system",
            );
            try {
              await fetchNotifications(true);
              // Try to connect via Socket.IO first, fallback to polling if needed
              connectSocket();
            } catch (error) {
              if (
                error instanceof Error &&
                (error.name === "AbortError" ||
                  error.message.includes("signal is aborted") ||
                  error.message.includes("aborted") ||
                  error.message.includes("The operation was aborted"))
              ) {
                console.log("[Notifications] Initial fetch was aborted");
                return;
              }
              console.warn(
                "[Notifications] Error during initial fetch:",
                error,
              );
              // Set offline mode on initial fetch failure
              setIsConnected(false);
              setNotifications([]);
              setUnreadCount(0);
            }
          } else {
            console.log(
              "[Notifications] API not available, running in offline mode",
            );
            setIsConnected(false);
            setNotifications([]);
            setUnreadCount(0);
          }
        } catch (initError) {
          console.warn(
            "[Notifications] Initialization failed, running in offline mode:",
            initError instanceof Error ? initError.message : "Unknown error",
          );
          setIsConnected(false);
          setNotifications([]);
          setUnreadCount(0);
        }
      }, 3000); // Reduced to 3 seconds for faster startup

      return () => {
        console.log("[Notifications] Cleaning up notification system");
        clearTimeout(timeoutId);
        stopPolling();
        disconnectSocket();
        // Safely abort the component controller
        try {
          if (
            componentControllerRef.current &&
            !componentControllerRef.current.signal.aborted
          ) {
            componentControllerRef.current.abort();
          }
        } catch (abortError) {
          console.log("[Notifications] Cleanup abort completed");
        }
      };
    } else {
      console.log("[Notifications] User not authenticated, cleaning up");
      stopPolling();
      setNotifications([]);
      setUnreadCount(0);
      setTopbarAlerts([]);

      return () => {
        stopPolling();
        // Abort any ongoing requests when component unmounts
        if (componentControllerRef.current) {
          try {
            componentControllerRef.current.abort();
          } catch (error) {
            console.log("[Notifications] Error during cleanup abort:", error);
          }
        }
      };
    }
  }, [
    isAuthenticated,
    user,
    fetchNotifications,
    startPolling,
    stopPolling,
    checkNotificationsAPI,
    connectSocket,
    disconnectSocket,
  ]);

  // Handle page visibility and network connectivity for efficient polling
  useEffect(() => {
    const handleVisibilityChange = () => {
      console.log(
        "[Notifications] Page visibility changed:",
        document.hidden ? "hidden" : "visible",
      );

      if (document.hidden) {
        console.log("[Notifications] Page hidden, stopping polling");
        stopPolling();
      } else if (isAuthenticated && user) {
        console.log("[Notifications] Page visible, checking if refresh needed");

        // Check if component is still mounted
        if (componentControllerRef.current?.signal.aborted) {
          console.log(
            "[Notifications] Component unmounted, skipping visibility refresh",
          );
          return;
        }

        // Refresh when page becomes visible if it's been a while
        const timeSinceLastFetch = Date.now() - lastFetchTimeRef.current;
        console.log(
          `[Notifications] Time since last fetch: ${timeSinceLastFetch}ms`,
        );

        if (timeSinceLastFetch > 60000) {
          // 60 seconds
          console.log(
            "[Notifications] Refreshing notifications due to visibility change",
          );
          try {
            // Use async/await with proper error handling
            fetchNotifications(false).catch((error) => {
              if (
                error instanceof Error &&
                (error.name === "AbortError" ||
                  error.message.includes("signal is aborted") ||
                  error.message.includes("aborted") ||
                  error.message.includes("The operation was aborted"))
              ) {
                console.log("[Notifications] Visibility fetch was aborted");
                return;
              }
              console.warn(
                "[Notifications] Error during visibility change fetch:",
                error,
              );
            });
          } catch (syncError) {
            console.warn(
              "[Notifications] Synchronous error during visibility fetch:",
              syncError,
            );
          }
        }
        console.log("[Notifications] Starting polling after visibility change");
        startPolling();
      }
    };

    // Handle network connectivity changes
    const handleOnline = () => {
      console.log("[Notifications] Network connection restored");
      if (
        isAuthenticated &&
        user &&
        !componentControllerRef.current?.signal.aborted
      ) {
        // Attempt to reconnect when coming back online
        setTimeout(() => {
          fetchNotifications(false).catch(() => {
            console.log(
              "[Notifications] Failed to reconnect after coming online",
            );
          });
        }, 2000);
      }
    };

    const handleOffline = () => {
      console.log("[Notifications] Network connection lost");
      setIsConnected(false);
      stopPolling();
    };

    const handleNetworkIssue = () => {
      console.log("[Notifications] Network connectivity issues detected");
      setIsConnected(false);
      stopPolling();
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    window.addEventListener("networkissue", handleNetworkIssue);

    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
      window.removeEventListener("networkissue", handleNetworkIssue);
    };
  }, [isAuthenticated, user, fetchNotifications, startPolling, stopPolling]);

  const value = {
    notifications,
    topbarAlerts,
    unreadCount,
    isLoading,
    addNotification,
    addTopbarAlert,
    markAsRead,
    markAllAsRead,
    clearAll,
    dismissTopbarAlert,
    refreshNotifications,
    isConnected,
  };

  return (
    <NotificationContext.Provider value={value}>
      {children}
    </NotificationContext.Provider>
  );
};

// Error boundary wrapper to prevent notification issues from crashing the app
export const NotificationProvider: React.FC<NotificationProviderProps> = ({
  children,
}) => {
  try {
    return (
      <NotificationErrorBoundary>
        <NotificationProviderInternal>{children}</NotificationProviderInternal>
      </NotificationErrorBoundary>
    );
  } catch (error) {
    // Handle AbortErrors specifically to prevent them from bubbling up
    if (
      error instanceof Error &&
      (error.name === "AbortError" ||
        error.message.includes("signal is aborted") ||
        error.message.includes("aborted") ||
        error.message.includes("The operation was aborted"))
    ) {
      console.log(
        "[Notifications] AbortError caught in provider boundary, continuing without notifications",
      );
      return <>{children}</>;
    }

    console.warn(
      "[Notifications] Provider error, running without notifications:",
      error,
    );
    return <>{children}</>;
  }
};
