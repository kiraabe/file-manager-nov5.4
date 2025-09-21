import React, { useState, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ActivityHeatmapChart } from "./AmChartsWidgets";
import { Button } from "@/components/ui/button";
import {
  FiPieChart,
  FiTrendingUp,
  FiUsers,
  FiFile,
  FiClock,
  FiActivity,
  FiServer,
  FiRefreshCw,
  FiWifi,
  FiDatabase,
} from "react-icons/fi";
import axios from "axios";

interface RealtimeAnalyticsData {
  timestamp: string;
  totalStorage: number;
  usedStorage: number;
  freeStorage: number;
  storageByType: Array<{
    type: string;
    count: number;
    size: number;
  }>;
  weeklyTrends: Array<{
    day: string;
    date: string;
    uploads: number;
    downloads: number;
    shares: number;
    totalActivity: number;
  }>;
  fileTypeDistribution: Array<{
    type: string;
    count: number;
    totalSize: number;
    percentage: number;
  }>;
  activityHeatmap: Array<{
    dayOfWeek: number;
    hour: number;
    count: number;
  }>;
  systemHealth: {
    uptime: number;
    uptimeFormatted: string;
    responseTime: number;
    errorRate: number;
    activeConnections: number;
    totalUsers: number;
    activeUsers: number;
    totalDepartments: number;
    activeUsersToday: number;
  };
  mostActiveUsers: Array<{
    name: string;
    email: string;
    role: string;
    activityCount: number;
    uploads: number;
    downloads: number;
    shares: number;
    lastActivity: string;
  }>;
  monthlyGrowth: Array<{
    week: string;
    filesAdded: number;
    storageAdded: number;
  }>;
  summary: {
    totalFiles: number;
    totalUsers: number;
    totalDepartments: number;
    activeUsersToday: number;
  };
}

interface EnhancedAnalyticsProps {
  stats?: any;
}

export const EnhancedComprehensiveAnalytics: React.FC<EnhancedAnalyticsProps> = ({ stats }) => {
  const [realtimeData, setRealtimeData] = useState<RealtimeAnalyticsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [lastUpdate, setLastUpdate] = useState<Date | null>(null);
  const [autoRefresh, setAutoRefresh] = useState(true);

  const fetchRealtimeData = async () => {
    try {
      const token = localStorage.getItem("authToken");
      if (!token) return;

      const response = await axios.get("/api/admin/analytics/realtime", {
        headers: { Authorization: `Bearer ${token}` },
        timeout: 10000,
      });

      setRealtimeData(response.data);
      setLastUpdate(new Date());
      setLoading(false);
    } catch (error: any) {
      console.error("Failed to fetch real-time analytics:", error);
      // Use server-provided fallback if available to keep heatmap working
      const fb = error?.response?.data?.fallbackData;
      if (fb) {
        const fallback: RealtimeAnalyticsData = {
          timestamp: new Date().toISOString(),
          totalStorage: fb.totalStorage || 0,
          usedStorage: fb.usedStorage || 0,
          freeStorage: Math.max((fb.totalStorage || 0) - (fb.usedStorage || 0), 0),
          storageByType: fb.storageByType || [],
          weeklyTrends: (fb.weeklyTrends || []).map((d: any) => ({
            day: d.day || "",
            date: d.date || "",
            uploads: d.uploads || 0,
            downloads: d.downloads || 0,
            shares: d.shares || 0,
            totalActivity: (d.uploads || 0) + (d.downloads || 0) + (d.shares || 0),
          })),
          fileTypeDistribution: fb.fileTypeDistribution || [],
          activityHeatmap: (fb.activityHeatmap || []),
          systemHealth: {
            uptime: fb.systemHealth?.uptime || 0,
            uptimeFormatted: fb.systemHealth?.uptimeFormatted || "0m",
            responseTime: fb.systemHealth?.responseTime || 0,
            errorRate: fb.systemHealth?.errorRate || 0,
            activeConnections: fb.systemHealth?.activeConnections || 0,
            totalUsers: fb.systemHealth?.totalUsers || 0,
            activeUsers: fb.systemHealth?.activeUsers || 0,
            totalDepartments: fb.systemHealth?.totalDepartments || 0,
            activeUsersToday: fb.systemHealth?.activeUsersToday || 0,
          },
          mostActiveUsers: fb.mostActiveUsers || [],
          monthlyGrowth: fb.monthlyGrowth || [],
          summary: {
            totalFiles: fb.totalFiles || 0,
            totalUsers: fb.systemHealth?.totalUsers || 0,
            totalDepartments: fb.systemHealth?.totalDepartments || 0,
            activeUsersToday: fb.systemHealth?.activeUsersToday || 0,
          },
        };
        setRealtimeData(fallback);
        setLastUpdate(new Date());
        setLoading(false);
        return;
      }
      // If no fallback, synthesize minimal defaults to ensure heatmap renders
      const days = ["Sun","Mon","Tue","Wed","Thu","Fri","Sat"];
      const activityHeatmap: Array<{dayOfWeek:number;hour:number;count:number}> = [];
      for (let d = 0; d < 7; d++) {
        for (let h = 0; h < 24; h++) activityHeatmap.push({ dayOfWeek: d, hour: h, count: 0 });
      }
      const minimal: RealtimeAnalyticsData = {
        timestamp: new Date().toISOString(),
        totalStorage: 0,
        usedStorage: 0,
        freeStorage: 0,
        storageByType: [],
        weeklyTrends: days.map((day) => ({ day, date: "", uploads: 0, downloads: 0, shares: 0, totalActivity: 0 })),
        fileTypeDistribution: [],
        activityHeatmap,
        systemHealth: { uptime: 0, uptimeFormatted: "0m", responseTime: 0, errorRate: 0, activeConnections: 0, totalUsers: 0, activeUsers: 0, totalDepartments: 0, activeUsersToday: 0 },
        mostActiveUsers: [],
        monthlyGrowth: [],
        summary: { totalFiles: 0, totalUsers: 0, totalDepartments: 0, activeUsersToday: 0 },
      };
      setRealtimeData(minimal);
      setLastUpdate(new Date());
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRealtimeData();
    
    if (autoRefresh) {
      const interval = setInterval(fetchRealtimeData, 30000); // 30 seconds
      return () => clearInterval(interval);
    }
  }, [autoRefresh]);

  if (loading) {
    return (
      <div className="grid gap-4 md:grid-cols-2">
        {Array.from({ length: 4 }).map((_, i) => (
          <Card key={i}>
            <CardContent className="p-6">
              <div className="animate-pulse space-y-4">
                <div className="h-4 bg-muted rounded w-3/4"></div>
                <div className="h-32 bg-muted rounded"></div>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    );
  }

  if (!realtimeData) {
    return (
      <Card>
        <CardContent className="p-6">
          <div className="text-center">
            <p className="text-muted-foreground">Failed to load analytics data</p>
            <Button onClick={fetchRealtimeData} variant="outline" size="sm" className="mt-2">
              <FiRefreshCw className="h-4 w-4 mr-2" />
              Retry
            </Button>
          </div>
        </CardContent>
      </Card>
    );
  }

  const {
    totalStorage,
    usedStorage,
    weeklyTrends,
    fileTypeDistribution,
    activityHeatmap,
    systemHealth,
    mostActiveUsers,
    summary,
  } = realtimeData;

  // Compute capacity as per-user allocation (10GB each); fallback to server totalStorage
  const PER_USER_LIMIT_BYTES = 10 * 1024 * 1024 * 1024; // 10GB
  const totalUsersForCapacity = (systemHealth?.totalUsers ?? summary?.totalUsers ?? 0) as number;
  const estimatedCapacity = totalUsersForCapacity * PER_USER_LIMIT_BYTES;
  const displayTotalStorage = estimatedCapacity > 0 ? estimatedCapacity : totalStorage;
  const safeUsed = Math.max(0, Math.min(usedStorage, displayTotalStorage));
  const usedPercentage = displayTotalStorage > 0 ? (safeUsed / displayTotalStorage) * 100 : 0;

  // Create complete heatmap grid
  const completeHeatmap = [];
  const dayNames = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  
  for (let day = 0; day < 7; day++) {
    for (let hour = 0; hour < 24; hour++) {
      const existing = activityHeatmap.find(
        (item) => item.dayOfWeek === day && item.hour === hour,
      );
      completeHeatmap.push({
        day: dayNames[day],
        hour,
        activity: existing ? existing.count : 0,
      });
    }
  }

  const maxActivity = Math.max(...completeHeatmap.map((d) => d.activity), 1);
  const maxTrend = Math.max(
    ...weeklyTrends.map((d) => Math.max(d.uploads, d.downloads, d.shares)),
    1
  );

  return (
    <div className="space-y-6">
      {/* Header with controls */}
      <div className="flex items-center justify-between">
        <div className="flex items-center space-x-2">
          <FiWifi className="h-4 w-4 text-green-500" />
          <span className="text-sm text-muted-foreground">
            Live data • Updates every 30s
          </span>
        </div>
        <div className="flex items-center space-x-2">
          <Button variant="outline" size="sm" onClick={fetchRealtimeData}>
            <FiRefreshCw className="h-4 w-4 mr-2" />
            Refresh
          </Button>
        </div>
      </div>

      {/* Top Row - Storage & System Health */}
      <div className="grid gap-4 md:grid-cols-2">
        {/* Storage Usage Breakdown */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center text-base">
              <FiDatabase className="h-4 w-4 mr-2" />
              📊 Storage Usage Breakdown
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-center justify-center mb-4">
              <div className="relative w-32 h-32">
                <svg className="w-32 h-32 transform -rotate-90" viewBox="0 0 100 100">
                  <circle
                    cx="50"
                    cy="50"
                    r="35"
                    stroke="currentColor"
                    strokeWidth="10"
                    fill="transparent"
                    className="text-muted"
                  />
                  <circle
                    cx="50"
                    cy="50"
                    r="35"
                    stroke="currentColor"
                    strokeWidth="10"
                    fill="transparent"
                    strokeDasharray={`${usedPercentage * 2.2} ${220 - usedPercentage * 2.2}`}
                    className="text-blue-500 transition-all duration-1000"
                  />
                </svg>
                <div className="absolute inset-0 flex items-center justify-center">
                  <div className="text-center">
                    <div className="text-lg font-bold">{Math.round(usedPercentage)}%</div>
                    <div className="text-xs text-muted-foreground">Used</div>
                  </div>
                </div>
              </div>
            </div>
            <div className="space-y-2">
              <div className="flex justify-between items-center">
                <span className="text-sm">Used Storage</span>
                <span className="text-sm font-medium">
                  {(safeUsed / (1024 * 1024 * 1024)).toFixed(2)} GB
                </span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-sm">Free Storage</span>
                <span className="text-sm font-medium">
                  {((displayTotalStorage - safeUsed) / (1024 * 1024 * 1024)).toFixed(2)} GB
                </span>
              </div>
              <div className="pt-2 border-t space-y-1">
                {realtimeData.storageByType.slice(0, 3).map((type, index) => (
                  <div key={index} className="flex justify-between items-center text-xs">
                    <span>{type.type}</span>
                    <span>{type.count} files</span>
                  </div>
                ))}
              </div>
            </div>
          </CardContent>
        </Card>

        {/* System Health */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center text-base">
              <FiServer className="h-4 w-4 mr-2" />
              🔧 System Health
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <div className="text-xs text-muted-foreground">Uptime</div>
                  <div className="text-sm font-medium flex items-center">
                    <div className="w-2 h-2 bg-green-500 rounded-full mr-2"></div>
                    {systemHealth.uptimeFormatted}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-muted-foreground">Response Time</div>
                  <div className="text-sm font-medium">{Math.round(systemHealth.responseTime)}ms</div>
                </div>
                <div>
                  <div className="text-xs text-muted-foreground">Error Rate</div>
                  <div className="text-sm font-medium">
                    {systemHealth.errorRate.toFixed(1)}%
                  </div>
                </div>
                <div>
                  <div className="text-xs text-muted-foreground">Active Connections</div>
                  <div className="text-sm font-medium">{systemHealth.activeConnections}</div>
                </div>
              </div>
              <div className="pt-2 border-t">
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div>
                    <span className="text-muted-foreground">Users: </span>
                    <span className="font-medium">{systemHealth.totalUsers}</span>
                  </div>
                  <div>
                    <span className="text-muted-foreground">Active Today: </span>
                    <span className="font-medium">{systemHealth.activeUsersToday}</span>
                  </div>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Middle Row - Trends & File Types */}
      <div className="grid gap-4 md:grid-cols-2">
        {/* File Upload/Download Trends */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center text-base">
              <FiTrendingUp className="h-4 w-4 mr-2" />
              📈 File Upload/Download Trends
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              <div className="flex items-center justify-center space-x-4 text-xs">
                <div className="flex items-center space-x-1">
                  <div className="w-3 h-3 bg-blue-500 rounded-full"></div>
                  <span>Uploads</span>
                </div>
                <div className="flex items-center space-x-1">
                  <div className="w-3 h-3 bg-green-500 rounded-full"></div>
                  <span>Downloads</span>
                </div>
                <div className="flex items-center space-x-1">
                  <div className="w-3 h-3 bg-purple-500 rounded-full"></div>
                  <span>Shares</span>
                </div>
              </div>

              <div className="h-32 relative">
                <svg className="w-full h-full">
                  <polyline
                    fill="none"
                    stroke="rgb(59 130 246)"
                    strokeWidth="2"
                    points={weeklyTrends
                      .map(
                        (d, i) =>
                          `${(i / (weeklyTrends.length - 1)) * 100},${100 - (d.uploads / maxTrend) * 100}`,
                      )
                      .join(" ")}
                  />
                  <polyline
                    fill="none"
                    stroke="rgb(34 197 94)"
                    strokeWidth="2"
                    points={weeklyTrends
                      .map(
                        (d, i) =>
                          `${(i / (weeklyTrends.length - 1)) * 100},${100 - (d.downloads / maxTrend) * 100}`,
                      )
                      .join(" ")}
                  />
                  <polyline
                    fill="none"
                    stroke="rgb(147 51 234)"
                    strokeWidth="2"
                    points={weeklyTrends
                      .map(
                        (d, i) =>
                          `${(i / (weeklyTrends.length - 1)) * 100},${100 - (d.shares / maxTrend) * 100}`,
                      )
                      .join(" ")}
                  />
                </svg>
              </div>

              <div className="flex justify-between text-xs">
                {weeklyTrends.map((day, index) => (
                  <div key={index} className="text-center">
                    <div className="font-medium">{day.day}</div>
                    <div className="text-blue-500">↑{day.uploads}</div>
                    <div className="text-green-500">↓{day.downloads}</div>
                    <div className="text-purple-500">→{day.shares}</div>
                  </div>
                ))}
              </div>
            </div>
          </CardContent>
        </Card>

        {/* File Type Distribution */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center text-base">
              <FiFile className="h-4 w-4 mr-2" />
              🗂️ File Type Distribution
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {fileTypeDistribution.slice(0, 5).map((type, index) => {
                const colors = [
                  "bg-red-500",
                  "bg-blue-500", 
                  "bg-green-500",
                  "bg-yellow-500",
                  "bg-purple-500",
                ];
                return (
                  <div key={index} className="space-y-1">
                    <div className="flex justify-between items-center">
                      <span className="text-sm font-medium">{type.type}</span>
                      <div className="flex items-center space-x-2">
                        <span className="text-sm">{type.count}</span>
                        <Badge variant="outline" className="text-xs">
                          {type.percentage}%
                        </Badge>
                      </div>
                    </div>
                    <div className="w-full bg-muted rounded-full h-2">
                      <div
                        className={`${colors[index]} h-2 rounded-full transition-all duration-1000`}
                        style={{ width: `${type.percentage}%` }}
                      ></div>
                    </div>
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Bottom Row - Activity Heatmap & Top Users */}
      <div className="grid gap-4 md:grid-cols-2">
        {/* Activity Heatmap */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center text-base">
              <FiClock className="h-4 w-4 mr-2" />
              🕒 Activity Heatmap
            </CardTitle>
          </CardHeader>
          <CardContent>
            <ActivityHeatmapChart
              data={completeHeatmap.map((d) => ({ day: d.day, hour: d.hour, value: d.activity }))}
              height={240}
              dayField="day"
              hourField="hour"
              valueField="value"
            />
          </CardContent>
        </Card>

        {/* Most Active Users */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center text-base">
              <FiUsers className="h-4 w-4 mr-2" />
              👥 Most Active Users
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {mostActiveUsers.slice(0, 5).map((user, index) => (
                <div
                  key={index}
                  className="flex items-center justify-between p-2 rounded border"
                >
                  <div>
                    <div className="text-sm font-medium">{user.name}</div>
                    <div className="text-xs text-muted-foreground">{user.email}</div>
                  </div>
                  <div className="text-right">
                    <div className="text-sm font-medium">{user.activityCount}</div>
                    <div className="text-xs text-muted-foreground">activities</div>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Footer with last update */}
      <div className="text-center">
        <p className="text-xs text-muted-foreground">
          Last updated: {lastUpdate?.toLocaleString()}
        </p>
      </div>
    </div>
  );
};
