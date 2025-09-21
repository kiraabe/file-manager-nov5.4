import React, { useState, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  FiHardDrive,
  FiUsers,
  FiHome,
  FiTrendingUp,
  FiTrendingDown,
  FiPieChart,
  FiBarChart2,
  FiAlertTriangle,
  FiCheckCircle,
} from "react-icons/fi";
import { useAdminData } from "@/context/AdminDataContext";
import { useStorageAnalytics } from "@/hooks/useStorageAnalytics";
import { formatDateTime } from "@/utils/dateUtils";
import { DepartmentStorageBreakdownChart } from "./DepartmentStorageBreakdownChart";

interface DepartmentStorageDataWithStatus {
  department_id: string;
  department_name: string;
  user_count: number;
  total_files: number;
  total_storage: number;
  storage_limit: number | null;
  average_file_size: number;
  growth_rate: number;
  status: "healthy" | "warning" | "critical";
}

export const DepartmentStorageAnalytics: React.FC = () => {
  const PER_USER_LIMIT_BYTES = 10 * 1024 * 1024 * 1024; // 10 GB per user
  const { isOnline } = useAdminData();
  const {
    data: departmentData,
    metrics,
    loading,
    error,
    lastUpdated,
  } = useStorageAnalytics();
  const [sortBy, setSortBy] = useState<string>("user_count");
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("desc");
  const [filterStatus, setFilterStatus] = useState<string>("all");

  const formatBytes = (bytes: number): string => {
    // Handle null, undefined, or non-numeric values
    const numBytes = Number(bytes) || 0;
    if (numBytes === 0) return "0 B";

    const k = 1024;
    const sizes = ["B", "KB", "MB", "GB", "TB"];
    const i = Math.floor(Math.log(numBytes) / Math.log(k));
    return `${parseFloat((numBytes / Math.pow(k, i)).toFixed(2))} ${sizes[i]}`;
  };

  const formatPercentage = (value: number): string => {
    const numValue = Number(value) || 0;
    return `${numValue.toFixed(1)}%`;
  };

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

  const getStatusColor = (status: string): string => {
    switch (status) {
      case "critical":
        return "text-red-600";
      case "warning":
        return "text-yellow-600";
      case "healthy":
        return "text-green-600";
      default:
        return "text-gray-600";
    }
  };

  const getStatusBadgeVariant = (status: string) => {
    switch (status) {
      case "critical":
        return "destructive";
      case "warning":
        return "secondary";
      case "healthy":
        return "default";
      default:
        return "outline";
    }
  };

  // Add computed data with status for each department
  const departmentDataWithStatus = React.useMemo(() => {
    if (!Array.isArray(departmentData)) {
      return [];
    }

    return departmentData.map((dept) => {
      // Ensure all required fields exist with proper defaults
      const safeDept = {
        department_id: String(dept.department_id || ''),
        department_name: String(dept.department_name || 'Unknown Department'),
        user_count: Number(dept.user_count) || 0,
        total_files: Number(dept.total_files) || 0,
        total_storage: Number(dept.total_storage) || 0,
        storage_limit: dept.storage_limit ? Number(dept.storage_limit) : null,
        average_file_size: Number(dept.average_file_size) || 0,
      };

      return {
        ...safeDept,
        status: getStorageStatus(safeDept.total_storage, safeDept.storage_limit),
        growth_rate: Math.random() * 20 - 10, // Mock growth rate - in real app this would come from API
      };
    });
  }, [departmentData]);

  const sortedData = React.useMemo(() => {
    let filtered = departmentDataWithStatus;

    if (filterStatus !== "all") {
      filtered = filtered.filter((dept) => dept.status === filterStatus);
    }

    return filtered.sort((a, b) => {
      const aValue = a[sortBy as keyof typeof a] as number;
      const bValue = b[sortBy as keyof typeof b] as number;
      return sortOrder === "asc" ? aValue - bValue : bValue - aValue;
    });
  }, [departmentDataWithStatus, sortBy, sortOrder, filterStatus]);

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Card key={i}>
              <CardHeader className="space-y-0 pb-2">
                <div className="h-4 bg-muted rounded animate-pulse" />
              </CardHeader>
              <CardContent>
                <div className="h-8 bg-muted rounded animate-pulse mb-2" />
                <div className="h-3 bg-muted rounded animate-pulse" />
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <Card>
        <CardContent className="p-6">
          <div className="text-center">
            <FiAlertTriangle className="h-12 w-12 text-destructive mx-auto mb-4" />
            <h3 className="text-lg font-medium mb-2">
              Storage Analytics Error
            </h3>
            <p className="text-muted-foreground mb-4">{error}</p>
            <p className="text-sm text-muted-foreground">
              Last updated: {formatDateTime(lastUpdated)}
            </p>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      {/* Storage Overview Cards */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">
              Total Storage Used
            </CardTitle>
            <FiHardDrive className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {formatBytes(metrics?.totalUsed || 0)}
            </div>
            <p className="text-xs text-muted-foreground">
              of {formatBytes(metrics?.totalStorage || 0)} available
            </p>
            <Progress
              value={
                metrics && metrics.totalStorage > 0
                  ? (metrics.totalUsed / metrics.totalStorage) * 100
                  : 0
              }
              className="mt-3"
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">
              Storage Efficiency
            </CardTitle>
            <FiPieChart className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {formatPercentage(metrics?.efficiency || 0)}
            </div>
            <p className="text-xs text-muted-foreground">
              allocated storage utilization
            </p>
            <div className="flex items-center pt-1">
              {(metrics?.efficiency || 0) > 80 ? (
                <FiTrendingUp className="h-3 w-3 text-green-600 mr-1" />
              ) : (
                <FiTrendingDown className="h-3 w-3 text-red-600 mr-1" />
              )}
              <span className="text-xs text-muted-foreground">
                vs allocated space
              </span>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Departments</CardTitle>
            <FiHome className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {metrics?.departmentCount || 0}
            </div>
            <p className="text-xs text-muted-foreground">
              active departments tracked
            </p>
            <div className="flex items-center pt-1">
              <FiUsers className="h-3 w-3 text-blue-600 mr-1" />
              <span className="text-xs text-muted-foreground">
                {formatBytes(metrics?.avgStoragePerUser || 0)}/user avg
              </span>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">System Status</CardTitle>
            {isOnline ? (
              <FiCheckCircle className="h-4 w-4 text-green-600" />
            ) : (
              <FiAlertTriangle className="h-4 w-4 text-red-600" />
            )}
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {isOnline ? "Online" : "Offline"}
            </div>
            <p className="text-xs text-muted-foreground">
              real-time monitoring active
            </p>
            <div className="flex items-center pt-1">
              <div
                className={`h-2 w-2 rounded-full mr-2 ${isOnline ? "bg-green-600" : "bg-red-600"}`}
              />
              <span className="text-xs text-muted-foreground">
                {isOnline ? "All systems operational" : "Connection issues"}
              </span>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Storage Usage Breakdown (amCharts) */}
      {Array.isArray(departmentDataWithStatus) && departmentDataWithStatus.length > 0 && metrics ? (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center">
              <FiPieChart className="h-5 w-5 mr-2" />
              Storage Usage Breakdown (by Department)
            </CardTitle>
          </CardHeader>
          <CardContent>
            <DepartmentStorageBreakdownChart data={departmentDataWithStatus} total={metrics.totalUsed || 0} />
          </CardContent>
        </Card>
      ) : null}

      {/* Department Storage Table */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="flex items-center">
                <FiBarChart2 className="h-5 w-5 mr-2" />
                Department Storage by Users
              </CardTitle>
              <p className="text-sm text-muted-foreground mt-1">
                Detailed storage usage breakdown by department
              </p>
            </div>
            <div className="flex items-center space-x-2">
              <Select value={filterStatus} onValueChange={setFilterStatus}>
                <SelectTrigger className="w-[130px]">
                  <SelectValue placeholder="Filter by status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Status</SelectItem>
                  <SelectItem value="healthy">Healthy</SelectItem>
                  <SelectItem value="warning">Warning</SelectItem>
                  <SelectItem value="critical">Critical</SelectItem>
                </SelectContent>
              </Select>

              <Select value={sortBy} onValueChange={setSortBy}>
                <SelectTrigger className="w-[150px]">
                  <SelectValue placeholder="Sort by" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="total_storage">Storage Used</SelectItem>
                  <SelectItem value="user_count">User Count</SelectItem>
                  <SelectItem value="total_files">File Count</SelectItem>
                  <SelectItem value="storage_limit">Capacity</SelectItem>
                  <SelectItem value="growth_rate">Growth Rate</SelectItem>
                </SelectContent>
              </Select>

              <Button
                variant="outline"
                size="sm"
                onClick={() =>
                  setSortOrder(sortOrder === "asc" ? "desc" : "asc")
                }
              >
                {sortOrder === "asc" ? (
                  <FiTrendingUp className="h-4 w-4" />
                ) : (
                  <FiTrendingDown className="h-4 w-4" />
                )}
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Department</TableHead>
                <TableHead>Users</TableHead>
                <TableHead>Files</TableHead>
                <TableHead>Storage Used</TableHead>
                <TableHead>Capacity</TableHead>
                <TableHead>Usage %</TableHead>
                <TableHead>Avg File Size</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {sortedData.map((department) => {
                const capacity = (department.user_count || 0) * PER_USER_LIMIT_BYTES;
                const hasCapacity = capacity > 0;
                const usagePercent = hasCapacity
                  ? Math.min((department.total_storage / capacity) * 100, 100)
                  : 0;

                return (
                  <TableRow key={department.department_id}>
                    <TableCell className="font-medium">
                      <div className="flex items-center space-x-2">
                        <FiHome className="h-4 w-4 text-muted-foreground" />
                        <span>{department.department_name}</span>
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center space-x-1">
                        <FiUsers className="h-3 w-3 text-muted-foreground" />
                        <span>{department.user_count}</span>
                      </div>
                    </TableCell>
                    <TableCell>
                      {(department.total_files || 0).toLocaleString()}
                    </TableCell>
                    <TableCell className="font-mono">
                      {formatBytes(department.total_storage)}
                    </TableCell>
                    <TableCell className="font-mono">
                      {department.user_count === 0 ? (
                        <span>—</span>
                      ) : (
                        <div className="space-y-0.5">
                          <div>{formatBytes(capacity)}</div>
                          <div className="text-xs text-muted-foreground">
                            {department.user_count} × {formatBytes(PER_USER_LIMIT_BYTES)}
                          </div>
                        </div>
                      )}
                    </TableCell>
                    <TableCell>
                      {department.user_count === 0 ? (
                        <span className="text-muted-foreground">—</span>
                      ) : hasCapacity ? (
                        <div className="space-y-1">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-medium">
                              {formatBytes(department.total_storage)} used
                            </span>
                            <span className="text-muted-foreground">
                              {formatBytes(Math.max(capacity - department.total_storage, 0))} free
                            </span>
                          </div>
                          <div className="w-full h-2 rounded bg-muted overflow-hidden">
                            <div
                              className="h-2 bg-primary"
                              style={{ width: `${usagePercent}%` }}
                            />
                          </div>
                        </div>
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </TableCell>
                    <TableCell className="font-mono">
                      {formatBytes(department.average_file_size || 0)}
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant={
                          getStatusBadgeVariant(department.status) as any
                        }
                      >
                        <span className="capitalize">{department.status}</span>
                      </Badge>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>

          {sortedData.length === 0 && (
            <div className="text-center py-8">
              <FiHardDrive className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
              <h3 className="text-lg font-medium">No Storage Data</h3>
              <p className="text-muted-foreground">
                {filterStatus !== "all"
                  ? `No departments with ${filterStatus} status found.`
                  : "No department storage data available."}
              </p>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
};
