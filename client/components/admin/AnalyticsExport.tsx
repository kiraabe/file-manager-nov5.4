import React, { useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Checkbox } from "@/components/ui/checkbox";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { format } from "date-fns";
import { toast } from "sonner";
import {
  FiDownload,
  FiLoader,
  FiFileText,
  FiFile,
  FiDatabase,
  FiCalendar,
  FiSettings,
  FiCheck,
  FiAlertCircle,
  FiClock,
  FiUsers,
  FiActivity,
  FiShield,
} from "react-icons/fi";

interface ExportTask {
  id: string;
  name: string;
  status: 'pending' | 'processing' | 'completed' | 'failed';
  progress: number;
  downloadUrl?: string;
  errorMessage?: string;
  createdAt: Date;
}

const timeRanges = [
  { value: "last-30-days", label: "Last 30 Days" },
  { value: "last-3-months", label: "Last 3 Months" },
  { value: "last-6-months", label: "Last 6 Months" },
  { value: "last-year", label: "Last Year" },
  { value: "this-month", label: "This Month" },
  { value: "this-quarter", label: "This Quarter" },
  { value: "this-year", label: "This Year" },
  { value: "custom", label: "Custom Range" },
];

const exportFormats = [
  { value: "csv", label: "CSV", icon: FiFileText, description: "Multiple CSV files (one per category) in ZIP" },
  { value: "excel", label: "Excel", icon: FiFile, description: "Multiple sheets (one per category)" },
];

const dataCategories = [
  {
    id: "file-analytics",
    label: "File Analytics",
    icon: FiDatabase,
    description: "File uploads, downloads, storage usage, and sharing statistics",
    fields: ["File uploads by date", "Download activity", "Storage usage", "File types", "Sharing activity"]
  },
  {
    id: "user-activity",
    label: "User Activity Logs",
    icon: FiUsers,
    description: "User logins, actions, and behavior patterns",
    fields: ["Login/logout events", "File operations", "Profile changes", "Session data", "User interactions"]
  },
  {
    id: "user-management",
    label: "User Management Data",
    icon: FiUsers,
    description: "User accounts, roles, and management information",
    fields: ["User profiles", "Role assignments", "Department associations", "Account status", "Creation dates", "Last login times"]
  },
  {
    id: "department-management",
    label: "Department Management Data",
    icon: FiActivity,
    description: "Department structure, hierarchy, and organizational data",
    fields: ["Department hierarchy", "Office types", "User counts", "Storage usage by department", "Department metadata"]
  },
  {
    id: "enhanced-security-history",
    label: "Enhanced Security History",
    icon: FiShield,
    description: "Unified login tracking and security audit events with browser fingerprinting",
    fields: [
      "Login/logout events with browser fingerprinting",
      "Failed authentication attempts with risk scoring",
      "Security audit events and violations",
      "Browser and device detection",
      "IP address tracking and geolocation",
      "Risk assessment and severity scoring",
      "Suspicious activity detection",
      "Account lockout events"
    ]
  },
];

export const AnalyticsExport: React.FC = () => {
  const [selectedTimeRange, setSelectedTimeRange] = useState<string>("last-30-days");
  const [selectedFormat, setSelectedFormat] = useState<string>("csv");
  const [selectedCategories, setSelectedCategories] = useState<string[]>(["file-analytics", "enhanced-security-history"]);
  const [customStartDate, setCustomStartDate] = useState<Date>();
  const [customEndDate, setCustomEndDate] = useState<Date>();
  const [isExporting, setIsExporting] = useState(false);
  const [exportTasks, setExportTasks] = useState<ExportTask[]>([]);
  const [showCalendar, setShowCalendar] = useState(false);

  // File naming options
  const [customFilename, setCustomFilename] = useState<string>("");
  const [includeTimestamp, setIncludeTimestamp] = useState<boolean>(true);
  const [includeCategories, setIncludeCategories] = useState<boolean>(true);
  const [includeTimeRange, setIncludeTimeRange] = useState<boolean>(true);

  const handleCategoryToggle = (categoryId: string) => {
    setSelectedCategories(prev =>
      prev.includes(categoryId)
        ? prev.filter(id => id !== categoryId)
        : [...prev, categoryId]
    );
  };

  // Generate filename preview
  const generateFilename = () => {
    const parts: string[] = [];

    // Add custom filename or default prefix
    if (customFilename.trim()) {
      parts.push(customFilename.trim().replace(/[^a-z0-9]/gi, '_'));
    } else {
      parts.push('analytics-export');
    }

    // Add categories if enabled
    if (includeCategories && selectedCategories.length > 0) {
      const categoryNames = selectedCategories.map(cat => {
        const category = dataCategories.find(c => c.id === cat);
        return category?.label.replace(/[^a-z0-9]/gi, '_').toLowerCase() || cat;
      });
      if (categoryNames.length <= 2) {
        parts.push(categoryNames.join('_'));
      } else {
        parts.push(`${categoryNames.length}_categories`);
      }
    }

    // Add time range if enabled
    if (includeTimeRange) {
      if (selectedTimeRange === 'custom' && customStartDate && customEndDate) {
        const startStr = format(customStartDate, 'yyyy-MM-dd');
        const endStr = format(customEndDate, 'yyyy-MM-dd');
        parts.push(`${startStr}_to_${endStr}`);
      } else {
        const timeRangeLabel = timeRanges.find(r => r.value === selectedTimeRange)?.label || selectedTimeRange;
        parts.push(timeRangeLabel.replace(/[^a-z0-9]/gi, '_').toLowerCase());
      }
    }

    // Add timestamp if enabled
    if (includeTimestamp) {
      parts.push(format(new Date(), 'yyyy-MM-dd_HH-mm-ss'));
    }

    return parts.join('_');
  };

  const getFileExtension = () => {
    return selectedFormat === 'excel' ? 'xlsx' : 'zip';
  };

  const previewFilename = `${generateFilename()}.${getFileExtension()}`;

  const handleExport = async (isRetry: boolean = false) => {
    if (selectedCategories.length === 0) {
      toast.error("Please select at least one data category to export");
      return;
    }

    if (selectedTimeRange === "custom" && (!customStartDate || !customEndDate)) {
      toast.error("Please select custom date range");
      return;
    }

    setIsExporting(true);

    try {
      const exportData = {
        timeRange: selectedTimeRange,
        format: selectedFormat,
        categories: selectedCategories,
        customStartDate: customStartDate?.toISOString(),
        customEndDate: customEndDate?.toISOString(),
        // File naming preferences
        filenameOptions: {
          customFilename: customFilename.trim(),
          includeTimestamp,
          includeCategories,
          includeTimeRange,
          previewFilename: generateFilename()
        }
      };

      const token = sessionStorage.getItem("authToken") || localStorage.getItem("authToken");
      const response = await fetch("/api/admin/analytics/export", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: token ? `Bearer ${token}` : "",
        },
        body: JSON.stringify(exportData),
      });

      if (response.ok) {
        const result = await response.json();

        if (result.taskId) {
          // Long-running export task
          const newTask: ExportTask = {
            id: result.taskId,
            name: `${selectedCategories.join(", ")} Export`,
            status: 'processing',
            progress: 0,
            createdAt: new Date(),
          };
          setExportTasks(prev => [newTask, ...prev]);
          toast.success("Export started! You'll be notified when it's ready.");

          // Poll for task status
          pollTaskStatus(result.taskId);
        } else if (result.downloadUrl) {
          // Direct download with authentication
          await downloadFileWithAuth(result.downloadUrl, result.filename || `analytics-export.${selectedFormat}`);
          toast.success("Export completed successfully!");
        }
      } else {
        // Enhanced error handling with detailed messages
        const handleExportError = (response: Response, errorData?: any) => {
          let errorMessage = "Unknown error occurred";
          let suggestions: string[] = [];
          let showRetry = true;

          if (response.status === 403) {
            errorMessage = "Access denied - Admin privileges required";
            suggestions = ["Please ensure you are logged in as an administrator"];
            showRetry = false;
          } else if (response.status === 429) {
            errorMessage = "Too many export requests - Please wait before trying again";
            suggestions = ["Wait a few minutes before retrying", "Consider reducing the data range"];
            showRetry = true;
          } else if (response.status === 413) {
            errorMessage = "Export dataset too large for processing";
            suggestions = [
              "Try selecting fewer data categories",
              "Reduce the time range (e.g., last 30 days instead of last year)",
              "Contact system administrator for assistance with large exports"
            ];
            showRetry = true;
          } else if (response.status === 500) {
            if (errorData?.details) {
              if (errorData.details.includes("database") || errorData.details.includes("connection")) {
                errorMessage = "Database connection error during export";
                suggestions = ["Database may be temporarily unavailable", "Try again in a few minutes"];
              } else if (errorData.details.includes("timeout")) {
                errorMessage = "Export timed out due to large dataset";
                suggestions = [
                  "Try reducing the time range",
                  "Select fewer data categories",
                  "Use the async export option for large datasets"
                ];
              } else if (errorData.details.includes("disk space") || errorData.details.includes("storage")) {
                errorMessage = "Insufficient server storage for export";
                suggestions = ["Contact system administrator", "Try a smaller data range"];
                showRetry = false;
              } else {
                errorMessage = `Server error: ${errorData.details}`;
                suggestions = ["Try again in a few minutes", "Contact support if the problem persists"];
              }
            } else {
              errorMessage = "Internal server error during export";
              suggestions = ["Try again in a few minutes", "Contact support if the problem persists"];
            }
          } else if (response.status === 502 || response.status === 503 || response.status === 504) {
            errorMessage = "Service temporarily unavailable";
            suggestions = ["Server may be under maintenance", "Try again in a few minutes"];
          } else {
            errorMessage = errorData?.error || `HTTP ${response.status}: ${response.statusText}`;
            suggestions = ["Check your network connection", "Try again in a moment"];
          }

          // Show detailed error with retry option
          toast.error(
            <div className="space-y-2">
              <div className="font-semibold">Export Failed</div>
              <div>{errorMessage}</div>
              {suggestions.length > 0 && (
                <div className="text-sm">
                  <div className="font-medium">Suggestions:</div>
                  <ul className="list-disc list-inside">
                    {suggestions.map((suggestion, index) => (
                      <li key={index}>{suggestion}</li>
                    ))}
                  </ul>
                </div>
              )}
              {showRetry && (
                <button
                  onClick={() => handleExport(true)}
                  className="mt-2 px-3 py-1 bg-primary text-primary-foreground rounded text-sm hover:bg-primary/90"
                >
                  Retry Export
                </button>
              )}
            </div>,
            { duration: 8000 }
          );
        };

        let errorData;
        try {
          errorData = await response.json();
        } catch (jsonError) {
          // If response body can't be read as JSON, use status only
        }
        handleExportError(response, errorData);
      }
    } catch (error) {
      console.error("Export error:", error);

      // Enhanced network error handling
      if (error instanceof TypeError && error.message.includes('fetch')) {
        toast.error(
          <div className="space-y-2">
            <div className="font-semibold">Network Error</div>
            <div>Unable to connect to the server</div>
            <div className="text-sm">
              <div className="font-medium">Possible causes:</div>
              <ul className="list-disc list-inside">
                <li>Network connection issues</li>
                <li>Server is temporarily down</li>
                <li>Firewall blocking the request</li>
              </ul>
            </div>
            <button
              onClick={() => handleExport(true)}
              className="mt-2 px-3 py-1 bg-primary text-primary-foreground rounded text-sm hover:bg-primary/90"
            >
              Retry Export
            </button>
          </div>,
          { duration: 8000 }
        );
      } else {
        toast.error(
          <div className="space-y-2">
            <div className="font-semibold">Unexpected Error</div>
            <div>An unexpected error occurred during export</div>
            <div className="text-sm">Error: {error instanceof Error ? error.message : 'Unknown error'}</div>
            <button
              onClick={() => handleExport(true)}
              className="mt-2 px-3 py-1 bg-primary text-primary-foreground rounded text-sm hover:bg-primary/90"
            >
              Retry Export
            </button>
          </div>,
          { duration: 8000 }
        );
      }
    } finally {
      setIsExporting(false);
    }
  };

  const pollTaskStatus = async (taskId: string) => {
    const token = sessionStorage.getItem("authToken") || localStorage.getItem("authToken");
    
    const poll = async () => {
      try {
        const response = await fetch(`/api/admin/analytics/export/${taskId}/status`, {
          headers: {
            Authorization: token ? `Bearer ${token}` : "",
          },
        });

        if (response.ok) {
          const status = await response.json();
          
          setExportTasks(prev => 
            prev.map(task => 
              task.id === taskId 
                ? { 
                    ...task, 
                    status: status.status,
                    progress: status.progress || 0,
                    downloadUrl: status.downloadUrl,
                    errorMessage: status.error
                  }
                : task
            )
          );

          if (status.status === 'completed') {
            toast.success("Export completed! Ready for download.");
          } else if (status.status === 'failed') {
            toast.error(`Export failed: ${status.error}`);
          } else if (status.status === 'processing') {
            // Continue polling
            setTimeout(poll, 2000);
          }
        }
      } catch (error) {
        console.error("Error polling task status:", error);
      }
    };

    poll();
  };

  const downloadFileWithAuth = async (url: string, filename: string) => {
    try {
      const token = sessionStorage.getItem("authToken") || localStorage.getItem("authToken");
      console.log("Attempting download from:", url);
      console.log("Using token:", token ? "Present" : "Missing");

      const response = await fetch(url, {
        headers: {
          Authorization: token ? `Bearer ${token}` : "",
        },
      });

      console.log("Download response status:", response.status);
      console.log("Download response ok:", response.ok);

      if (!response.ok) {
        let errorMessage = `HTTP ${response.status}`;
        let suggestions: string[] = [];

        if (response.status === 404) {
          errorMessage = "Export file not found - it may have expired or been deleted";
          suggestions = ["Try generating a new export", "Contact support if files are disappearing unexpectedly"];
        } else if (response.status === 403) {
          errorMessage = "Access denied - insufficient permissions to download";
          suggestions = ["Ensure you are logged in as an administrator", "Try refreshing your session"];
        } else if (response.status === 410) {
          errorMessage = "Export file has expired and is no longer available";
          suggestions = ["Generate a new export", "Export files are automatically cleaned up after a period"];
        } else if (response.status >= 500) {
          errorMessage = "Server error occurred during download";
          suggestions = ["Try downloading again in a few minutes", "Check server status"];
        } else {
          try {
            const errorData = await response.json();
            errorMessage = errorData.error || errorMessage;
            if (errorData.details) {
              suggestions.push(`Details: ${errorData.details}`);
            }
          } catch (e) {
            errorMessage = response.statusText || errorMessage;
          }
        }

        console.error("Download failed with:", errorMessage);

        toast.error(
          <div className="space-y-2">
            <div className="font-semibold">Download Failed</div>
            <div>{errorMessage}</div>
            {suggestions.length > 0 && (
              <div className="text-sm">
                <div className="font-medium">Suggestions:</div>
                <ul className="list-disc list-inside">
                  {suggestions.map((suggestion, index) => (
                    <li key={index}>{suggestion}</li>
                  ))}
                </ul>
              </div>
            )}
            <button
              onClick={() => downloadFileWithAuth(url, filename)}
              className="mt-2 px-3 py-1 bg-primary text-primary-foreground rounded text-sm hover:bg-primary/90"
            >
              Retry Download
            </button>
          </div>,
          { duration: 8000 }
        );
        return;
      }

      const blob = await response.blob();
      console.log("Download blob size:", blob.size);

      if (blob.size === 0) {
        toast.error("Downloaded file is empty - the export may have failed");
        return;
      }

      const downloadUrl = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = downloadUrl;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(downloadUrl);

      console.log("Download completed for:", filename);
      toast.success(`Successfully downloaded ${filename}`);
    } catch (error) {
      console.error("Download error:", error);

      if (error instanceof TypeError && error.message.includes('fetch')) {
        toast.error(
          <div className="space-y-2">
            <div className="font-semibold">Network Error</div>
            <div>Unable to download file due to network issues</div>
            <div className="text-sm">
              <ul className="list-disc list-inside">
                <li>Check your internet connection</li>
                <li>Try downloading again</li>
                <li>Contact support if the problem persists</li>
              </ul>
            </div>
            <button
              onClick={() => downloadFileWithAuth(url, filename)}
              className="mt-2 px-3 py-1 bg-primary text-primary-foreground rounded text-sm hover:bg-primary/90"
            >
              Retry Download
            </button>
          </div>,
          { duration: 8000 }
        );
      } else {
        toast.error(
          <div className="space-y-2">
            <div className="font-semibold">Download Error</div>
            <div>{error instanceof Error ? error.message : "Unknown error occurred"}</div>
            <button
              onClick={() => downloadFileWithAuth(url, filename)}
              className="mt-2 px-3 py-1 bg-primary text-primary-foreground rounded text-sm hover:bg-primary/90"
            >
              Retry Download
            </button>
          </div>,
          { duration: 6000 }
        );
      }
    }
  };

  const downloadExport = async (task: ExportTask) => {
    if (task.downloadUrl) {
      const filename = `${task.name.replace(/[^a-z0-9]/gi, '_').toLowerCase()}.${selectedFormat}`;
      await downloadFileWithAuth(task.downloadUrl, filename);
      toast.success("Download started!");
    }
  };

  const removeTask = (taskId: string) => {
    setExportTasks(prev => prev.filter(task => task.id !== taskId));
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold">Analytics Export</h2>
          <p className="text-muted-foreground">
            Export comprehensive system analytics including Enhanced Security History with browser fingerprinting and risk assessment
          </p>
        </div>
        <Badge variant="outline" className="flex items-center gap-2">
          <FiDownload className="h-3 w-3" />
          Admin Only
        </Badge>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Export Configuration */}
        <div className="lg:col-span-2 space-y-6">
          {/* Time Range Selection */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <FiCalendar className="h-5 w-5" />
                Time Range
              </CardTitle>
              <CardDescription>
                Select the time period for your export
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="timeRange">Select Range</Label>
                <Select value={selectedTimeRange} onValueChange={setSelectedTimeRange}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select time range" />
                  </SelectTrigger>
                  <SelectContent>
                    {timeRanges.map((range) => (
                      <SelectItem key={range.value} value={range.value}>
                        {range.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {selectedTimeRange === "custom" && (
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label>Start Date</Label>
                    <Popover>
                      <PopoverTrigger asChild>
                        <Button variant="outline" className="w-full justify-start text-left font-normal">
                          <FiCalendar className="mr-2 h-4 w-4" />
                          {customStartDate ? format(customStartDate, "PPP") : "Pick start date"}
                        </Button>
                      </PopoverTrigger>
                      <PopoverContent className="w-auto p-0" align="start">
                        <Calendar
                          mode="single"
                          selected={customStartDate}
                          onSelect={setCustomStartDate}
                          initialFocus
                        />
                      </PopoverContent>
                    </Popover>
                  </div>
                  <div className="space-y-2">
                    <Label>End Date</Label>
                    <Popover>
                      <PopoverTrigger asChild>
                        <Button variant="outline" className="w-full justify-start text-left font-normal">
                          <FiCalendar className="mr-2 h-4 w-4" />
                          {customEndDate ? format(customEndDate, "PPP") : "Pick end date"}
                        </Button>
                      </PopoverTrigger>
                      <PopoverContent className="w-auto p-0" align="start">
                        <Calendar
                          mode="single"
                          selected={customEndDate}
                          onSelect={setCustomEndDate}
                          initialFocus
                        />
                      </PopoverContent>
                    </Popover>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Data Categories Selection */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <FiDatabase className="h-5 w-5" />
                Data Categories
              </CardTitle>
              <CardDescription>
                Choose which data categories to include in your export
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {dataCategories.map((category) => {
                const Icon = category.icon;
                const isSelected = selectedCategories.includes(category.id);
                
                return (
                  <div key={category.id} className="space-y-3">
                    <div className="flex items-start space-x-3">
                      <Checkbox
                        id={category.id}
                        checked={isSelected}
                        onCheckedChange={() => handleCategoryToggle(category.id)}
                      />
                      <div className="flex-1 space-y-1">
                        <label
                          htmlFor={category.id}
                          className="flex items-center gap-2 text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70 cursor-pointer"
                        >
                          <Icon className="h-4 w-4" />
                          {category.label}
                        </label>
                        <p className="text-xs text-muted-foreground">
                          {category.description}
                        </p>
                        {isSelected && (
                          <div className="pl-4 mt-2">
                            <p className="text-xs text-muted-foreground">Includes:</p>
                            <ul className="text-xs text-muted-foreground mt-1 space-y-0.5">
                              {category.fields.map((field, index) => (
                                <li key={index} className="flex items-center gap-1">
                                  <FiCheck className="h-3 w-3 text-green-600" />
                                  {field}
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}
                      </div>
                    </div>
                    {category.id !== dataCategories[dataCategories.length - 1].id && (
                      <Separator />
                    )}
                  </div>
                );
              })}
            </CardContent>
          </Card>

          {/* Export Format */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <FiSettings className="h-5 w-5" />
                Export Format
              </CardTitle>
              <CardDescription>
                Choose the format for your exported data
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-2 gap-4">
                {exportFormats.map((format) => {
                  const Icon = format.icon;
                  return (
                    <div
                      key={format.value}
                      className={`relative cursor-pointer rounded-lg border p-4 hover:bg-accent ${
                        selectedFormat === format.value ? "border-primary bg-primary/5" : ""
                      }`}
                      onClick={() => setSelectedFormat(format.value)}
                    >
                      <div className="flex flex-col items-center text-center space-y-2">
                        <Icon className="h-8 w-8" />
                        <div>
                          <p className="font-medium">{format.label}</p>
                          <p className="text-xs text-muted-foreground">
                            {format.description}
                          </p>
                        </div>
                      </div>
                      {selectedFormat === format.value && (
                        <div className="absolute top-2 right-2">
                          <FiCheck className="h-4 w-4 text-primary" />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Export Structure Information */}
              <div className="mt-4 p-3 bg-blue-50 dark:bg-blue-950 border border-blue-200 dark:border-blue-800 rounded-lg">
                <div className="flex items-start gap-2">
                  <FiDatabase className="h-4 w-4 text-blue-600 mt-0.5 flex-shrink-0" />
                  <div className="text-sm">
                    <p className="font-medium text-blue-800 dark:text-blue-200">
                      Organized Export Structure
                    </p>
                    <p className="text-blue-700 dark:text-blue-300 mt-1">
                      Each data category will be exported to its own {selectedFormat === 'csv' ? 'CSV file within a ZIP archive' : 'sheet within the Excel file'}, making it easy to analyze specific data types. Enhanced Security History includes detailed browser fingerprinting, risk scoring, and device detection data.
                    </p>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* File Naming Options */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <FiFile className="h-5 w-5" />
                File Naming Options
              </CardTitle>
              <CardDescription>
                Customize how your export files are named
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {/* Custom Filename */}
              <div className="space-y-2">
                <Label htmlFor="customFilename">Custom Filename (optional)</Label>
                <input
                  id="customFilename"
                  type="text"
                  value={customFilename}
                  onChange={(e) => setCustomFilename(e.target.value)}
                  placeholder="analytics-export"
                  className="w-full px-3 py-2 border border-input rounded-md text-sm"
                />
                <p className="text-xs text-muted-foreground">
                  Leave empty to use default naming. Special characters will be replaced with underscores.
                </p>
              </div>

              {/* Naming Options */}
              <div className="space-y-3">
                <Label>Include in filename:</Label>

                <div className="flex items-center space-x-2">
                  <Checkbox
                    id="includeCategories"
                    checked={includeCategories}
                    onCheckedChange={(checked) => setIncludeCategories(!!checked)}
                  />
                  <label htmlFor="includeCategories" className="text-sm cursor-pointer">
                    Data categories
                  </label>
                </div>

                <div className="flex items-center space-x-2">
                  <Checkbox
                    id="includeTimeRange"
                    checked={includeTimeRange}
                    onCheckedChange={(checked) => setIncludeTimeRange(!!checked)}
                  />
                  <label htmlFor="includeTimeRange" className="text-sm cursor-pointer">
                    Time range
                  </label>
                </div>

                <div className="flex items-center space-x-2">
                  <Checkbox
                    id="includeTimestamp"
                    checked={includeTimestamp}
                    onCheckedChange={(checked) => setIncludeTimestamp(!!checked)}
                  />
                  <label htmlFor="includeTimestamp" className="text-sm cursor-pointer">
                    Timestamp (recommended)
                  </label>
                </div>
              </div>

              {/* Filename Preview */}
              <div className="mt-4 p-3 bg-muted rounded-lg">
                <div className="flex items-start gap-2">
                  <FiFile className="h-4 w-4 text-muted-foreground mt-0.5 flex-shrink-0" />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-muted-foreground">Filename Preview:</p>
                    <p className="text-sm font-mono break-all bg-background px-2 py-1 rounded border mt-1">
                      {previewFilename}
                    </p>
                  </div>
                </div>
              </div>

              {/* Additional format info */}
              <div className="text-xs text-muted-foreground space-y-1">
                <p>• {selectedFormat === 'excel' ? 'Excel files (.xlsx)' : 'ZIP archives (.zip)'} will contain all selected data</p>
                <p>• Files are automatically cleaned up after 24 hours for security</p>
                <p>• Maximum filename length is limited to 255 characters</p>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Export Actions & Status */}
        <div className="space-y-6">
          {/* Export Button */}
          <Card>
            <CardHeader>
              <CardTitle>Export Data</CardTitle>
              <CardDescription>
                Generate and download your analytics report
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Button 
                onClick={handleExport} 
                disabled={isExporting || selectedCategories.length === 0}
                className="w-full"
                size="lg"
              >
                {isExporting ? (
                  <>
                    <FiLoader className="mr-2 h-4 w-4 animate-spin" />
                    Generating Export...
                  </>
                ) : (
                  <>
                    <FiDownload className="mr-2 h-4 w-4" />
                    Start Export
                  </>
                )}
              </Button>
              
              {selectedCategories.length === 0 && (
                <p className="text-xs text-muted-foreground mt-2 flex items-center gap-1">
                  <FiAlertCircle className="h-3 w-3" />
                  Select at least one data category
                </p>
              )}
            </CardContent>
          </Card>

          {/* Export Tasks */}
          {exportTasks.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <FiActivity className="h-5 w-5" />
                  Export History
                </CardTitle>
                <CardDescription>
                  Track your export progress and download completed reports
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {exportTasks.map((task) => (
                  <div key={task.id} className="space-y-2 p-3 border rounded-lg">
                    <div className="flex items-center justify-between">
                      <p className="font-medium text-sm">{task.name}</p>
                      <div className="flex items-center gap-2">
                        {task.status === 'processing' && (
                          <FiLoader className="h-4 w-4 animate-spin text-blue-600" />
                        )}
                        {task.status === 'completed' && (
                          <FiCheck className="h-4 w-4 text-green-600" />
                        )}
                        {task.status === 'failed' && (
                          <FiAlertCircle className="h-4 w-4 text-red-600" />
                        )}
                        <Badge variant={
                          task.status === 'completed' ? 'default' :
                          task.status === 'failed' ? 'destructive' :
                          'secondary'
                        }>
                          {task.status}
                        </Badge>
                      </div>
                    </div>
                    
                    {task.status === 'processing' && (
                      <div className="space-y-1">
                        <Progress value={task.progress} className="h-2" />
                        <p className="text-xs text-muted-foreground">
                          {task.progress}% completed
                        </p>
                      </div>
                    )}
                    
                    {task.status === 'failed' && task.errorMessage && (
                      <p className="text-xs text-red-600">{task.errorMessage}</p>
                    )}
                    
                    <div className="flex items-center justify-between pt-2">
                      <p className="text-xs text-muted-foreground flex items-center gap-1">
                        <FiClock className="h-3 w-3" />
                        {format(task.createdAt, "MMM dd, HH:mm")}
                      </p>
                      <div className="flex gap-2">
                        {task.status === 'completed' && task.downloadUrl && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={async () => await downloadExport(task)}
                          >
                            <FiDownload className="h-3 w-3 mr-1" />
                            Download
                          </Button>
                        )}
                        {task.status === 'failed' && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => handleExport(true)}
                            disabled={isExporting}
                          >
                            <FiLoader className={`h-3 w-3 mr-1 ${isExporting ? 'animate-spin' : ''}`} />
                            Retry
                          </Button>
                        )}
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => removeTask(task.id)}
                        >
                          Remove
                        </Button>
                      </div>
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
};
