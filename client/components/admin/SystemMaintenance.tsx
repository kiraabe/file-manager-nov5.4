import React, { useState, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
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
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import {
  FiServer,
  FiDatabase,
  FiHardDrive,
  FiRefreshCw,
  FiDownload,
  FiUpload,
  FiTrash2,
  FiPlay,
  FiPause,
  FiCheckCircle,
  FiXCircle,
  FiClock,
  FiSettings,
  FiActivity,
  FiAlertTriangle,
  FiTool,
  FiCalendar,
  FiZap,
} from "react-icons/fi";
import axios from "axios";
import { toast } from "sonner";
import { formatDateTime } from "@/utils/dateUtils";
import { BackupManagement } from "./BackupManagement";

interface SystemHealth {
  status: "healthy" | "warning" | "critical";
  uptime: number;
  cpu_usage: number;
  memory_usage: number;
  disk_usage: number;
  active_connections: number;
  last_backup: string | null;
  maintenance_mode: boolean;
}

interface BackupJob {
  id: string;
  name: string;
  type: "full" | "incremental" | "differential";
  schedule: string;
  status: "active" | "paused" | "failed";
  last_run: string | null;
  next_run: string | null;
  size: number;
  duration: number;
  retention_days: number;
  auto_cleanup: boolean;
}

interface MaintenanceTask {
  id: string;
  name: string;
  description: string;
  type: "cleanup" | "optimization" | "update" | "backup" | "security";
  status: "pending" | "running" | "completed" | "failed";
  scheduled_for: string | null;
  started_at: string | null;
  completed_at: string | null;
  progress: number;
  estimated_duration: number;
  created_by: string;
}

interface SystemMetrics {
  database_size: number;
  file_storage_size: number;
  log_files_size: number;
  temp_files_size: number;
  total_users: number;
  active_sessions: number;
  failed_jobs: number;
}

const HEALTH_STATUS_COLORS = {
  healthy: "text-green-600",
  warning: "text-yellow-600",
  critical: "text-red-600",
};

const TASK_TYPE_ICONS = {
  cleanup: FiTrash2,
  optimization: FiZap,
  update: FiRefreshCw,
  backup: FiDatabase,
  security: FiCheckCircle,
};

const STATUS_COLORS = {
  pending: "bg-gray-100 text-gray-800",
  running: "bg-blue-100 text-blue-800",
  completed: "bg-green-100 text-green-800",
  failed: "bg-red-100 text-red-800",
  active: "bg-green-100 text-green-800",
  paused: "bg-yellow-100 text-yellow-800",
};

export const SystemMaintenance: React.FC = () => {
  const [health, setHealth] = useState<SystemHealth | null>(null);
  const [backups, setBackups] = useState<BackupJob[]>([]);
  const [tasks, setTasks] = useState<MaintenanceTask[]>([]);
  const [metrics, setMetrics] = useState<SystemMetrics | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<
    "overview" | "backups" | "tasks" | "cleanup"
  >("overview");
  const [showBackupDialog, setShowBackupDialog] = useState(false);
  const [showTaskDialog, setShowTaskDialog] = useState(false);
  const [showMaintenanceDialog, setShowMaintenanceDialog] = useState(false);
  const [newBackup, setNewBackup] = useState({
    name: "",
    type: "full" as const,
    schedule: "",
    retention_days: 30,
  });
  const [newTask, setNewTask] = useState({
    name: "",
    description: "",
    type: "cleanup" as const,
    scheduled_for: "",
  });

  const fetchSystemData = async () => {
    try {
      setLoading(true);
      const token = localStorage.getItem("authToken");

      try {
        const [
          healthResponse,
          backupsResponse,
          tasksResponse,
          metricsResponse,
        ] = await Promise.all([
          axios.get("/api/admin/system/health", {
            headers: { Authorization: `Bearer ${token}` },
          }),
          axios.get("/api/admin/system/backups", {
            headers: { Authorization: `Bearer ${token}` },
          }),
          axios.get("/api/admin/system/maintenance-tasks", {
            headers: { Authorization: `Bearer ${token}` },
          }),
          axios.get("/api/admin/system/metrics", {
            headers: { Authorization: `Bearer ${token}` },
          }),
        ]);

        setHealth(healthResponse.data || null);
        setBackups(
          Array.isArray(backupsResponse.data) ? backupsResponse.data : [],
        );
        setTasks(Array.isArray(tasksResponse.data) ? tasksResponse.data : []);
        setMetrics(metricsResponse.data || null);
      } catch (apiError) {
        console.warn("System maintenance APIs not available");
        setHealth(null);
        setBackups([]);
        setTasks([]);
        setMetrics(null);
        toast.error("System maintenance requires server-side setup");
      }
    } catch (error) {
      console.error("Error fetching system data:", error);
      setHealth(null);
      setBackups([]);
      setTasks([]);
      setMetrics(null);
      toast.error("Admin features not available");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSystemData();
    // Auto-refresh every 30 seconds
    const interval = setInterval(fetchSystemData, 30000);
    return () => clearInterval(interval);
  }, []);

  const toggleMaintenanceMode = async () => {
    try {
      const token = localStorage.getItem("authToken");
      const newMode = !health?.maintenance_mode;
      await axios.post(
        "/api/admin/maintenance/toggle",
        {
          enable: newMode,
          message: newMode
            ? "System is currently under maintenance. Please check back later. We apologize for any inconvenience and appreciate your patience."
            : "",
        },
        { headers: { Authorization: `Bearer ${token}` } },
      );
      toast.success(
        `Maintenance mode ${health?.maintenance_mode ? "disabled" : "enabled"}`,
      );
      fetchSystemData();
    } catch (error: any) {
      toast.error(
        error.response?.data?.error || "Failed to toggle maintenance mode",
      );
    }
  };

  const createBackupJob = async () => {
    try {
      const token = localStorage.getItem("authToken");
      await axios.post("/api/admin/system/backups", newBackup, {
        headers: { Authorization: `Bearer ${token}` },
      });
      toast.success("Backup job created successfully");
      setShowBackupDialog(false);
      setNewBackup({
        name: "",
        type: "full",
        schedule: "",
        retention_days: 30,
      });
      fetchSystemData();
    } catch (error: any) {
      toast.error(error.response?.data?.error || "Failed to create backup job");
    }
  };

  const runBackupNow = async (backupId: string) => {
    try {
      const token = localStorage.getItem("authToken");
      await axios.post(
        `/api/admin/system/backups/${backupId}/run`,
        {},
        { headers: { Authorization: `Bearer ${token}` } },
      );
      toast.success("Backup started successfully");
      fetchSystemData();
    } catch (error: any) {
      toast.error(error.response?.data?.error || "Failed to start backup");
    }
  };

  const createMaintenanceTask = async () => {
    try {
      const token = localStorage.getItem("authToken");
      await axios.post("/api/admin/system/maintenance-tasks", newTask, {
        headers: { Authorization: `Bearer ${token}` },
      });
      toast.success("Maintenance task scheduled successfully");
      setShowTaskDialog(false);
      setNewTask({
        name: "",
        description: "",
        type: "cleanup",
        scheduled_for: "",
      });
      fetchSystemData();
    } catch (error: any) {
      toast.error(
        error.response?.data?.error || "Failed to schedule maintenance task",
      );
    }
  };

  const runSystemCleanup = async (type: string) => {
    try {
      const token = localStorage.getItem("authToken");
      await axios.post(
        "/api/admin/system/cleanup",
        { type },
        { headers: { Authorization: `Bearer ${token}` } },
      );
      toast.success(`${type} cleanup started successfully`);
      fetchSystemData();
    } catch (error: any) {
      toast.error(
        error.response?.data?.error || `Failed to start ${type} cleanup`,
      );
    }
  };

  const formatBytes = (bytes: number) => {
    if (bytes === 0) return "0 Bytes";
    const k = 1024;
    const sizes = ["Bytes", "KB", "MB", "GB", "TB"];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + " " + sizes[i];
  };

  const formatUptime = (seconds: number) => {
    const days = Math.floor(seconds / 86400);
    const hours = Math.floor((seconds % 86400) / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    return `${days}d ${hours}h ${minutes}m`;
  };

  const formatTimestamp = (timestamp: string) => {
    return formatDateTime(timestamp);
  };

  if (loading) {
    return (
      <Card>
        <CardContent className="p-6">
          <div className="animate-pulse space-y-4">
            <div className="h-4 bg-muted rounded w-1/4"></div>
            <div className="grid grid-cols-3 gap-4">
              {Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="h-32 bg-muted rounded"></div>
              ))}
            </div>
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
          <h2 className="text-2xl font-bold">System Maintenance</h2>
          <p className="text-muted-foreground">
            Monitor system health and manage maintenance operations
          </p>
        </div>
        <div className="flex space-x-2">
          {health && (
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button
                  variant={health.maintenance_mode ? "destructive" : "outline"}
                >
                  <FiTool className="h-4 w-4 mr-2" />
                  {health.maintenance_mode
                    ? "Disable Maintenance"
                    : "Enable Maintenance"}
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>
                    {health.maintenance_mode
                      ? "Disable Maintenance Mode"
                      : "Enable Maintenance Mode"}
                  </AlertDialogTitle>
                  <AlertDialogDescription>
                    {health.maintenance_mode
                      ? "This will allow users to access the system normally."
                      : "This will temporarily prevent users from accessing the system. Use this for critical maintenance operations."}
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Cancel</AlertDialogCancel>
                  <AlertDialogAction onClick={toggleMaintenanceMode}>
                    {health.maintenance_mode ? "Disable" : "Enable"}
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          )}
        </div>
      </div>

      {/* System Health Overview */}
      {health && (
        <div className="grid gap-6 md:grid-cols-3">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">
                System Status
              </CardTitle>
              <FiServer
                className={`h-4 w-4 ${HEALTH_STATUS_COLORS[health.status]}`}
              />
            </CardHeader>
            <CardContent>
              <div
                className={`text-2xl font-bold capitalize ${HEALTH_STATUS_COLORS[health.status]}`}
              >
                {health.status}
              </div>
              <p className="text-xs text-muted-foreground">
                Uptime: {formatUptime(health.uptime)}
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">
                Resource Usage
              </CardTitle>
              <FiActivity className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="space-y-2">
                <div className="flex justify-between text-sm">
                  <span>CPU</span>
                  <span>{health.cpu_usage}%</span>
                </div>
                <Progress value={health.cpu_usage} className="h-2" />
                <div className="flex justify-between text-sm">
                  <span>Memory</span>
                  <span>{health.memory_usage}%</span>
                </div>
                <Progress value={health.memory_usage} className="h-2" />
                <div className="flex justify-between text-sm">
                  <span>Disk</span>
                  <span>{health.disk_usage}%</span>
                </div>
                <Progress value={health.disk_usage} className="h-2" />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Last Backup</CardTitle>
              <FiDatabase className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">
                {health.last_backup
                  ? formatTimestamp(health.last_backup)
                  : "Never"}
              </div>
              <p className="text-xs text-muted-foreground">
                {health.active_connections} active connections
              </p>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Tab Navigation */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle>Maintenance Dashboard</CardTitle>
              <p className="text-sm text-muted-foreground mt-1">
                Manage backups, maintenance tasks, and system cleanup
              </p>
            </div>
            <Select
              value={activeTab}
              onValueChange={(value: any) => setActiveTab(value)}
            >
              <SelectTrigger className="w-48">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="overview">Overview</SelectItem>
                <SelectItem value="backups">Backup Management</SelectItem>
                <SelectItem value="tasks">Maintenance Tasks</SelectItem>
                <SelectItem value="cleanup">System Cleanup</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardHeader>
        <CardContent>
          {/* Overview Tab */}
          {activeTab === "overview" && metrics && (
            <div className="space-y-6">
              <div className="grid gap-6 md:grid-cols-4">
                <Card>
                  <CardContent className="p-4">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-sm font-medium">Database Size</p>
                        <p className="text-2xl font-bold">
                          {formatBytes(metrics.database_size)}
                        </p>
                      </div>
                      <FiDatabase className="h-8 w-8 text-blue-500" />
                    </div>
                  </CardContent>
                </Card>

                <Card>
                  <CardContent className="p-4">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-sm font-medium">File Storage</p>
                        <p className="text-2xl font-bold">
                          {formatBytes(metrics.file_storage_size)}
                        </p>
                      </div>
                      <FiHardDrive className="h-8 w-8 text-green-500" />
                    </div>
                  </CardContent>
                </Card>

                <Card>
                  <CardContent className="p-4">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-sm font-medium">Log Files</p>
                        <p className="text-2xl font-bold">
                          {formatBytes(metrics.log_files_size)}
                        </p>
                      </div>
                      <FiActivity className="h-8 w-8 text-orange-500" />
                    </div>
                  </CardContent>
                </Card>

                <Card>
                  <CardContent className="p-4">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-sm font-medium">Temp Files</p>
                        <p className="text-2xl font-bold">
                          {formatBytes(metrics.temp_files_size)}
                        </p>
                      </div>
                      <FiTrash2 className="h-8 w-8 text-red-500" />
                    </div>
                  </CardContent>
                </Card>
              </div>

              <div>
                <h3 className="text-lg font-semibold mb-4">Recent Tasks</h3>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Task</TableHead>
                      <TableHead>Type</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Progress</TableHead>
                      <TableHead>Started</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {tasks.slice(0, 5).map((task) => {
                      const TaskIcon = TASK_TYPE_ICONS[task.type];
                      return (
                        <TableRow key={task.id}>
                          <TableCell>
                            <div className="flex items-center space-x-2">
                              <TaskIcon className="h-4 w-4 text-muted-foreground" />
                              <div>
                                <p className="font-medium text-sm">
                                  {task.name}
                                </p>
                                <p className="text-xs text-muted-foreground">
                                  {task.description}
                                </p>
                              </div>
                            </div>
                          </TableCell>
                          <TableCell>
                            <Badge variant="outline">{task.type}</Badge>
                          </TableCell>
                          <TableCell>
                            <Badge
                              className={`${STATUS_COLORS[task.status]} border-0`}
                            >
                              {task.status}
                            </Badge>
                          </TableCell>
                          <TableCell>
                            {task.status === "running" && (
                              <div className="space-y-1">
                                <Progress
                                  value={task.progress}
                                  className="h-2"
                                />
                                <span className="text-xs text-muted-foreground">
                                  {task.progress}%
                                </span>
                              </div>
                            )}
                          </TableCell>
                          <TableCell>
                            <span className="text-sm">
                              {task.started_at
                                ? formatTimestamp(task.started_at)
                                : "—"}
                            </span>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
            </div>
          )}

          {/* Backups Tab */}
          {activeTab === "backups" && <BackupManagement />}

          {/* Tasks Tab */}
          {activeTab === "tasks" && (
            <div className="space-y-4">
              <div className="flex justify-end">
                <Dialog open={showTaskDialog} onOpenChange={setShowTaskDialog}>
                  <DialogTrigger asChild>
                    <Button>
                      <FiCalendar className="h-4 w-4 mr-2" />
                      Schedule Task
                    </Button>
                  </DialogTrigger>
                  <DialogContent>
                    <DialogHeader>
                      <DialogTitle>Schedule Maintenance Task</DialogTitle>
                      <DialogDescription>
                        Schedule a maintenance task to run at a specific time.
                      </DialogDescription>
                    </DialogHeader>
                    <div className="grid gap-4 py-4">
                      <div className="grid grid-cols-4 items-center gap-4">
                        <Label htmlFor="task-name" className="text-right">
                          Name
                        </Label>
                        <Input
                          id="task-name"
                          value={newTask.name}
                          onChange={(e) =>
                            setNewTask({ ...newTask, name: e.target.value })
                          }
                          className="col-span-3"
                          placeholder="Weekly Log Cleanup"
                        />
                      </div>
                      <div className="grid grid-cols-4 items-start gap-4">
                        <Label
                          htmlFor="task-description"
                          className="text-right"
                        >
                          Description
                        </Label>
                        <Textarea
                          id="task-description"
                          value={newTask.description}
                          onChange={(e) =>
                            setNewTask({
                              ...newTask,
                              description: e.target.value,
                            })
                          }
                          className="col-span-3"
                          rows={3}
                          placeholder="Remove log files older than 30 days"
                        />
                      </div>
                      <div className="grid grid-cols-4 items-center gap-4">
                        <Label htmlFor="task-type" className="text-right">
                          Type
                        </Label>
                        <Select
                          value={newTask.type}
                          onValueChange={(value: any) =>
                            setNewTask({ ...newTask, type: value })
                          }
                        >
                          <SelectTrigger className="col-span-3">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="cleanup">Cleanup</SelectItem>
                            <SelectItem value="optimization">
                              Optimization
                            </SelectItem>
                            <SelectItem value="update">Update</SelectItem>
                            <SelectItem value="backup">Backup</SelectItem>
                            <SelectItem value="security">Security</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="grid grid-cols-4 items-center gap-4">
                        <Label htmlFor="task-schedule" className="text-right">
                          Scheduled For
                        </Label>
                        <Input
                          id="task-schedule"
                          type="datetime-local"
                          value={newTask.scheduled_for}
                          onChange={(e) =>
                            setNewTask({
                              ...newTask,
                              scheduled_for: e.target.value,
                            })
                          }
                          className="col-span-3"
                        />
                      </div>
                    </div>
                    <DialogFooter>
                      <Button
                        onClick={createMaintenanceTask}
                        disabled={!newTask.name.trim()}
                      >
                        Schedule Task
                      </Button>
                    </DialogFooter>
                  </DialogContent>
                </Dialog>
              </div>

              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Task</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Progress</TableHead>
                    <TableHead>Scheduled</TableHead>
                    <TableHead>Created By</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {tasks.map((task) => {
                    const TaskIcon = TASK_TYPE_ICONS[task.type];
                    return (
                      <TableRow key={task.id}>
                        <TableCell>
                          <div className="flex items-center space-x-2">
                            <TaskIcon className="h-4 w-4 text-muted-foreground" />
                            <div>
                              <p className="font-medium text-sm">{task.name}</p>
                              <p className="text-xs text-muted-foreground">
                                {task.description}
                              </p>
                            </div>
                          </div>
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline">{task.type}</Badge>
                        </TableCell>
                        <TableCell>
                          <Badge
                            className={`${STATUS_COLORS[task.status]} border-0`}
                          >
                            {task.status}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          {task.status === "running" && (
                            <div className="space-y-1">
                              <Progress value={task.progress} className="h-2" />
                              <span className="text-xs text-muted-foreground">
                                {task.progress}%
                              </span>
                            </div>
                          )}
                        </TableCell>
                        <TableCell>
                          <span className="text-sm">
                            {task.scheduled_for
                              ? formatTimestamp(task.scheduled_for)
                              : "Immediate"}
                          </span>
                        </TableCell>
                        <TableCell>
                          <span className="text-sm">{task.created_by}</span>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}

          {/* Cleanup Tab */}
          {activeTab === "cleanup" && (
            <div className="space-y-6">
              <div className="grid gap-6 md:grid-cols-2">
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center">
                      <FiTrash2 className="h-5 w-5 mr-2" />
                      Log Files Cleanup
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <p className="text-sm text-muted-foreground mb-4">
                      Remove old log files to free up disk space.
                    </p>
                    <Button
                      onClick={() => runSystemCleanup("logs")}
                      variant="outline"
                      className="w-full"
                    >
                      Clean Log Files
                    </Button>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center">
                      <FiRefreshCw className="h-5 w-5 mr-2" />
                      Temporary Files
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <p className="text-sm text-muted-foreground mb-4">
                      Remove temporary files and caches.
                    </p>
                    <Button
                      onClick={() => runSystemCleanup("temp")}
                      variant="outline"
                      className="w-full"
                    >
                      Clean Temp Files
                    </Button>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center">
                      <FiDatabase className="h-5 w-5 mr-2" />
                      Database Optimization
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <p className="text-sm text-muted-foreground mb-4">
                      Optimize database tables and indexes.
                    </p>
                    <Button
                      onClick={() => runSystemCleanup("database")}
                      variant="outline"
                      className="w-full"
                    >
                      Optimize Database
                    </Button>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center">
                      <FiHardDrive className="h-5 w-5 mr-2" />
                      Orphaned Files
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <p className="text-sm text-muted-foreground mb-4">
                      Remove files without database references.
                    </p>
                    <Button
                      onClick={() => runSystemCleanup("orphaned")}
                      variant="outline"
                      className="w-full"
                    >
                      Clean Orphaned Files
                    </Button>
                  </CardContent>
                </Card>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
};
