import React, { useState, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { DatePickerWithRange } from "@/components/ui/date-range-picker";
import {
  FiSearch,
  FiDownload,
  FiEye,
  FiFilter,
  FiShield,
  FiUser,
  FiSettings,
  FiDatabase,
  FiFile,
  FiShare2,
  FiLock,
  FiAlertTriangle,
  FiClock,
  FiMapPin,
  FiMail,
  FiActivity,
  FiRefreshCw,
} from "react-icons/fi";
import { DateRange } from "react-day-picker";
import axios from "axios";
import { toast } from "sonner";
import { formatDateTime } from "@/utils/dateUtils";
import { UAParser } from "ua-parser-js";
import { getBrowserInfo, getDeviceFingerprint } from "@/utils/browserDetection";

interface SecurityAuditEvent {
  id: string;
  timestamp: string;
  event_type:
    | "login"
    | "logout"
    | "permission_change"
    | "data_access"
    | "system_config"
    | "failed_auth"
    | "suspicious_activity"
    | "account_lockout"
    | "account_unlocked";
  severity: "low" | "medium" | "high" | "critical";
  event_action: string;
  user_id?: string;
  user_name?: string;
  user_email?: string;
  target_type?: "user" | "file" | "folder" | "system" | "role" | "department";
  target_id?: string;
  target_name?: string;
  ip_address?: string;
  user_agent?: string;
  session_id?: string;
  location?: string;
  description: string;
  metadata?: any;
  risk_score: number;
  requires_review: boolean;
  reviewed_by?: string;
  reviewed_at?: string;
  notes?: string;
}

interface SecuritySummary {
  total_events: number;
  events_today: number;
  high_severity_events: number;
  critical_events: number;
  unique_users: number;
  unique_ips: number;
  pending_reviews: number;
  avg_risk_score: number;
  event_types: { [key: string]: number };
  severity_breakdown: { [key: string]: number };
}

const EVENT_TYPE_ICONS = {
  login: FiUser,
  logout: FiUser,
  permission_change: FiLock,
  data_access: FiDatabase,
  system_config: FiSettings,
  failed_auth: FiShield,
  suspicious_activity: FiAlertTriangle,
  account_lockout: FiLock,
  account_unlocked: FiLock,
};

const EVENT_TYPE_COLORS = {
  login: "text-green-600",
  logout: "text-blue-600",
  permission_change: "text-orange-600",
  data_access: "text-purple-600",
  system_config: "text-teal-600",
  failed_auth: "text-red-600",
  suspicious_activity: "text-red-700",
  account_lockout: "text-red-800",
  account_unlocked: "text-green-600",
};

const SEVERITY_COLORS = {
  low: "bg-gray-100 text-gray-800",
  medium: "bg-yellow-100 text-yellow-800",
  high: "bg-orange-100 text-orange-800",
  critical: "bg-red-100 text-red-800",
};

// Helper functions for transforming API data
const mapEventType = (
  apiEventType: string,
): SecurityAuditEvent["event_type"] => {
  const mapping: { [key: string]: SecurityAuditEvent["event_type"] } = {
    failed_login: "failed_auth",
    successful_login: "login",
    account_locked: "account_lockout",
    account_unlocked: "account_unlocked",
    suspicious_activity: "suspicious_activity",
  };
  return mapping[apiEventType] || "login";
};

const formatEventAction = (eventType: string): string => {
  const actions: { [key: string]: string } = {
    failed_login: "Failed login attempt",
    successful_login: "Successful login",
    account_locked: "Account locked",
    account_unlocked: "Account unlocked",
    suspicious_activity: "Suspicious activity detected",
  };
  return actions[eventType] || "User action";
};

const extractUserName = (email: string): string => {
  if (!email) return "Unknown User";
  const name = email.split("@")[0];
  return name.charAt(0).toUpperCase() + name.slice(1).replace(/[._]/g, " ");
};

const mapSeverityToRiskScore = (severity: string): number => {
  const scores: { [key: string]: number } = {
    low: 25,
    medium: 50,
    high: 75,
    critical: 90,
  };
  return scores[severity] || 50;
};

const MOCK_EVENTS: SecurityAuditEvent[] = [
  {
    id: "1",
    timestamp: new Date(Date.now() - 60000).toISOString(),
    event_type: "failed_auth",
    severity: "high",
    event_action: "Failed login attempt",
    user_email: "suspicious@example.com",
    ip_address: "192.168.1.100",
    location: "Unknown Location",
    description: "Multiple failed login attempts detected",
    risk_score: 85,
    requires_review: true,
    metadata: { attempts: 5, blocked: true },
  },
  {
    id: "2",
    timestamp: new Date(Date.now() - 120000).toISOString(),
    event_type: "login",
    severity: "low",
    event_action: "Successful login",
    user_name: "John Doe",
    user_email: "john.doe@company.com",
    ip_address: "10.0.0.50",
    location: "New York, US",
    description: "User logged in successfully",
    risk_score: 15,
    requires_review: false,
  },
  {
    id: "3",
    timestamp: new Date(Date.now() - 300000).toISOString(),
    event_type: "permission_change",
    severity: "medium",
    event_action: "Role permissions modified",
    user_name: "Admin User",
    user_email: "admin@company.com",
    target_type: "user",
    target_name: "Jane Smith",
    ip_address: "10.0.0.25",
    description: "User permissions updated for Jane Smith",
    risk_score: 45,
    requires_review: false,
  },
  {
    id: "4",
    timestamp: new Date(Date.now() - 600000).toISOString(),
    event_type: "suspicious_activity",
    severity: "critical",
    event_action: "Unusual data access pattern",
    user_name: "Bob Wilson",
    user_email: "bob.wilson@company.com",
    ip_address: "192.168.1.200",
    description: "Accessed 500+ files in 5 minutes",
    risk_score: 95,
    requires_review: true,
  },
  {
    id: "5",
    timestamp: new Date(Date.now() - 900000).toISOString(),
    event_type: "data_access",
    severity: "low",
    event_action: "File download",
    user_name: "Alice Johnson",
    user_email: "alice.johnson@company.com",
    target_type: "file",
    target_name: "report.pdf",
    ip_address: "10.0.0.75",
    description: "Downloaded company report",
    risk_score: 20,
    requires_review: false,
  },
];

export const SecurityAuditLogs: React.FC = () => {
  const [events, setEvents] = useState<SecurityAuditEvent[]>([]);
  const [summary, setSummary] = useState<SecuritySummary | null>(null);
  const [loading, setLoading] = useState(false);
  const [searchEmail, setSearchEmail] = useState("");
  const [eventTypeFilter, setEventTypeFilter] = useState("all");
  const [severityFilter, setSeverityFilter] = useState("all");
  const [dateRange, setDateRange] = useState<DateRange | undefined>();
  const [selectedEvent, setSelectedEvent] = useState<SecurityAuditEvent | null>(
    null,
  );
  const [showEventDialog, setShowEventDialog] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalItems, setTotalItems] = useState(0);
  const [itemsPerPage, setItemsPerPage] = useState(25);

  // Cleanup function to prevent portal errors on unmount
  useEffect(() => {
    return () => {
      // Clean up dialog state on component unmount
      setShowEventDialog(false);
      setSelectedEvent(null);
    };
  }, []);

  const fetchSecurityAuditData = async (page = 1, pageSize = itemsPerPage) => {
    try {
      setLoading(true);
      const token = localStorage.getItem("authToken");
      const params = new URLSearchParams({
        page: page.toString(),
        limit: pageSize.toString(),
        email: searchEmail,
        event_type: eventTypeFilter !== "all" ? eventTypeFilter : "",
        severity: severityFilter !== "all" ? severityFilter : "",
      });

      if (dateRange?.from) {
        params.append("start_date", dateRange.from.toISOString());
      }
      if (dateRange?.to) {
        params.append("end_date", dateRange.to.toISOString());
      }

      try {
        const [eventsResponse, summaryResponse] = await Promise.all([
          axios.get(`/api/admin/security-audit-logs?${params}`, {
            headers: { Authorization: `Bearer ${token}` },
            timeout: 15000, // 15 second timeout
          }),
          axios.get("/api/admin/security-audit-summary", {
            headers: { Authorization: `Bearer ${token}` },
            timeout: 15000, // 15 second timeout
          }),
        ]);

        // Transform API response to match frontend interface
        const transformedEvents = (eventsResponse.data.logs || []).map(
          (log: any) => ({
            id: log.id,
            timestamp: log.created_at,
            event_type: mapEventType(log.event_type),
            severity: log.severity,
            event_action: formatEventAction(log.event_type),
            user_email: log.email,
            user_name: extractUserName(log.email),
            ip_address: log.ip_address,
            user_agent: log.user_agent,
            description: log.details || formatEventAction(log.event_type),
            risk_score: mapSeverityToRiskScore(log.severity),
            requires_review:
              log.severity === "high" || log.severity === "critical",
            metadata: log.details ? { raw_details: log.details } : undefined,
          }),
        );

        setEvents(transformedEvents);
        setCurrentPage(eventsResponse.data.pagination?.currentPage || 1);
        setTotalPages(eventsResponse.data.pagination?.totalPages || 1);
        setTotalItems(eventsResponse.data.pagination?.totalItems || 0);
        setSummary(
          summaryResponse.data || {
            total_events: 0,
            events_today: 0,
            high_severity_events: 0,
            critical_events: 0,
            unique_users: 0,
            unique_ips: 0,
            pending_reviews: 0,
            avg_risk_score: 0,
            event_types: {},
            severity_breakdown: {},
          },
        );
      } catch (apiError: any) {
        console.error("Security audit logs API error:", apiError);

        if (
          apiError.code === "ECONNABORTED" ||
          apiError.message?.includes("timeout")
        ) {
          toast.error("Request timeout - server may be busy", {
            description: "Please try again in a moment",
          });
        } else if (apiError.response?.status === 500) {
          toast.error("Server error loading audit logs", {
            description: "The server encountered an error. Please try again.",
          });
        } else {
          toast.error("Failed to load security audit logs");
        }

        setEvents([]);
        setSummary({
          total_events: 0,
          events_today: 0,
          high_severity_events: 0,
          critical_events: 0,
          unique_users: 0,
          unique_ips: 0,
          pending_reviews: 0,
          avg_risk_score: 0,
          event_types: {},
          severity_breakdown: {},
        });
      }
    } catch (error) {
      console.error("Error fetching security audit data:", error);
      toast.error("Failed to load security audit logs");
      setEvents([]);
      setSummary({
        total_events: 0,
        events_today: 0,
        high_severity_events: 0,
        critical_events: 0,
        unique_users: 0,
        unique_ips: 0,
        pending_reviews: 0,
        avg_risk_score: 0,
        event_types: {},
        severity_breakdown: {},
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSecurityAuditData();
  }, []);

  useEffect(() => {
    const debounceTimer = setTimeout(() => {
      fetchSecurityAuditData(1);
      setCurrentPage(1);
    }, 300);
    return () => clearTimeout(debounceTimer);
  }, [searchEmail, eventTypeFilter, severityFilter, dateRange]);

  const exportSecurityLog = async () => {
    try {
      // Check if there are events to export
      if (!events || events.length === 0) {
        toast.error("No data to export", {
          description:
            "Please ensure there are security audit logs loaded before exporting.",
        });
        return;
      }

      const token = localStorage.getItem("authToken");
      const params = new URLSearchParams({
        email: searchEmail,
        event_type: eventTypeFilter !== "all" ? eventTypeFilter : "",
        severity: severityFilter !== "all" ? severityFilter : "",
        format: "csv",
      });

      if (dateRange?.from) {
        params.append("from", dateRange.from.toISOString());
      }
      if (dateRange?.to) {
        params.append("to", dateRange.to.toISOString());
      }

      // Create CSV from current events
      const csv = generateCSV(events);

      if (!csv || csv.trim().length === 0) {
        toast.error("Failed to generate CSV data");
        return;
      }

      const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.setAttribute(
        "download",
        `security-audit-logs-${new Date().toISOString().split("T")[0]}.csv`,
      );
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);

      toast.success("Security audit logs exported successfully", {
        description: `Exported ${events.length} security events`,
      });
    } catch (error: any) {
      console.error("Error exporting security audit logs:", error);
      toast.error("Failed to export security audit logs", {
        description:
          error.message || "An unexpected error occurred during export",
      });
    }
  };

  const generateCSV = (events: SecurityAuditEvent[]) => {
    const headers = [
      "Event Type",
      "Severity",
      "User Email",
      "Action",
      "IP Address",
      "Browser",
      "Operating System",
      "Risk Score",
      "Description",
    ];
    const rows = events.map((event) => {
      const browserInfo = parseBrowserInfo(event.user_agent || '');
      return [
        event.event_type || "",
        event.severity || "",
        event.user_email || "",
        event.event_action || "",
        event.ip_address || "",
        browserInfo.browser,
        browserInfo.os,
        event.risk_score?.toString() || "0",
        event.description || "",
      ];
    });

    return [headers, ...rows]
      .map((row) =>
        row
          .map((field) => {
            // Ensure field is a string and handle null/undefined
            const fieldStr = field != null ? String(field) : "";
            return `"${fieldStr.replace(/"/g, '""')}"`;
          })
          .join(","),
      )
      .join("\n");
  };

  const viewEventDetails = (event: SecurityAuditEvent) => {
    if (!event || !event.id) return; // Defensive check
    setSelectedEvent(event);
    setShowEventDialog(true);
  };

  const closeEventDialog = () => {
    setShowEventDialog(false);
    // Delay clearing the selected event to prevent portal issues
    setTimeout(() => {
      setSelectedEvent(null);
    }, 150);
  };

  const formatTimestamp = (timestamp: string) => {
    return formatDateTime(timestamp);
  };

  const getRiskColor = (score: number) => {
    if (score >= 80) return "text-red-600";
    if (score >= 60) return "text-orange-600";
    if (score >= 40) return "text-yellow-600";
    return "text-green-600";
  };

  const parseBrowserInfo = (userAgent: string) => {
    if (!userAgent || userAgent === 'unknown') {
      return {
        browser: 'Unknown',
        os: 'Unknown',
        device: 'Unknown'
      };
    }

    const parser = new UAParser(userAgent);
    const result = parser.getResult();

    return {
      browser: `${result.browser.name || 'Unknown'} ${result.browser.version || ''}`.trim(),
      os: `${result.os.name || 'Unknown'} ${result.os.version || ''}`.trim(),
      device: result.device.type || 'Desktop'
    };
  };

  const testBrowserDetection = () => {
    const browserInfo = getBrowserInfo();
    const deviceFingerprint = getDeviceFingerprint();

    console.group('🔍 Current Browser Detection Results');
    console.log('Browser Info:', browserInfo);
    console.log('Device Fingerprint:', deviceFingerprint);
    console.groupEnd();

    toast.success(
      `Detected: ${browserInfo.browser} ${browserInfo.browserVersion} on ${browserInfo.os}`,
      {
        description: 'Check console for full details',
        duration: 5000
      }
    );
  };

  // For real API data, events are already paginated from the server
  const paginatedEvents = events;
  const startIndex = (currentPage - 1) * itemsPerPage;

  if (loading && events.length === 0) {
    return (
      <Card>
        <CardContent className="p-6">
          <div className="animate-pulse space-y-4">
            <div className="h-4 bg-muted rounded w-1/4"></div>
            <div className="space-y-2">
              {Array.from({ length: 8 }).map((_, i) => (
                <div key={i} className="h-16 bg-muted rounded"></div>
              ))}
            </div>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      {/* Summary Cards */}
      {summary && (
        <div className="grid gap-6 md:grid-cols-4">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">
                Total Events
              </CardTitle>
              <FiActivity className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{summary.total_events}</div>
              <p className="text-xs text-muted-foreground">
                {summary.events_today} today
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">
                Critical Events
              </CardTitle>
              <FiAlertTriangle className="h-4 w-4 text-red-500" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-red-600">
                {summary.critical_events}
              </div>
              <p className="text-xs text-muted-foreground">
                {summary.high_severity_events} high severity
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">
                Pending Reviews
              </CardTitle>
              <FiEye className="h-4 w-4 text-orange-500" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-orange-600">
                {summary.pending_reviews}
              </div>
              <p className="text-xs text-muted-foreground">Require attention</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">
                Avg Risk Score
              </CardTitle>
              <FiShield className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div
                className={`text-2xl font-bold ${getRiskColor(summary.avg_risk_score)}`}
              >
                {summary.avg_risk_score}
              </div>
              <p className="text-xs text-muted-foreground">Out of 100</p>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Main Security Audit Logs */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle>Security Audit Logs</CardTitle>
              <p className="text-sm text-muted-foreground mt-1">
                Monitor security events, authentication attempts, and suspicious
                activities
              </p>
            </div>
            <div className="flex space-x-2">
              <Button
                variant="outline"
                onClick={() => fetchSecurityAuditData(currentPage)}
                disabled={loading}
              >
                <FiRefreshCw
                  className={`h-4 w-4 mr-2 ${loading ? "animate-spin" : ""}`}
                />
                Refresh
              </Button>
              <Button variant="outline" onClick={exportSecurityLog}>
                <FiDownload className="h-4 w-4 mr-2" />
                Export
              </Button>
              <Button variant="outline" onClick={testBrowserDetection}>
                <FiSettings className="h-4 w-4 mr-2" />
                Test Browser
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {/* Advanced Filters */}
          <div className="flex flex-col sm:flex-row gap-4 mb-6">
            <div className="relative flex-1">
              <FiMail className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search by email..."
                value={searchEmail}
                onChange={(e) => setSearchEmail(e.target.value)}
                className="pl-10"
              />
            </div>
            <Select value={eventTypeFilter} onValueChange={setEventTypeFilter}>
              <SelectTrigger className="w-48">
                <FiFilter className="h-4 w-4 mr-2" />
                <SelectValue placeholder="Event Type" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All events</SelectItem>
                <SelectItem value="successful_login">Login</SelectItem>
                <SelectItem value="failed_login">Failed Auth</SelectItem>
                <SelectItem value="account_locked">Account Locked</SelectItem>
                <SelectItem value="account_unlocked">
                  Account Unlocked
                </SelectItem>
                <SelectItem value="suspicious_activity">
                  Suspicious Activity
                </SelectItem>
              </SelectContent>
            </Select>
            <Select value={severityFilter} onValueChange={setSeverityFilter}>
              <SelectTrigger className="w-48">
                <FiAlertTriangle className="h-4 w-4 mr-2" />
                <SelectValue placeholder="Severity" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All severities</SelectItem>
                <SelectItem value="critical">Critical</SelectItem>
                <SelectItem value="high">High</SelectItem>
                <SelectItem value="medium">Medium</SelectItem>
                <SelectItem value="low">Low</SelectItem>
              </SelectContent>
            </Select>
            <DatePickerWithRange
              date={dateRange}
              onDateChange={setDateRange}
              className="w-64"
            />
          </div>

          {/* Security Events Table */}
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Event Type</TableHead>
                <TableHead>Severity</TableHead>
                <TableHead>User Email</TableHead>
                <TableHead>Description</TableHead>
                <TableHead>IP Address</TableHead>
                <TableHead>Browser</TableHead>
                <TableHead>Risk Score</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {paginatedEvents.map((event) => {
                const EventIcon = EVENT_TYPE_ICONS[event.event_type];
                return (
                  <TableRow key={event.id}>
                    <TableCell>
                      <div className="flex items-center space-x-2">
                        <EventIcon
                          className={`h-4 w-4 ${EVENT_TYPE_COLORS[event.event_type]}`}
                        />
                        <div>
                          <p className="font-medium text-sm capitalize">
                            {event.event_type.replace(/_/g, " ")}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {event.event_action}
                          </p>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge
                        className={`${SEVERITY_COLORS[event.severity]} border-0 capitalize`}
                      >
                        {event.severity}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      {event.user_email ? (
                        <div>
                          <p className="font-medium text-sm">
                            {event.user_name || "Unknown User"}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {event.user_email}
                          </p>
                        </div>
                      ) : (
                        <span className="text-muted-foreground">System</span>
                      )}
                    </TableCell>
                    <TableCell>
                      <div className="max-w-xs">
                        <p
                          className="text-sm truncate"
                          title={event.description}
                        >
                          {event.description}
                        </p>
                        {event.requires_review && (
                          <Badge variant="outline" className="text-xs mt-1">
                            Requires Review
                          </Badge>
                        )}
                      </div>
                    </TableCell>
                    <TableCell>
                      <span className="font-mono text-sm">
                        {event.ip_address || "—"}
                      </span>
                      {event.location && (
                        <p className="text-xs text-muted-foreground">
                          {event.location}
                        </p>
                      )}
                    </TableCell>
                    <TableCell>
                      <div className="text-sm">
                        <p className="font-medium">
                          {parseBrowserInfo(event.user_agent || '').browser}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {parseBrowserInfo(event.user_agent || '').os}
                        </p>
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center space-x-2">
                        <span
                          className={`font-bold ${getRiskColor(event.risk_score)}`}
                        >
                          {event.risk_score}
                        </span>
                        <div className="w-16 h-2 bg-gray-200 rounded-full">
                          <div
                            className={`h-2 rounded-full ${
                              event.risk_score >= 80
                                ? "bg-red-500"
                                : event.risk_score >= 60
                                  ? "bg-orange-500"
                                  : event.risk_score >= 40
                                    ? "bg-yellow-500"
                                    : "bg-green-500"
                            }`}
                            style={{ width: `${event.risk_score}%` }}
                          />
                        </div>
                      </div>
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => viewEventDetails(event)}
                      >
                        <FiEye className="h-4 w-4" />
                      </Button>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>

          {/* Enhanced Pagination */}
          {totalItems > 0 && (
            <div className="mt-6 space-y-4">
              {/* Results info and page size selector */}
              <div className="flex items-center justify-between">
                <div className="flex items-center space-x-4">
                  <p className="text-sm text-muted-foreground">
                    Showing {startIndex + 1} to{" "}
                    {Math.min(startIndex + itemsPerPage, totalItems)} of{" "}
                    {totalItems} events
                  </p>
                  <div className="flex items-center space-x-2">
                    <label className="text-sm text-muted-foreground">
                      Show:
                    </label>
                    <Select
                      value={itemsPerPage.toString()}
                      onValueChange={(value) => {
                        const newPageSize = parseInt(value);
                        setItemsPerPage(newPageSize);
                        setCurrentPage(1);
                        fetchSecurityAuditData(1, newPageSize);
                      }}
                      disabled={loading}
                    >
                      <SelectTrigger className="w-20 h-8">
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
                </div>

                {/* Export button for current page */}
                <Button variant="outline" size="sm" onClick={exportSecurityLog}>
                  <FiDownload className="h-4 w-4 mr-2" />
                  Export Filtered
                </Button>
              </div>

              {/* Pagination controls */}
              {totalPages > 1 && (
                <div className="flex items-center justify-center space-x-2">
                  {loading && (
                    <div className="flex items-center space-x-2 text-sm text-muted-foreground mr-4">
                      <FiRefreshCw className="h-4 w-4 animate-spin" />
                      <span>Loading...</span>
                    </div>
                  )}
                  {/* First page */}
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setCurrentPage(1);
                      fetchSecurityAuditData(1);
                    }}
                    disabled={currentPage === 1 || loading}
                  >
                    First
                  </Button>

                  {/* Previous page */}
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      const newPage = Math.max(1, currentPage - 1);
                      setCurrentPage(newPage);
                      fetchSecurityAuditData(newPage);
                    }}
                    disabled={currentPage === 1 || loading}
                  >
                    Previous
                  </Button>

                  {/* Page numbers */}
                  <div className="flex items-center space-x-1">
                    {(() => {
                      const maxVisiblePages = 5;
                      const halfVisible = Math.floor(maxVisiblePages / 2);
                      let startPage = Math.max(1, currentPage - halfVisible);
                      let endPage = Math.min(
                        totalPages,
                        startPage + maxVisiblePages - 1,
                      );

                      // Adjust start page if we're near the end
                      if (endPage - startPage < maxVisiblePages - 1) {
                        startPage = Math.max(1, endPage - maxVisiblePages + 1);
                      }

                      const pageNumbers = [];

                      // Show first page and ellipsis if needed
                      if (startPage > 1) {
                        pageNumbers.push(
                          <Button
                            key={1}
                            variant={1 === currentPage ? "default" : "outline"}
                            size="sm"
                            onClick={() => {
                              setCurrentPage(1);
                              fetchSecurityAuditData(1);
                            }}
                            disabled={loading}
                            className="w-10"
                          >
                            1
                          </Button>,
                        );
                        if (startPage > 2) {
                          pageNumbers.push(
                            <span
                              key="ellipsis1"
                              className="px-2 text-muted-foreground"
                            >
                              ...
                            </span>,
                          );
                        }
                      }

                      // Show visible pages
                      for (let i = startPage; i <= endPage; i++) {
                        pageNumbers.push(
                          <Button
                            key={i}
                            variant={i === currentPage ? "default" : "outline"}
                            size="sm"
                            onClick={() => {
                              setCurrentPage(i);
                              fetchSecurityAuditData(i);
                            }}
                            disabled={loading}
                            className="w-10"
                          >
                            {i}
                          </Button>,
                        );
                      }

                      // Show ellipsis and last page if needed
                      if (endPage < totalPages) {
                        if (endPage < totalPages - 1) {
                          pageNumbers.push(
                            <span
                              key="ellipsis2"
                              className="px-2 text-muted-foreground"
                            >
                              ...
                            </span>,
                          );
                        }
                        pageNumbers.push(
                          <Button
                            key={totalPages}
                            variant={
                              totalPages === currentPage ? "default" : "outline"
                            }
                            size="sm"
                            onClick={() => {
                              setCurrentPage(totalPages);
                              fetchSecurityAuditData(totalPages);
                            }}
                            disabled={loading}
                            className="w-10"
                          >
                            {totalPages}
                          </Button>,
                        );
                      }

                      return pageNumbers;
                    })()}
                  </div>

                  {/* Next page */}
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      const newPage = Math.min(totalPages, currentPage + 1);
                      setCurrentPage(newPage);
                      fetchSecurityAuditData(newPage);
                    }}
                    disabled={currentPage === totalPages || loading}
                  >
                    Next
                  </Button>

                  {/* Last page */}
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setCurrentPage(totalPages);
                      fetchSecurityAuditData(totalPages);
                    }}
                    disabled={currentPage === totalPages || loading}
                  >
                    Last
                  </Button>
                </div>
              )}

              {/* Page info and quick jump */}
              {totalPages > 1 && (
                <div className="flex items-center justify-center space-x-4 text-sm text-muted-foreground">
                  <span>
                    Page {currentPage} of {totalPages}
                  </span>
                  <div className="flex items-center space-x-2">
                    <span>Go to page:</span>
                    <Input
                      type="number"
                      min="1"
                      max={totalPages}
                      value={currentPage}
                      onChange={(e) => {
                        const pageNum = parseInt(e.target.value);
                        if (pageNum >= 1 && pageNum <= totalPages) {
                          setCurrentPage(pageNum);
                        }
                      }}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          const pageNum = parseInt(
                            (e.target as HTMLInputElement).value,
                          );
                          if (
                            pageNum >= 1 &&
                            pageNum <= totalPages &&
                            pageNum !== currentPage
                          ) {
                            fetchSecurityAuditData(pageNum);
                          }
                        }
                      }}
                      onBlur={(e) => {
                        const pageNum = parseInt(e.target.value);
                        if (
                          pageNum >= 1 &&
                          pageNum <= totalPages &&
                          pageNum !== currentPage
                        ) {
                          fetchSecurityAuditData(pageNum);
                        }
                      }}
                      disabled={loading}
                      className="w-20 h-8"
                    />
                  </div>
                </div>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Event Details Dialog */}
      <Dialog
        open={showEventDialog && selectedEvent !== null}
        onOpenChange={closeEventDialog}
        key={selectedEvent?.id || 'dialog'}
      >
        <DialogContent className="max-w-4xl">
          <DialogHeader>
            <DialogTitle>Security Event Details</DialogTitle>
          </DialogHeader>
          {selectedEvent && (
            <div className="space-y-6">
              <div className="grid grid-cols-2 gap-6">
                <div className="space-y-4">
                  <div>
                    <Label className="text-sm font-medium">
                      Event Information
                    </Label>
                    <div className="mt-2 space-y-2">
                      <div className="flex justify-between">
                        <span className="text-sm text-muted-foreground">
                          Type:
                        </span>
                        <Badge variant="outline" className="capitalize">
                          {selectedEvent.event_type.replace(/_/g, " ")}
                        </Badge>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-sm text-muted-foreground">
                          Severity:
                        </span>
                        <Badge
                          className={`${SEVERITY_COLORS[selectedEvent.severity]} border-0 capitalize`}
                        >
                          {selectedEvent.severity}
                        </Badge>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-sm text-muted-foreground">
                          Action:
                        </span>
                        <span className="text-sm">
                          {selectedEvent.event_action}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-sm text-muted-foreground">
                          Risk Score:
                        </span>
                        <span
                          className={`text-sm font-bold ${getRiskColor(selectedEvent.risk_score)}`}
                        >
                          {selectedEvent.risk_score}/100
                        </span>
                      </div>
                    </div>
                  </div>

                  <div>
                    <Label className="text-sm font-medium">
                      User Information
                    </Label>
                    <div className="mt-2 space-y-2">
                      <div className="flex justify-between">
                        <span className="text-sm text-muted-foreground">
                          Name:
                        </span>
                        <span className="text-sm">
                          {selectedEvent.user_name || "Unknown"}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-sm text-muted-foreground">
                          Email:
                        </span>
                        <span className="text-sm">
                          {selectedEvent.user_email || "—"}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-sm text-muted-foreground">
                          Session:
                        </span>
                        <span className="text-sm font-mono">
                          {selectedEvent.session_id || "—"}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="space-y-4">
                  <div>
                    <Label className="text-sm font-medium">
                      Technical Details
                    </Label>
                    <div className="mt-2 space-y-2">
                      <div className="flex justify-between">
                        <span className="text-sm text-muted-foreground">
                          Timestamp:
                        </span>
                        <span className="text-sm">
                          {formatTimestamp(selectedEvent.timestamp)}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-sm text-muted-foreground">
                          IP Address:
                        </span>
                        <span className="text-sm font-mono">
                          {selectedEvent.ip_address || "—"}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-sm text-muted-foreground">
                          Location:
                        </span>
                        <span className="text-sm">
                          {selectedEvent.location || "Unknown"}
                        </span>
                      </div>
                      <div className="space-y-2">
                        <div className="flex justify-between">
                          <span className="text-sm text-muted-foreground">
                            Browser:
                          </span>
                          <span className="text-sm">
                            {parseBrowserInfo(selectedEvent.user_agent || '').browser}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-sm text-muted-foreground">
                            Operating System:
                          </span>
                          <span className="text-sm">
                            {parseBrowserInfo(selectedEvent.user_agent || '').os}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-sm text-muted-foreground">
                            Device Type:
                          </span>
                          <span className="text-sm capitalize">
                            {parseBrowserInfo(selectedEvent.user_agent || '').device}
                          </span>
                        </div>
                        <div className="mt-2">
                          <span className="text-xs text-muted-foreground">Full User Agent:</span>
                          <p className="text-xs text-muted-foreground break-all mt-1 p-2 bg-muted rounded">
                            {selectedEvent.user_agent || "—"}
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>

                  {selectedEvent.target_type && (
                    <div>
                      <Label className="text-sm font-medium">
                        Target Information
                      </Label>
                      <div className="mt-2 space-y-2">
                        <div className="flex justify-between">
                          <span className="text-sm text-muted-foreground">
                            Type:
                          </span>
                          <span className="text-sm">
                            {selectedEvent.target_type}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-sm text-muted-foreground">
                            Name:
                          </span>
                          <span className="text-sm">
                            {selectedEvent.target_name || "—"}
                          </span>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              <div>
                <Label className="text-sm font-medium">Description</Label>
                <p className="mt-2 text-sm bg-muted p-3 rounded-md">
                  {selectedEvent.description}
                </p>
              </div>

              {selectedEvent.requires_review && (
                <div>
                  <Label className="text-sm font-medium">Review Status</Label>
                  <div className="mt-2 p-3 bg-orange-50 border border-orange-200 rounded-md">
                    <div className="flex items-center space-x-2">
                      <FiAlertTriangle className="h-4 w-4 text-orange-600" />
                      <span className="text-sm text-orange-800">
                        This event requires manual review
                      </span>
                    </div>
                    {selectedEvent.reviewed_by && (
                      <div className="mt-2 text-sm text-muted-foreground">
                        Reviewed by {selectedEvent.reviewed_by} on{" "}
                        {formatTimestamp(selectedEvent.reviewed_at!)}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {selectedEvent.metadata && (
                <div>
                  <Label className="text-sm font-medium">
                    Additional Metadata
                  </Label>
                  <pre className="mt-2 bg-muted p-3 rounded-md text-xs overflow-auto">
                    {JSON.stringify(selectedEvent.metadata, null, 2)}
                  </pre>
                </div>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
};
