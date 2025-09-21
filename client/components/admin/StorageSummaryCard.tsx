import React from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import {
  FiHardDrive,
  FiTrendingUp,
  FiTrendingDown,
  FiAlertTriangle,
  FiCheckCircle,
} from "react-icons/fi";
import { useStorageAnalytics } from "@/hooks/useStorageAnalytics";

interface StorageSummaryCardProps {
  className?: string;
}

export const StorageSummaryCard: React.FC<StorageSummaryCardProps> = ({
  className,
}) => {
  const { metrics, loading, error } = useStorageAnalytics();

  const formatBytes = (bytes: number): string => {
    if (bytes === 0) return "0 B";
    const k = 1024;
    const sizes = ["B", "KB", "MB", "GB", "TB"];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return `${parseFloat((bytes / Math.pow(k, i)).toFixed(2))} ${sizes[i]}`;
  };

  const getOverallHealthStatus = () => {
    if (!metrics) return { status: "unknown", color: "text-gray-500" };

    const { criticalDepartments, warningDepartments, healthyDepartments } =
      metrics;
    const total = criticalDepartments + warningDepartments + healthyDepartments;

    if (criticalDepartments > 0) {
      return { status: "critical", color: "text-red-600" };
    }
    if (warningDepartments > total * 0.3) {
      return { status: "warning", color: "text-yellow-600" };
    }
    return { status: "healthy", color: "text-green-600" };
  };

  if (loading) {
    return (
      <Card className={className}>
        <CardHeader className="space-y-0 pb-2">
          <div className="h-4 bg-muted rounded animate-pulse" />
        </CardHeader>
        <CardContent>
          <div className="h-8 bg-muted rounded animate-pulse mb-2" />
          <div className="h-2 bg-muted rounded animate-pulse mb-2" />
          <div className="h-3 bg-muted rounded animate-pulse" />
        </CardContent>
      </Card>
    );
  }

  if (error || !metrics) {
    return (
      <Card className={className}>
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
          <CardTitle className="text-sm font-medium">
            Storage Overview
          </CardTitle>
          <FiAlertTriangle className="h-4 w-4 text-destructive" />
        </CardHeader>
        <CardContent>
          <div className="text-2xl font-bold text-muted-foreground">Error</div>
          <p className="text-xs text-destructive">
            Failed to load storage data
          </p>
        </CardContent>
      </Card>
    );
  }

  const usagePercentage = (metrics.totalUsed / metrics.totalStorage) * 100;
  const healthStatus = getOverallHealthStatus();

  return (
    <Card className={className}>
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
        <CardTitle className="text-sm font-medium">Storage Overview</CardTitle>
        <FiHardDrive className="h-4 w-4 text-muted-foreground" />
      </CardHeader>
      <CardContent>
        <div className="space-y-3">
          <div>
            <div className="text-2xl font-bold">
              {formatBytes(metrics.totalUsed)}
            </div>
            <p className="text-xs text-muted-foreground">
              of {formatBytes(metrics.totalStorage)} total
            </p>
          </div>

          <Progress value={usagePercentage} className="h-2" />

          <div className="flex items-center justify-between text-xs">
            <div className="flex items-center space-x-1">
              <span className="text-muted-foreground">
                {metrics.departmentCount} departments
              </span>
            </div>
            <div className="flex items-center space-x-1">
              {healthStatus.status === "healthy" ? (
                <FiCheckCircle className={`h-3 w-3 ${healthStatus.color}`} />
              ) : (
                <FiAlertTriangle className={`h-3 w-3 ${healthStatus.color}`} />
              )}
              <span className={`capitalize ${healthStatus.color}`}>
                {healthStatus.status}
              </span>
            </div>
          </div>

          {/* Health breakdown */}
          <div className="flex space-x-1 text-xs">
            {metrics.healthyDepartments > 0 && (
              <Badge
                variant="outline"
                className="text-green-600 border-green-200"
              >
                {metrics.healthyDepartments} healthy
              </Badge>
            )}
            {metrics.warningDepartments > 0 && (
              <Badge
                variant="outline"
                className="text-yellow-600 border-yellow-200"
              >
                {metrics.warningDepartments} warning
              </Badge>
            )}
            {metrics.criticalDepartments > 0 && (
              <Badge variant="outline" className="text-red-600 border-red-200">
                {metrics.criticalDepartments} critical
              </Badge>
            )}
          </div>

          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Avg per user: {formatBytes(metrics.avgStoragePerUser)}</span>
            {metrics.efficiency > 0 && (
              <span className="flex items-center space-x-1">
                {metrics.efficiency > 80 ? (
                  <FiTrendingUp className="h-3 w-3 text-green-600" />
                ) : (
                  <FiTrendingDown className="h-3 w-3 text-yellow-600" />
                )}
                <span>{metrics.efficiency.toFixed(1)}% efficiency</span>
              </span>
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  );
};
