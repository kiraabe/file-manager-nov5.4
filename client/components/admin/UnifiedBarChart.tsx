import React from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  FiBarChart2,
  FiUsers,
  FiFile,
  FiHardDrive,
  FiActivity,
} from "react-icons/fi";

interface ChartData {
  category: string;
  sections: Array<{
    label: string;
    value: number;
    color: string;
    icon?: React.ReactNode;
    unit?: string;
  }>;
}

interface UnifiedBarChartProps {
  stats: any;
}

export const UnifiedBarChart: React.FC<UnifiedBarChartProps> = ({ stats }) => {
  // Prepare chart data from statistics
  const chartData: ChartData[] = [
    {
      category: "File Types",
      sections: (stats?.fileTypeDistribution || [])
        .slice(0, 6)
        .map((type: any, index: number) => {
          const colors = [
            "bg-red-500",
            "bg-blue-500",
            "bg-green-500",
            "bg-yellow-500",
            "bg-purple-500",
            "bg-gray-500",
          ];
          return {
            label: type.type?.toUpperCase() || "Unknown",
            value: type.count || 0,
            color: colors[index % colors.length],
            icon: <FiFile className="h-3 w-3" />,
            unit: "files",
          };
        }),
    },
    {
      category: "Departments",
      sections: (stats?.topDepartments || [])
        .slice(0, 5)
        .map((dept: any, index: number) => {
          const colors = [
            "bg-indigo-500",
            "bg-pink-500",
            "bg-cyan-500",
            "bg-orange-500",
            "bg-emerald-500",
          ];
          return {
            label: dept.name || "Unknown",
            value: dept.userCount || 0,
            color: colors[index % colors.length],
            icon: <FiUsers className="h-3 w-3" />,
            unit: "users",
          };
        }),
    },
    {
      category: "Storage Usage",
      sections: [
        {
          label: "Used Storage",
          value:
            Math.round(
              ((stats?.usedStorage || 0) / (1024 * 1024 * 1024)) * 100,
            ) / 100,
          color: "bg-orange-500",
          icon: <FiHardDrive className="h-3 w-3" />,
          unit: "GB",
        },
        {
          label: "Free Storage",
          value:
            Math.round(
              (((stats?.totalStorage || 0) - (stats?.usedStorage || 0)) /
                (1024 * 1024 * 1024)) *
                100,
            ) / 100,
          color: "bg-green-500",
          icon: <FiHardDrive className="h-3 w-3" />,
          unit: "GB",
        },
      ],
    },
    {
      category: "System Activity",
      sections: [
        {
          label: "Total Files",
          value: stats?.totalFiles || 0,
          color: "bg-blue-600",
          icon: <FiFile className="h-3 w-3" />,
          unit: "files",
        },
        {
          label: "Active Users",
          value: stats?.activeUsers || 0,
          color: "bg-green-600",
          icon: <FiUsers className="h-3 w-3" />,
          unit: "users",
        },
        {
          label: "Today's Uploads",
          value: stats?.todayUploads || 0,
          color: "bg-purple-600",
          icon: <FiActivity className="h-3 w-3" />,
          unit: "uploads",
        },
      ],
    },
  ];

  // Calculate maximum value for scaling
  const getMaxValue = (data: ChartData[]) => {
    let max = 0;
    data.forEach((category) => {
      category.sections.forEach((section) => {
        if (section.value > max) max = section.value;
      });
    });
    return max || 100;
  };

  const maxValue = getMaxValue(chartData);

  return (
    <Card className="col-span-full">
      <CardHeader className="pb-4">
        <CardTitle className="flex items-center text-lg">
          <FiBarChart2 className="h-5 w-5 mr-3" />
          System Analytics Overview
        </CardTitle>
        <p className="text-sm text-muted-foreground">
          Comprehensive view of all system metrics and statistics
        </p>
      </CardHeader>
      <CardContent>
        <div className="space-y-8">
          {chartData.map((category, categoryIndex) => (
            <div key={categoryIndex} className="space-y-4">
              {/* Category Header */}
              <div className="flex items-center justify-between">
                <h4 className="font-semibold text-base text-foreground">
                  {category.category}
                </h4>
                <Badge variant="outline" className="text-xs">
                  {category.sections.length} items
                </Badge>
              </div>

              {/* Category Bars */}
              <div className="space-y-3">
                {category.sections.map((section, sectionIndex) => {
                  const percentage =
                    maxValue > 0 ? (section.value / maxValue) * 100 : 0;
                  const minWidth = percentage > 0 ? Math.max(percentage, 5) : 0;

                  return (
                    <div key={sectionIndex} className="space-y-2">
                      {/* Label and Value */}
                      <div className="flex items-center justify-between">
                        <div className="flex items-center space-x-2">
                          <div
                            className={`p-1 rounded ${section.color} text-white`}
                          >
                            {section.icon}
                          </div>
                          <span className="text-sm font-medium">
                            {section.label}
                          </span>
                        </div>
                        <div className="flex items-center space-x-2">
                          <span className="text-sm font-bold">
                            {section.value.toLocaleString()}
                          </span>
                          <span className="text-xs text-muted-foreground">
                            {section.unit}
                          </span>
                        </div>
                      </div>

                      {/* Progress Bar */}
                      <div className="relative">
                        <div className="w-full bg-muted rounded-full h-6 overflow-hidden">
                          <div
                            className={`${section.color} h-full rounded-full transition-all duration-1000 ease-out relative`}
                            style={{ width: `${minWidth}%` }}
                          >
                            {/* Shimmer effect */}
                            <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/20 to-transparent animate-shimmer"></div>
                          </div>
                        </div>

                        {/* Percentage overlay */}
                        <div className="absolute inset-0 flex items-center justify-center">
                          <span className="text-xs font-medium text-foreground mix-blend-difference">
                            {percentage.toFixed(1)}%
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Category Summary */}
              <div className="pt-2 border-t border-muted">
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span>
                    Total in {category.category}:{" "}
                    {category.sections
                      .reduce((sum, section) => sum + section.value, 0)
                      .toLocaleString()}
                  </span>
                  <span>Relative to max: {maxValue.toLocaleString()}</span>
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Overall Summary */}
        <div className="mt-8 pt-6 border-t border-muted">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="text-center">
              <div className="text-2xl font-bold text-blue-600">
                {stats?.totalUsers || 0}
              </div>
              <div className="text-xs text-muted-foreground">Total Users</div>
            </div>
            <div className="text-center">
              <div className="text-2xl font-bold text-green-600">
                {stats?.totalFiles || 0}
              </div>
              <div className="text-xs text-muted-foreground">Total Files</div>
            </div>
            <div className="text-center">
              <div className="text-2xl font-bold text-purple-600">
                {Math.round(
                  ((stats?.usedStorage || 0) / (1024 * 1024 * 1024)) * 100,
                ) / 100}
                GB
              </div>
              <div className="text-xs text-muted-foreground">Storage Used</div>
            </div>
            <div className="text-center">
              <div className="text-2xl font-bold text-orange-600">
                {stats?.todayUploads || 0}
              </div>
              <div className="text-xs text-muted-foreground">
                Today's Uploads
              </div>
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
};
