import React, { useState, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  FiUsers,
  FiActivity,
  FiTrendingUp,
  FiDownload,
  FiUpload,
  FiShare2,
  FiClock,
  FiRefreshCw,
  FiBarChart2,
  FiStar,
  FiCalendar,
  FiEye,
  FiUserCheck,
  FiMail,
  FiFilter,
  FiFileText,
} from "react-icons/fi";
import axios from "axios";
import { toast } from "sonner";
import { formatDistanceToNow } from "date-fns";
import { ColumnChartRotatedLabels, DurationOnValueAxisLine, PieChartWithLegend, VariableRadiusPie, ZoomableRadar } from "./AmChartsWidgets";

interface UserActivityData {
  name: string;
  email: string;
  role: string;
  activityCount: number;
  uploads: number;
  downloads: number;
  shares: number;
  lastActivity: string;
}

interface AnalyticsData {
  mostActiveUsers: UserActivityData[];
  weeklyTrends: Array<{
    day: string;
    uploads: number;
    downloads: number;
    shares: number;
    totalActivity: number;
  }>;
  systemHealth: {
    totalUsers: number;
    activeUsers: number;
    activeUsersToday: number;
  };
  timestamp: string;
}

interface TimeRange {
  label: string;
  value: string;
  days: number;
}

export const MostActiveUsersAnalytics: React.FC = () => {
  const [data, setData] = useState<AnalyticsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [lastUpdate, setLastUpdate] = useState<Date | null>(null);
  const [selectedTimeRange, setSelectedTimeRange] = useState("7");
  const [sortBy, setSortBy] = useState("activityCount");
  const [filterRole, setFilterRole] = useState("all");
  const [autoRefresh, setAutoRefresh] = useState(true);

  const timeRanges: TimeRange[] = [
    { label: "Last 7 Days", value: "7", days: 7 },
    { label: "Last 30 Days", value: "30", days: 30 },
    { label: "Last 90 Days", value: "90", days: 90 },
  ];

  const fetchData = async () => {
    try {
      const token = localStorage.getItem("authToken");
      if (!token) return;

      const response = await axios.get("/api/admin/analytics/realtime", {
        headers: { Authorization: `Bearer ${token}` },
        timeout: 10000,
      });

      setData(response.data);
      setLastUpdate(new Date());
      setLoading(false);
    } catch (error) {
      console.error("Failed to fetch user analytics:", error);
      toast.error("Failed to load user analytics data");
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();

    if (autoRefresh) {
      const interval = setInterval(fetchData, 30000); // 30 seconds
      return () => clearInterval(interval);
    }
  }, [autoRefresh]);

  const filteredAndSortedUsers = React.useMemo(() => {
    if (!data?.mostActiveUsers) return [];

    let filtered = [...data.mostActiveUsers];

    // Filter by role
    if (filterRole !== "all") {
      filtered = filtered.filter((user) => user.role === filterRole);
    }

    // Sort by selected criteria
    filtered.sort((a, b) => {
      switch (sortBy) {
        case "uploads":
          return b.uploads - a.uploads;
        case "downloads":
          return b.downloads - a.downloads;
        case "shares":
          return b.shares - a.shares;
        case "lastActivity":
          return new Date(b.lastActivity).getTime() - new Date(a.lastActivity).getTime();
        case "name":
          return a.name.localeCompare(b.name);
        default:
          return b.activityCount - a.activityCount;
      }
    });

    return filtered;
  }, [data, filterRole, sortBy]);

  const activitySummary = React.useMemo(() => {
    if (!data?.mostActiveUsers) return null;

    const totalUsers = data.mostActiveUsers.length;
    const totalActivities = data.mostActiveUsers.reduce((sum, user) => sum + user.activityCount, 0);
    const totalUploads = data.mostActiveUsers.reduce((sum, user) => sum + user.uploads, 0);
    const totalDownloads = data.mostActiveUsers.reduce((sum, user) => sum + user.downloads, 0);
    const totalShares = data.mostActiveUsers.reduce((sum, user) => sum + user.shares, 0);

    return {
      totalUsers,
      totalActivities,
      totalUploads,
      totalDownloads,
      totalShares,
      avgActivitiesPerUser: totalUsers > 0 ? Math.round(totalActivities / totalUsers) : 0,
    };
  }, [data]);

  const engagementData = React.useMemo(() => {
    if (!data?.mostActiveUsers) return [];

    const ranges = [
      { label: "Highly Active", min: 50, color: "bg-green-500" },
      { label: "Active", min: 20, color: "bg-blue-500" },
      { label: "Moderately Active", min: 5, color: "bg-yellow-500" },
      { label: "Less Active", min: 0, color: "bg-gray-500" },
    ];

    return ranges.map((range) => {
      const count = data.mostActiveUsers.filter(
        (user) => user.activityCount >= range.min &&
        (range.min === 0 || user.activityCount < (ranges.find(r => r.min > range.min)?.min || Infinity))
      ).length;

      return {
        ...range,
        count,
        percentage: data.mostActiveUsers.length > 0 
          ? Math.round((count / data.mostActiveUsers.length) * 100) 
          : 0,
      };
    });
  }, [data]);

  const exportData = () => {
    if (!data?.mostActiveUsers) {
      toast.error("No data to export");
      return;
    }

    const csvContent = [
      ["Name", "Email", "Role", "Total Activities", "Uploads", "Downloads", "Shares", "Last Activity"],
      ...filteredAndSortedUsers.map(user => [
        user.name,
        user.email,
        user.role,
        user.activityCount,
        user.uploads,
        user.downloads,
        user.shares,
        new Date(user.lastActivity).toLocaleString(),
      ])
    ].map(row => row.join(",")).join("\n");

    const blob = new Blob([csvContent], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `most-active-users-${new Date().toISOString().split('T')[0]}.csv`;
    a.click();
    URL.revokeObjectURL(url);

    toast.success("User analytics data exported successfully");
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <h2 className="text-2xl font-bold">User Analytics</h2>
        </div>
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Card key={i}>
              <CardContent className="p-6">
                <div className="animate-pulse space-y-4">
                  <div className="h-4 bg-muted rounded w-3/4"></div>
                  <div className="h-8 bg-muted rounded w-1/2"></div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    );
  }

  if (!data) {
    return (
      <Card>
        <CardContent className="p-6">
          <div className="text-center">
            <p className="text-muted-foreground">Failed to load user analytics data</p>
            <Button onClick={fetchData} variant="outline" size="sm" className="mt-2">
              <FiRefreshCw className="h-4 w-4 mr-2" />
              Retry
            </Button>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-3xl font-extrabold tracking-tight flex items-center">
            <FiUsers className="h-7 w-7 mr-2 text-indigo-600" />
            User Analytics
          </h2>
          <p className="text-muted-foreground">
            Comprehensive insights into user engagement and activity patterns
          </p>
        </div>
        <div className="flex items-center space-x-2">
          <Button onClick={fetchData} variant="outline" size="sm">
            <FiRefreshCw className="h-4 w-4 mr-2" />
            Refresh
          </Button>
          <Button onClick={exportData} variant="outline" size="sm">
            <FiFileText className="h-4 w-4 mr-2" />
            Export CSV
          </Button>
        </div>
      </div>

      {/* Controls */}
      <Card>
        <CardContent className="p-4">
          <div className="flex flex-wrap items-center gap-4">
            <div className="flex items-center space-x-2">
              <FiFilter className="h-4 w-4" />
              <span className="text-sm font-medium">Filters:</span>
            </div>
            <Select value={selectedTimeRange} onValueChange={setSelectedTimeRange}>
              <SelectTrigger className="w-40">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {timeRanges.map((range) => (
                  <SelectItem key={range.value} value={range.value}>
                    {range.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={filterRole} onValueChange={setFilterRole}>
              <SelectTrigger className="w-32">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Roles</SelectItem>
                <SelectItem value="admin">Admin</SelectItem>
                <SelectItem value="user">User</SelectItem>
              </SelectContent>
            </Select>
            <Select value={sortBy} onValueChange={setSortBy}>
              <SelectTrigger className="w-48">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="activityCount">Total Activity</SelectItem>
                <SelectItem value="uploads">Uploads</SelectItem>
                <SelectItem value="downloads">Downloads</SelectItem>
                <SelectItem value="shares">Shares</SelectItem>
                <SelectItem value="lastActivity">Last Activity</SelectItem>
                <SelectItem value="name">Name (A-Z)</SelectItem>
              </SelectContent>
            </Select>
            {lastUpdate && (
              <div className="text-xs text-muted-foreground">
                Last updated: {lastUpdate.toLocaleTimeString()}
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Summary Cards */}
      {activitySummary && (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          <Card className="relative overflow-hidden rounded-xl border-0 shadow-md bg-gradient-to-br from-indigo-500/10 to-transparent">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Active Users</CardTitle>
              <div className="h-8 w-8 rounded-full bg-indigo-500/15 flex items-center justify-center">
                <FiUserCheck className="h-4 w-4 text-indigo-600" />
              </div>
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-extrabold tracking-tight">{activitySummary.totalUsers}</div>
              <p className="text-xs text-muted-foreground mt-1">
                {data.systemHealth.activeUsersToday} active today
              </p>
            </CardContent>
          </Card>

          <Card className="relative overflow-hidden rounded-xl border-0 shadow-md bg-gradient-to-br from-emerald-500/10 to-transparent">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Total Activities</CardTitle>
              <div className="h-8 w-8 rounded-full bg-emerald-500/15 flex items-center justify-center">
                <FiActivity className="h-4 w-4 text-emerald-600" />
              </div>
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-extrabold tracking-tight">{activitySummary.totalActivities.toLocaleString()}</div>
              <p className="text-xs text-muted-foreground mt-1">
                {activitySummary.avgActivitiesPerUser} avg per user
              </p>
            </CardContent>
          </Card>

          <Card className="relative overflow-hidden rounded-xl border-0 shadow-md bg-gradient-to-br from-blue-500/10 to-transparent">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">File Operations</CardTitle>
              <div className="h-8 w-8 rounded-full bg-blue-500/15 flex items-center justify-center">
                <FiUpload className="h-4 w-4 text-blue-600" />
              </div>
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-extrabold tracking-tight">
                {(activitySummary.totalUploads + activitySummary.totalDownloads).toLocaleString()}
              </div>
              <p className="text-xs text-muted-foreground mt-1">
                {activitySummary.totalUploads} uploads, {activitySummary.totalDownloads} downloads
              </p>
            </CardContent>
          </Card>

          <Card className="relative overflow-hidden rounded-xl border-0 shadow-md bg-gradient-to-br from-violet-500/10 to-transparent">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Collaborations</CardTitle>
              <div className="h-8 w-8 rounded-full bg-violet-500/15 flex items-center justify-center">
                <FiShare2 className="h-4 w-4 text-violet-600" />
              </div>
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-extrabold tracking-tight">{activitySummary.totalShares}</div>
              <p className="text-xs text-muted-foreground mt-1">
                Files shared between users
              </p>
            </CardContent>
          </Card>
        </div>
      )}



      {/* User Analytics Charts (amCharts 5) */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center">
            <FiBarChart2 className="h-4 w-4 mr-2" />
            Charts
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid gap-6 grid-cols-1">
            <div className="space-y-4">
              <div className="text-sm font-medium">Top Users by Activity (Column, Rotated Labels)</div>
              <div className="relative w-full h-[320px] overflow-hidden">
                <ColumnChartRotatedLabels
                  data={filteredAndSortedUsers.slice(0, 8).map(u => ({ category: u.name, value: u.activityCount }))}
                  categoryField="category"
                  valueField="value"
                  rotate={-45}
                />
              </div>
            </div>

            <div className="space-y-4">
              <div className="text-sm font-medium">Operation Mix (Pie with Legend)</div>
              <div className="relative w-full h-[360px] overflow-hidden">
                <PieChartWithLegend
                  data={[
                    { category: "Uploads", value: activitySummary?.totalUploads || 0 },
                    { category: "Downloads", value: activitySummary?.totalDownloads || 0 },
                    { category: "Shares", value: activitySummary?.totalShares || 0 },
                  ]}
                  categoryField="category"
                  valueField="value"
                  height={360}
                />
              </div>
            </div>

            <div className="space-y-4">
              <div className="text-sm font-medium">Weekly Total Activity (Duration Axis)</div>
              <div className="relative w-full h-[300px] overflow-hidden">
                <DurationOnValueAxisLine
                  data={(data.weeklyTrends || []).map(d => ({ period: d.day, value: Math.max(d.totalActivity, 0) }))}
                  categoryField="period"
                  valueField="value"
                  baseUnit="minute"
                />
              </div>
            </div>

            <div className="space-y-4">
              <div className="text-sm font-medium">Top Users Activity Profile (Variable Radius Pie)</div>
              <div className="relative w-full h-[380px] overflow-hidden">
                <VariableRadiusPie
                  data={filteredAndSortedUsers.slice(0, 8).map(u => ({ category: u.name, value: u.activityCount, radius: u.uploads || u.activityCount }))}
                  categoryField="category"
                  valueField="value"
                  radiusField="radius"
                  height={380}
                  maxRadiusPercent={80}
                />
              </div>
            </div>

          </div>
        </CardContent>
      </Card>

      {/* Detailed User List */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center">
            <FiStar className="h-4 w-4 mr-2" />
            Top Active Users ({filteredAndSortedUsers.length})
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            {filteredAndSortedUsers.slice(0, 20).map((user, index) => (
              <div
                key={index}
                className="flex items-center justify-between p-4 rounded-xl border-0 shadow-sm bg-gradient-to-br from-white/40 to-transparent dark:from-zinc-900/40 hover:shadow-md transition-shadow"
              >
                <div className="flex items-center space-x-4">
                  <div className="flex h-10 w-10 items-center justify-center rounded-full bg-primary/10">
                    <span className="text-sm font-medium">#{index + 1}</span>
                  </div>
                  <div>
                    <div className="flex items-center space-x-2">
                      <p className="font-medium">{user.name}</p>
                      <Badge variant="outline" className="text-xs">
                        {user.role}
                      </Badge>
                    </div>
                    <div className="flex items-center space-x-1 text-xs text-muted-foreground">
                      <FiMail className="h-3 w-3" />
                      <span>{user.email}</span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center space-x-6">
                  <div className="text-center">
                    <div className="text-sm font-medium">{user.activityCount}</div>
                    <div className="text-xs text-muted-foreground">Total</div>
                  </div>
                  <div className="text-center">
                    <div className="text-sm font-medium text-blue-600">{user.uploads}</div>
                    <div className="text-xs text-muted-foreground">Uploads</div>
                  </div>
                  <div className="text-center">
                    <div className="text-sm font-medium text-green-600">{user.downloads}</div>
                    <div className="text-xs text-muted-foreground">Downloads</div>
                  </div>
                  <div className="text-center">
                    <div className="text-sm font-medium text-purple-600">{user.shares}</div>
                    <div className="text-xs text-muted-foreground">Shares</div>
                  </div>
                  <div className="text-right min-w-[120px]">
                    <div className="flex items-center space-x-1 text-xs text-muted-foreground">
                      <FiClock className="h-3 w-3" />
                      <span>
                        {formatDistanceToNow(new Date(user.lastActivity), { addSuffix: true })}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            ))}
            
            {filteredAndSortedUsers.length === 0 && (
              <div className="text-center py-8">
                <p className="text-muted-foreground">No active users found with current filters</p>
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Activity Timeline Trends */}
      {data.weeklyTrends && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center">
              <FiTrendingUp className="h-4 w-4 mr-2" />
              Activity Trends (Last 7 Days)
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              {data.weeklyTrends.map((day, index) => (
                <div key={index} className="flex items-center justify-between p-3 rounded-lg bg-muted/50">
                  <div className="font-medium">{day.day}</div>
                  <div className="flex items-center space-x-4 text-sm">
                    <div className="flex items-center space-x-1">
                      <div className="w-3 h-3 bg-blue-500 rounded-full"></div>
                      <span>{day.uploads} uploads</span>
                    </div>
                    <div className="flex items-center space-x-1">
                      <div className="w-3 h-3 bg-green-500 rounded-full"></div>
                      <span>{day.downloads} downloads</span>
                    </div>
                    <div className="flex items-center space-x-1">
                      <div className="w-3 h-3 bg-purple-500 rounded-full"></div>
                      <span>{day.shares} shares</span>
                    </div>
                    <div className="font-medium">
                      Total: {day.totalActivity}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
};
