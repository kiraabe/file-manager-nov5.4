import React, { useState, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  FiBell,
  FiAlertTriangle,
  FiInfo,
  FiCheckCircle,
  FiXCircle,
  FiSend,
  FiUsers,
  FiTrash2,
  FiEye,
  FiMessageSquare,
  FiActivity,
  FiShield,
} from "react-icons/fi";
import axios from "axios";
import { toast } from "sonner";
import { formatDateTime } from "@/utils/dateUtils";
import { NotificationTestButton } from "@/components/ui/notification-test-button";
import { UrgentNotificationTest } from "@/components/ui/urgent-notification-test";

interface SystemAlert {
  id: string;
  type: "security" | "system" | "user_activity" | "storage";
  severity: "low" | "medium" | "high" | "critical";
  title: string;
  message: string;
  data?: any;
  resolved: boolean;
  created_at: string;
  resolved_at?: string;
}

interface Announcement {
  id: string;
  title: string;
  message: string;
  type: "info" | "warning" | "success" | "error";
  target_audience: "all" | "admins" | "department" | "users";
  target_department?: string;
  scheduled_for?: string;
  expires_at?: string;
  sent: boolean;
  sent_at?: string;
  recipient_count?: number;
  created_at: string;
}

interface NotificationSettings {
  failed_login_threshold: number;
  large_upload_threshold: number; // in bytes
  storage_warning_threshold: number; // percentage
  email_alerts_enabled: boolean;
  sms_alerts_enabled: boolean;
  auto_resolve_alerts: boolean;
}

const ALERT_ICONS = {
  security: FiShield,
  system: FiActivity,
  user_activity: FiUsers,
  storage: FiInfo,
};

const SEVERITY_COLORS = {
  low: "text-blue-600",
  medium: "text-yellow-600",
  high: "text-orange-600",
  critical: "text-red-600",
};

const ANNOUNCEMENT_ICONS = {
  info: FiInfo,
  warning: FiAlertTriangle,
  success: FiCheckCircle,
  error: FiXCircle,
};

export const NotificationsCenter: React.FC = () => {
  const [alerts, setAlerts] = useState<SystemAlert[]>([]);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [settings, setSettings] = useState<NotificationSettings>({
    failed_login_threshold: 5,
    large_upload_threshold: 100 * 1024 * 1024, // 100MB
    storage_warning_threshold: 80,
    email_alerts_enabled: true,
    sms_alerts_enabled: false,
    auto_resolve_alerts: true,
  });
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<
    "alerts" | "announcements" | "settings"
  >("alerts");
  const [showAnnouncementDialog, setShowAnnouncementDialog] = useState(false);
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);
  const [selectedItem, setSelectedItem] = useState<any>(null);
  const [newAnnouncement, setNewAnnouncement] = useState({
    title: "",
    message: "",
    type: "info" as const,
    target_audience: "all" as const,
    target_department: "",
    scheduled_for: "",
    expires_at: "",
  });

  const fetchData = async () => {
    try {
      setLoading(true);
      const token = localStorage.getItem("authToken");
      const [alertsResponse, announcementsResponse, settingsResponse] =
        await Promise.all([
          axios.get("/api/admin/alerts", {
            headers: { Authorization: `Bearer ${token}` },
          }),
          axios.get("/api/admin/announcements", {
            headers: { Authorization: `Bearer ${token}` },
          }),
          axios.get("/api/admin/notification-settings", {
            headers: { Authorization: `Bearer ${token}` },
          }),
        ]);
      setAlerts(alertsResponse.data);
      setAnnouncements(announcementsResponse.data);
      setSettings(settingsResponse.data);
    } catch (error) {
      console.error("Error fetching notifications data:", error);
      toast.error("Failed to load notifications data");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const resolveAlert = async (alertId: string) => {
    try {
      const token = localStorage.getItem("authToken");
      await axios.patch(
        `/api/admin/alerts/${alertId}/resolve`,
        {},
        {
          headers: { Authorization: `Bearer ${token}` },
        },
      );
      toast.success("Alert resolved successfully");
      fetchData();
    } catch (error: any) {
      toast.error(error.response?.data?.error || "Failed to resolve alert");
    }
  };

  const deleteAlert = async () => {
    if (!selectedItem) return;
    try {
      const token = localStorage.getItem("authToken");
      await axios.delete(`/api/admin/alerts/${selectedItem.id}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      toast.success("Alert deleted successfully");
      setShowDeleteDialog(false);
      setSelectedItem(null);
      fetchData();
    } catch (error: any) {
      toast.error(error.response?.data?.error || "Failed to delete alert");
    }
  };

  const createAnnouncement = async () => {
    try {
      const token = localStorage.getItem("authToken");
      await axios.post("/api/admin/announcements", newAnnouncement, {
        headers: { Authorization: `Bearer ${token}` },
      });
      toast.success("Announcement created successfully");
      setShowAnnouncementDialog(false);
      setNewAnnouncement({
        title: "",
        message: "",
        type: "info",
        target_audience: "all",
        target_department: "",
        scheduled_for: "",
        expires_at: "",
      });
      fetchData();
    } catch (error: any) {
      toast.error(
        error.response?.data?.error || "Failed to create announcement",
      );
    }
  };

  const sendAnnouncement = async (announcementId: string) => {
    try {
      const token = localStorage.getItem("authToken");
      await axios.post(
        `/api/admin/announcements/${announcementId}/send`,
        {},
        {
          headers: { Authorization: `Bearer ${token}` },
        },
      );
      toast.success("Announcement sent successfully");
      fetchData();
    } catch (error: any) {
      toast.error(error.response?.data?.error || "Failed to send announcement");
    }
  };

  const updateSettings = async () => {
    try {
      const token = localStorage.getItem("authToken");
      await axios.put("/api/admin/notification-settings", settings, {
        headers: { Authorization: `Bearer ${token}` },
      });
      toast.success("Notification settings updated successfully");
    } catch (error: any) {
      toast.error(error.response?.data?.error || "Failed to update settings");
    }
  };

  const formatDate = (dateString: string) => {
    return formatDateTime(dateString);
  };

  const formatBytes = (bytes: number) => {
    const k = 1024;
    const sizes = ["Bytes", "KB", "MB", "GB"];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + " " + sizes[i];
  };

  const unreadAlerts = alerts.filter((alert) => !alert.resolved).length;
  const criticalAlerts = alerts.filter(
    (alert) => alert.severity === "critical" && !alert.resolved,
  ).length;
  const pendingAnnouncements = announcements.filter(
    (announcement) => !announcement.sent,
  ).length;

  if (loading) {
    return (
      <Card>
        <CardContent className="p-6">
          <div className="animate-pulse space-y-4">
            <div className="h-4 bg-muted rounded w-1/4"></div>
            <div className="space-y-2">
              {Array.from({ length: 6 }).map((_, i) => (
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
      {/* Stats Overview */}
      <div className="grid gap-6 md:grid-cols-3">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Active Alerts</CardTitle>
            <FiAlertTriangle className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{unreadAlerts}</div>
            <p className="text-xs text-muted-foreground">
              {criticalAlerts} critical alerts
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">
              Pending Announcements
            </CardTitle>
            <FiMessageSquare className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{pendingAnnouncements}</div>
            <p className="text-xs text-muted-foreground">Ready to send</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">
              Total Notifications
            </CardTitle>
            <FiBell className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {alerts.length + announcements.length}
            </div>
            <p className="text-xs text-muted-foreground">
              All time notifications
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Main Content */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle>Notifications Center</CardTitle>
              <p className="text-sm text-muted-foreground mt-1">
                Monitor system alerts and manage announcements
              </p>
            </div>
            <div className="flex space-x-2">
              <Select
                value={activeTab}
                onValueChange={(value) => setActiveTab(value as any)}
              >
                <SelectTrigger className="w-48">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="alerts">System Alerts</SelectItem>
                  <SelectItem value="announcements">Announcements</SelectItem>
                  <SelectItem value="settings">Settings</SelectItem>
                </SelectContent>
              </Select>
              {activeTab === "announcements" && (
                <Dialog
                  open={showAnnouncementDialog}
                  onOpenChange={setShowAnnouncementDialog}
                >
                  <DialogTrigger asChild>
                    <Button>
                      <FiSend className="h-4 w-4 mr-2" />
                      New Announcement
                    </Button>
                  </DialogTrigger>
                  <DialogContent>
                    <DialogHeader>
                      <DialogTitle>Create Announcement</DialogTitle>
                      <DialogDescription>
                        Send a message to users or specific groups.
                      </DialogDescription>
                    </DialogHeader>
                    <div className="grid gap-4 py-4">
                      <div className="grid grid-cols-4 items-center gap-4">
                        <Label htmlFor="title" className="text-right">
                          Title
                        </Label>
                        <Input
                          id="title"
                          value={newAnnouncement.title}
                          onChange={(e) =>
                            setNewAnnouncement({
                              ...newAnnouncement,
                              title: e.target.value,
                            })
                          }
                          className="col-span-3"
                        />
                      </div>
                      <div className="grid grid-cols-4 items-start gap-4">
                        <Label htmlFor="message" className="text-right">
                          Message
                        </Label>
                        <Textarea
                          id="message"
                          value={newAnnouncement.message}
                          onChange={(e) =>
                            setNewAnnouncement({
                              ...newAnnouncement,
                              message: e.target.value,
                            })
                          }
                          className="col-span-3"
                          rows={4}
                        />
                      </div>
                      <div className="grid grid-cols-4 items-center gap-4">
                        <Label htmlFor="type" className="text-right">
                          Type
                        </Label>
                        <Select
                          value={newAnnouncement.type}
                          onValueChange={(value: any) =>
                            setNewAnnouncement({
                              ...newAnnouncement,
                              type: value,
                            })
                          }
                        >
                          <SelectTrigger className="col-span-3">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="info">Info</SelectItem>
                            <SelectItem value="warning">Warning</SelectItem>
                            <SelectItem value="success">Success</SelectItem>
                            <SelectItem value="error">Error</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="grid grid-cols-4 items-center gap-4">
                        <Label htmlFor="audience" className="text-right">
                          Audience
                        </Label>
                        <Select
                          value={newAnnouncement.target_audience}
                          onValueChange={(value: any) =>
                            setNewAnnouncement({
                              ...newAnnouncement,
                              target_audience: value,
                            })
                          }
                        >
                          <SelectTrigger className="col-span-3">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="all">All Users</SelectItem>
                            <SelectItem value="admins">Admins Only</SelectItem>
                            <SelectItem value="users">Regular Users</SelectItem>
                            <SelectItem value="department">
                              Specific Department
                            </SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                    </div>
                    <DialogFooter>
                      <Button
                        onClick={createAnnouncement}
                        disabled={
                          !newAnnouncement.title.trim() ||
                          !newAnnouncement.message.trim()
                        }
                      >
                        Create Announcement
                      </Button>
                    </DialogFooter>
                  </DialogContent>
                </Dialog>
              )}
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {/* System Alerts Tab */}
          {activeTab === "alerts" && (
            <div className="space-y-4">
              <ScrollArea className="h-96 overflow-y-auto scrollbar-thin scrollbar-thumb-muted-foreground/20 scrollbar-track-transparent hover:scrollbar-thumb-muted-foreground/40">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Alert</TableHead>
                      <TableHead>Type</TableHead>
                      <TableHead>Severity</TableHead>
                      <TableHead>Date</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {alerts.map((alert) => {
                      const AlertIcon = ALERT_ICONS[alert.type];
                      return (
                        <TableRow key={alert.id} className="hover:bg-muted/50">
                          <TableCell>
                            <div className="flex items-start space-x-3">
                              <AlertIcon className="h-5 w-5 mt-1 text-muted-foreground" />
                              <div className="min-w-0 flex-1">
                                <p className="font-medium truncate">{alert.title}</p>
                                <p className="text-sm text-muted-foreground line-clamp-2">
                                  {alert.message}
                                </p>
                              </div>
                            </div>
                          </TableCell>
                          <TableCell>
                            <Badge variant="outline">{alert.type}</Badge>
                          </TableCell>
                          <TableCell>
                            <Badge
                              variant={
                                alert.severity === "critical" ||
                                alert.severity === "high"
                                  ? "destructive"
                                  : "secondary"
                              }
                            >
                              {alert.severity}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-sm">{formatDate(alert.created_at)}</TableCell>
                          <TableCell>
                            {alert.resolved ? (
                              <Badge
                                variant="outline"
                                className="text-green-600"
                              >
                                Resolved
                              </Badge>
                            ) : (
                              <Badge variant="destructive">Active</Badge>
                            )}
                          </TableCell>
                          <TableCell className="text-right">
                            <div className="flex justify-end space-x-2">
                              {!alert.resolved && (
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onClick={() => resolveAlert(alert.id)}
                                >
                                  <FiCheckCircle className="h-4 w-4 mr-2" />
                                  Resolve
                                </Button>
                              )}
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => {
                                  setSelectedItem(alert);
                                  setShowDeleteDialog(true);
                                }}
                              >
                                <FiTrash2 className="h-4 w-4" />
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>

                {/* Bottom indicator for scroll */}
                {alerts.length > 8 && (
                  <div className="p-3 text-center border-t border-muted/30">
                    <p className="text-xs text-muted-foreground">
                      Showing {alerts.length} alerts • Scroll to see more
                    </p>
                  </div>
                )}
              </ScrollArea>

              {alerts.length === 0 && (
                <div className="text-center py-8">
                  <FiBell className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
                  <p className="text-muted-foreground">No system alerts</p>
                </div>
              )}
            </div>
          )}

          {/* Announcements Tab */}
          {activeTab === "announcements" && (
            <div className="space-y-4">
              <ScrollArea className="h-96 overflow-y-auto scrollbar-thin scrollbar-thumb-muted-foreground/20 scrollbar-track-transparent hover:scrollbar-thumb-muted-foreground/40">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Announcement</TableHead>
                      <TableHead>Type</TableHead>
                      <TableHead>Audience</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Date</TableHead>
                      <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {announcements.map((announcement) => {
                      const AnnouncementIcon =
                        ANNOUNCEMENT_ICONS[announcement.type];
                      return (
                        <TableRow key={announcement.id} className="hover:bg-muted/50">
                          <TableCell>
                            <div className="flex items-start space-x-3">
                              <AnnouncementIcon className="h-5 w-5 mt-1 text-muted-foreground" />
                              <div className="min-w-0 flex-1">
                                <p className="font-medium truncate">
                                  {announcement.title}
                                </p>
                                <p className="text-sm text-muted-foreground line-clamp-2">
                                  {announcement.message.length > 100
                                    ? `${announcement.message.substring(0, 100)}...`
                                    : announcement.message}
                                </p>
                              </div>
                            </div>
                          </TableCell>
                          <TableCell>
                            <Badge variant="outline">{announcement.type}</Badge>
                          </TableCell>
                          <TableCell>
                            <Badge variant="secondary">
                              {announcement.target_audience}
                            </Badge>
                          </TableCell>
                          <TableCell>
                            {announcement.sent ? (
                              <div>
                                <Badge
                                  variant="outline"
                                  className="text-green-600"
                                >
                                  Sent
                                </Badge>
                                {announcement.recipient_count && (
                                  <p className="text-xs text-muted-foreground mt-1">
                                    {announcement.recipient_count} recipients
                                  </p>
                                )}
                              </div>
                            ) : (
                              <Badge variant="secondary">Draft</Badge>
                            )}
                          </TableCell>
                          <TableCell className="text-sm">
                            {formatDate(announcement.created_at)}
                          </TableCell>
                          <TableCell className="text-right">
                            <div className="flex justify-end space-x-2">
                              {!announcement.sent && (
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onClick={() =>
                                    sendAnnouncement(announcement.id)
                                  }
                                >
                                  <FiSend className="h-4 w-4 mr-2" />
                                  Send
                                </Button>
                              )}
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => {
                                  setSelectedItem(announcement);
                                  setShowDeleteDialog(true);
                                }}
                              >
                                <FiTrash2 className="h-4 w-4" />
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>

                {/* Bottom indicator for scroll */}
                {announcements.length > 8 && (
                  <div className="p-3 text-center border-t border-muted/30">
                    <p className="text-xs text-muted-foreground">
                      Showing {announcements.length} announcements • Scroll to see more
                    </p>
                  </div>
                )}
              </ScrollArea>

              {announcements.length === 0 && (
                <div className="text-center py-8">
                  <FiMessageSquare className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
                  <p className="text-muted-foreground">No announcements</p>
                </div>
              )}
            </div>
          )}

          {/* Settings Tab */}
          {activeTab === "settings" && (
            <div className="space-y-6 max-w-2xl">
              {/* Notification Testing */}
              <div className="space-y-4">
                <h3 className="text-lg font-semibold">Real-time Notification Testing</h3>
                <NotificationTestButton />
                <UrgentNotificationTest />
              </div>

              <div className="space-y-4">
                <h3 className="text-lg font-semibold">Alert Thresholds</h3>

                <div className="grid grid-cols-1 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="failed-login-threshold">
                      Failed Login Attempts Threshold
                    </Label>
                    <Input
                      id="failed-login-threshold"
                      type="number"
                      value={settings.failed_login_threshold}
                      onChange={(e) =>
                        setSettings({
                          ...settings,
                          failed_login_threshold: parseInt(e.target.value),
                        })
                      }
                      min="3"
                      max="20"
                    />
                    <p className="text-sm text-muted-foreground">
                      Alert when a user exceeds this many failed login attempts
                    </p>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="large-upload-threshold">
                      Large Upload Threshold
                    </Label>
                    <Input
                      id="large-upload-threshold"
                      value={formatBytes(settings.large_upload_threshold)}
                      onChange={(e) => {
                        // Parse size like "100MB" back to bytes
                        const match = e.target.value.match(
                          /^(\d+(?:\.\d+)?)\s*(MB|GB)?$/i,
                        );
                        if (match) {
                          const value = parseFloat(match[1]);
                          const unit = (match[2] || "MB").toUpperCase();
                          const multipliers = {
                            MB: 1024 * 1024,
                            GB: 1024 * 1024 * 1024,
                          };
                          const bytes =
                            value *
                            multipliers[unit as keyof typeof multipliers];
                          setSettings({
                            ...settings,
                            large_upload_threshold: bytes,
                          });
                        }
                      }}
                    />
                    <p className="text-sm text-muted-foreground">
                      Alert when a user uploads a file larger than this size
                    </p>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="storage-warning-threshold">
                      Storage Warning Threshold (%)
                    </Label>
                    <Input
                      id="storage-warning-threshold"
                      type="number"
                      value={settings.storage_warning_threshold}
                      onChange={(e) =>
                        setSettings({
                          ...settings,
                          storage_warning_threshold: parseInt(e.target.value),
                        })
                      }
                      min="50"
                      max="95"
                    />
                    <p className="text-sm text-muted-foreground">
                      Alert when storage usage exceeds this percentage
                    </p>
                  </div>
                </div>
              </div>

              <div className="space-y-4">
                <h3 className="text-lg font-semibold">
                  Notification Preferences
                </h3>

                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <div className="space-y-0.5">
                      <Label>Email Alerts</Label>
                      <p className="text-sm text-muted-foreground">
                        Send critical alerts via email
                      </p>
                    </div>
                    <Switch
                      checked={settings.email_alerts_enabled}
                      onCheckedChange={(checked) =>
                        setSettings({
                          ...settings,
                          email_alerts_enabled: checked,
                        })
                      }
                    />
                  </div>

                  <div className="flex items-center justify-between">
                    <div className="space-y-0.5">
                      <Label>SMS Alerts</Label>
                      <p className="text-sm text-muted-foreground">
                        Send critical alerts via SMS
                      </p>
                    </div>
                    <Switch
                      checked={settings.sms_alerts_enabled}
                      onCheckedChange={(checked) =>
                        setSettings({
                          ...settings,
                          sms_alerts_enabled: checked,
                        })
                      }
                    />
                  </div>

                  <div className="flex items-center justify-between">
                    <div className="space-y-0.5">
                      <Label>Auto-resolve Alerts</Label>
                      <p className="text-sm text-muted-foreground">
                        Automatically resolve alerts after 24 hours
                      </p>
                    </div>
                    <Switch
                      checked={settings.auto_resolve_alerts}
                      onCheckedChange={(checked) =>
                        setSettings({
                          ...settings,
                          auto_resolve_alerts: checked,
                        })
                      }
                    />
                  </div>
                </div>
              </div>

              <div className="flex justify-end">
                <Button onClick={updateSettings}>Save Settings</Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Delete Confirmation Dialog */}
      <AlertDialog open={showDeleteDialog} onOpenChange={setShowDeleteDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Are you absolutely sure?</AlertDialogTitle>
            <AlertDialogDescription>
              This action cannot be undone. This will permanently delete the{" "}
              {selectedItem?.title || "item"}.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={deleteAlert}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};
