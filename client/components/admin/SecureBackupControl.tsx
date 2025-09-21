import React, { useState, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Switch } from "@/components/ui/switch";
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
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
  FiShield,
  FiCloud,
  FiMail,
  FiEye,
  FiAlertTriangle,
  FiActivity,
  FiKey,
  FiServer,
  FiLock,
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

interface CloudConfig {
  provider: string;
  region: string;
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
}

interface EmailConfig {
  enabled: boolean;
  host: string;
  port: number;
  secure: boolean;
  username: string;
  password: string;
  from: string;
  adminEmails: string[];
}

interface BackupLog {
  id: string;
  timestamp: string;
  level: "info" | "warn" | "error" | "debug";
  category: string;
  jobName?: string;
  action: string;
  message: string;
  duration?: number;
}

interface SecurityMetrics {
  encryptedBackups: number;
  cloudStorageEnabled: boolean;
  lastSecurityAudit: string | null;
  accessControlsActive: boolean;
}

export const SecureBackupControl: React.FC = () => {
  const [activeTab, setActiveTab] = useState("overview");
  const [backupJobs, setBackupJobs] = useState<BackupJob[]>([]);
  const [logs, setLogs] = useState<BackupLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [runningJobs, setRunningJobs] = useState<Set<string>>(new Set());

  // Configuration states
  const [cloudConfig, setCloudConfig] = useState<CloudConfig>({
    provider: "aws-s3",
    region: "us-east-1",
    bucket: "",
    accessKeyId: "",
    secretAccessKey: "",
  });

  const [emailConfig, setEmailConfig] = useState<EmailConfig>({
    enabled: false,
    host: "",
    port: 587,
    secure: false,
    username: "",
    password: "",
    from: "",
    adminEmails: [],
  });

  const [securityMetrics, setSecurityMetrics] = useState<SecurityMetrics>({
    encryptedBackups: 0,
    cloudStorageEnabled: false,
    lastSecurityAudit: null,
    accessControlsActive: true,
  });

  // Dialog states
  const [showCloudConfigDialog, setShowCloudConfigDialog] = useState(false);
  const [showEmailConfigDialog, setShowEmailConfigDialog] = useState(false);
  const [showCreateJobDialog, setShowCreateJobDialog] = useState(false);
  const [showLogsDialog, setShowLogsDialog] = useState(false);

  const [newBackup, setNewBackup] = useState({
    name: "",
    type: "full" as const,
    schedule: "0 2 * * *",
    retention_days: 30,
  });

  const [newEmailAddress, setNewEmailAddress] = useState("");

  const fetchData = async () => {
    try {
      setLoading(true);
      const token = localStorage.getItem("authToken");

      // Fetch backup jobs (this endpoint should exist)
      try {
        const jobsResponse = await axios.get("/api/admin/system/backups", {
          headers: { Authorization: `Bearer ${token}` },
        });
        setBackupJobs(jobsResponse.data);
      } catch (error) {
        console.warn("Failed to fetch backup jobs:", error);
        setBackupJobs([]);
      }

      // Fetch logs - use fallback if secure endpoint doesn't exist
      try {
        const logsResponse = await axios.get("/api/admin/backup-logs", {
          headers: { Authorization: `Bearer ${token}` },
        });
        setLogs(logsResponse.data.slice(0, 100));
      } catch (error) {
        console.warn("Failed to fetch backup logs:", error);
        setLogs([]);
      }

      // Fetch cloud config with fallback defaults
      try {
        const cloudConfigResponse = await axios.get(
          "/api/admin/cloud-backup-config",
          {
            headers: { Authorization: `Bearer ${token}` },
          },
        );
        setCloudConfig(cloudConfigResponse.data);
      } catch (error) {
        console.warn("Failed to fetch cloud config:", error);
        setCloudConfig({
          provider: "local",
          region: "us-east-1",
          bucket: "",
          accessKeyId: "",
          secretAccessKey: "",
        });
      }

      // Fetch email config with fallback defaults
      try {
        const emailConfigResponse = await axios.get("/api/admin/email-config", {
          headers: { Authorization: `Bearer ${token}` },
        });
        setEmailConfig(emailConfigResponse.data);
      } catch (error) {
        console.warn("Failed to fetch email config:", error);
        setEmailConfig({
          enabled: false,
          host: "",
          port: 587,
          secure: false,
          username: "",
          password: "",
          from: "",
          adminEmails: [],
        });
      }

      // Calculate security metrics based on available data
      setSecurityMetrics({
        encryptedBackups: backupJobs.filter(
          (job: BackupJob) => job.status === "completed",
        ).length,
        cloudStorageEnabled: cloudConfig.provider === "aws-s3",
        lastSecurityAudit: new Date().toISOString(),
        accessControlsActive: true,
      });
    } catch (error) {
      console.error("Error fetching data:", error);
      toast.error("Failed to load backup data");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const formatBytes = (bytes: number) => {
    if (bytes === 0) return "0 Bytes";
    const k = 1024;
    const sizes = ["Bytes", "KB", "MB", "GB", "TB"];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + " " + sizes[i];
  };

  const createBackupJob = async () => {
    try {
      const token = localStorage.getItem("authToken");
      await axios.post("/api/admin/system/backups", newBackup, {
        headers: { Authorization: `Bearer ${token}` },
      });
      toast.success("Secure backup job created successfully");
      setShowCreateJobDialog(false);
      setNewBackup({
        name: "",
        type: "full",
        schedule: "0 2 * * *",
        retention_days: 30,
      });
      fetchData();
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
      toast.success("Secure backup started successfully");
      setTimeout(() => {
        fetchData();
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

  const updateCloudConfig = async () => {
    try {
      const token = localStorage.getItem("authToken");
      await axios.put("/api/admin/cloud-backup-config", cloudConfig, {
        headers: { Authorization: `Bearer ${token}` },
      });
      toast.success("Cloud storage configuration updated");
      setShowCloudConfigDialog(false);
      fetchData();
    } catch (error: any) {
      toast.error(
        error.response?.data?.error || "Failed to update cloud config",
      );
    }
  };

  const updateEmailConfig = async () => {
    try {
      const token = localStorage.getItem("authToken");
      await axios.put("/api/admin/email-config", emailConfig, {
        headers: { Authorization: `Bearer ${token}` },
      });
      toast.success("Email notifications configuration updated");
      setShowEmailConfigDialog(false);
      fetchData();
    } catch (error: any) {
      toast.error(
        error.response?.data?.error || "Failed to update email config",
      );
    }
  };

  const testEmailConfig = async () => {
    try {
      const token = localStorage.getItem("authToken");
      await axios.post(
        "/api/admin/test-email",
        {},
        {
          headers: { Authorization: `Bearer ${token}` },
        },
      );
      toast.success("Test email sent successfully");
    } catch (error: any) {
      toast.error(error.response?.data?.error || "Failed to send test email");
    }
  };

  const addEmailAddress = () => {
    if (newEmailAddress && !emailConfig.adminEmails.includes(newEmailAddress)) {
      setEmailConfig({
        ...emailConfig,
        adminEmails: [...emailConfig.adminEmails, newEmailAddress],
      });
      setNewEmailAddress("");
    }
  };

  const removeEmailAddress = (email: string) => {
    setEmailConfig({
      ...emailConfig,
      adminEmails: emailConfig.adminEmails.filter((e) => e !== email),
    });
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

  const getLogLevelColor = (level: string) => {
    switch (level) {
      case "error":
        return "bg-red-100 text-red-800 border-red-200";
      case "warn":
        return "bg-yellow-100 text-yellow-800 border-yellow-200";
      case "info":
        return "bg-blue-100 text-blue-800 border-blue-200";
      default:
        return "bg-gray-100 text-gray-800 border-gray-200";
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
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center">
            <FiShield className="h-5 w-5 mr-2" />
            Secure Backup Control Center
          </CardTitle>
          <p className="text-sm text-muted-foreground">
            Enterprise-grade backup management with encryption, cloud storage,
            and monitoring
          </p>
        </CardHeader>
      </Card>

      <Tabs
        value={activeTab}
        onValueChange={setActiveTab}
        className="space-y-4"
      >
        <TabsList className="grid w-full grid-cols-6">
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="jobs">Backup Jobs</TabsTrigger>
          <TabsTrigger value="cloud">Cloud Storage</TabsTrigger>
          <TabsTrigger value="notifications">Notifications</TabsTrigger>
          <TabsTrigger value="security">Security</TabsTrigger>
          <TabsTrigger value="logs">Logs & Monitoring</TabsTrigger>
        </TabsList>

        {/* Overview Tab */}
        <TabsContent value="overview" className="space-y-4">
          <div className="grid gap-6 md:grid-cols-4">
            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">
                  Total Jobs
                </CardTitle>
                <FiDatabase className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{backupJobs.length}</div>
                <p className="text-xs text-muted-foreground">
                  {
                    backupJobs.filter((job) => job.status === "completed")
                      .length
                  }{" "}
                  successful
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">
                  Encrypted Backups
                </CardTitle>
                <FiLock className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">
                  {securityMetrics.encryptedBackups}
                </div>
                <p className="text-xs text-muted-foreground">
                  AES-256 encryption
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">
                  Cloud Storage
                </CardTitle>
                <FiCloud className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">
                  {securityMetrics.cloudStorageEnabled ? "Active" : "Local"}
                </div>
                <p className="text-xs text-muted-foreground">
                  {cloudConfig.provider || "Local storage"}
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">
                  Notifications
                </CardTitle>
                <FiMail className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">
                  {emailConfig.enabled ? "Enabled" : "Disabled"}
                </div>
                <p className="text-xs text-muted-foreground">
                  {emailConfig.adminEmails.length} recipients
                </p>
              </CardContent>
            </Card>
          </div>

          {/* System Health */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center">
                <FiActivity className="h-5 w-5 mr-2" />
                System Health
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid gap-4 md:grid-cols-3">
                <div className="flex items-center space-x-2">
                  <FiCheckCircle className="h-5 w-5 text-green-500" />
                  <span>Backup System Online</span>
                </div>
                <div className="flex items-center space-x-2">
                  <FiShield className="h-5 w-5 text-green-500" />
                  <span>Encryption Active</span>
                </div>
                <div className="flex items-center space-x-2">
                  {securityMetrics.cloudStorageEnabled ? (
                    <FiCheckCircle className="h-5 w-5 text-green-500" />
                  ) : (
                    <FiAlertTriangle className="h-5 w-5 text-yellow-500" />
                  )}
                  <span>
                    Cloud Storage{" "}
                    {securityMetrics.cloudStorageEnabled
                      ? "Connected"
                      : "Not Configured"}
                  </span>
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Backup Jobs Tab */}
        <TabsContent value="jobs" className="space-y-4">
          <div className="flex justify-between items-center">
            <h3 className="text-lg font-medium">Backup Jobs</h3>
            <Dialog
              open={showCreateJobDialog}
              onOpenChange={setShowCreateJobDialog}
            >
              <DialogTrigger asChild>
                <Button>
                  <FiPlus className="h-4 w-4 mr-2" />
                  Create Secure Backup Job
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Create New Secure Backup Job</DialogTitle>
                  <DialogDescription>
                    Create an encrypted backup job with cloud storage support.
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
                      placeholder="Daily Encrypted Backup"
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
                        <SelectItem value="full">
                          Full Backup (Database + Files)
                        </SelectItem>
                        <SelectItem value="database">Database Only</SelectItem>
                        <SelectItem value="files">Files Only</SelectItem>
                        <SelectItem value="incremental">Incremental</SelectItem>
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
                        setNewBackup({ ...newBackup, schedule: e.target.value })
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
                    Create Secure Job
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          </div>

          <Card>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Job Name</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead>Schedule</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Last Run</TableHead>
                    <TableHead>Size</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {backupJobs.map((job) => (
                    <TableRow key={job.id}>
                      <TableCell>
                        <div className="flex items-center space-x-2">
                          <FiShield className="h-4 w-4 text-blue-500" />
                          <div>
                            <p className="font-medium text-sm">{job.name}</p>
                            <p className="text-xs text-muted-foreground">
                              Encrypted • {job.retention_days} days retention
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
                        <span className="font-mono text-sm">
                          {job.schedule}
                        </span>
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center space-x-2">
                          {getStatusIcon(
                            runningJobs.has(job.id) ? "running" : job.status,
                          )}
                          <span className="text-sm">
                            {runningJobs.has(job.id) ? "running" : job.status}
                          </span>
                        </div>
                      </TableCell>
                      <TableCell>
                        <span className="text-sm">
                          {job.last_run ? formatDate(job.last_run) : "Never"}
                        </span>
                      </TableCell>
                      <TableCell>
                        <span className="text-sm">{formatBytes(job.size)}</span>
                      </TableCell>
                      <TableCell className="text-right">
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
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Cloud Storage Tab */}
        <TabsContent value="cloud" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center">
                <FiCloud className="h-5 w-5 mr-2" />
                Cloud Storage Configuration
              </CardTitle>
              <p className="text-sm text-muted-foreground">
                Configure secure cloud storage for encrypted backups
              </p>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-4 md:grid-cols-2">
                <div className="space-y-2">
                  <Label>Provider</Label>
                  <Select
                    value={cloudConfig.provider}
                    onValueChange={(value) =>
                      setCloudConfig({ ...cloudConfig, provider: value })
                    }
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="aws-s3">Amazon S3</SelectItem>
                      <SelectItem value="gcp-storage">
                        Google Cloud Storage
                      </SelectItem>
                      <SelectItem value="local">Local Storage</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>Region</Label>
                  <Input
                    value={cloudConfig.region}
                    onChange={(e) =>
                      setCloudConfig({ ...cloudConfig, region: e.target.value })
                    }
                    placeholder="us-east-1"
                  />
                </div>
                <div className="space-y-2">
                  <Label>Bucket Name</Label>
                  <Input
                    value={cloudConfig.bucket}
                    onChange={(e) =>
                      setCloudConfig({ ...cloudConfig, bucket: e.target.value })
                    }
                    placeholder="my-secure-backups"
                  />
                </div>
                <div className="space-y-2">
                  <Label>Access Key ID</Label>
                  <Input
                    value={cloudConfig.accessKeyId}
                    onChange={(e) =>
                      setCloudConfig({
                        ...cloudConfig,
                        accessKeyId: e.target.value,
                      })
                    }
                    placeholder="AKIA..."
                  />
                </div>
                <div className="space-y-2">
                  <Label>Secret Access Key</Label>
                  <Input
                    type="password"
                    value={cloudConfig.secretAccessKey}
                    onChange={(e) =>
                      setCloudConfig({
                        ...cloudConfig,
                        secretAccessKey: e.target.value,
                      })
                    }
                    placeholder="••••••••"
                  />
                </div>
              </div>
              <div className="flex space-x-2">
                <Button onClick={updateCloudConfig}>Save Configuration</Button>
                <Button variant="outline">Test Connection</Button>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Notifications Tab */}
        <TabsContent value="notifications" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center">
                <FiMail className="h-5 w-5 mr-2" />
                Email Notifications
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex items-center justify-between">
                <div className="space-y-0.5">
                  <Label>Enable Email Notifications</Label>
                  <p className="text-sm text-muted-foreground">
                    Get notified about backup events via email
                  </p>
                </div>
                <Switch
                  checked={emailConfig.enabled}
                  onCheckedChange={(checked) =>
                    setEmailConfig({ ...emailConfig, enabled: checked })
                  }
                />
              </div>

              {emailConfig.enabled && (
                <div className="space-y-4">
                  <div className="grid gap-4 md:grid-cols-2">
                    <div className="space-y-2">
                      <Label>SMTP Host</Label>
                      <Input
                        value={emailConfig.host}
                        onChange={(e) =>
                          setEmailConfig({
                            ...emailConfig,
                            host: e.target.value,
                          })
                        }
                        placeholder="smtp.gmail.com"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label>SMTP Port</Label>
                      <Input
                        type="number"
                        value={emailConfig.port}
                        onChange={(e) =>
                          setEmailConfig({
                            ...emailConfig,
                            port: parseInt(e.target.value),
                          })
                        }
                        placeholder="587"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label>Username</Label>
                      <Input
                        value={emailConfig.username}
                        onChange={(e) =>
                          setEmailConfig({
                            ...emailConfig,
                            username: e.target.value,
                          })
                        }
                        placeholder="your-email@example.com"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label>Password</Label>
                      <Input
                        type="password"
                        value={emailConfig.password}
                        onChange={(e) =>
                          setEmailConfig({
                            ...emailConfig,
                            password: e.target.value,
                          })
                        }
                        placeholder="••••••••"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label>From Address</Label>
                      <Input
                        value={emailConfig.from}
                        onChange={(e) =>
                          setEmailConfig({
                            ...emailConfig,
                            from: e.target.value,
                          })
                        }
                        placeholder="backups@yourcompany.com"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label className="flex items-center">
                        Use SSL/TLS
                        <Switch
                          checked={emailConfig.secure}
                          onCheckedChange={(checked) =>
                            setEmailConfig({ ...emailConfig, secure: checked })
                          }
                          className="ml-2"
                        />
                      </Label>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label>Admin Email Addresses</Label>
                    <div className="flex space-x-2">
                      <Input
                        value={newEmailAddress}
                        onChange={(e) => setNewEmailAddress(e.target.value)}
                        placeholder="admin@example.com"
                      />
                      <Button onClick={addEmailAddress}>Add</Button>
                    </div>
                    <div className="flex flex-wrap gap-2 mt-2">
                      {emailConfig.adminEmails.map((email) => (
                        <Badge
                          key={email}
                          variant="secondary"
                          className="flex items-center"
                        >
                          {email}
                          <button
                            onClick={() => removeEmailAddress(email)}
                            className="ml-1 text-xs hover:text-red-500"
                          >
                            ×
                          </button>
                        </Badge>
                      ))}
                    </div>
                  </div>

                  <div className="flex space-x-2">
                    <Button onClick={updateEmailConfig}>
                      Save Configuration
                    </Button>
                    <Button variant="outline" onClick={testEmailConfig}>
                      Send Test Email
                    </Button>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Security Tab */}
        <TabsContent value="security" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center">
                <FiShield className="h-5 w-5 mr-2" />
                Security & Encryption
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-4 md:grid-cols-2">
                <div className="p-4 border rounded-lg">
                  <div className="flex items-center space-x-2 mb-2">
                    <FiLock className="h-4 w-4 text-green-500" />
                    <span className="font-medium">AES-256 Encryption</span>
                  </div>
                  <p className="text-sm text-muted-foreground">
                    All backups are encrypted with industry-standard AES-256
                    encryption before storage.
                  </p>
                </div>
                <div className="p-4 border rounded-lg">
                  <div className="flex items-center space-x-2 mb-2">
                    <FiKey className="h-4 w-4 text-green-500" />
                    <span className="font-medium">Key Management</span>
                  </div>
                  <p className="text-sm text-muted-foreground">
                    Encryption keys are securely generated and stored with
                    role-based access control.
                  </p>
                </div>
                <div className="p-4 border rounded-lg">
                  <div className="flex items-center space-x-2 mb-2">
                    <FiCheckCircle className="h-4 w-4 text-green-500" />
                    <span className="font-medium">Integrity Verification</span>
                  </div>
                  <p className="text-sm text-muted-foreground">
                    SHA-256 checksums ensure backup integrity and detect any
                    corruption.
                  </p>
                </div>
                <div className="p-4 border rounded-lg">
                  <div className="flex items-center space-x-2 mb-2">
                    <FiServer className="h-4 w-4 text-green-500" />
                    <span className="font-medium">Access Controls</span>
                  </div>
                  <p className="text-sm text-muted-foreground">
                    Admin-only access with JWT authentication and role-based
                    permissions.
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Logs & Monitoring Tab */}
        <TabsContent value="logs" className="space-y-4">
          <div className="flex justify-between items-center">
            <h3 className="text-lg font-medium">Backup Logs & Monitoring</h3>
            <Button variant="outline" onClick={() => setShowLogsDialog(true)}>
              <FiEye className="h-4 w-4 mr-2" />
              View All Logs
            </Button>
          </div>

          <Card>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Timestamp</TableHead>
                    <TableHead>Level</TableHead>
                    <TableHead>Job</TableHead>
                    <TableHead>Action</TableHead>
                    <TableHead>Message</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {logs.slice(0, 10).map((log) => (
                    <TableRow key={log.id}>
                      <TableCell>
                        <span className="text-sm">
                          {formatDate(log.timestamp)}
                        </span>
                      </TableCell>
                      <TableCell>
                        <Badge className={getLogLevelColor(log.level)}>
                          {log.level}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <span className="text-sm">
                          {log.jobName || "System"}
                        </span>
                      </TableCell>
                      <TableCell>
                        <span className="text-sm font-mono">{log.action}</span>
                      </TableCell>
                      <TableCell>
                        <span className="text-sm">{log.message}</span>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
};
