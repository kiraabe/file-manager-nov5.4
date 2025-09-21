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
  FiHardDrive,
  FiUsers,
  FiHome,
  FiSearch,
  FiSettings,
  FiAlertTriangle,
  FiTrendingUp,
  FiPieChart,
} from "react-icons/fi";
import axios from "axios";
import { toast } from "sonner";
import { formatDate } from "@/utils/dateUtils";

interface StorageData {
  user_id: string;
  user_name: string;
  user_email: string;
  department: string;
  total_files: number;
  storage_used: number;
  storage_limit?: number;
  last_upload: string | null;
}

interface DepartmentStorage {
  department_id: string;
  department_name: string;
  user_count: number;
  total_storage: number;
  storage_limit?: number;
  file_count: number;
}

interface StorageSettings {
  default_user_limit: number;
  default_department_limit: number;
}

export const StorageMonitoring: React.FC = () => {
  const [userStorage, setUserStorage] = useState<StorageData[]>([]);
  const [departmentStorage, setDepartmentStorage] = useState<
    DepartmentStorage[]
  >([]);
  const [settings, setSettings] = useState<StorageSettings>({
    default_user_limit: 10 * 1024 * 1024 * 1024, // 10GB
    default_department_limit: 10 * 1024 * 1024 * 1024, // 10GB
  });
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [viewMode, setViewMode] = useState<"users" | "departments">("users");
  const [showSettingsDialog, setShowSettingsDialog] = useState(false);
  const [showLimitDialog, setShowLimitDialog] = useState(false);
  const [selectedItem, setSelectedItem] = useState<any>(null);
  const [newLimit, setNewLimit] = useState("");

  const fetchStorageData = async () => {
    try {
      setLoading(true);
      const token = localStorage.getItem("authToken");
      const [usersResponse, departmentsResponse, settingsResponse] =
        await Promise.all([
          axios.get("/api/admin/storage/users", {
            headers: { Authorization: `Bearer ${token}` },
          }),
          axios.get("/api/admin/storage/departments", {
            headers: { Authorization: `Bearer ${token}` },
          }),
          axios.get("/api/admin/storage/settings", {
            headers: { Authorization: `Bearer ${token}` },
          }),
        ]);

      setUserStorage(usersResponse.data);
      setDepartmentStorage(departmentsResponse.data);
      setSettings(settingsResponse.data);
    } catch (error) {
      console.error("Error fetching storage data:", error);
      toast.error("Failed to load storage data");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchStorageData();
  }, []);

  const formatBytes = (bytes: number) => {
    if (bytes === 0) return "0 Bytes";
    const k = 1024;
    const sizes = ["Bytes", "KB", "MB", "GB", "TB"];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + " " + sizes[i];
  };

  const parseStorageLimit = (limitStr: string): number => {
    const match = limitStr.match(/^(\d+(?:\.\d+)?)\s*(GB|MB|TB)?$/i);
    if (!match) return 0;

    const value = parseFloat(match[1]);
    const unit = (match[2] || "MB").toUpperCase();

    const multipliers = {
      MB: 1024 * 1024,
      GB: 1024 * 1024 * 1024,
      TB: 1024 * 1024 * 1024 * 1024,
    };

    return value * multipliers[unit as keyof typeof multipliers];
  };

  const updateStorageLimit = async () => {
    if (!selectedItem || !newLimit) return;

    try {
      const token = localStorage.getItem("authToken");
      const limitBytes = parseStorageLimit(newLimit);

      if (viewMode === "users") {
        await axios.patch(
          `/api/admin/users/${selectedItem.user_id}/storage-limit`,
          { storage_limit: limitBytes },
          { headers: { Authorization: `Bearer ${token}` } },
        );
      } else {
        await axios.patch(
          `/api/admin/departments/${selectedItem.department_id}/storage-limit`,
          { storage_limit: limitBytes },
          { headers: { Authorization: `Bearer ${token}` } },
        );
      }

      toast.success("Storage limit updated successfully");
      setShowLimitDialog(false);
      setSelectedItem(null);
      setNewLimit("");
      fetchStorageData();
    } catch (error: any) {
      toast.error(error.response?.data?.error || "Failed to update limit");
    }
  };

  const updateSettings = async () => {
    try {
      const token = localStorage.getItem("authToken");
      await axios.put("/api/admin/storage/settings", settings, {
        headers: { Authorization: `Bearer ${token}` },
      });
      toast.success("Storage settings updated successfully");
      setShowSettingsDialog(false);
    } catch (error: any) {
      toast.error(error.response?.data?.error || "Failed to update settings");
    }
  };

  const getUsageColor = (used: number, limit?: number) => {
    if (!limit) return "default";
    const percentage = (used / limit) * 100;
    if (percentage >= 90) return "destructive";
    if (percentage >= 75) return "secondary";
    return "default";
  };

  const getUsagePercentage = (used: number, limit?: number) => {
    if (!limit) return 0;
    return Math.min((used / limit) * 100, 100);
  };

  const filteredUsers = userStorage.filter(
    (user) =>
      user.user_name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      user.user_email.toLowerCase().includes(searchTerm.toLowerCase()) ||
      user.department.toLowerCase().includes(searchTerm.toLowerCase()),
  );

  const filteredDepartments = departmentStorage.filter((dept) =>
    dept.department_name.toLowerCase().includes(searchTerm.toLowerCase()),
  );

  const totalSystemStorage = userStorage.reduce(
    (total, user) => total + user.storage_used,
    0,
  );
  const highUsageUsers = userStorage.filter(
    (user) =>
      user.storage_limit &&
      getUsagePercentage(user.storage_used, user.storage_limit) >= 80,
  ).length;

  if (loading) {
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
      {/* Overview Cards */}
      <div className="grid gap-6 md:grid-cols-3">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">
              Total Storage Used
            </CardTitle>
            <FiHardDrive className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {formatBytes(totalSystemStorage)}
            </div>
            <p className="text-xs text-muted-foreground">
              Across all users and departments
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">High Usage</CardTitle>
            <FiAlertTriangle className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{highUsageUsers}</div>
            <p className="text-xs text-muted-foreground">
              Users above 80% storage limit
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Average Usage</CardTitle>
            <FiTrendingUp className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {formatBytes(
                userStorage.length > 0
                  ? totalSystemStorage / userStorage.length
                  : 0,
              )}
            </div>
            <p className="text-xs text-muted-foreground">Per user average</p>
          </CardContent>
        </Card>
      </div>

      {/* Main Storage Table */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle>Storage Monitoring</CardTitle>
              <p className="text-sm text-muted-foreground mt-1">
                Monitor and manage storage usage across users and departments
              </p>
            </div>
            <div className="flex space-x-2">
              <Dialog
                open={showSettingsDialog}
                onOpenChange={setShowSettingsDialog}
              >
                <DialogTrigger asChild>
                  <Button variant="outline">
                    <FiSettings className="h-4 w-4 mr-2" />
                    Settings
                  </Button>
                </DialogTrigger>
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle>Storage Settings</DialogTitle>
                    <DialogDescription>
                      Configure default storage limits and cleanup policies.
                    </DialogDescription>
                  </DialogHeader>
                  <div className="grid gap-4 py-4">
                    <div className="grid grid-cols-4 items-center gap-4">
                      <Label htmlFor="user-limit" className="text-right">
                        Default User Limit
                      </Label>
                      <Input
                        id="user-limit"
                        value={formatBytes(settings.default_user_limit)}
                        onChange={(e) => {
                          const bytes = parseStorageLimit(e.target.value);
                          setSettings({
                            ...settings,
                            default_user_limit: bytes,
                          });
                        }}
                        className="col-span-3"
                        placeholder="e.g., 1GB"
                      />
                    </div>
                    <div className="grid grid-cols-4 items-center gap-4">
                      <Label htmlFor="dept-limit" className="text-right">
                        Default Dept Limit
                      </Label>
                      <Input
                        id="dept-limit"
                        value={formatBytes(settings.default_department_limit)}
                        onChange={(e) => {
                          const bytes = parseStorageLimit(e.target.value);
                          setSettings({
                            ...settings,
                            default_department_limit: bytes,
                          });
                        }}
                        className="col-span-3"
                        placeholder="e.g., 10GB"
                      />
                    </div>
                  </div>
                  <DialogFooter>
                    <Button onClick={updateSettings}>Save Settings</Button>
                  </DialogFooter>
                </DialogContent>
              </Dialog>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {/* Controls */}
          <div className="flex flex-col sm:flex-row gap-4 mb-6">
            <div className="relative flex-1">
              <FiSearch className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder={
                  viewMode === "users"
                    ? "Search users..."
                    : "Search departments..."
                }
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-10"
              />
            </div>
            <Select value={viewMode} onValueChange={setViewMode as any}>
              <SelectTrigger className="w-48">
                <FiPieChart className="h-4 w-4 mr-2" />
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="users">
                  <FiUsers className="h-4 w-4 mr-2 inline" />
                  Users
                </SelectItem>
                <SelectItem value="departments">
                  <FiHome className="h-4 w-4 mr-2 inline" />
                  Departments
                </SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* Users Table */}
          {viewMode === "users" && (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>User</TableHead>
                  <TableHead>Department</TableHead>
                  <TableHead>Files</TableHead>
                  <TableHead>Storage Used</TableHead>
                  <TableHead>Limit</TableHead>
                  <TableHead>Usage</TableHead>
                  <TableHead>Last Upload</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredUsers.map((user) => (
                  <TableRow key={user.user_id}>
                    <TableCell>
                      <div>
                        <p className="font-medium">{user.user_name}</p>
                        <p className="text-sm text-muted-foreground">
                          {user.user_email}
                        </p>
                      </div>
                    </TableCell>
                    <TableCell>{user.department}</TableCell>
                    <TableCell>
                      <Badge variant="outline">{user.total_files} files</Badge>
                    </TableCell>
                    <TableCell>{formatBytes(user.storage_used)}</TableCell>
                    <TableCell>
                      {user.storage_limit
                        ? formatBytes(user.storage_limit)
                        : "No limit"}
                    </TableCell>
                    <TableCell>
                      {user.storage_limit && (
                        <div className="space-y-1">
                          <Progress
                            value={getUsagePercentage(
                              user.storage_used,
                              user.storage_limit,
                            )}
                            className="h-2"
                          />
                          <span className="text-xs text-muted-foreground">
                            {getUsagePercentage(
                              user.storage_used,
                              user.storage_limit,
                            ).toFixed(1)}
                            %
                          </span>
                        </div>
                      )}
                    </TableCell>
                    <TableCell>{formatDate(user.last_upload)}</TableCell>
                    <TableCell className="text-right">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setSelectedItem(user);
                          setNewLimit(
                            user.storage_limit
                              ? formatBytes(user.storage_limit)
                              : "",
                          );
                          setShowLimitDialog(true);
                        }}
                      >
                        Set Limit
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}

          {/* Departments Table */}
          {viewMode === "departments" && (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Department</TableHead>
                  <TableHead>Users</TableHead>
                  <TableHead>Files</TableHead>
                  <TableHead>Storage Used</TableHead>
                  <TableHead>Limit</TableHead>
                  <TableHead>Usage</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredDepartments.map((dept) => (
                  <TableRow key={dept.department_id}>
                    <TableCell>
                      <div className="flex items-center">
                        <FiHome className="h-4 w-4 mr-2 text-muted-foreground" />
                        <span className="font-medium">
                          {dept.department_name}
                        </span>
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline">{dept.user_count} users</Badge>
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline">{dept.file_count} files</Badge>
                    </TableCell>
                    <TableCell>{formatBytes(dept.total_storage)}</TableCell>
                    <TableCell>
                      {dept.storage_limit
                        ? formatBytes(dept.storage_limit)
                        : "No limit"}
                    </TableCell>
                    <TableCell>
                      {dept.storage_limit && (
                        <div className="space-y-1">
                          <Progress
                            value={getUsagePercentage(
                              dept.total_storage,
                              dept.storage_limit,
                            )}
                            className="h-2"
                          />
                          <span className="text-xs text-muted-foreground">
                            {getUsagePercentage(
                              dept.total_storage,
                              dept.storage_limit,
                            ).toFixed(1)}
                            %
                          </span>
                        </div>
                      )}
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setSelectedItem(dept);
                          setNewLimit(
                            dept.storage_limit
                              ? formatBytes(dept.storage_limit)
                              : "",
                          );
                          setShowLimitDialog(true);
                        }}
                      >
                        Set Limit
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {/* Set Limit Dialog */}
      <Dialog open={showLimitDialog} onOpenChange={setShowLimitDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Set Storage Limit</DialogTitle>
            <DialogDescription>
              Set a storage limit for{" "}
              {selectedItem?.user_name ||
                selectedItem?.department_name ||
                "this item"}
              .
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <div className="grid grid-cols-4 items-center gap-4">
              <Label htmlFor="storage-limit" className="text-right">
                Storage Limit
              </Label>
              <Input
                id="storage-limit"
                value={newLimit}
                onChange={(e) => setNewLimit(e.target.value)}
                className="col-span-3"
                placeholder="e.g., 5GB, 500MB, 1TB"
              />
            </div>
          </div>
          <DialogFooter>
            <Button onClick={updateStorageLimit} disabled={!newLimit.trim()}>
              Update Limit
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};
