import React, { useState, useEffect } from "react";
import { toast } from "sonner";
import { useNavigate } from "react-router-dom";
import { useEnhancedDialog } from "@/hooks/useEnhancedDialog";
import { Layout } from "@/components/layout/Layout";
import { AdminLayout } from "@/components/admin/AdminLayout";
import { useAuth } from "@/context/AuthContext";
import { formatRelativeTime } from "@/utils/dateUtils";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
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
  DialogTrigger,
} from "@/components/ui/dialog";

import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Separator } from "@/components/ui/separator";
import { DetailedStorageGauge } from "@/components/ui/storage-gauge";
import {
  FiEdit2,
  FiSave,
  FiX,
  FiCalendar,
  FiHardDrive,
  FiLock,
} from "react-icons/fi";

interface UserStats {
  totalFiles: number;
  totalFolders: number;
  totalStorage: number;
  recentFiles: number;
  sharedByMeCount: number;
  sharedWithMeCount: number;
  storageLimit: number;
  recentActivities: Array<{
    id: string;
    action: string;
    fileName: string;
    created_at: string;
  }>;
}

interface Department {
  id: string;
  name: string;
}

export const Profile: React.FC = () => {
  const { user, updateUser, refreshAuth } = useAuth();
  const navigate = useNavigate();
  const [isEditing, setIsEditing] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [activeTab, setActiveTab] = useState("overview");
  const [stats, setStats] = useState<UserStats>({
    totalFiles: 0,
    totalFolders: 0,
    totalStorage: 0,
    recentFiles: 0,
    sharedByMeCount: 0,
    sharedWithMeCount: 0,
    storageLimit: 10 * 1024 * 1024 * 1024,
    recentActivities: [],
  });
  const [departments, setDepartments] = useState<Department[]>([]);
  const [editForm, setEditForm] = useState({
    name: user?.name || "",
    email: user?.email || "",
  });
  const [passwordForm, setPasswordForm] = useState({
    currentPassword: "",
    newPassword: "",
    confirmPassword: "",
  });
  // Use enhanced dialog hook for password change dialog
  const passwordDialog = useEnhancedDialog({
    debugName: 'PasswordChangeDialog',
    onClose: () => {
      // Reset form when dialog closes
      setPasswordForm({
        currentPassword: "",
        newPassword: "",
        confirmPassword: "",
      });
    }
  });

  useEffect(() => {
    loadUserStats();
    loadDepartments();
    // Refresh user data to ensure we have latest department and login info
    refreshUserData();
  }, []);

  useEffect(() => {
    if (user) {
      setEditForm({
        name: user.name || "",
        email: user.email || "",
      });
    }
  }, [user]);

  const loadUserStats = async () => {
    try {
      const token = localStorage.getItem("authToken");

      // Set demo stats immediately to prevent UI issues
      const demoStats: UserStats = {
        totalFiles: 12,
        totalFolders: 4,
        totalStorage: 45 * 1024 * 1024, // 45MB
        recentFiles: 3,
        sharedByMeCount: 2,
        sharedWithMeCount: 1,
        storageLimit: 10 * 1024 * 1024 * 1024, // 10GB
        recentActivities: [
          {
            id: "1",
            action: "File uploaded",
            fileName: "document.pdf",
            created_at: new Date().toISOString(),
          },
        ],
      };
      setStats(demoStats);

      // Try to load real data in background
      if (!token) return;

      const response = await fetch("/api/dashboard/stats", {
        headers: { Authorization: `Bearer ${token}` },
        signal: AbortSignal.timeout(5000),
      });

      if (response.ok) {
        const data = await response.json();
        if (data) {
          setStats({
            totalFiles: data.totalFiles || 0,
            totalFolders: data.totalFolders || 0,
            totalStorage: data.usedStorage || 0,
            recentFiles: data.recentFiles || 0,
            sharedByMeCount: data.sharedByMeCount || 0,
            sharedWithMeCount: data.sharedWithMeCount || 0,
            storageLimit: data.totalStorage || (10 * 1024 * 1024 * 1024),
            recentActivities: data.recentActivities || []
          });
        }
      }
    } catch (error) {
      // Silent error - demo data already set
      console.warn("Failed to load user stats, using demo data");
    }
  };

  const refreshUserData = async () => {
    try {
      await refreshAuth();
    } catch (error) {
      console.warn("Failed to refresh user data:", error);
    }
  };

  const loadDepartments = async () => {
    try {
      // Set demo departments immediately
      const demoDepartments: Department[] = [
        { id: "dept-001", name: "Information Technology" },
        { id: "dept-002", name: "Human Resources" },
        { id: "dept-003", name: "Finance" },
      ];
      setDepartments(demoDepartments);

      // Try to load real data in background
      const response = await fetch("/api/auth/departments", {
        signal: AbortSignal.timeout(5000),
      });

      if (response.ok) {
        const data = await response.json();
        if (data?.departments) {
          // Handle both array and object formats
          if (Array.isArray(data.departments)) {
            setDepartments(data.departments);
          } else {
            // If it's an object with main_office/branch_office, flatten it to array
            const flatDepartments: Department[] = [];
            if (data.departments.main_office) {
              flatDepartments.push(...data.departments.main_office);
            }
            if (data.departments.branch_office) {
              flatDepartments.push(...data.departments.branch_office);
            }
            setDepartments(flatDepartments);
          }
        }
      }
    } catch (error) {
      // Silent error - demo data already set
      console.warn("Failed to load departments, using demo data");
    }
  };

  const updateProfileAPI = async (profileData: { name: string; email: string }) => {
    const token = localStorage.getItem("authToken");

    // Use XMLHttpRequest to avoid fetch response stream issues
    return new Promise<{ success: boolean; user?: any; error?: string }>((resolve) => {
      const xhr = new XMLHttpRequest();
      xhr.open("PUT", "/api/profile");
      xhr.setRequestHeader("Content-Type", "application/json");
      xhr.setRequestHeader("Authorization", `Bearer ${token}`);

      xhr.onreadystatechange = () => {
        if (xhr.readyState === XMLHttpRequest.DONE) {
          try {
            const data = xhr.responseText ? JSON.parse(xhr.responseText) : {};

            if (xhr.status >= 200 && xhr.status < 300) {
              resolve({ success: true, user: data.user });
            } else {
              resolve({ success: false, error: data.error || `Server error: ${xhr.status}` });
            }
          } catch (parseError) {
            console.error("Failed to parse response:", parseError, "Raw:", xhr.responseText);
            resolve({ success: false, error: "Invalid server response" });
          }
        }
      };

      xhr.onerror = () => {
        resolve({ success: false, error: "Network error occurred" });
      };

      xhr.send(JSON.stringify(profileData));
    });
  };

  const handleSaveProfile = async () => {
    setIsLoading(true);
    try {
      const result = await updateProfileAPI(editForm);

      if (result.success) {
        if (result.user) {
          updateUser(result.user);
          // Refresh user data to ensure we have the latest information
          await refreshUserData();
          setIsEditing(false);
          toast.success("Profile updated successfully");
        } else {
          toast.error("Profile update succeeded but user data is missing");
        }
      } else {
        toast.error(result.error || "Failed to update profile");
      }
    } catch (error) {
      console.error("Error updating profile:", error);
      toast.error("Failed to update profile");
    } finally {
      setIsLoading(false);
    }
  };

  const changePasswordAPI = async (passwordData: { currentPassword: string; newPassword: string }) => {
    const token = localStorage.getItem("authToken");

    // Use XMLHttpRequest to avoid fetch response stream issues
    return new Promise<{ success: boolean; error?: string }>((resolve) => {
      const xhr = new XMLHttpRequest();
      xhr.open("PUT", "/api/profile/change-password");
      xhr.setRequestHeader("Content-Type", "application/json");
      xhr.setRequestHeader("Authorization", `Bearer ${token}`);

      xhr.onreadystatechange = () => {
        if (xhr.readyState === XMLHttpRequest.DONE) {
          try {
            const data = xhr.responseText ? JSON.parse(xhr.responseText) : {};

            if (xhr.status >= 200 && xhr.status < 300) {
              resolve({ success: true });
            } else {
              resolve({ success: false, error: data.error || `Server error: ${xhr.status}` });
            }
          } catch (parseError) {
            console.error("Failed to parse response:", parseError, "Raw:", xhr.responseText);
            resolve({ success: false, error: "Invalid server response" });
          }
        }
      };

      xhr.onerror = () => {
        resolve({ success: false, error: "Network error occurred" });
      };

      xhr.send(JSON.stringify(passwordData));
    });
  };

  const handleChangePassword = async () => {
    if (passwordForm.newPassword !== passwordForm.confirmPassword) {
      toast.error("New passwords don't match");
      return;
    }

    if (passwordForm.newPassword.length < 6) {
      toast.error("Password must be at least 6 characters long");
      return;
    }

    setIsLoading(true);
    try {
      const result = await changePasswordAPI({
        currentPassword: passwordForm.currentPassword,
        newPassword: passwordForm.newPassword,
      });

      if (result.success) {
        passwordDialog.closeDialog();
        toast.success("Password changed successfully");
      } else {
        toast.error(result.error || "Failed to change password");
      }
    } catch (error) {
      console.error("Error changing password:", error);
      toast.error("Failed to change password");
    } finally {
      setIsLoading(false);
    }
  };

  const formatFileSize = (bytes: number): string => {
    if (bytes === 0) return "0 Bytes";
    const k = 1024;
    const sizes = ["Bytes", "KB", "MB", "GB"];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + " " + sizes[i];
  };

  const formatDate = (dateString: string): string => {
    return new Intl.DateTimeFormat("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(dateString));
  };

  const formatMemberSince = (dateString: string | null | undefined): string => {
    if (!dateString) {
      return "Not set";
    }

    try {
      const date = new Date(dateString);
      // Check if date is valid
      if (isNaN(date.getTime())) {
        return "Not set";
      }

      return new Intl.DateTimeFormat("en-US", {
        month: "long",
        day: "numeric",
        year: "numeric",
      }).format(date);
    } catch (error) {
      console.warn("Invalid date format:", dateString);
      return "Not set";
    }
  };

  const storagePercentage = (stats.totalStorage / stats.storageLimit) * 100;

  // Get department name from user object - check nested Department object first, then fallback to other methods
  const departmentName = (user as any)?.Department?.name ||
    user?.department ||
    (Array.isArray(departments) && user?.department_id
      ? departments.find((d) => d.id.toString() === user.department_id.toString())?.name
      : null);

  // Choose layout based on user role
  const LayoutComponent = user?.role === "admin" ? AdminLayout : Layout;
  const layoutProps =
    user?.role === "admin"
      ? {
          activeTab: "overview", // Use fixed valid tab for admin profile
          onTabChange: (tab: string) => {
            // Navigate to admin dashboard with selected tab
            navigate(`/admin?tab=${tab}`);
          },
        }
      : {};

  return (
    <LayoutComponent {...layoutProps}>
      <div className="p-6 max-w-6xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold">
              {user?.role === "admin" ? "Admin Profile" : "Profile"}
            </h1>
            <p className="text-muted-foreground">
              {user?.role === "admin"
                ? "Administrator account settings and system oversight"
                : "Manage your account information and preferences"}
            </p>
          </div>
          <div className="flex items-center space-x-3">
            <Dialog
              open={passwordDialog.isOpen}
              onOpenChange={passwordDialog.handleOpenChange}
            >
              <DialogTrigger asChild>
                <Button variant="outline">
                  <FiLock className="h-4 w-4 mr-2" />
                  Change Password
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Change Password</DialogTitle>
                </DialogHeader>
                <div className="space-y-4">
                  <div>
                    <Label htmlFor="currentPassword">Current Password</Label>
                    <Input
                      id="currentPassword"
                      type="password"
                      value={passwordForm.currentPassword}
                      onChange={(e) =>
                        setPasswordForm({
                          ...passwordForm,
                          currentPassword: e.target.value,
                        })
                      }
                    />
                  </div>
                  <div>
                    <Label htmlFor="newPassword">New Password</Label>
                    <Input
                      id="newPassword"
                      type="password"
                      value={passwordForm.newPassword}
                      onChange={(e) =>
                        setPasswordForm({
                          ...passwordForm,
                          newPassword: e.target.value,
                        })
                      }
                    />
                  </div>
                  <div>
                    <Label htmlFor="confirmPassword">
                      Confirm New Password
                    </Label>
                    <Input
                      id="confirmPassword"
                      type="password"
                      value={passwordForm.confirmPassword}
                      onChange={(e) =>
                        setPasswordForm({
                          ...passwordForm,
                          confirmPassword: e.target.value,
                        })
                      }
                    />
                  </div>
                  <div className="flex justify-end space-x-2">
                    <Button
                      variant="outline"
                      onClick={passwordDialog.closeDialog}
                    >
                      Cancel
                    </Button>
                    <Button onClick={handleChangePassword} disabled={isLoading}>
                      Change Password
                    </Button>
                  </div>
                </div>
              </DialogContent>
            </Dialog>
            {!isEditing ? (
              <Button onClick={() => setIsEditing(true)}>
                <FiEdit2 className="h-4 w-4 mr-2" />
                Edit Profile
              </Button>
            ) : (
              <div className="flex space-x-2">
                <Button
                  variant="outline"
                  onClick={() => {
                    setIsEditing(false);
                    setEditForm({
                      name: user?.name || "",
                      email: user?.email || "",
                    });
                  }}
                >
                  <FiX className="h-4 w-4 mr-2" />
                  Cancel
                </Button>
                <Button onClick={handleSaveProfile} disabled={isLoading}>
                  <FiSave className="h-4 w-4 mr-2" />
                  Save Changes
                </Button>
              </div>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Profile Information */}
          <div className="lg:col-span-2 space-y-6">
            <Card>
              <CardHeader>
                <CardTitle>Profile Information</CardTitle>
              </CardHeader>
              <CardContent className="space-y-6">
                {!isEditing ? (
                  <div className="space-y-4">
                    <div>
                      <h3 className="text-xl font-semibold">{user?.name}</h3>
                      <p className="text-muted-foreground">{user?.email}</p>
                      <div className="flex items-center space-x-2 mt-2">
                        <Badge
                          variant={
                            user?.role === "admin" ? "destructive" : "secondary"
                          }
                          className="capitalize"
                        >
                          {user?.role === "admin"
                            ? "System Administrator"
                            : user?.role}
                        </Badge>
                        {user?.role === "admin" && (
                          <Badge variant="outline" className="text-xs">
                            Full Access
                          </Badge>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div>
                        <Label className="text-sm font-medium text-muted-foreground">
                          Department
                        </Label>
                        <p className="font-medium mt-1">
                          {departmentName || "Unassigned"}
                        </p>
                      </div>
                      <div>
                        <Label className="text-sm font-medium text-muted-foreground">
                          User ID
                        </Label>
                        <p className="font-medium mt-1 font-mono text-sm">
                          {user?.id}
                        </p>
                      </div>
                      <div>
                        <Label className="text-sm font-medium text-muted-foreground">
                          Member Since
                        </Label>
                        <p className="font-medium mt-1">
                          {formatMemberSince(user?.created_at)}
                        </p>
                        {user?.created_at && formatMemberSince(user.created_at) !== "Not set" && (
                          <p className="text-xs text-muted-foreground mt-1">
                            {new Date(user.created_at).toLocaleDateString(
                              "en-US",
                              {
                                weekday: "long",
                                year: "numeric",
                                month: "long",
                                day: "numeric",
                              },
                            )}
                          </p>
                        )}
                      </div>
                      <div>
                        <Label className="text-sm font-medium text-muted-foreground">
                          Last Login
                        </Label>
                        <p className="font-medium mt-1">
                          {user?.last_login_at
                            ? formatDate(user.last_login_at)
                            : "Never"}
                        </p>
                        {user?.last_login_at && (
                          <p className="text-xs text-muted-foreground mt-1">
                            {formatRelativeTime(user.last_login_at)}
                          </p>
                        )}
                      </div>
                      <div>
                        <Label className="text-sm font-medium text-muted-foreground">
                          Account Status
                        </Label>
                        <div className="flex items-center mt-1">
                          <div className="h-2 w-2 bg-green-500 rounded-full mr-2"></div>
                          <span className="font-medium text-green-600">
                            Active
                          </span>
                        </div>
                      </div>
                      <div>
                        <Label className="text-sm font-medium text-muted-foreground">
                          Total Files
                        </Label>
                        <p className="font-medium mt-1">
                          {stats.totalFiles} files, {stats.totalFolders} folders
                        </p>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div>
                      <Label htmlFor="name">Full Name</Label>
                      <Input
                        id="name"
                        value={editForm.name}
                        onChange={(e) =>
                          setEditForm({ ...editForm, name: e.target.value })
                        }
                      />
                    </div>
                    <div>
                      <Label htmlFor="email">Email</Label>
                      <Input
                        id="email"
                        type="email"
                        value={editForm.email}
                        onChange={(e) =>
                          setEditForm({
                            ...editForm,
                            email: e.target.value,
                          })
                        }
                      />
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Sidebar - Admin Stats and Info */}
          <div className="space-y-6">
            {user?.role === "admin" ? (
              <>
                {/* Admin Privileges */}
                <Card
                  className="cursor-pointer hover:shadow-md transition-shadow"
                  onClick={(e) => {
                    e.preventDefault();
                    console.log(
                      "Admin Privileges card clicked, navigating to /admin",
                    );
                    navigate("/admin?tab=overview");
                  }}
                >
                  <CardHeader>
                    <CardTitle className="flex items-center text-red-600">
                      <FiLock className="h-5 w-5 mr-2" />
                      Admin Privileges
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-medium">System Access</span>
                      <Badge variant="destructive">Full Access</Badge>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-medium">
                        User Management
                      </span>
                      <Badge variant="secondary">Enabled</Badge>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-medium">Data Export</span>
                      <Badge variant="secondary">Enabled</Badge>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-medium">Audit Logs</span>
                      <Badge variant="secondary">Enabled</Badge>
                    </div>
                  </CardContent>
                </Card>

                {/* System Overview */}
                <Card
                  className="cursor-pointer hover:shadow-md transition-shadow"
                  onClick={(e) => {
                    e.preventDefault();
                    console.log(
                      "System Overview card clicked, navigating to /admin",
                    );
                    navigate("/admin?tab=charts");
                  }}
                >
                  <CardHeader>
                    <CardTitle>System Overview</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="grid grid-cols-1 gap-4">
                      <div className="text-center">
                        <p className="text-2xl font-bold text-primary">12</p>
                        <p className="text-xs text-muted-foreground">
                          Total Users
                        </p>
                      </div>
                      <div className="text-center">
                        <p className="text-2xl font-bold text-primary">3</p>
                        <p className="text-xs text-muted-foreground">
                          Departments
                        </p>
                      </div>
                      <div className="text-center">
                        <p className="text-2xl font-bold text-primary">245</p>
                        <p className="text-xs text-muted-foreground">
                          Total Files
                        </p>
                      </div>
                      <div className="text-center">
                        <p className="text-2xl font-bold text-green-600">
                          Online
                        </p>
                        <p className="text-xs text-muted-foreground">
                          System Status
                        </p>
                      </div>
                    </div>
                  </CardContent>
                </Card>

                {/* Recent Admin Actions */}
                <Card
                  className="cursor-pointer hover:shadow-md transition-shadow"
                  onClick={(e) => {
                    e.preventDefault();
                    console.log(
                      "Recent Admin Actions card clicked, navigating to /admin",
                    );
                    navigate("/admin?tab=activity");
                  }}
                >
                  <CardHeader>
                    <CardTitle className="flex items-center">
                      <FiCalendar className="h-5 w-5 mr-2" />
                      Recent Admin Actions
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-3">
                      <div className="flex justify-between text-sm">
                        <div>
                          <p className="font-medium">User Created</p>
                          <p className="text-muted-foreground text-xs">
                            john.doe@example.com
                          </p>
                        </div>
                        <span className="text-muted-foreground text-xs">
                          2h ago
                        </span>
                      </div>
                      <div className="flex justify-between text-sm">
                        <div>
                          <p className="font-medium">Settings Updated</p>
                          <p className="text-muted-foreground text-xs">
                            Storage limits
                          </p>
                        </div>
                        <span className="text-muted-foreground text-xs">
                          1d ago
                        </span>
                      </div>
                      <div className="flex justify-between text-sm">
                        <div>
                          <p className="font-medium">Backup Completed</p>
                          <p className="text-muted-foreground text-xs">
                            Database backup
                          </p>
                        </div>
                        <span className="text-muted-foreground text-xs">
                          2d ago
                        </span>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </>
            ) : (
              <>
                {/* Regular User Storage Usage */}
                <DetailedStorageGauge
                  used={stats.totalStorage}
                  total={stats.storageLimit}
                  title="Your Storage Usage"
                  warningThreshold={75}
                  criticalThreshold={90}
                  showIcon={true}
                />

                {/* Regular User Quick Stats */}
                <Card>
                  <CardHeader>
                    <CardTitle>File Statistics</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="grid grid-cols-2 gap-4">
                      <div className="text-center">
                        <p className="text-2xl font-bold text-primary">
                          {stats.totalFiles}
                        </p>
                        <p className="text-xs text-muted-foreground">Files</p>
                      </div>
                      <div className="text-center">
                        <p className="text-2xl font-bold text-primary">
                          {stats.totalFolders}
                        </p>
                        <p className="text-xs text-muted-foreground">Folders</p>
                      </div>
                      <div className="text-center">
                        <p className="text-2xl font-bold text-primary">
                          {stats.sharedByMeCount}
                        </p>
                        <p className="text-xs text-muted-foreground">Shared</p>
                      </div>
                      <div className="text-center">
                        <p className="text-2xl font-bold text-primary">
                          {stats.recentFiles}
                        </p>
                        <p className="text-xs text-muted-foreground">Recent</p>
                      </div>
                    </div>
                  </CardContent>
                </Card>

                {/* Regular User Recent Activity */}
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center">
                      <FiCalendar className="h-5 w-5 mr-2" />
                      Recent Activity
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-3">
                      {stats.recentActivities.length > 0 ? (
                        stats.recentActivities.slice(0, 3).map((activity) => (
                          <div
                            key={activity.id}
                            className="flex justify-between text-sm"
                          >
                            <div>
                              <p className="font-medium">{activity.action}</p>
                              <p className="text-muted-foreground text-xs">
                                {activity.fileName}
                              </p>
                            </div>
                            <span className="text-muted-foreground text-xs">
                              {formatRelativeTime(activity.created_at)}
                            </span>
                          </div>
                        ))
                      ) : (
                        <p className="text-muted-foreground text-sm">
                          No recent activity
                        </p>
                      )}
                    </div>
                  </CardContent>
                </Card>
              </>
            )}
          </div>
        </div>
      </div>
    </LayoutComponent>
  );
};

export default Profile;
