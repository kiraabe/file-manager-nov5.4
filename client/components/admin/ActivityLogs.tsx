import React, { useState, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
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
import { DatePickerWithRange } from "@/components/ui/date-range-picker";
import {
  FiSearch,
  FiDownload,
  FiActivity,
  FiUser,
  FiFile,
  FiShare2,
  FiUpload,
  FiEdit2,
  FiSettings,
  FiLock,
  FiFilter,
  FiAlertTriangle,
  FiShield,
} from "react-icons/fi";
import { DateRange } from "react-day-picker";
import axios from "axios";
import { toast } from "sonner";

interface ActivityLog {
  id: string;
  user_name: string;
  user_email: string;
  action: "uploaded" | "shared" | "renamed" | "downloaded" | "profile_change" | "password_change";
  resource_name?: string;
  resource_type?: "file" | "folder";
  ip_address?: string;
  user_agent?: string;
  details?: string;
  created_at: string;
}

const actionIcons = {
  uploaded: FiUpload,
  shared: FiShare2,
  renamed: FiEdit2,
  downloaded: FiDownload,
  profile_change: FiSettings,
  password_change: FiLock,
};

const actionColors = {
  uploaded: "default",
  shared: "secondary",
  renamed: "outline",
  downloaded: "default",
  profile_change: "secondary", // Changed to secondary to highlight importance
  password_change: "destructive", // Changed to destructive for security importance
} as const;

export const ActivityLogs: React.FC = () => {
  const [logs, setLogs] = useState<ActivityLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [actionFilter, setActionFilter] = useState("all");
  const [dateRange, setDateRange] = useState<DateRange | undefined>();
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalItems, setTotalItems] = useState(0);
  const [itemsPerPage, setItemsPerPage] = useState(10);
  const [retryCount, setRetryCount] = useState(0);
  const [hasError, setHasError] = useState(false);

  const fetchLogs = async (page = 1) => {
    try {
      setLoading(true);
      const token = localStorage.getItem("authToken");

      if (!token) {
        console.warn("No auth token available");
        setLogs([]);
        return;
      }

      const params = new URLSearchParams({
        page: page.toString(),
        limit: itemsPerPage.toString(),
        search: searchTerm,
        action: actionFilter !== "all" ? actionFilter : "",
      });

      if (dateRange?.from) {
        params.append("from", dateRange.from.toISOString());
      }
      if (dateRange?.to) {
        params.append("to", dateRange.to.toISOString());
      }

      const response = await axios.get(`/api/admin/activity-logs?${params}`, {
        headers: { Authorization: `Bearer ${token}` },
        timeout: 30000, // Increased timeout to 30 seconds for heavy queries
      });

      console.log(
        "Activity logs loaded successfully:",
        response.data.totalItems || 0,
      );

      // Handle API response with error message
      if (response.data.error) {
        console.warn("Activity logs API returned error:", response.data.error);
        toast.warning(response.data.error);
      }

      setLogs(Array.isArray(response.data.logs) ? response.data.logs : []);
      setCurrentPage(response.data.currentPage || 1);
      setTotalPages(response.data.totalPages || 1);
      setTotalItems(response.data.totalItems || 0);
      setHasError(false);
      setRetryCount(0);
    } catch (error: any) {
      console.error("Error fetching activity logs:", error);

      setHasError(true);

      if (error.code === "ECONNABORTED" || error.message.includes("timeout")) {
        const newRetryCount = retryCount + 1;
        setRetryCount(newRetryCount);

        if (newRetryCount < 3) {
          toast.warning(
            `Activity logs timeout. Retrying... (${newRetryCount}/3)`,
          );
          setTimeout(() => fetchLogs(page), 2000); // Retry after 2 seconds
          return; // Don't set empty data yet if retrying
        } else {
          toast.error(
            "Activity logs are taking too long to load. Server may be slow.",
          );
          console.warn(
            "Activity logs timeout after 3 retries - using empty data",
          );
        }
      } else if (error.response?.status === 403) {
        toast.error("Admin access required for activity logs");
      } else if (error.response?.status === 401) {
        toast.error("Authentication expired - please login again");
      } else {
        console.warn("Activity logs API not available, using empty data");
        toast.warning("Activity logs temporarily unavailable");
      }

      // Set empty data on final error
      setLogs([]);
      setCurrentPage(1);
      setTotalPages(1);
      setTotalItems(0);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLogs();
  }, []);

  useEffect(() => {
    const debounceTimer = setTimeout(() => {
      fetchLogs(1);
    }, 300);

    return () => clearTimeout(debounceTimer);
  }, [searchTerm, actionFilter, dateRange, itemsPerPage]);


  const exportLogs = async () => {
    try {
      const token = localStorage.getItem("authToken");
      const params = new URLSearchParams({
        search: searchTerm,
        action: actionFilter !== "all" ? actionFilter : "",
        format: "csv",
      });

      if (dateRange?.from) {
        params.append("from", dateRange.from.toISOString());
      }
      if (dateRange?.to) {
        params.append("to", dateRange.to.toISOString());
      }

      const response = await axios.get(`/api/admin/activity-logs?${params}`, {
        headers: { Authorization: `Bearer ${token}` },
        responseType: "blob",
      });

      const url = window.URL.createObjectURL(new Blob([response.data]));
      const link = document.createElement("a");
      link.href = url;
      const today = new Date();
      const dateStr = !isNaN(today.getTime())
        ? today.toISOString().split("T")[0]
        : "export";
      link.setAttribute("download", `activity-logs-${dateStr}.csv`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);

      toast.success("Activity logs exported successfully");
    } catch (error) {
      console.error("Error exporting logs:", error);
      toast.error("Failed to export activity logs");
    }
  };



  if (loading && logs.length === 0) {
    return (
      <Card>
        <CardContent className="p-6">
          <div className="flex flex-col items-center justify-center space-y-4 py-8">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
            <div className="text-center">
              <p className="text-sm font-medium">Loading activity logs...</p>
              <p className="text-xs text-muted-foreground mt-1">
                This may take a few seconds for large datasets
              </p>
            </div>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle>System Activity Logs</CardTitle>
              <p className="text-sm text-muted-foreground mt-1">
                Monitor file activities and profile changes (login/logout events are tracked in Enhanced Security History)
              </p>
            </div>
            <Button variant="outline" onClick={exportLogs}>
              <FiDownload className="h-4 w-4 mr-2" />
              Export
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          {/* Filters */}
          <div className="flex flex-col sm:flex-row gap-4 mb-6">
            <div className="relative flex-1">
              <FiSearch className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search users, files, or activities..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-10"
              />
            </div>
            <Select value={actionFilter} onValueChange={setActionFilter}>
              <SelectTrigger className="w-48">
                <FiFilter className="h-4 w-4 mr-2" />
                <SelectValue placeholder="Filter by action" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Actions</SelectItem>
                <SelectItem value="uploaded">Uploads</SelectItem>
                <SelectItem value="downloaded">Downloads</SelectItem>
                <SelectItem value="shared">Shares</SelectItem>
                <SelectItem value="renamed">Renames</SelectItem>
                <SelectItem value="profile_change">Profile Changes</SelectItem>
                <SelectItem value="password_change">Password Changes</SelectItem>
              </SelectContent>
            </Select>
            <DatePickerWithRange
              date={dateRange}
              onDateChange={setDateRange}
              className="w-64"
            />
          </div>

          {/* Stats */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
            <div className="bg-muted/50 rounded-lg p-4">
              <div className="flex items-center">
                <FiActivity className="h-5 w-5 text-primary mr-2" />
                <div>
                  <p className="text-sm font-medium">Total Activities</p>
                  <p className="text-2xl font-bold">{totalItems}</p>
                </div>
              </div>
            </div>
            <div className="bg-muted/50 rounded-lg p-4">
              <div className="flex items-center">
                <FiUpload className="h-5 w-5 text-green-600 mr-2" />
                <div>
                  <p className="text-sm font-medium">Uploads Today</p>
                  <p className="text-2xl font-bold">
                    {
                      logs.filter((log) => {
                        if (log.action !== "uploaded") return false;
                        try {
                          const logDate = new Date(log.created_at);
                          const today = new Date();
                          return (
                            !isNaN(logDate.getTime()) &&
                            logDate.toDateString() === today.toDateString()
                          );
                        } catch {
                          return false;
                        }
                      }).length
                    }
                  </p>
                </div>
              </div>
            </div>
            <div className="bg-muted/50 rounded-lg p-4">
              <div className="flex items-center">
                <FiShare2 className="h-5 w-5 text-blue-600 mr-2" />
                <div>
                  <p className="text-sm font-medium">Shares Today</p>
                  <p className="text-2xl font-bold">
                    {
                      logs.filter((log) => {
                        if (log.action !== "shared") return false;
                        try {
                          const logDate = new Date(log.created_at);
                          const today = new Date();
                          return (
                            !isNaN(logDate.getTime()) &&
                            logDate.toDateString() === today.toDateString()
                          );
                        } catch {
                          return false;
                        }
                      }).length
                    }
                  </p>
                </div>
              </div>
            </div>
            <div className="bg-muted/50 rounded-lg p-4">
              <div className="flex items-center">
                <FiSettings className="h-5 w-5 text-orange-600 mr-2" />
                <div>
                  <p className="text-sm font-medium">Profile Changes Today</p>
                  <p className="text-2xl font-bold">
                    {
                      logs.filter((log) => {
                        if (log.action !== "profile_change" && log.action !== "password_change") return false;
                        try {
                          const logDate = new Date(log.created_at);
                          const today = new Date();
                          return (
                            !isNaN(logDate.getTime()) &&
                            logDate.toDateString() === today.toDateString()
                          );
                        } catch {
                          return false;
                        }
                      }).length
                    }
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Activity Table */}
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>User</TableHead>
                <TableHead>Action</TableHead>
                <TableHead>Details</TableHead>
                <TableHead>IP Address</TableHead>
                <TableHead>User Agent</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {logs.map((log) => {
                const ActionIcon = actionIcons[log.action] || FiActivity;
                return (
                  <TableRow key={log.id}>
                    <TableCell>
                      <div className="flex items-center">
                        <FiUser className="h-4 w-4 mr-2 text-muted-foreground" />
                        <div>
                          <p className="font-medium">{log.user_name}</p>
                          <p className="text-sm text-muted-foreground">
                            {log.user_email}
                          </p>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant={actionColors[log.action]}
                        className="flex items-center w-fit"
                      >
                        <ActionIcon className="h-3 w-3 mr-1" />
                        {log.action.replace('_', ' ')}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      {log.action === 'profile_change' ? (
                        <div className="flex flex-col">
                          <span className="text-sm font-medium">Profile Modified</span>
                          {log.details && (
                            <span className="text-xs text-blue-600 font-medium">
                              {log.details}
                            </span>
                          )}
                        </div>
                      ) : log.action === 'password_change' ? (
                        <div className="flex flex-col">
                          <span className="text-sm font-medium">Password Updated</span>
                          <span className="text-xs text-muted-foreground">User changed password</span>
                        </div>
                      ) : log.resource_name ? (
                        <div className="flex items-center">
                          <FiFile className="h-4 w-4 mr-2 text-muted-foreground" />
                          <div>
                            <p className="font-medium truncate max-w-48">
                              {log.resource_name}
                            </p>
                            <p className="text-sm text-muted-foreground">
                              {log.resource_type}
                            </p>
                          </div>
                        </div>
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </TableCell>
                    <TableCell>
                      <span className="font-mono text-sm">
                        {log.ip_address || "��"}
                      </span>
                    </TableCell>
                    <TableCell>
                      <span
                        className="text-xs text-muted-foreground break-all max-w-48"
                        title={log.user_agent || '—'}
                        style={{
                          fontSize: '11px',
                          lineHeight: '1.2',
                          maxHeight: '3em',
                          overflow: 'hidden',
                          display: '-webkit-box',
                          WebkitLineClamp: 2,
                          WebkitBoxOrient: 'vertical'
                        }}
                      >
                        {log.user_agent || '—'}
                      </span>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>

          {/* Enhanced Pagination */}
          {totalPages > 1 && (
            <div className="flex flex-col sm:flex-row items-center justify-between gap-4 mt-6">
              <div className="flex items-center gap-4">
                <div className="flex items-center gap-2">
                  <span className="text-sm text-muted-foreground">Show</span>
                  <Select
                    value={itemsPerPage.toString()}
                    onValueChange={(value) => {
                      setItemsPerPage(parseInt(value));
                      setCurrentPage(1);
                      fetchLogs(1);
                    }}
                  >
                    <SelectTrigger className="w-20">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="10">10</SelectItem>
                      <SelectItem value="25">25</SelectItem>
                      <SelectItem value="50">50</SelectItem>
                      <SelectItem value="100">100</SelectItem>
                    </SelectContent>
                  </Select>
                  <span className="text-sm text-muted-foreground">
                    per page
                  </span>
                </div>
                <p className="text-sm text-muted-foreground">
                  Showing {(currentPage - 1) * itemsPerPage + 1} to{" "}
                  {Math.min(currentPage * itemsPerPage, totalItems)} of{" "}
                  {totalItems} entries
                </p>
              </div>

              <div className="flex items-center gap-2">
                {/* First Page */}
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => fetchLogs(1)}
                  disabled={currentPage === 1 || loading}
                  className="hidden sm:inline-flex"
                >
                  First
                </Button>

                {/* Previous Page */}
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => fetchLogs(currentPage - 1)}
                  disabled={currentPage === 1 || loading}
                >
                  {loading ? (
                    <div className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent mr-2" />
                  ) : null}
                  Previous
                </Button>

                {/* Page Numbers */}
                <div className="flex items-center gap-1">
                  {(() => {
                    const pages = [];
                    const maxVisiblePages = 5;
                    let startPage = Math.max(1, currentPage - 2);
                    let endPage = Math.min(
                      totalPages,
                      startPage + maxVisiblePages - 1,
                    );

                    // Adjust start page if we're near the end
                    if (endPage - startPage < maxVisiblePages - 1) {
                      startPage = Math.max(1, endPage - maxVisiblePages + 1);
                    }

                    // Add ellipsis before if needed
                    if (startPage > 1) {
                      pages.push(
                        <Button
                          key={1}
                          variant={1 === currentPage ? "default" : "outline"}
                          size="sm"
                          onClick={() => fetchLogs(1)}
                          disabled={loading}
                          className="w-10"
                        >
                          1
                        </Button>,
                      );
                      if (startPage > 2) {
                        pages.push(
                          <span
                            key="ellipsis1"
                            className="px-2 text-muted-foreground"
                          >
                            ...
                          </span>,
                        );
                      }
                    }

                    // Add visible page numbers
                    for (let i = startPage; i <= endPage; i++) {
                      pages.push(
                        <Button
                          key={i}
                          variant={i === currentPage ? "default" : "outline"}
                          size="sm"
                          onClick={() => fetchLogs(i)}
                          disabled={loading}
                          className="w-10"
                        >
                          {i}
                        </Button>,
                      );
                    }

                    // Add ellipsis after if needed
                    if (endPage < totalPages) {
                      if (endPage < totalPages - 1) {
                        pages.push(
                          <span
                            key="ellipsis2"
                            className="px-2 text-muted-foreground"
                          >
                            ...
                          </span>,
                        );
                      }
                      pages.push(
                        <Button
                          key={totalPages}
                          variant={
                            totalPages === currentPage ? "default" : "outline"
                          }
                          size="sm"
                          onClick={() => fetchLogs(totalPages)}
                          disabled={loading}
                          className="w-10"
                        >
                          {totalPages}
                        </Button>,
                      );
                    }

                    return pages;
                  })()}
                </div>

                {/* Next Page */}
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => fetchLogs(currentPage + 1)}
                  disabled={currentPage === totalPages || loading}
                >
                  Next
                  {loading ? (
                    <div className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent ml-2" />
                  ) : null}
                </Button>

                {/* Last Page */}
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => fetchLogs(totalPages)}
                  disabled={currentPage === totalPages || loading}
                  className="hidden sm:inline-flex"
                >
                  Last
                </Button>

                {/* Go to Page */}
                {totalPages > 10 && (
                  <div className="flex items-center gap-2 ml-4 pl-4 border-l">
                    <span className="text-sm text-muted-foreground">Go to</span>
                    <Input
                      type="number"
                      min="1"
                      max={totalPages}
                      placeholder="Page"
                      className="w-20 h-8"
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          const page = parseInt(
                            (e.target as HTMLInputElement).value,
                          );
                          if (page >= 1 && page <= totalPages) {
                            fetchLogs(page);
                            (e.target as HTMLInputElement).value = "";
                          }
                        }
                      }}
                    />
                  </div>
                )}
              </div>
            </div>
          )}

          {logs.length === 0 && !loading && (
            <div className="text-center py-8">
              <FiActivity className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
              <p className="text-muted-foreground">
                No activity logs found matching your criteria
              </p>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
};
