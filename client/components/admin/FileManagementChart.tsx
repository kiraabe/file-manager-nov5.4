import React, { useState, useEffect, useRef } from "react";
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  BarElement,
  Title,
  Tooltip,
  Legend,
  TooltipItem,
} from "chart.js";
import { Bar, getElementAtEvent } from "react-chartjs-2";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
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
  FiBarChart2,
  FiDownload,
  FiRefreshCw,
  FiFileText,
  FiUsers,
  FiActivity,
  FiHardDrive,
  FiCalendar,
  FiTrendingUp,
} from "react-icons/fi";
import { toast } from "sonner";
import axios from "axios";

// Register Chart.js components
ChartJS.register(
  CategoryScale,
  LinearScale,
  BarElement,
  Title,
  Tooltip,
  Legend,
);

interface FileManagementData {
  fileTypes: {
    labels: string[];
    data: number[];
    colors: string[];
  };
  departments: {
    labels: string[];
    data: number[];
    colors: string[];
  };
  users: {
    labels: string[];
    files: number[];
    storage: number[];
    activity: number[];
    colors: string[];
  };
  monthlyActivity: {
    labels: string[];
    uploads: number[];
    downloads: number[];
    deletions: number[];
  };
  storageUsage: {
    labels: string[];
    used: number[];
    available: number[];
  };
}

export const FileManagementChart: React.FC = () => {
  const chartRef = useRef<ChartJS<"bar", number[], string>>(null);
  const [activeTab, setActiveTab] = useState("fileTypes");
  const [userMetric, setUserMetric] = useState("files"); // files, storage, activity
  const [timeRange, setTimeRange] = useState("thisMonth");
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<FileManagementData>({
    fileTypes: { labels: [], data: [], colors: [] },
    departments: { labels: [], data: [], colors: [] },
    users: { labels: [], files: [], storage: [], activity: [], colors: [] },
    monthlyActivity: { labels: [], uploads: [], downloads: [], deletions: [] },
    storageUsage: { labels: [], used: [], available: [] },
  });

  // Fetch real data from API
  const fetchData = async () => {
    try {
      setLoading(true);
      const token = localStorage.getItem("authToken");

      if (!token) {
        toast.error("Authentication required");
        setLoading(false);
        return;
      }

      // Fetch real data from analytics endpoints
      const [
        fileTypesResponse,
        departmentUsersResponse,
        usersResponse,
        monthlyActivityResponse,
        storageResponse,
      ] = await Promise.allSettled([
        axios.get("/api/admin/analytics/file-types", {
          headers: { Authorization: `Bearer ${token}` },
          timeout: 10000,
        }),
        axios.get("/api/admin/analytics/department-users", {
          headers: { Authorization: `Bearer ${token}` },
          timeout: 10000,
        }),
        axios.get("/api/admin/analytics/users", {
          headers: { Authorization: `Bearer ${token}` },
          timeout: 10000,
        }),
        axios.get("/api/admin/analytics/monthly-activity", {
          headers: { Authorization: `Bearer ${token}` },
          timeout: 10000,
        }),
        axios.get("/api/admin/analytics/storage", {
          headers: { Authorization: `Bearer ${token}` },
          timeout: 10000,
        }),
      ]);

      // Process real data or use empty defaults
      const fileTypesData =
        fileTypesResponse.status === "fulfilled"
          ? processFileTypesData(fileTypesResponse.value.data)
          : { labels: [], data: [], colors: [] };

      const departmentsData =
        departmentUsersResponse.status === "fulfilled"
          ? processDepartmentsData(departmentUsersResponse.value.data)
          : { labels: [], data: [], colors: [] };

      const usersData =
        usersResponse.status === "fulfilled"
          ? processUsersData(usersResponse.value.data)
          : { labels: [], files: [], storage: [], activity: [], colors: [] };

      const monthlyActivityData =
        monthlyActivityResponse.status === "fulfilled"
          ? processMonthlyActivityData(monthlyActivityResponse.value.data)
          : { labels: [], uploads: [], downloads: [], deletions: [] };

      const storageUsageData =
        storageResponse.status === "fulfilled"
          ? processStorageData(storageResponse.value.data)
          : { labels: [], used: [], available: [] };

      setData({
        fileTypes: fileTypesData,
        departments: departmentsData,
        users: usersData,
        monthlyActivity: monthlyActivityData,
        storageUsage: storageUsageData,
      });

    } catch (error) {
      console.error("Error fetching chart data:", error);
      toast.error("Failed to load analytics data");
      // Set empty data on error
      setData({
        fileTypes: { labels: [], data: [], colors: [] },
        departments: { labels: [], data: [], colors: [] },
        users: { labels: [], files: [], storage: [], activity: [], colors: [] },
        monthlyActivity: { labels: [], uploads: [], downloads: [], deletions: [] },
        storageUsage: { labels: [], used: [], available: [] },
      });
    } finally {
      setLoading(false);
    }
  };

  // Data processing functions for real API responses
  const processFileTypesData = (apiData: any) => {
    console.log("Processing file types data:", apiData);
    if (!apiData || (!Array.isArray(apiData) && !apiData.labels)) {
      return { labels: [], data: [], colors: [] };
    }

    const colors = [
      "#ef4444", "#3b82f6", "#10b981", "#f59e0b", "#8b5cf6",
      "#ec4899", "#06b6d4", "#84cc16", "#f97316", "#14b8a6"
    ];

    // Handle both array format and structured format
    if (Array.isArray(apiData)) {
      return {
        labels: apiData.map(item => item.extension || item.file_type || item.mime_type || 'Unknown'),
        data: apiData.map(item => parseInt(item.count) || 0),
        colors: apiData.map((_, index) => colors[index % colors.length])
      };
    } else {
      return {
        labels: apiData.labels || [],
        data: apiData.data || [],
        colors: apiData.colors || apiData.labels?.map((_, index) => colors[index % colors.length]) || []
      };
    }
  };

  const processDepartmentsData = (apiData: any) => {
    console.log("Processing departments data:", apiData);
    if (!apiData || !Array.isArray(apiData)) {
      return { labels: [], data: [], colors: [] };
    }

    const colors = [
      "#3b82f6", "#10b981", "#f59e0b", "#ef4444", "#8b5cf6",
      "#06b6d4", "#84cc16", "#f97316", "#ec4899", "#14b8a6"
    ];

    return {
      labels: apiData.map(item => item.name || 'Unknown Department'),
      data: apiData.map(item => parseInt(item.userCount) || parseInt(item.user_count) || parseInt(item.count) || 0),
      colors: apiData.map((_, index) => colors[index % colors.length])
    };
  };

  const processUsersData = (apiData: any) => {
    console.log("Processing users data:", apiData);
    if (!apiData || !Array.isArray(apiData)) {
      return { labels: [], files: [], storage: [], activity: [], colors: [] };
    }

    const colors = [
      "#3b82f6", "#10b981", "#f59e0b", "#ef4444", "#8b5cf6",
      "#06b6d4", "#84cc16", "#f97316", "#ec4899", "#14b8a6"
    ];

    // Take top 10 users for better visualization
    const topUsers = apiData.slice(0, 10);

    return {
      labels: topUsers.map(item => item.name || 'Unknown User'),
      files: topUsers.map(item => parseInt(item.file_count) || parseInt(item.total_files) || 0),
      storage: topUsers.map(item => {
        const storage = parseFloat(item.storage_used) || parseFloat(item.storage) || 0;
        return storage > 1000000 ? storage / (1024 * 1024 * 1024) : storage; // Convert to GB if needed
      }),
      activity: topUsers.map(item => parseInt(item.activity_score) || parseInt(item.activity_count) || 0),
      colors: topUsers.map((_, index) => colors[index % colors.length])
    };
  };

  const processMonthlyActivityData = (apiData: any) => {
    console.log("Processing monthly activity data:", apiData);
    if (!apiData || !Array.isArray(apiData)) {
      return { labels: [], uploads: [], downloads: [], deletions: [] };
    }

    const months = [
      "Jan", "Feb", "Mar", "Apr", "May", "Jun",
      "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"
    ];

    // Create arrays for 12 months with default values
    const uploads = new Array(12).fill(0);
    const downloads = new Array(12).fill(0);
    const deletions = new Array(12).fill(0);

    // Map API data to monthly arrays
    apiData.forEach(item => {
      const monthIndex = parseInt(item.month) - 1; // API returns 1-12, array is 0-11
      if (monthIndex >= 0 && monthIndex < 12) {
        uploads[monthIndex] = parseInt(item.uploads) || 0;
        downloads[monthIndex] = parseInt(item.downloads) || 0;
        deletions[monthIndex] = parseInt(item.deletions) || parseInt(item.deletes) || 0;
      }
    });

    return {
      labels: months,
      uploads,
      downloads,
      deletions
    };
  };

  const processStorageData = (apiData: any) => {
    console.log("Processing storage data:", apiData);
    if (!apiData) {
      return { labels: [], used: [], available: [] };
    }

    const totalStorage = parseFloat(apiData.total_storage) || parseFloat(apiData.totalStorage) || 1000; // GB
    const usedStorage = parseFloat(apiData.used_storage) || parseFloat(apiData.usedStorage) || 0; // GB
    const availableStorage = Math.max(0, totalStorage - usedStorage);

    return {
      labels: ["Used Storage", "Available Storage"],
      used: [usedStorage],
      available: [availableStorage]
    };
  };


  useEffect(() => {
    fetchData();
  }, [timeRange]);

  // Chart.js options with Chart.js styling
  const getChartOptions = (title: string) => ({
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
        backgroundColor: "rgba(0, 0, 0, 0.8)",
        titleColor: "#ffffff",
        bodyColor: "#ffffff",
        borderColor: "#374151",
        borderWidth: 1,
        cornerRadius: 8,
        displayColors: true,
        callbacks: {
          label: function (context: TooltipItem<"bar">) {
            const label = context.dataset.label || "";
            const value = context.parsed.y;
            return `${label}: ${value.toLocaleString()}`;
          },
          afterBody: function (tooltipItems: TooltipItem<"bar">[]) {
            if (tooltipItems.length > 0) {
              const total = tooltipItems.reduce(
                (sum, item) => sum + item.parsed.y,
                0,
              );
              return [`Total: ${total.toLocaleString()}`];
            }
            return [];
          },
        },
      },
    },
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
        },
      },
      y: {
        beginAtZero: true,
        grid: {
          color: "rgba(0, 0, 0, 0.1)",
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
    animation: {
      duration: 1000,
      easing: "easeInOutQuart" as const,
    },
    interaction: {
      intersect: false,
      mode: "index" as const,
    },
  });

  // Chart data configurations
  const getFileTypesChart = () => ({
    labels: data.fileTypes?.labels || [],
    datasets: [
      {
        label: "File Count",
        data: data.fileTypes?.data || [],
        backgroundColor: (data.fileTypes?.colors || []).map((color) => `${color}80`), // 50% opacity
        borderColor: data.fileTypes?.colors || [],
        borderWidth: 2,
        borderRadius: 4,
        borderSkipped: false,
      },
    ],
  });

  const getDepartmentsChart = () => ({
    labels: data.departments?.labels || [],
    datasets: [
      {
        label: "Active Users",
        data: data.departments?.data || [],
        backgroundColor: (data.departments?.colors || []).map((color) => `${color}80`),
        borderColor: data.departments?.colors || [],
        borderWidth: 2,
        borderRadius: 4,
        borderSkipped: false,
      },
    ],
  });

  const getUsersFilesChart = () => ({
    labels: data.users?.labels || [],
    datasets: [
      {
        label: "Files Uploaded",
        data: data.users?.files || [],
        backgroundColor: (data.users?.colors || []).map((color) => `${color}80`),
        borderColor: data.users?.colors || [],
        borderWidth: 2,
        borderRadius: 4,
        borderSkipped: false,
      },
    ],
  });

  const getUsersStorageChart = () => ({
    labels: data.users?.labels || [],
    datasets: [
      {
        label: "Storage Used (GB)",
        data: data.users?.storage || [],
        backgroundColor: (data.users?.colors || []).map((color) => `${color}80`),
        borderColor: data.users?.colors || [],
        borderWidth: 2,
        borderRadius: 4,
        borderSkipped: false,
      },
    ],
  });

  const getUsersActivityChart = () => ({
    labels: data.users?.labels || [],
    datasets: [
      {
        label: "Daily Activity Score",
        data: data.users?.activity || [],
        backgroundColor: (data.users?.colors || []).map((color) => `${color}80`),
        borderColor: data.users?.colors || [],
        borderWidth: 2,
        borderRadius: 4,
        borderSkipped: false,
      },
    ],
  });

  const getActivityChart = () => ({
    labels: data.monthlyActivity?.labels || [],
    datasets: [
      {
        label: "Uploads",
        data: data.monthlyActivity?.uploads || [],
        backgroundColor: "#10b98180",
        borderColor: "#10b981",
        borderWidth: 2,
        borderRadius: 4,
        borderSkipped: false,
      },
      {
        label: "Downloads",
        data: data.monthlyActivity?.downloads || [],
        backgroundColor: "#3b82f680",
        borderColor: "#3b82f6",
        borderWidth: 2,
        borderRadius: 4,
        borderSkipped: false,
      },
      {
        label: "Deletions",
        data: data.monthlyActivity?.deletions || [],
        backgroundColor: "#ef444480",
        borderColor: "#ef4444",
        borderWidth: 2,
        borderRadius: 4,
        borderSkipped: false,
      },
    ],
  });

  const getStorageChart = () => ({
    labels: data.storageUsage?.labels || ["Used Storage", "Available Storage"],
    datasets: [
      {
        label: "Storage (GB)",
        data: [
          ...(data.storageUsage?.used || [0]),
          ...(data.storageUsage?.available || [0])
        ],
        backgroundColor: ["#ef444480", "#10b98180"],
        borderColor: ["#ef4444", "#10b981"],
        borderWidth: 2,
        borderRadius: 4,
        borderSkipped: false,
      },
    ],
  });

  // Handle chart click events
  const handleChartClick = (event: React.MouseEvent<HTMLCanvasElement>) => {
    const chart = chartRef.current;
    if (chart) {
      const elements = getElementAtEvent(chart, event);
      if (elements.length > 0) {
        const elementIndex = elements[0].index;
        const datasetIndex = elements[0].datasetIndex;

        let clickedData;
        switch (activeTab) {
          case "fileTypes":
            clickedData = {
              label: (data.fileTypes?.labels || [])[elementIndex] || "Unknown",
              value: (data.fileTypes?.data || [])[elementIndex] || 0,
              type: "File Type",
            };
            break;
          case "departments":
            clickedData = {
              label: (data.departments?.labels || [])[elementIndex] || "Unknown",
              value: (data.departments?.data || [])[elementIndex] || 0,
              type: "Department",
            };
            break;
          case "users":
            const userMetrics = {
              files: data.users?.files || [],
              storage: data.users?.storage || [],
              activity: data.users?.activity || [],
            };
            clickedData = {
              label: (data.users?.labels || [])[elementIndex] || "Unknown",
              value:
                userMetrics[userMetric as keyof typeof userMetrics][
                  elementIndex
                ] || 0,
              type: `User ${userMetric}`,
            };
            break;
          case "activity":
            const datasets = ["Uploads", "Downloads", "Deletions"];
            const activityData = [
              (data.monthlyActivity?.uploads || [])[elementIndex] || 0,
              (data.monthlyActivity?.downloads || [])[elementIndex] || 0,
              (data.monthlyActivity?.deletions || [])[elementIndex] || 0,
            ];
            clickedData = {
              label: (data.monthlyActivity?.labels || [])[elementIndex] || "Unknown",
              value: activityData[datasetIndex] || 0,
              type: datasets[datasetIndex] || "Unknown",
            };
            break;
          default:
            return;
        }

        toast.info(
          `Selected: ${clickedData.label} - ${clickedData.type}: ${clickedData.value}`,
        );
      }
    }
  };

  // Export chart data
  const handleExport = () => {
    const exportData = {
      timeRange,
      activeTab,
      data,
      exportedAt: new Date().toISOString(),
    };

    const blob = new Blob([JSON.stringify(exportData, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `file-management-analytics-${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success("Chart data exported successfully!");
  };

  // Check if we have any data
  const hasData = () => {
    const fileTypesHasData = data.fileTypes.labels.length > 0;
    const departmentsHasData = data.departments.labels.length > 0;
    const usersHasData = data.users.labels.length > 0;
    const activityHasData = data.monthlyActivity.labels.length > 0;
    const storageHasData = data.storageUsage.labels.length > 0;

    return fileTypesHasData || departmentsHasData || usersHasData || activityHasData || storageHasData;
  };

  if (loading) {
    return (
      <Card className="w-full">
        <CardContent className="p-6">
          <div className="flex items-center justify-center h-64">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
            <span className="ml-3 text-muted-foreground">
              Loading analytics...
            </span>
          </div>
        </CardContent>
      </Card>
    );
  }

  if (!hasData()) {
    return (
      <Card className="w-full">
        <CardContent className="p-6">
          <div className="flex flex-col items-center justify-center h-64 text-center">
            <FiBarChart2 className="h-12 w-12 text-muted-foreground mb-4" />
            <h3 className="text-lg font-medium text-muted-foreground mb-2">
              No Analytics Data Available
            </h3>
            <p className="text-sm text-muted-foreground mb-4">
              Start using the file management system to generate analytics data.
            </p>
            <Button onClick={fetchData} variant="outline">
              <FiRefreshCw className="h-4 w-4 mr-2" />
              Refresh Data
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
          <h2 className="text-3xl font-bold tracking-tight">
            File Management Analytics
          </h2>
          <p className="text-muted-foreground">
            Chart.js powered interactive analytics for your file management
            system
          </p>
        </div>
        <div className="flex items-center space-x-2">
          <Select value={timeRange} onValueChange={setTimeRange}>
            <SelectTrigger className="w-[140px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="today">Today</SelectItem>
              <SelectItem value="thisWeek">This Week</SelectItem>
              <SelectItem value="thisMonth">This Month</SelectItem>
              <SelectItem value="thisQuarter">This Quarter</SelectItem>
              <SelectItem value="thisYear">This Year</SelectItem>
            </SelectContent>
          </Select>
          <Button variant="outline" size="sm" onClick={() => fetchData()}>
            <FiRefreshCw className="h-4 w-4 mr-2" />
            Refresh
          </Button>
          <Button variant="outline" size="sm" onClick={handleExport}>
            <FiDownload className="h-4 w-4 mr-2" />
            Export
          </Button>
        </div>
      </div>

      {/* Chart Tabs */}
      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList className="grid w-full grid-cols-5">
          <TabsTrigger
            value="fileTypes"
            className="flex items-center space-x-2"
          >
            <FiFileText className="h-4 w-4" />
            <span>File Types</span>
          </TabsTrigger>
          <TabsTrigger
            value="departments"
            className="flex items-center space-x-2"
          >
            <FiUsers className="h-4 w-4" />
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
          <TabsTrigger value="storage" className="flex items-center space-x-2">
            <FiHardDrive className="h-4 w-4" />
            <span>Storage</span>
          </TabsTrigger>
        </TabsList>

        {/* File Types Chart */}
        <TabsContent value="fileTypes">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center space-x-2">
                <FiBarChart2 className="h-5 w-5" />
                <span>File Types Distribution</span>
                <Badge variant="secondary">
                  {(data.fileTypes?.data || [])
                    .reduce((sum, val) => sum + val, 0)
                    .toLocaleString()}{" "}
                  files
                </Badge>
              </CardTitle>
            </CardHeader>
            <CardContent>
              {data.fileTypes.labels.length > 0 ? (
                <div style={{ height: "400px" }}>
                  <Bar
                    ref={chartRef}
                    data={getFileTypesChart()}
                    options={getChartOptions("File Types by Count")}
                    onClick={handleChartClick}
                  />
                </div>
              ) : (
                <div className="flex items-center justify-center h-64 text-muted-foreground">
                  <div className="text-center">
                    <FiFileText className="h-8 w-8 mx-auto mb-2" />
                    <p>No file type data available</p>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Departments Chart */}
        <TabsContent value="departments">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center space-x-2">
                <FiUsers className="h-5 w-5" />
                <span>Department User Distribution</span>
                <Badge variant="secondary">
                  {(data.departments?.data || []).reduce((sum, val) => sum + val, 0)}{" "}
                  users
                </Badge>
              </CardTitle>
            </CardHeader>
            <CardContent>
              {data.departments.labels.length > 0 ? (
                <div style={{ height: "400px" }}>
                  <Bar
                    ref={chartRef}
                    data={getDepartmentsChart()}
                    options={getChartOptions("Active Users by Department")}
                    onClick={handleChartClick}
                  />
                </div>
              ) : (
                <div className="flex items-center justify-center h-64 text-muted-foreground">
                  <div className="text-center">
                    <FiUsers className="h-8 w-8 mx-auto mb-2" />
                    <p>No department data available</p>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Users Chart */}
        <TabsContent value="users">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center space-x-2">
                <FiUsers className="h-5 w-5" />
                <span>Individual User Analytics</span>
                <Badge variant="secondary">
                  {(data.users?.labels || []).length} users
                </Badge>
              </CardTitle>
              <div className="flex items-center space-x-2 mt-4">
                <Select value={userMetric} onValueChange={setUserMetric}>
                  <SelectTrigger className="w-[180px]">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="files">Files Uploaded</SelectItem>
                    <SelectItem value="storage">Storage Used (GB)</SelectItem>
                    <SelectItem value="activity">Activity Score</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </CardHeader>
            <CardContent>
              {data.users.labels.length > 0 ? (
                <div style={{ height: "400px" }}>
                  <Bar
                    ref={chartRef}
                    data={
                      userMetric === "files"
                        ? getUsersFilesChart()
                        : userMetric === "storage"
                          ? getUsersStorageChart()
                          : getUsersActivityChart()
                    }
                    options={getChartOptions(
                      `User ${userMetric === "files" ? "Files" : userMetric === "storage" ? "Storage Usage" : "Activity Scores"}`,
                    )}
                    onClick={handleChartClick}
                  />
                </div>
              ) : (
                <div className="flex items-center justify-center h-64 text-muted-foreground">
                  <div className="text-center">
                    <FiUsers className="h-8 w-8 mx-auto mb-2" />
                    <p>No user data available</p>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Activity Chart */}
        <TabsContent value="activity">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center space-x-2">
                <FiActivity className="h-5 w-5" />
                <span>Monthly File Activity</span>
                <Badge variant="secondary">
                  {timeRange === "thisYear" ? "12 months" : "Last 30 days"}
                </Badge>
              </CardTitle>
            </CardHeader>
            <CardContent>
              {data.monthlyActivity.labels.length > 0 ? (
                <div style={{ height: "400px" }}>
                  <Bar
                    ref={chartRef}
                    data={getActivityChart()}
                    options={getChartOptions("File Operations by Month")}
                    onClick={handleChartClick}
                  />
                </div>
              ) : (
                <div className="flex items-center justify-center h-64 text-muted-foreground">
                  <div className="text-center">
                    <FiActivity className="h-8 w-8 mx-auto mb-2" />
                    <p>No activity data available</p>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Storage Chart */}
        <TabsContent value="storage">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center space-x-2">
                <FiHardDrive className="h-5 w-5" />
                <span>Storage Usage Overview</span>
                <Badge variant="secondary">
                  {(
                    (data.storageUsage?.used?.[0] || 0) + (data.storageUsage?.available?.[0] || 0)
                  ).toFixed(1)}{" "}
                  GB total
                </Badge>
              </CardTitle>
            </CardHeader>
            <CardContent>
              {data.storageUsage.labels.length > 0 ? (
                <div style={{ height: "400px" }}>
                  <Bar
                    ref={chartRef}
                    data={getStorageChart()}
                    options={getChartOptions("Storage Usage Distribution")}
                    onClick={handleChartClick}
                  />
                </div>
              ) : (
                <div className="flex items-center justify-center h-64 text-muted-foreground">
                  <div className="text-center">
                    <FiHardDrive className="h-8 w-8 mx-auto mb-2" />
                    <p>No storage data available</p>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Summary Statistics */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-5">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Files</CardTitle>
            <FiFileText className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {(data.fileTypes?.data || [])
                .reduce((sum, val) => sum + val, 0)
                .toLocaleString()}
            </div>
            <p className="text-xs text-muted-foreground">
              Across {(data.fileTypes?.labels || []).length} file types
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Active Users</CardTitle>
            <FiUsers className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {(data.departments?.data || []).reduce((sum, val) => sum + val, 0)}
            </div>
            <p className="text-xs text-muted-foreground">
              Across {(data.departments?.labels || []).length} departments
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">
              Top User Files
            </CardTitle>
            <FiUsers className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {(data.users?.files && data.users.files.length > 0
                ? Math.max(...data.users.files)
                : 0
              ).toLocaleString()}
            </div>
            <p className="text-xs text-muted-foreground">
              Most files by single user
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">
              Monthly Activity
            </CardTitle>
            <FiTrendingUp className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {(
                (data.monthlyActivity?.uploads || []).reduce(
                  (sum, val) => sum + val,
                  0,
                ) +
                (data.monthlyActivity?.downloads || []).reduce(
                  (sum, val) => sum + val,
                  0,
                )
              ).toLocaleString()}
            </div>
            <p className="text-xs text-muted-foreground">
              Total operations this year
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Storage Used</CardTitle>
            <FiHardDrive className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {(data.storageUsage?.used?.[0] || 0).toFixed(1)} GB
            </div>
            <p className="text-xs text-muted-foreground">
              {(() => {
                const used = data.storageUsage?.used?.[0] || 0;
                const available = data.storageUsage?.available?.[0] || 0;
                const total = used + available;
                return total > 0 ? ((used / total) * 100).toFixed(1) : "0";
              })()}
              % of total capacity
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
};

export default FileManagementChart;
