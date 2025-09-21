import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useMemo,
} from "react";
import axios from "axios";
import { toast } from "sonner";
import { useAuth } from "./AuthContext";
import { AutoRefreshProvider, DataDomain } from "./AutoRefreshContext";

interface AdminDataContextType {
  // Statistics
  statistics: any | null;
  loadingStats: boolean;
  refreshStatistics: () => Promise<void>;

  // Users
  users: any[];
  loadingUsers: boolean;
  refreshUsers: () => Promise<void>;

  // Departments
  departments: any[];
  loadingDepartments: boolean;
  refreshDepartments: () => Promise<void>;

  // Activity Logs
  activityLogs: any[];
  loadingLogs: boolean;
  refreshActivityLogs: (params?: any) => Promise<void>;

  // Global refresh
  refreshAllData: () => Promise<void>;
  isOnline: boolean;
  lastUpdate: Date | null;
}

const AdminDataContext = createContext<AdminDataContextType | undefined>(
  undefined,
);

export const useAdminData = () => {
  const context = useContext(AdminDataContext);
  if (context === undefined) {
    throw new Error("useAdminData must be used within an AdminDataProvider");
  }
  return context;
};

interface AdminDataProviderProps {
  children: React.ReactNode;
}

export const AdminDataProvider: React.FC<AdminDataProviderProps> = ({
  children,
}) => {
  const { user, isAuthenticated } = useAuth();

  // State
  const [statistics, setStatistics] = useState<any | null>(null);
  const [loadingStats, setLoadingStats] = useState(false);

  const [users, setUsers] = useState<any[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(false);

  const [departments, setDepartments] = useState<any[]>([]);
  const [loadingDepartments, setLoadingDepartments] = useState(false);

  const [activityLogs, setActivityLogs] = useState<any[]>([]);
  const [loadingLogs, setLoadingLogs] = useState(false);

  const [isOnline, setIsOnline] = useState(true);
  const [lastUpdate, setLastUpdate] = useState<Date | null>(null);
  const [lastStatsUpdate, setLastStatsUpdate] = useState<Date | null>(null);
  const [lastUsersUpdate, setLastUsersUpdate] = useState<Date | null>(null);
  const [lastDepartmentsUpdate, setLastDepartmentsUpdate] =
    useState<Date | null>(null);

  const getAuthHeaders = () => {
    // Check for token in the same way as AuthContext
    const sessionToken = sessionStorage.getItem("authToken");
    const localToken = localStorage.getItem("authToken");
    const isPersistent = localStorage.getItem("authTokenPersistent") === "true";
    const expirationStr = localStorage.getItem("authTokenExpiration");

    // Debug logging for token availability
    console.log("[AdminData] Token check:", {
      hasSessionToken: !!sessionToken,
      hasLocalToken: !!localToken,
      isPersistent,
      hasExpiration: !!expirationStr,
      expirationValid: expirationStr ? new Date(expirationStr) > new Date() : false
    });

    // Prefer session token if available
    if (sessionToken) {
      console.log("[AdminData] Using session token");
      return { Authorization: `Bearer ${sessionToken}` };
    }

    // Check persistent token validity
    if (localToken && isPersistent && expirationStr) {
      const expiration = new Date(expirationStr);
      if (expiration > new Date()) {
        console.log("[AdminData] Using valid persistent token");
        return { Authorization: `Bearer ${localToken}` };
      } else {
        console.log("[AdminData] Persistent token expired, cleaning up");
        // Persistent token expired, clean up
        localStorage.removeItem("authToken");
        localStorage.removeItem("authTokenPersistent");
        localStorage.removeItem("authTokenExpiration");
        return {};
      }
    }

    // Check regular token (fallback)
    if (localToken && !isPersistent) {
      console.log("[AdminData] Using regular local token");
      return { Authorization: `Bearer ${localToken}` };
    }

    console.log("[AdminData] No valid token found");
    return {};
  };

  const retryRequest = async (requestFn: () => Promise<any>, retries = 2) => {
    for (let i = 0; i <= retries; i++) {
      try {
        return await requestFn();
      } catch (error: any) {
        // Handle 401 errors specifically - don't retry, just redirect to login
        if (error.response?.status === 401) {
          console.warn("[AdminData] Authentication failed (401). Redirecting to login.");
          // Clear all auth-related storage
          localStorage.removeItem("authToken");
          localStorage.removeItem("authTokenPersistent");
          localStorage.removeItem("authTokenExpiration");
          sessionStorage.removeItem("authToken");

          // Redirect to login after a brief delay to allow cleanup
          setTimeout(() => {
            window.location.href = '/login';
          }, 100);

          throw new Error("Authentication failed. Please log in again.");
        }

        if (i === retries) {
          throw error;
        }

        // Only retry on timeout or server errors
        if (
          error.code === "ECONNABORTED" ||
          error.message?.includes("timeout") ||
          error.response?.status >= 500
        ) {
          console.log(
            `[AdminData] Retrying request (attempt ${i + 2}/${retries + 1})...`,
          );
          await new Promise((resolve) => setTimeout(resolve, 1000 * (i + 1))); // Exponential backoff
        } else {
          throw error;
        }
      }
    }
  };

  const refreshStatistics = async () => {
    if (!isAuthenticated || user?.role !== "admin") {
      console.log("[AdminData] Skipping statistics refresh - not authenticated admin");
      return;
    }

    // Skip if data was loaded recently (within 2 minutes)
    if (lastStatsUpdate && Date.now() - lastStatsUpdate.getTime() < 120000) {
      console.log("[AdminData] Statistics cache still fresh, skipping refresh");
      return;
    }

    try {
      setLoadingStats(true);
      const headers = getAuthHeaders();

      const response = await retryRequest(() =>
        axios.get("/api/admin/statistics", {
          headers,
          timeout: 25000, // Increased to 25 seconds
        }),
      );

      console.log("[AdminData] Statistics loaded:", response.data);
      setStatistics(response.data);
      setIsOnline(true);
      const now = new Date();
      setLastUpdate(now);
      setLastStatsUpdate(now);
    } catch (error: any) {
      console.error("[AdminData] Error loading statistics:", error);
      setIsOnline(false);

      if (error.response?.status === 403) {
        toast.error("Admin access required");
      } else if (error.response?.status === 401) {
        toast.error("Please login again");
      } else if (error.response?.status === 500) {
        console.warn(
          "[AdminData] Server error loading statistics, using fallback",
        );
        // Set minimal fallback data for statistics
        setStatistics({
          totalUsers: 0,
          activeUsers: 0,
          totalStorage: 100 * 1024 * 1024 * 1024, // 100GB
          usedStorage: 0,
          totalFiles: 0,
          totalFolders: 0,
          sharedFiles: 0,
          sharedFolders: 0,
          todayUploads: 0,

          topDepartments: [],
        });
      }
    } finally {
      setLoadingStats(false);
    }
  };

  const refreshUsers = async () => {
    if (!isAuthenticated || user?.role !== "admin") {
      console.log("[AdminData] Skipping users refresh - not authenticated admin");
      return;
    }

    try {
      setLoadingUsers(true);
      const headers = getAuthHeaders();

      const response = await retryRequest(() =>
        axios.get("/api/admin/users", {
          headers,
          timeout: 20000, // Increased to 20 seconds
        }),
      );

      console.log("[AdminData] Users loaded:", response.data.length || 0);
      setUsers(Array.isArray(response.data) ? response.data : []);
      setIsOnline(true);
    } catch (error: any) {
      console.error("[AdminData] Error loading users:", error);
      setIsOnline(false);
      setUsers([]);

      if (error.response?.status === 500) {
        console.warn(
          "[AdminData] Server error loading users, check database configuration",
        );
      }
    } finally {
      setLoadingUsers(false);
    }
  };

  const refreshDepartments = async () => {
    if (!isAuthenticated || user?.role !== "admin") {
      console.log("[AdminData] Skipping departments refresh - not authenticated admin");
      return;
    }

    try {
      setLoadingDepartments(true);
      const headers = getAuthHeaders();

      const response = await retryRequest(() =>
        axios.get("/api/admin/departments", {
          headers,
          timeout: 20000, // Increased to 20 seconds
        }),
      );

      console.log("[AdminData] Departments loaded:", response.data.length || 0);
      setDepartments(Array.isArray(response.data) ? response.data : []);
      setIsOnline(true);
    } catch (error: any) {
      console.error("[AdminData] Error loading departments:", error);
      setIsOnline(false);
      setDepartments([]);

      if (error.response?.status === 500) {
        console.warn(
          "[AdminData] Server error loading departments, check database configuration",
        );
      }
    } finally {
      setLoadingDepartments(false);
    }
  };

  const refreshActivityLogs = async (params: any = {}) => {
    if (!isAuthenticated || user?.role !== "admin") {
      console.log("[AdminData] Skipping activity logs refresh - not authenticated admin");
      return;
    }

    try {
      setLoadingLogs(true);
      const headers = getAuthHeaders();

      const queryParams = new URLSearchParams({
        page: "1",
        limit: "50",
        ...params,
      });

      const response = await retryRequest(() =>
        axios.get(`/api/admin/activity-logs?${queryParams}`, {
          headers,
          timeout: 25000, // Increased to 25 seconds
        }),
      );

      console.log(
        "[AdminData] Activity logs loaded:",
        response.data.totalItems || 0,
      );

      if (response.data.error) {
        console.warn(
          "[AdminData] Activity logs API warning:",
          response.data.error,
        );
      }

      setActivityLogs(
        Array.isArray(response.data.logs) ? response.data.logs : [],
      );
      setIsOnline(true);
    } catch (error: any) {
      console.error("[AdminData] Error loading activity logs:", error);
      setIsOnline(false);
      setActivityLogs([]);

      if (error.code === "ECONNABORTED" || error.message.includes("timeout")) {
        console.warn(
          "[AdminData] Activity logs timeout - database may be slow, will retry later",
        );
        toast.error("Activity logs loading slowly, please wait...", {
          duration: 3000,
        });
      } else if (error.response?.status === 500) {
        console.warn(
          "[AdminData] Server error loading activity logs, check database configuration",
        );
      }
    } finally {
      setLoadingLogs(false);
    }
  };

  const refreshAllData = async () => {
    if (user?.role !== "admin") {
      console.log("[AdminData] User is not admin, skipping data refresh");
      return;
    }

    console.log("[AdminData] Refreshing all admin data...");

    // Load data in sequence to reduce server load
    try {
      await refreshStatistics();
      await refreshUsers();
      await refreshDepartments();
      await refreshActivityLogs();
      console.log("[AdminData] All admin data refreshed successfully");
    } catch (error) {
      console.error("[AdminData] Error during data refresh:", error);
      // Don't fail completely - some data may have loaded successfully
    }
  };

  // Initial load when user changes
  useEffect(() => {
    if (user?.role === "admin") {
      // Add delay to prevent race conditions during auth
      const timeoutId = setTimeout(() => {
        refreshAllData();
      }, 2000);

      return () => clearTimeout(timeoutId);
    }
  }, [user]);

  // Create refresh handlers map for AutoRefreshProvider
  const refreshHandlers = useMemo(() => {
    const handlers = new Map<DataDomain, () => Promise<void>>();
    handlers.set("statistics", refreshStatistics);
    handlers.set("users", refreshUsers);
    handlers.set("departments", refreshDepartments);
    handlers.set("activity_logs", refreshActivityLogs);
    return handlers;
  }, [
    refreshStatistics,
    refreshUsers,
    refreshDepartments,
    refreshActivityLogs,
  ]);

  const value = {
    statistics,
    loadingStats,
    refreshStatistics,
    users,
    loadingUsers,
    refreshUsers,
    departments,
    loadingDepartments,
    refreshDepartments,
    activityLogs,
    loadingLogs,
    refreshActivityLogs,
    refreshAllData,
    isOnline,
    lastUpdate,
  };

  return (
    <AutoRefreshProvider
      refreshHandlers={refreshHandlers}
      config={{
        enabled: user?.role === "admin",
        intervalMs: 60000, // 1 minute for admin data
        backgroundRefresh: true,
        smartRefresh: true,
      }}
    >
      <AdminDataContext.Provider value={value}>
        {children}
      </AdminDataContext.Provider>
    </AutoRefreshProvider>
  );
};
