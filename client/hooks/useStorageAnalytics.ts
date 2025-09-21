import { useState, useEffect, useCallback } from "react";
import axios from "axios";
import { toast } from "sonner";

interface DepartmentStorageData {
  department_id: string;
  department_name: string;
  user_count: number;
  total_files: number;
  total_storage: number;
  storage_limit: number | null;
  average_file_size: number;
}

interface StorageMetrics {
  totalStorage: number;
  totalAllocated: number;
  totalUsed: number;
  efficiency: number;
  departmentCount: number;
  avgStoragePerUser: number;
  avgStoragePerDepartment: number;
  healthyDepartments: number;
  warningDepartments: number;
  criticalDepartments: number;
}

interface UseStorageAnalyticsReturn {
  data: DepartmentStorageData[];
  metrics: StorageMetrics | null;
  loading: boolean;
  error: string | null;
  refetch: () => Promise<void>;
  lastUpdated: Date | null;
}

export const useStorageAnalytics = (): UseStorageAnalyticsReturn => {
  const [data, setData] = useState<DepartmentStorageData[]>([]);
  const [metrics, setMetrics] = useState<StorageMetrics | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);

  const getStorageStatus = (
    used: number,
    limit: number | null,
  ): "healthy" | "warning" | "critical" => {
    if (!limit) return "healthy";
    const percentage = (used / limit) * 100;
    if (percentage >= 90) return "critical";
    if (percentage >= 75) return "warning";
    return "healthy";
  };

  const calculateMetrics = useCallback(
    (departments: DepartmentStorageData[]): StorageMetrics => {
      // Ensure departments is an array
      const deptArray = Array.isArray(departments) ? departments : [];

      const totalUsed = deptArray.reduce(
        (sum, dept) => sum + dept.total_storage,
        0,
      );
      const totalAllocated = deptArray.reduce(
        (sum, dept) => sum + (dept.storage_limit || 0),
        0,
      );
      const totalUsers = deptArray.reduce(
        (sum, dept) => sum + dept.user_count,
        0,
      );

      // Calculate department health status counts
      let healthyCount = 0;
      let warningCount = 0;
      let criticalCount = 0;

      deptArray.forEach((dept) => {
        const status = getStorageStatus(dept.total_storage, dept.storage_limit);
        switch (status) {
          case "healthy":
            healthyCount++;
            break;
          case "warning":
            warningCount++;
            break;
          case "critical":
            criticalCount++;
            break;
        }
      });

      return {
        totalStorage: totalAllocated,
        totalAllocated,
        totalUsed,
        efficiency: totalAllocated > 0 ? (totalUsed / totalAllocated) * 100 : 0,
        departmentCount: deptArray.length,
        avgStoragePerUser: totalUsers > 0 ? totalUsed / totalUsers : 0,
        avgStoragePerDepartment:
          deptArray.length > 0 ? totalUsed / deptArray.length : 0,
        healthyDepartments: healthyCount,
        warningDepartments: warningCount,
        criticalDepartments: criticalCount,
      };
    },
    [],
  );

  const fetchData = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);

      const token = localStorage.getItem("authToken");
      if (!token) {
        throw new Error("Authentication required");
      }

      const response = await axios.get("/api/admin/storage/departments", {
        headers: { Authorization: `Bearer ${token}` },
        timeout: 10000,
      });

      // Ensure response.data is an array and map to correct structure
      const responseData = response.data;
      const rawData = Array.isArray(responseData) ? responseData : [];

      if (!Array.isArray(responseData)) {
        console.warn(
          "[StorageAnalytics] API response is not an array:",
          responseData,
        );
      }

      // Map and validate the data structure to match our interface
      const departmentData: DepartmentStorageData[] = rawData.map((dept: any) => {
        const parsedLimit = Number(dept.storage_limit);
        const storage_limit = Number.isFinite(parsedLimit)
          ? parsedLimit
          : (dept.storage_limit === null || typeof dept.storage_limit === 'undefined')
            ? null
            : 0;
        return {
          department_id: String(dept.id || dept.department_id || ''),
          department_name: String(dept.name || dept.department_name || 'Unknown Department'),
          user_count: Number(dept.user_count) || 0,
          total_files: Number(dept.file_count || dept.total_files) || 0,
          total_storage: Number(dept.total_storage) || 0,
          storage_limit,
          average_file_size: Number(dept.avg_file_size || dept.average_file_size) || 0,
        };
      });

      setData(departmentData);

      const calculatedMetrics = calculateMetrics(departmentData);
      setMetrics(calculatedMetrics);

      setLastUpdated(new Date());
      setError(null);

      console.log("[StorageAnalytics] Data updated:", {
        departments: departmentData.length,
        totalUsed: calculatedMetrics.totalUsed,
        efficiency: calculatedMetrics.efficiency,
      });
    } catch (err: any) {
      console.error("Error fetching storage analytics:", err);

      const errorMessage =
        err.response?.status === 401
          ? "Authentication expired. Please login again."
          : err.response?.status === 403
            ? "Admin access required."
            : "Failed to load storage analytics";

      setError(errorMessage);
      toast.error(errorMessage);

      // Set fallback empty data
      setData([]);
      setMetrics({
        totalStorage: 100 * 1024 * 1024 * 1024,
        totalAllocated: 0,
        totalUsed: 0,
        efficiency: 0,
        departmentCount: 0,
        avgStoragePerUser: 0,
        avgStoragePerDepartment: 0,
        healthyDepartments: 0,
        warningDepartments: 0,
        criticalDepartments: 0,
      });
    } finally {
      setLoading(false);
    }
  }, [calculateMetrics]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  return {
    data,
    metrics,
    loading,
    error,
    refetch: fetchData,
    lastUpdated,
  };
};
