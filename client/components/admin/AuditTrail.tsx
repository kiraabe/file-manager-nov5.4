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
} from "react-icons/fi";
import { DateRange } from "react-day-picker";
import axios from "axios";
import { toast } from "sonner";
import { formatDateTime } from "@/utils/dateUtils";

interface AuditEvent {
  id: string;
  timestamp: string;
  event_type: "security" | "data" | "system" | "user" | "admin";
  event_category: string;
  event_action: string;
  user_id?: string;
  user_name?: string;
  user_email?: string;
  target_type?: "user" | "file" | "folder" | "system" | "role";
  target_id?: string;
  target_name?: string;
  ip_address?: string;
  user_agent?: string;
  session_id?: string;
  before_state?: any;
  after_state?: any;
  metadata?: any;
  risk_level: "low" | "medium" | "high" | "critical";
  compliance_tags?: string[];
}

interface AuditSummary {
  total_events: number;
  events_today: number;
  high_risk_events: number;
  unique_users: number;
  unique_ips: number;
  categories: { [key: string]: number };
}

const EVENT_TYPE_ICONS = {
  security: FiShield,
  data: FiDatabase,
  system: FiSettings,
  user: FiUser,
  admin: FiLock,
};

const EVENT_TYPE_COLORS = {
  security: "text-red-600",
  data: "text-blue-600",
  system: "text-green-600",
  user: "text-purple-600",
  admin: "text-orange-600",
};

const RISK_LEVEL_COLORS = {
  low: "bg-green-100 text-green-800",
  medium: "bg-yellow-100 text-yellow-800",
  high: "bg-orange-100 text-orange-800",
  critical: "bg-red-100 text-red-800",
};

export const AuditTrail: React.FC = () => {
  const [events, setEvents] = useState<AuditEvent[]>([]);
  const [summary, setSummary] = useState<AuditSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [eventTypeFilter, setEventTypeFilter] = useState("all");
  const [riskLevelFilter, setRiskLevelFilter] = useState("all");
  const [dateRange, setDateRange] = useState<DateRange | undefined>();
  const [selectedEvent, setSelectedEvent] = useState<AuditEvent | null>(null);
  const [showEventDialog, setShowEventDialog] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalItems, setTotalItems] = useState(0);
  const itemsPerPage = 50;

  const fetchAuditData = async (page = 1) => {
    try {
      setLoading(true);
      const token = localStorage.getItem("authToken");
      const params = new URLSearchParams({
        page: page.toString(),
        limit: itemsPerPage.toString(),
        search: searchTerm,
        event_type: eventTypeFilter !== "all" ? eventTypeFilter : "",
        risk_level: riskLevelFilter !== "all" ? riskLevelFilter : "",
      });

      if (dateRange?.from) {
        params.append("from", dateRange.from.toISOString());
      }
      if (dateRange?.to) {
        params.append("to", dateRange.to.toISOString());
      }

      try {
        const [eventsResponse, summaryResponse] = await Promise.all([
          axios.get(`/api/admin/audit-trail?${params}`, {
            headers: { Authorization: `Bearer ${token}` },
          }),
          axios.get("/api/admin/audit-summary", {
            headers: { Authorization: `Bearer ${token}` },
          }),
        ]);

        setEvents(eventsResponse.data.events || []);
        setCurrentPage(eventsResponse.data.currentPage || 1);
        setTotalPages(eventsResponse.data.totalPages || 1);
        setTotalItems(eventsResponse.data.totalItems || 0);
        setSummary(
          summaryResponse.data || {
            total_events: 0,
            events_today: 0,
            high_risk_events: 0,
            unique_users: 0,
            unique_ips: 0,
            categories: {},
          },
        );
      } catch (apiError) {
        // If API endpoints don't exist, provide mock data
        setEvents([]);
        setCurrentPage(1);
        setTotalPages(1);
        setTotalItems(0);
        setSummary({
          total_events: 0,
          events_today: 0,
          high_risk_events: 0,
          unique_users: 0,
          unique_ips: 0,
          categories: {},
        });
        console.warn("Audit trail API not available, using fallback data");
      }
    } catch (error) {
      console.error("Error fetching audit data:", error);
      toast.error("Failed to load audit trail");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAuditData();
  }, []);

  useEffect(() => {
    const debounceTimer = setTimeout(() => {
      fetchAuditData(1);
    }, 300);
    return () => clearTimeout(debounceTimer);
  }, [searchTerm, eventTypeFilter, riskLevelFilter, dateRange]);

  const exportAuditLog = async () => {
    try {
      const token = localStorage.getItem("authToken");
      const params = new URLSearchParams({
        search: searchTerm,
        event_type: eventTypeFilter !== "all" ? eventTypeFilter : "",
        risk_level: riskLevelFilter !== "all" ? riskLevelFilter : "",
        format: "csv",
      });

      if (dateRange?.from) {
        params.append("from", dateRange.from.toISOString());
      }
      if (dateRange?.to) {
        params.append("to", dateRange.to.toISOString());
      }

      const response = await axios.get(
        `/api/admin/audit-trail/export?${params}`,
        {
          headers: { Authorization: `Bearer ${token}` },
          responseType: "blob",
        },
      );

      const url = window.URL.createObjectURL(new Blob([response.data]));
      const link = document.createElement("a");
      link.href = url;
      link.setAttribute(
        "download",
        `audit-trail-${new Date().toISOString().split("T")[0]}.csv`,
      );
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);

      toast.success("Audit trail exported successfully");
    } catch (error) {
      console.error("Error exporting audit trail:", error);
      toast.error("Failed to export audit trail");
    }
  };

  const viewEventDetails = (event: AuditEvent) => {
    setSelectedEvent(event);
    setShowEventDialog(true);
  };

  const formatTimestamp = (timestamp: string) => {
    return formatDateTime(timestamp);
  };

  const getEventDescription = (event: AuditEvent) => {
    const action = event.event_action.replace(/_/g, " ");
    const target = event.target_name || event.target_type || "";
    return `${action} ${target}`.trim();
  };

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
        <div className="grid gap-6 md:grid-cols-5">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">
                Total Events
              </CardTitle>
              <FiClock className="h-4 w-4 text-muted-foreground" />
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
              <CardTitle className="text-sm font-medium">High Risk</CardTitle>
              <FiAlertTriangle className="h-4 w-4 text-red-500" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-red-600">
                {summary.high_risk_events}
              </div>
              <p className="text-xs text-muted-foreground">
                Requires attention
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">
                Active Users
              </CardTitle>
              <FiUser className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{summary.unique_users}</div>
              <p className="text-xs text-muted-foreground">Unique users</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">
                IP Addresses
              </CardTitle>
              <FiMapPin className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{summary.unique_ips}</div>
              <p className="text-xs text-muted-foreground">Unique IPs</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Categories</CardTitle>
              <FiFilter className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">
                {summary?.categories
                  ? Object.keys(summary.categories).length
                  : 0}
              </div>
              <p className="text-xs text-muted-foreground">Event types</p>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Main Audit Trail */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle>Comprehensive Audit Trail</CardTitle>
              <p className="text-sm text-muted-foreground mt-1">
                Detailed system activity log with compliance tracking
              </p>
            </div>
            <div className="flex space-x-2">
              <Button variant="outline" onClick={exportAuditLog}>
                <FiDownload className="h-4 w-4 mr-2" />
                Export
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {/* Advanced Filters */}
          <div className="flex flex-col sm:flex-row gap-4 mb-6">
            <div className="relative flex-1">
              <FiSearch className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search events, users, or IP addresses..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-10"
              />
            </div>
            <Select value={eventTypeFilter} onValueChange={setEventTypeFilter}>
              <SelectTrigger className="w-48">
                <FiFilter className="h-4 w-4 mr-2" />
                <SelectValue placeholder="Event Type" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Types</SelectItem>
                <SelectItem value="security">Security</SelectItem>
                <SelectItem value="data">Data</SelectItem>
                <SelectItem value="system">System</SelectItem>
                <SelectItem value="user">User</SelectItem>
                <SelectItem value="admin">Admin</SelectItem>
              </SelectContent>
            </Select>
            <Select value={riskLevelFilter} onValueChange={setRiskLevelFilter}>
              <SelectTrigger className="w-48">
                <FiAlertTriangle className="h-4 w-4 mr-2" />
                <SelectValue placeholder="Risk Level" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Levels</SelectItem>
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

          {/* Audit Events Table */}
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Timestamp</TableHead>
                <TableHead>Event</TableHead>
                <TableHead>User</TableHead>
                <TableHead>Target</TableHead>
                <TableHead>IP Address</TableHead>
                <TableHead>Risk Level</TableHead>
                <TableHead>Compliance</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {events.map((event) => {
                const EventIcon = EVENT_TYPE_ICONS[event.event_type];
                return (
                  <TableRow key={event.id}>
                    <TableCell>
                      <div className="text-sm">
                        {formatTimestamp(event.timestamp)}
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center space-x-2">
                        <EventIcon
                          className={`h-4 w-4 ${EVENT_TYPE_COLORS[event.event_type]}`}
                        />
                        <div>
                          <p className="font-medium text-sm">
                            {event.event_category}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {getEventDescription(event)}
                          </p>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell>
                      {event.user_name ? (
                        <div>
                          <p className="font-medium text-sm">
                            {event.user_name}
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
                      {event.target_name ? (
                        <div>
                          <p className="font-medium text-sm">
                            {event.target_name}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {event.target_type}
                          </p>
                        </div>
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </TableCell>
                    <TableCell>
                      <span className="font-mono text-sm">
                        {event.ip_address || "—"}
                      </span>
                    </TableCell>
                    <TableCell>
                      <Badge
                        className={`${RISK_LEVEL_COLORS[event.risk_level]} border-0`}
                      >
                        {event.risk_level}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-wrap gap-1">
                        {event.compliance_tags?.map((tag) => (
                          <Badge
                            key={tag}
                            variant="outline"
                            className="text-xs"
                          >
                            {tag}
                          </Badge>
                        ))}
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

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="flex items-center justify-between mt-6">
              <p className="text-sm text-muted-foreground">
                Showing {(currentPage - 1) * itemsPerPage + 1} to{" "}
                {Math.min(currentPage * itemsPerPage, totalItems)} of{" "}
                {totalItems} events
              </p>
              <div className="flex space-x-2">
                <Button
                  variant="outline"
                  onClick={() => fetchAuditData(currentPage - 1)}
                  disabled={currentPage === 1 || loading}
                >
                  Previous
                </Button>
                <Button
                  variant="outline"
                  onClick={() => fetchAuditData(currentPage + 1)}
                  disabled={currentPage === totalPages || loading}
                >
                  Next
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Event Details Dialog */}
      <Dialog open={showEventDialog} onOpenChange={setShowEventDialog}>
        <DialogContent className="max-w-4xl">
          <DialogHeader>
            <DialogTitle>Audit Event Details</DialogTitle>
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
                        <Badge variant="outline">
                          {selectedEvent.event_type}
                        </Badge>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-sm text-muted-foreground">
                          Category:
                        </span>
                        <span className="text-sm">
                          {selectedEvent.event_category}
                        </span>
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
                          Risk Level:
                        </span>
                        <Badge
                          className={`${RISK_LEVEL_COLORS[selectedEvent.risk_level]} border-0`}
                        >
                          {selectedEvent.risk_level}
                        </Badge>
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
                          {selectedEvent.user_name || "System"}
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
                          User Agent:
                        </span>
                        <span className="text-xs text-muted-foreground break-all">
                          {selectedEvent.user_agent || "—"}
                        </span>
                      </div>
                    </div>
                  </div>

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
                          {selectedEvent.target_type || "—"}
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
                </div>
              </div>

              {selectedEvent.compliance_tags &&
                selectedEvent.compliance_tags.length > 0 && (
                  <div>
                    <Label className="text-sm font-medium">
                      Compliance Tags
                    </Label>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {selectedEvent.compliance_tags.map((tag) => (
                        <Badge key={tag} variant="outline">
                          {tag}
                        </Badge>
                      ))}
                    </div>
                  </div>
                )}

              {(selectedEvent.before_state || selectedEvent.after_state) && (
                <div className="grid grid-cols-2 gap-6">
                  {selectedEvent.before_state && (
                    <div>
                      <Label className="text-sm font-medium">
                        Before State
                      </Label>
                      <pre className="mt-2 bg-muted p-3 rounded-md text-xs overflow-auto">
                        {JSON.stringify(selectedEvent.before_state, null, 2)}
                      </pre>
                    </div>
                  )}
                  {selectedEvent.after_state && (
                    <div>
                      <Label className="text-sm font-medium">After State</Label>
                      <pre className="mt-2 bg-muted p-3 rounded-md text-xs overflow-auto">
                        {JSON.stringify(selectedEvent.after_state, null, 2)}
                      </pre>
                    </div>
                  )}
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
