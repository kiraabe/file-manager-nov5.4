import React, { useState, useEffect, useRef } from "react";
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  BarElement,
  Title,
  Tooltip,
  Legend,
  ArcElement,
  LineElement,
  PointElement,
  TooltipItem,
  InteractionItem,
  ChartOptions,
} from "chart.js";
import { Bar, Pie, Doughnut, Line, getElementAtEvent } from "react-chartjs-2";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PieChartWithLegend, ColumnChartRotatedLabels, VariableRadiusPie, ZoomableRadar, DurationOnValueAxisLine, MultiLineChart, StackedAreaChart, BasicBarChart } from "./AmChartsWidgets";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  FiPieChart,
  FiBarChart2,
  FiUsers,
  FiActivity,
  FiHardDrive,
  FiRefreshCw,
  FiDownload,
  FiFilter,
  FiTrendingUp,
  FiTrendingDown,
  FiFileText,
  FiDatabase,
  FiCalendar,
} from "react-icons/fi";
import { toast } from "sonner";
import axios from "axios";

// Register Chart.js components
ChartJS.register(
  CategoryScale,
  LinearScale,
  BarElement,
  ArcElement,
  LineElement,
  PointElement,
  Title,
  Tooltip,
  Legend,
);

interface FileTypesData {
  labels: string[];
  data: number[];
  sizes: number[];
  percentages: number[];
  colors: string[];
  totalFiles: number;
  totalSize: number;
}

interface DepartmentStorageData {
  labels: string[];
  storageGB: number[];
  storageBytes: number[];
  fileCounts: number[];
  userCounts: number[];
  colors: string[];
  totalDepartments: number;
  totalStorage: number;
}

interface UserActivityData {
  labels: string[];
  emails: string[];
  departments: string[];
  totalActivities: number[];
  uploads: number[];
  downloads: number[];
  shares: number[];
  deletions: number[];
  filesOwned: number[];
  storageBytes: number[];
  colors: string[];
  totalUsers: number;
  totalActivities: number;
}

interface ActivityTrendsData {
  labels: string[];
  uploads: number[];
  downloads: number[];
  shares: number[];
  deletions: number[];
  totalActivities: number[];
  summary: {
    totalUploads: number;
    totalDownloads: number;
    totalShares: number;
    totalDeletions: number;
    period: string;
    granularity: string;
  };
}

interface StorageOverviewData {
  totalFiles: number;
  totalStorageBytes: number;
  totalStorageGB: number;
  avgFileSize: number;
  uniqueUsers: number;
  largestFileType: {
    extension: string;
    count: number;
    totalSize: number;
    totalSizeGB: number;
  } | null;
  recentActivity: {
    last24Hours: number;
    last7Days: number;
    totalUploads: number;
    totalDownloads: number;
  };
  storageCapacity: {
    used: number;
    total: number;
    percentage: number;
  };
}

export const EnhancedFileManagementChart: React.FC = () => {
  const fileTypesChartRef = useRef<ChartJS<"doughnut", number[], string>>(null);
  const departmentsChartRef = useRef<ChartJS<"bar", number[], string>>(null);
  const usersChartRef = useRef<ChartJS<"bar", number[], string>>(null);
  const activityChartRef = useRef<ChartJS<"line", number[], string>>(null);
  
  const [activeTab, setActiveTab] = useState("storage");
  const [dateFilter, setDateFilter] = useState("all");
  const [activityPeriod, setActivityPeriod] = useState("30days");
  const [activityGranularity, setActivityGranularity] = useState("daily");
  const [loading, setLoading] = useState(false);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);

  // Data states
  const [fileTypesData, setFileTypesData] = useState<FileTypesData | null>(null);
  const [departmentStorageData, setDepartmentStorageData] = useState<DepartmentStorageData | null>(null);
  const [userActivityData, setUserActivityData] = useState<UserActivityData | null>(null);
  const [activityTrendsData, setActivityTrendsData] = useState<ActivityTrendsData | null>(null);
  const [storageOverviewData, setStorageOverviewData] = useState<StorageOverviewData | null>(null);

  // Fetch all analytics data
  const fetchAnalyticsData = async () => {
    try {
      setLoading(true);
      const token = localStorage.getItem("authToken");

      if (!token) {
        toast.error("Authentication required");
        return;
      }

      const [
        storageOverview,
        fileTypes,
        departmentStorage,
        userActivity,
        activityTrends,
      ] = await Promise.allSettled([
        axios.get("/api/admin/analytics/storage-overview", {
          headers: { Authorization: `Bearer ${token}` },
          params: { dateFilter },
          timeout: 10000,
        }),
        axios.get("/api/admin/analytics/file-types-distribution", {
          headers: { Authorization: `Bearer ${token}` },
          params: { dateFilter },
          timeout: 10000,
        }),
        axios.get("/api/admin/analytics/department-storage", {
          headers: { Authorization: `Bearer ${token}` },
          params: { dateFilter },
          timeout: 10000,
        }),
        axios.get("/api/admin/analytics/user-activity-leaderboard", {
          headers: { Authorization: `Bearer ${token}` },
          params: { dateFilter },
          timeout: 10000,
        }),
        axios.get("/api/admin/analytics/activity-trends", {
          headers: { Authorization: `Bearer ${token}` },
          params: { period: activityPeriod, granularity: activityGranularity },
          timeout: 10000,
        }),
      ]);

      // Process successful responses
      if (storageOverview.status === "fulfilled") {
        setStorageOverviewData(storageOverview.value.data);
      }
      if (fileTypes.status === "fulfilled") {
        setFileTypesData(fileTypes.value.data);
      }
      if (departmentStorage.status === "fulfilled") {
        setDepartmentStorageData(departmentStorage.value.data);
      }
      if (userActivity.status === "fulfilled") {
        setUserActivityData(userActivity.value.data);
      }
      if (activityTrends.status === "fulfilled") {
        setActivityTrendsData(activityTrends.value.data);
      }

      setLastUpdated(new Date());
      console.log("📊 All analytics data loaded successfully");

    } catch (error) {
      console.error("Error fetching analytics data:", error);
      toast.error("Failed to load analytics data");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAnalyticsData();
  }, [dateFilter, activityPeriod, activityGranularity]);

  // Chart options with modern styling
  const getChartOptions = (title: string, type: 'bar' | 'line' | 'doughnut' = 'bar'): ChartOptions<any> => {
    const baseOptions = {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: {
          position: "top" as const,
          labels: {
            usePointStyle: true,
            padding: 20,
            font: {
              size: 12,
              family: "'Inter', sans-serif",
              weight: '500' as const,
            },
          },
        },
        title: {
          display: true,
          text: title,
          font: {
            size: 16,
            weight: "bold" as const,
            family: "'Inter', sans-serif",
          },
          padding: {
            top: 10,
            bottom: 30,
          },
        },
        tooltip: {
          backgroundColor: "rgba(0, 0, 0, 0.9)",
          titleColor: "#ffffff",
          bodyColor: "#ffffff",
          borderColor: "#374151",
          borderWidth: 1,
          cornerRadius: 12,
          displayColors: true,
          titleFont: {
            size: 14,
            weight: 'bold' as const,
          },
          bodyFont: {
            size: 13,
          },
          padding: 12,
        },
      },
      animation: {
        duration: 1000,
        easing: "easeInOutQuart" as const,
      },
      interaction: {
        intersect: false,
        mode: "index" as const,
      },
    };

    if (type === 'bar') {
      return {
        ...baseOptions,
        scales: {
          x: {
            grid: {
              display: false,
            },
            ticks: {
              font: {
                size: 11,
                family: "'Inter', sans-serif",
              },
              maxRotation: 45,
            },
          },
          y: {
            beginAtZero: true,
            grid: {
              color: "rgba(156, 163, 175, 0.2)",
              drawBorder: false,
            },
            ticks: {
              font: {
                size: 11,
                family: "'Inter', sans-serif",
              },
              callback: function (value: any) {
                return value.toLocaleString();
              },
            },
          },
        },
        onClick: (event: any, elements: InteractionItem[]) => {
          if (elements.length > 0) {
            handleChartClick(activeTab, elements[0].index, elements[0].datasetIndex);
          }
        },
      };
    } else if (type === 'line') {
      return {
        ...baseOptions,
        scales: {
          x: {
            grid: {
              display: true,
              color: "rgba(156, 163, 175, 0.1)",
            },
            ticks: {
              font: {
                size: 11,
                family: "'Inter', sans-serif",
              },
            },
          },
          y: {
            beginAtZero: true,
            grid: {
              color: "rgba(156, 163, 175, 0.2)",
              drawBorder: false,
            },
            ticks: {
              font: {
                size: 11,
                family: "'Inter', sans-serif",
              },
              callback: function (value: any) {
                return value.toLocaleString();
              },
            },
          },
        },
      };
    } else {
      // Doughnut/Pie specific options
      return {
        ...baseOptions,
        plugins: {
          ...baseOptions.plugins,
          tooltip: {
            ...baseOptions.plugins.tooltip,
            callbacks: {
              label: function (context: TooltipItem<"doughnut">) {
                const label = context.label || "";
                const value = context.parsed;
                const percentage = fileTypesData?.percentages[context.dataIndex] || 0;
                return `${label}: ${value.toLocaleString()} files (${percentage}%)`;
              },
            },
          },
        },
        onClick: (event: any, elements: InteractionItem[]) => {
          if (elements.length > 0) {
            handleChartClick(activeTab, elements[0].index);
          }
        },
      };
    }
  };

  // Handle chart clicks for interactivity
  const handleChartClick = (chartType: string, elementIndex: number, datasetIndex?: number) => {
    let clickedData: any = {};

    switch (chartType) {
      case "fileTypes":
        if (fileTypesData && elementIndex < fileTypesData.labels.length) {
          clickedData = {
            type: "File Type",
            label: fileTypesData.labels[elementIndex],
            value: fileTypesData.data[elementIndex],
            percentage: fileTypesData.percentages[elementIndex],
            size: fileTypesData.sizes[elementIndex],
          };
        }
        break;
      case "departments":
        if (departmentStorageData && elementIndex < departmentStorageData.labels.length) {
          clickedData = {
            type: "Department",
            label: departmentStorageData.labels[elementIndex],
            storage: departmentStorageData.storageGB[elementIndex],
            files: departmentStorageData.fileCounts[elementIndex],
            users: departmentStorageData.userCounts[elementIndex],
          };
        }
        break;
      case "users":
        if (userActivityData && elementIndex < userActivityData.labels.length) {
          clickedData = {
            type: "User",
            label: userActivityData.labels[elementIndex],
            email: userActivityData.emails[elementIndex],
            department: userActivityData.departments[elementIndex],
            activities: userActivityData.totalActivities[elementIndex],
            uploads: userActivityData.uploads[elementIndex],
            downloads: userActivityData.downloads[elementIndex],
          };
        }
        break;
      case "activity":
        if (activityTrendsData && elementIndex < activityTrendsData.labels.length) {
          const datasets = ["Uploads", "Downloads", "Shares", "Deletions"];
          const values = [
            activityTrendsData.uploads[elementIndex],
            activityTrendsData.downloads[elementIndex],
            activityTrendsData.shares[elementIndex],
            activityTrendsData.deletions[elementIndex],
          ];
          clickedData = {
            type: "Activity Period",
            label: activityTrendsData.labels[elementIndex],
            dataset: datasets[datasetIndex || 0],
            value: values[datasetIndex || 0],
            total: activityTrendsData.totalActivities[elementIndex],
          };
        }
        break;
    }

    if (Object.keys(clickedData).length > 0) {
      console.log("Chart clicked:", clickedData);
      toast.info(`Selected: ${clickedData.label} - ${clickedData.type}`, {
        description: Object.entries(clickedData)
          .slice(2, 4)
          .map(([key, value]) => `${key}: ${value}`)
          .join(", "),
      });
    }
  };

  // Export functionality
  const quickExport = async (format: 'csv' | 'excel') => {
    try {
      const token = localStorage.getItem('authToken');
      if (!token) {
        toast.error('Authentication required');
        return;
      }

      let timeRange = 'last-30-days';
      let customStartDate: string | undefined;
      let customEndDate: string | undefined;
      const now = new Date();

      const startOfWeek = () => { const d = new Date(); const day = d.getDay(); const diff = d.getDate() - day + (day === 0 ? -6 : 1); d.setDate(diff); d.setHours(0,0,0,0); return d; };
      const startOfMonth = () => { const d = new Date(); d.setDate(1); d.setHours(0,0,0,0); return d; };
      const startOfQuarter = () => { const d = new Date(); const q = Math.floor(d.getMonth()/3); d.setMonth(q*3,1); d.setHours(0,0,0,0); return d; };
      const startOfYear = () => { const d = new Date(); d.setMonth(0,1); d.setHours(0,0,0,0); return d; };

      switch (dateFilter) {
        case 'today':
          timeRange = 'custom';
          customStartDate = new Date(new Date().setHours(0,0,0,0)).toISOString();
          customEndDate = now.toISOString();
          break;
        case 'thisWeek':
          timeRange = 'custom';
          customStartDate = startOfWeek().toISOString();
          customEndDate = now.toISOString();
          break;
        case 'thisMonth':
          timeRange = 'this-month';
          break;
        case 'thisQuarter':
          timeRange = 'this-quarter';
          break;
        case 'thisYear':
          timeRange = 'this-year';
          break;
        default:
          timeRange = 'last-30-days';
      }

      const body: any = {
        timeRange,
        format,
        categories: ['users','files','folders','shares','activities'],
      };
      if (timeRange === 'custom') {
        body.customStartDate = customStartDate;
        body.customEndDate = customEndDate;
      }

      const response = await fetch('/api/admin/analytics/export', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify(body),
      });

      if (!response.ok) {
        const error = await response.json().catch(()=>({ error: 'Export failed'}));
        throw new Error(error.error || 'Export failed');
      }

      const result = await response.json();
      if (result.downloadUrl) {
        const dl = await fetch(result.downloadUrl, { headers: { Authorization: `Bearer ${token}` } });
        const blob = await dl.blob();
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = result.filename || `analytics-export.${format === 'excel' ? 'xlsx' : 'zip'}`;
        a.click();
        URL.revokeObjectURL(url);
        toast.success('Export ready. Download started.');
      } else if (result.taskId) {
        toast.success('Export started. You will be notified when ready.');
      }
    } catch (e: any) {
      toast.error(e.message || 'Export failed');
    }
  };

  // Chart data configurations
  const getFileTypesChartData = () => {
    if (!fileTypesData) return { labels: [], datasets: [] };
    
    return {
      labels: fileTypesData.labels,
      datasets: [
        {
          data: fileTypesData.data,
          backgroundColor: fileTypesData.colors,
          borderColor: fileTypesData.colors.map(color => color.replace('0.8', '1')),
          borderWidth: 2,
          hoverOffset: 6,
        },
      ],
    };
  };

  const getDepartmentStorageChartData = () => {
    if (!departmentStorageData) return { labels: [], datasets: [] };
    
    return {
      labels: departmentStorageData.labels,
      datasets: [
        {
          label: "Storage Used (GB)",
          data: departmentStorageData.storageGB,
          backgroundColor: departmentStorageData.colors.map(color => `${color}CC`),
          borderColor: departmentStorageData.colors,
          borderWidth: 2,
          borderRadius: 6,
          borderSkipped: false,
        },
      ],
    };
  };

  const getUserActivityChartData = () => {
    if (!userActivityData) return { labels: [], datasets: [] };
    
    return {
      labels: userActivityData.labels,
      datasets: [
        {
          label: "Total Activities",
          data: userActivityData.totalActivities,
          backgroundColor: userActivityData.colors.map(color => `${color}CC`),
          borderColor: userActivityData.colors,
          borderWidth: 2,
          borderRadius: 6,
          borderSkipped: false,
        },
      ],
    };
  };

  const getActivityTrendsChartData = () => {
    if (!activityTrendsData) return { labels: [], datasets: [] };
    
    return {
      labels: activityTrendsData.labels,
      datasets: [
        {
          label: "Uploads",
          data: activityTrendsData.uploads,
          borderColor: "#10b981",
          backgroundColor: "#10b981CC",
          borderWidth: 3,
          fill: false,
          tension: 0.4,
          pointRadius: 4,
          pointHoverRadius: 6,
        },
        {
          label: "Downloads",
          data: activityTrendsData.downloads,
          borderColor: "#3b82f6",
          backgroundColor: "#3b82f6CC",
          borderWidth: 3,
          fill: false,
          tension: 0.4,
          pointRadius: 4,
          pointHoverRadius: 6,
        },
        {
          label: "Shares",
          data: activityTrendsData.shares,
          borderColor: "#8b5cf6",
          backgroundColor: "#8b5cf6CC",
          borderWidth: 3,
          fill: false,
          tension: 0.4,
          pointRadius: 4,
          pointHoverRadius: 6,
        },
      ],
    };
  };

  const formatBytes = (bytes: number): string => {
    if (bytes === 0) return "0 Bytes";
    const k = 1024;
    const sizes = ["Bytes", "KB", "MB", "GB", "TB"];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + " " + sizes[i];
  };

  if (loading && !storageOverviewData) {
    return (
      <div className="space-y-6">
        <div className="flex items-center justify-center h-64">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
          <span className="ml-3 text-muted-foreground">Loading analytics...</span>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-3xl font-extrabold tracking-tight">File Management Analytics</h2>
          <p className="text-muted-foreground">
            Interactive amCharts 5 analytics with real PostgreSQL data
          </p>
        </div>
        <div className="flex items-center space-x-2">
          <Select value={dateFilter} onValueChange={setDateFilter}>
            <SelectTrigger className="w-[140px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Time</SelectItem>
              <SelectItem value="today">Today</SelectItem>
              <SelectItem value="thisWeek">This Week</SelectItem>
              <SelectItem value="thisMonth">This Month</SelectItem>
              <SelectItem value="thisQuarter">This Quarter</SelectItem>
              <SelectItem value="thisYear">This Year</SelectItem>
            </SelectContent>
          </Select>
          <Button variant="outline" size="sm" onClick={fetchAnalyticsData} disabled={loading}>
            <FiRefreshCw className={`h-4 w-4 mr-2 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="sm">
                <FiDownload className="h-4 w-4 mr-2" />
                Export
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={() => quickExport('csv')}>CSV (ZIP)</DropdownMenuItem>
              <DropdownMenuItem onClick={() => quickExport('excel')}>Excel (XLSX)</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      {/* Storage Overview Cards */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-5">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Storage Used</CardTitle>
            <FiHardDrive className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {storageOverviewData ? `${storageOverviewData.totalStorageGB.toFixed(2)} GB` : "0 GB"}
            </div>
            <p className="text-xs text-muted-foreground">
              {storageOverviewData ? `${storageOverviewData.storageCapacity.percentage.toFixed(1)}% of capacity` : "No data"}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Files</CardTitle>
            <FiFileText className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {storageOverviewData ? storageOverviewData.totalFiles.toLocaleString() : "0"}
            </div>
            <p className="text-xs text-muted-foreground">
              By {storageOverviewData ? storageOverviewData.uniqueUsers : 0} users
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Largest File Type</CardTitle>
            <FiDatabase className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {storageOverviewData?.largestFileType?.extension || "N/A"}
            </div>
            <p className="text-xs text-muted-foreground">
              {storageOverviewData?.largestFileType ? 
                `${storageOverviewData.largestFileType.totalSizeGB.toFixed(2)} GB` : 
                "No data"}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Recent Activity</CardTitle>
            <FiActivity className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {storageOverviewData ? storageOverviewData.recentActivity.last24Hours : 0}
            </div>
            <p className="text-xs text-muted-foreground">
              Activities in 24h
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Avg File Size</CardTitle>
            <FiTrendingUp className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {storageOverviewData ? formatBytes(storageOverviewData.avgFileSize) : "0 B"}
            </div>
            <p className="text-xs text-muted-foreground">
              Per file average
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Chart Tabs */}
      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList className="grid w-full grid-cols-4">
          <TabsTrigger value="fileTypes" className="flex items-center space-x-2">
            <FiPieChart className="h-4 w-4" />
            <span>File Types</span>
          </TabsTrigger>
          <TabsTrigger value="departments" className="flex items-center space-x-2">
            <FiBarChart2 className="h-4 w-4" />
            <span>Departments</span>
          </TabsTrigger>
          <TabsTrigger value="users" className="flex items-center space-x-2">
            <FiUsers className="h-4 w-4" />
            <span>Users</span>
          </TabsTrigger>
          <TabsTrigger value="activity" className="flex items-center space-x-2">
            <FiActivity className="h-4 w-4" />
            <span>Activity</span>
          </TabsTrigger>
        </TabsList>

        {/* File Types - Doughnut Chart */}
        <TabsContent value="fileTypes">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center space-x-2">
                <FiPieChart className="h-5 w-5" />
                <span>File Types Distribution</span>
                <Badge variant="secondary">
                  {fileTypesData ? `${fileTypesData.totalFiles} files` : "No data"}
                </Badge>
              </CardTitle>
            </CardHeader>
            <CardContent>
              {fileTypesData && fileTypesData.labels.length > 0 ? (
                <div style={{ height: "500px" }}>
                  <PieChartWithLegend
                    data={fileTypesData.labels.map((label, i) => ({ category: label, value: fileTypesData.data[i] }))}
                    categoryField="category"
                    valueField="value"
                    colors={fileTypesData.colors}
                  />
                </div>
              ) : (
                <div className="flex items-center justify-center h-64 text-muted-foreground">
                  <div className="text-center">
                    <FiPieChart className="h-8 w-8 mx-auto mb-2" />
                    <p>No file type data available</p>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Departments - Horizontal Bar Chart */}
        <TabsContent value="departments">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center space-x-2">
                <FiBarChart2 className="h-5 w-5" />
                <span>Department Storage Usage</span>
                <Badge variant="secondary">
                  {departmentStorageData ? 
                    `${departmentStorageData.totalStorage.toFixed(2)} GB total` : 
                    "No data"}
                </Badge>
              </CardTitle>
            </CardHeader>
            <CardContent>
              {departmentStorageData && departmentStorageData.labels.length > 0 ? (
                <div style={{ height: "500px" }}>
                  <ColumnChartRotatedLabels
                    data={departmentStorageData.labels.map((label, i) => ({ category: label, value: departmentStorageData.storageGB[i] }))}
                    categoryField="category"
                    valueField="value"
                    colors={departmentStorageData.colors}
                    rotate={-45}
                  />
                </div>
              ) : (
                <div className="flex items-center justify-center h-64 text-muted-foreground">
                  <div className="text-center">
                    <FiBarChart2 className="h-8 w-8 mx-auto mb-2" />
                    <p>No department storage data available</p>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Users - Vertical Bar Chart (Leaderboard) */}
        <TabsContent value="users">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center space-x-2">
                <FiUsers className="h-5 w-5" />
                <span>User Activity Leaderboard</span>
                <Badge variant="secondary">
                  {userActivityData ? 
                    `${userActivityData.totalUsers} active users` : 
                    "No data"}
                </Badge>
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-6">
              {userActivityData && userActivityData.labels.length > 0 ? (
                <>
                  <div style={{ height: "500px" }}>
                    <VariableRadiusPie
                      data={userActivityData.labels.map((label, i) => ({ category: label, value: userActivityData.totalActivities[i], radius: userActivityData.filesOwned?.[i] ?? userActivityData.totalActivities[i] }))}
                      categoryField="category"
                      valueField="value"
                      radiusField="radius"
                    />
                  </div>
                  <div style={{ height: "420px" }}>
                    <BasicBarChart
                      data={userActivityData.labels.map((label, i) => ({ user: label, value: userActivityData.totalActivities[i] }))}
                      categoryField="user"
                      valueField="value"
                    />
                  </div>
                </>
              ) : (
                <div className="flex items-center justify-center h-64 text-muted-foreground">
                  <div className="text-center">
                    <FiUsers className="h-8 w-8 mx-auto mb-2" />
                    <p>No user activity data available</p>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Activity - Multi-line Chart */}
        <TabsContent value="activity">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center space-x-2">
                <FiActivity className="h-5 w-5" />
                <span>Activity Temporal Trends</span>
                <Badge variant="secondary">
                  {activityTrendsData ? 
                    `${activityTrendsData.summary.period} view` : 
                    "No data"}
                </Badge>
              </CardTitle>
              <div className="flex items-center space-x-2 mt-4">
                <Select value={activityPeriod} onValueChange={setActivityPeriod}>
                  <SelectTrigger className="w-[140px]">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="7days">7 Days</SelectItem>
                    <SelectItem value="30days">30 Days</SelectItem>
                    <SelectItem value="3months">3 Months</SelectItem>
                    <SelectItem value="1year">1 Year</SelectItem>
                  </SelectContent>
                </Select>
                <Select value={activityGranularity} onValueChange={setActivityGranularity}>
                  <SelectTrigger className="w-[120px]">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="daily">Daily</SelectItem>
                    <SelectItem value="weekly">Weekly</SelectItem>
                    <SelectItem value="monthly">Monthly</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </CardHeader>
            <CardContent className="space-y-6">
              {activityTrendsData && activityTrendsData.labels.length > 0 ? (
                <div className="space-y-6">
                  <div style={{ height: "420px" }}>
                    <ZoomableRadar
                      data={(userActivityData ? userActivityData.labels.slice(0, 8).map((label, i) => ({
                        user: label,
                        uploads: userActivityData.uploads?.[i] ?? 0,
                        downloads: userActivityData.downloads?.[i] ?? 0,
                        shares: userActivityData.shares?.[i] ?? 0,
                        deletions: userActivityData.deletions?.[i] ?? 0,
                      })) : [])}
                      categoryField="user"
                      valueFields={[
                        { key: "uploads", name: "Uploads" },
                        { key: "downloads", name: "Downloads" },
                        { key: "shares", name: "Shares" },
                        { key: "deletions", name: "Deletions" },
                      ]}
                    />
                  </div>
                  <div style={{ height: "380px" }}>
                    <MultiLineChart
                      data={activityTrendsData.labels.map((label, i) => ({
                        period: label,
                        uploads: activityTrendsData.uploads?.[i] ?? 0,
                        downloads: activityTrendsData.downloads?.[i] ?? 0,
                      }))}
                      categoryField="period"
                      series={[
                        { key: "uploads", name: "Uploads" },
                        { key: "downloads", name: "Downloads" },
                      ]}
                      colors={["#10b981", "#3b82f6"]}
                    />
                  </div>
                  <div style={{ height: "360px" }}>
                    <StackedAreaChart
                      data={activityTrendsData.labels.map((label, i) => ({
                        period: label,
                        uploads: activityTrendsData.uploads?.[i] ?? 0,
                        downloads: activityTrendsData.downloads?.[i] ?? 0,
                        shares: activityTrendsData.shares?.[i] ?? 0,
                      }))}
                      categoryField="period"
                      series={[
                        { key: "uploads", name: "Uploads" },
                        { key: "downloads", name: "Downloads" },
                        { key: "shares", name: "Shares" },
                      ]}
                      colors={["#10b981", "#3b82f6", "#8b5cf6"]}
                    />
                  </div>
                </div>
              ) : (
                <div className="flex items-center justify-center h-64 text-muted-foreground">
                  <div className="text-center">
                    <FiActivity className="h-8 w-8 mx-auto mb-2" />
                    <p>No activity trend data available</p>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Footer */}
      {lastUpdated && (
        <div className="text-center">
          <p className="text-xs text-muted-foreground">
            Last updated: {lastUpdated.toLocaleString()}
          </p>
        </div>
      )}
    </div>
  );
};

export default EnhancedFileManagementChart;
