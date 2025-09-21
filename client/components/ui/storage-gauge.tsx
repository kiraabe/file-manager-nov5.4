import React from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { FiHardDrive, FiAlertTriangle, FiCheckCircle } from "react-icons/fi";
import { cn } from "@/lib/utils";

interface StorageGaugeProps {
  used: number;
  total: number;
  title?: string;
  warningThreshold?: number;
  criticalThreshold?: number;
  className?: string;
}

interface DetailedStorageGaugeProps extends StorageGaugeProps {
  showDetails?: boolean;
}

const formatBytes = (bytes: number) => {
  if (bytes === 0) return "0 Bytes";
  const k = 1024;
  const sizes = ["Bytes", "KB", "MB", "GB", "TB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + " " + sizes[i];
};

export const StorageGauge: React.FC<StorageGaugeProps> = ({
  used,
  total,
  title = "Storage",
  warningThreshold = 75,
  criticalThreshold = 90,
  className,
}) => {
  const percentage = total > 0 ? (used / total) * 100 : 0;
  const available = total - used;

  const getStatusColor = () => {
    if (percentage >= criticalThreshold) return "text-red-600";
    if (percentage >= warningThreshold) return "text-yellow-600";
    return "text-green-600";
  };

  const getStatusIcon = () => {
    if (percentage >= criticalThreshold) return FiAlertTriangle;
    if (percentage >= warningThreshold) return FiAlertTriangle;
    return FiCheckCircle;
  };

  const getProgressColor = () => {
    if (percentage >= criticalThreshold) return "bg-red-500";
    if (percentage >= warningThreshold) return "bg-yellow-500";
    return "bg-green-500";
  };

  const StatusIcon = getStatusIcon();

  return (
    <div className={cn("space-y-3", className)}>
      <div className="flex items-center justify-between">
        <div className="flex items-center space-x-2">
          <FiHardDrive className="h-4 w-4 text-muted-foreground" />
          <span className="text-sm font-medium">{title}</span>
        </div>
        <StatusIcon className={`h-4 w-4 ${getStatusColor()}`} />
      </div>

      <div className="space-y-2">
        <Progress value={percentage} className="h-2" />
        <div className="flex justify-between text-xs text-muted-foreground">
          <span>{formatBytes(used)} used</span>
          <span>{formatBytes(available)} free</span>
        </div>
        <div className="text-center">
          <span className={`text-sm font-medium ${getStatusColor()}`}>
            {percentage.toFixed(1)}% used
          </span>
        </div>
      </div>
    </div>
  );
};

export const DetailedStorageGauge: React.FC<DetailedStorageGaugeProps> = ({
  used,
  total,
  title = "Storage Usage",
  warningThreshold = 75,
  criticalThreshold = 90,
  showDetails = true,
  className,
}) => {
  const percentage = total > 0 ? (used / total) * 100 : 0;
  const available = total - used;

  const getStatusInfo = () => {
    if (percentage >= criticalThreshold) {
      return {
        status: "Critical",
        color: "text-red-600",
        bgColor: "bg-red-50 border-red-200",
        icon: FiAlertTriangle,
        message: "Storage is critically full. Immediate action required.",
      };
    }
    if (percentage >= warningThreshold) {
      return {
        status: "Warning",
        color: "text-yellow-600",
        bgColor: "bg-yellow-50 border-yellow-200",
        icon: FiAlertTriangle,
        message: "Storage is getting full. Consider cleaning up files.",
      };
    }
    return {
      status: "Healthy",
      color: "text-green-600",
      bgColor: "bg-green-50 border-green-200",
      icon: FiCheckCircle,
      message: "Storage usage is within normal limits.",
    };
  };

  const statusInfo = getStatusInfo();
  const StatusIcon = statusInfo.icon;

  return (
    <Card className={cn(statusInfo.bgColor, className)}>
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
        <CardTitle className="text-sm font-medium">{title}</CardTitle>
        <StatusIcon className={`h-4 w-4 ${statusInfo.color}`} />
      </CardHeader>
      <CardContent>
        <div className="space-y-4">
          <div className="text-center">
            <div className={`text-3xl font-bold ${statusInfo.color}`}>
              {percentage.toFixed(0)}%
            </div>
            <Badge
              variant="outline"
              className={`${statusInfo.color} border-current`}
            >
              {statusInfo.status}
            </Badge>
          </div>

          <Progress value={percentage} className="h-3" />

          <div className="grid grid-cols-2 gap-4 text-sm">
            <div>
              <p className="text-muted-foreground">Used</p>
              <p className="font-medium">{formatBytes(used)}</p>
            </div>
            <div>
              <p className="text-muted-foreground">Available</p>
              <p className="font-medium">{formatBytes(available)}</p>
            </div>
          </div>

          <div>
            <p className="text-muted-foreground text-xs">Total Capacity</p>
            <p className="font-medium text-sm">{formatBytes(total)}</p>
          </div>

          {showDetails && (
            <div className="pt-2 border-t">
              <p className={`text-xs ${statusInfo.color}`}>
                {statusInfo.message}
              </p>
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
};

// Export both components for different use cases
export default StorageGauge;
