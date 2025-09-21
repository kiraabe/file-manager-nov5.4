import React, { useState, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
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
  FiDatabase,
  FiPlay,
  FiDownload,
  FiTrash2,
  FiCalendar,
  FiClock,
  FiHardDrive,
  FiCheckCircle,
  FiXCircle,
  FiLoader,
  FiPlus,
  FiRefreshCw,
  FiArchive,
  FiSettings,
} from "react-icons/fi";
import axios from "axios";
import { toast } from "sonner";
import { formatDate } from "@/utils/dateUtils";

interface BackupJob {
  id: string;
  name: string;
  type: "full" | "incremental" | "database" | "files";
  schedule: string;
  status: "pending" | "running" | "completed" | "failed";
  last_run: string | null;
  next_run: string | null;
  size: number;
  retention_days: number;
  created_at: string;
  updated_at: string;
}

interface BackupHistory {
  id: string;
  job_id: string;
  backup_type: string;
  file_path: string;
  file_size: number;
  status: "completed" | "failed";
  started_at: string;
  completed_at: string | null;
  error_message?: string;
}

interface BackupStats {
  totalJobs: number;
  activeJobs: number;
  totalBackups: number;
  totalSize: number;
  lastBackup: string | null;
}

export const BackupManagement: React.FC = () => {
  const [backupJobs, setBackupJobs] = useState<BackupJob[]>([]);
  const [backupHistory, setBackupHistory] = useState<BackupHistory[]>([]);
  const [backupStats, setBackupStats] = useState<BackupStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [showCreateDialog, setShowCreateDialog] = useState(false);
  const [showHistoryDialog, setShowHistoryDialog] = useState(false);
  const [selectedJobId, setSelectedJobId] = useState<string | null>(null);
  const [runningJobs, setRunningJobs] = useState<Set<string>>(new Set());

  const [newBackup, setNewBackup] = useState({
    name: "",
    type: "full" as const,
    schedule: "0 2 * * *",
    retention_days: 30,
  });

  const fetchBackupData = async () => {
    try {
      setLoading(true);
      const token = localStorage.getItem("authToken");
      const [jobsResponse, historyResponse, statsResponse] = await Promise.all([
        axios.get("/api/admin/system/backups", {
          headers: { Authorization: `Bearer ${token}` },
        }),
        axios.get("/api/admin/system/backup-history", {
          headers: { Authorization: `Bearer ${token}` },
        }),
        axios.get("/api/admin/system/backup-stats", {
          headers: { Authorization: `Bearer ${token}` },
        }),
      ]);

      setBackupJobs(jobsResponse.data);
      setBackupHistory(historyResponse.data);
      setBackupStats(statsResponse.data);
    } catch (error) {
      console.error("Error fetching backup data:", error);
      toast.error("Failed to load backup data");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchBackupData();
  }, []);

  const formatBytes = (bytes: number) => {
    if (bytes === 0) return "0 Bytes";
    const k = 1024;
    const sizes = ["Bytes", "KB", "MB", "GB", "TB"];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + " " + sizes[i];
  };

  const formatDuration = (seconds: number) => {
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const remainingSeconds = seconds % 60;

    if (hours > 0) {
      return `${hours}h ${minutes}m ${remainingSeconds}s`;
    } else if (minutes > 0) {
      return `${minutes}m ${remainingSeconds}s`;
    } else {
      return `${remainingSeconds}s`;
    }
  };

  const createBackupJob = async () => {
    try {
      const token = localStorage.getItem("authToken");
      await axios.post("/api/admin/system/backups", newBackup, {
        headers: { Authorization: `Bearer ${token}` },
      });
      toast.success("Backup job created successfully");
      setShowCreateDialog(false);
      setNewBackup({
        name: "",
        type: "full",
        schedule: "0 2 * * *",
        retention_days: 30,
      });
      fetchBackupData();
    } catch (error: any) {
      toast.error(error.response?.data?.error || "Failed to create backup job");
    }
  };

  const runBackupNow = async (jobId: string) => {
    try {
      setRunningJobs((prev) => new Set(prev).add(jobId));
      const token = localStorage.getItem("authToken");
      await axios.post(
        `/api/admin/system/backups/${jobId}/run`,
        {},
        { headers: { Authorization: `Bearer ${token}` } },
      );
      toast.success("Backup started successfully");

      // Refresh data after a short delay
      setTimeout(() => {
        fetchBackupData();
        setRunningJobs((prev) => {
          const newSet = new Set(prev);
          newSet.delete(jobId);
          return newSet;
        });
      }, 2000);
    } catch (error: any) {
      toast.error(error.response?.data?.error || "Failed to start backup");
      setRunningJobs((prev) => {
        const newSet = new Set(prev);
        newSet.delete(jobId);
        return newSet;
      });
    }
  };

  const deleteBackupJob = async (jobId: string) => {
    try {
      const token = localStorage.getItem("authToken");
      await axios.delete(`/api/admin/system/backups/${jobId}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      toast.success("Backup job deleted successfully");
      fetchBackupData();
    } catch (error: any) {
      toast.error(error.response?.data?.error || "Failed to delete backup job");
    }
  };

  const cleanupOldBackups = async () => {
    try {
      const token = localStorage.getItem("authToken");
      await axios.post(
        "/api/admin/system/backup-cleanup",
        {},
        { headers: { Authorization: `Bearer ${token}` } },
      );
      toast.success("Old backups cleaned up successfully");
      fetchBackupData();
    } catch (error: any) {
      toast.error(
        error.response?.data?.error || "Failed to cleanup old backups",
      );
    }
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case "completed":
        return <FiCheckCircle className="h-4 w-4 text-green-500" />;
      case "failed":
        return <FiXCircle className="h-4 w-4 text-red-500" />;
      case "running":
        return <FiLoader className="h-4 w-4 text-blue-500 animate-spin" />;
      default:
        return <FiClock className="h-4 w-4 text-gray-500" />;
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case "completed":
        return "bg-green-100 text-green-800 border-green-200";
      case "failed":
        return "bg-red-100 text-red-800 border-red-200";
      case "running":
        return "bg-blue-100 text-blue-800 border-blue-200";
      default:
        return "bg-gray-100 text-gray-800 border-gray-200";
    }
  };

  const getTypeIcon = (type: string) => {
    switch (type) {
      case "database":
        return <FiDatabase className="h-4 w-4" />;
      case "files":
        return <FiHardDrive className="h-4 w-4" />;
      case "full":
        return <FiArchive className="h-4 w-4" />;
      default:
        return <FiRefreshCw className="h-4 w-4" />;
    }
  };

  if (loading) {
    return (
      <Card>
        <CardContent className="p-6">
          <div className="animate-pulse space-y-4">
            <div className="h-4 bg-muted rounded w-1/4"></div>
            <div className="space-y-2">
              {Array.from({ length: 5 }).map((_, i) => (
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
      {/* Stats Cards */}
      {backupStats && (
        <div className="grid gap-6 md:grid-cols-4">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Total Jobs</CardTitle>
              <FiDatabase className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{backupStats.totalJobs}</div>
              <p className="text-xs text-muted-foreground">
                {backupStats.activeJobs} active
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">
                Total Backups
              </CardTitle>
              <FiArchive className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">
                {backupStats.totalBackups}
              </div>
              <p className="text-xs text-muted-foreground">
                Completed successfully
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">
                Storage Used
              </CardTitle>
              <FiHardDrive className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">
                {formatBytes(backupStats.totalSize)}
              </div>
              <p className="text-xs text-muted-foreground">
                Across all backups
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Last Backup</CardTitle>
              <FiClock className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">
                {backupStats.lastBackup
                  ? formatDate(backupStats.lastBackup)
                  : "Never"}
              </div>
              <p className="text-xs text-muted-foreground">
                Most recent completion
              </p>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Backup Jobs Management */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle>Backup Jobs</CardTitle>
              <p className="text-sm text-muted-foreground mt-1">
                Manage automated backup schedules and run manual backups
              </p>
            </div>
            <div className="flex space-x-2">
              <Button variant="outline" onClick={cleanupOldBackups}>
                <FiSettings className="h-4 w-4 mr-2" />
                Cleanup Old
              </Button>
              <Button
                variant="outline"
                onClick={() => setShowHistoryDialog(true)}
              >
                <FiClock className="h-4 w-4 mr-2" />
                History
              </Button>
              <Dialog
                open={showCreateDialog}
                onOpenChange={setShowCreateDialog}
              >
                <DialogTrigger asChild>
                  <Button>
                    <FiPlus className="h-4 w-4 mr-2" />
                    New Backup Job
                  </Button>
                </DialogTrigger>
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle>Create New Backup Job</DialogTitle>
                    <DialogDescription>
                      Schedule a new automated backup or create a one-time
                      backup.
                    </DialogDescription>
                  </DialogHeader>
                  <div className="grid gap-4 py-4">
                    <div className="grid grid-cols-4 items-center gap-4">
                      <Label htmlFor="backup-name" className="text-right">
                        Name
                      </Label>
                      <Input
                        id="backup-name"
                        value={newBackup.name}
                        onChange={(e) =>
                          setNewBackup({ ...newBackup, name: e.target.value })
                        }
                        className="col-span-3"
                        placeholder="Daily System Backup"
                      />
                    </div>
                    <div className="grid grid-cols-4 items-center gap-4">
                      <Label htmlFor="backup-type" className="text-right">
                        Type
                      </Label>
                      <Select
                        value={newBackup.type}
                        onValueChange={(value: any) =>
                          setNewBackup({ ...newBackup, type: value })
                        }
                      >
                        <SelectTrigger className="col-span-3">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="full">Full Backup</SelectItem>
                          <SelectItem value="database">
                            Database Only
                          </SelectItem>
                          <SelectItem value="files">Files Only</SelectItem>
                          <SelectItem value="incremental">
                            Incremental
                          </SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="grid grid-cols-4 items-center gap-4">
                      <Label htmlFor="backup-schedule" className="text-right">
                        Schedule
                      </Label>
                      <Input
                        id="backup-schedule"
                        value={newBackup.schedule}
                        onChange={(e) =>
                          setNewBackup({
                            ...newBackup,
                            schedule: e.target.value,
                          })
                        }
                        className="col-span-3"
                        placeholder="0 2 * * * (Daily at 2 AM)"
                      />
                    </div>
                    <div className="grid grid-cols-4 items-center gap-4">
                      <Label htmlFor="retention-days" className="text-right">
                        Retention (days)
                      </Label>
                      <Input
                        id="retention-days"
                        type="number"
                        value={newBackup.retention_days}
                        onChange={(e) =>
                          setNewBackup({
                            ...newBackup,
                            retention_days: parseInt(e.target.value),
                          })
                        }
                        className="col-span-3"
                        min="1"
                        max="365"
                      />
                    </div>
                  </div>
                  <DialogFooter>
                    <Button
                      onClick={createBackupJob}
                      disabled={!newBackup.name.trim()}
                    >
                      Create Backup Job
                    </Button>
                  </DialogFooter>
                </DialogContent>
              </Dialog>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Job Name</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>Schedule</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Last Run</TableHead>
                <TableHead>Next Run</TableHead>
                <TableHead>Size</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {backupJobs.map((job) => (
                <TableRow key={job.id}>
                  <TableCell>
                    <div className="flex items-center space-x-2">
                      {getTypeIcon(job.type)}
                      <div>
                        <p className="font-medium text-sm">{job.name}</p>
                        <p className="text-xs text-muted-foreground">
                          Retention: {job.retention_days} days
                        </p>
                      </div>
                    </div>
                  </TableCell>
                  <TableCell>
                    <Badge variant="outline" className="capitalize">
                      {job.type}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <span className="font-mono text-sm">{job.schedule}</span>
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center space-x-2">
                      {getStatusIcon(
                        runningJobs.has(job.id) ? "running" : job.status,
                      )}
                      <Badge
                        className={`${getStatusColor(runningJobs.has(job.id) ? "running" : job.status)} border-0`}
                      >
                        {runningJobs.has(job.id) ? "running" : job.status}
                      </Badge>
                    </div>
                  </TableCell>
                  <TableCell>
                    <span className="text-sm">
                      {job.last_run ? formatDate(job.last_run) : "Never"}
                    </span>
                  </TableCell>
                  <TableCell>
                    <span className="text-sm">
                      {job.next_run ? formatDate(job.next_run) : "—"}
                    </span>
                  </TableCell>
                  <TableCell>
                    <span className="text-sm">{formatBytes(job.size)}</span>
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex justify-end space-x-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => runBackupNow(job.id)}
                        disabled={runningJobs.has(job.id)}
                      >
                        {runningJobs.has(job.id) ? (
                          <FiLoader className="h-4 w-4 animate-spin" />
                        ) : (
                          <FiPlay className="h-4 w-4" />
                        )}
                      </Button>
                      <AlertDialog>
                        <AlertDialogTrigger asChild>
                          <Button variant="outline" size="sm">
                            <FiTrash2 className="h-4 w-4" />
                          </Button>
                        </AlertDialogTrigger>
                        <AlertDialogContent>
                          <AlertDialogHeader>
                            <AlertDialogTitle>
                              Delete Backup Job
                            </AlertDialogTitle>
                            <AlertDialogDescription>
                              Are you sure you want to delete "{job.name}"? This
                              action cannot be undone.
                            </AlertDialogDescription>
                          </AlertDialogHeader>
                          <AlertDialogFooter>
                            <AlertDialogCancel>Cancel</AlertDialogCancel>
                            <AlertDialogAction
                              onClick={() => deleteBackupJob(job.id)}
                            >
                              Delete
                            </AlertDialogAction>
                          </AlertDialogFooter>
                        </AlertDialogContent>
                      </AlertDialog>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* Backup History Dialog */}
      <Dialog open={showHistoryDialog} onOpenChange={setShowHistoryDialog}>
        <DialogContent className="max-w-4xl">
          <DialogHeader>
            <DialogTitle>Backup History</DialogTitle>
            <DialogDescription>
              View the history of all backup operations.
            </DialogDescription>
          </DialogHeader>
          <div className="max-h-96 overflow-y-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Job</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Started</TableHead>
                  <TableHead>Completed</TableHead>
                  <TableHead>Size</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {backupHistory.map((history) => (
                  <TableRow key={history.id}>
                    <TableCell>
                      {backupJobs.find((job) => job.id === history.job_id)
                        ?.name || "Unknown"}
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline" className="capitalize">
                        {history.backup_type}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center space-x-2">
                        {getStatusIcon(history.status)}
                        <Badge
                          className={`${getStatusColor(history.status)} border-0`}
                        >
                          {history.status}
                        </Badge>
                      </div>
                    </TableCell>
                    <TableCell>{formatDate(history.started_at)}</TableCell>
                    <TableCell>
                      {history.completed_at
                        ? formatDate(history.completed_at)
                        : "—"}
                    </TableCell>
                    <TableCell>{formatBytes(history.file_size)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          <DialogFooter>
            <Button onClick={() => setShowHistoryDialog(false)}>Close</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};
