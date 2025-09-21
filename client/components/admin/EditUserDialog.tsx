import React, { useState, useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Textarea } from "@/components/ui/textarea";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { HierarchicalDepartmentSelect } from "@/components/ui/hierarchical-department-select";
import {
  FiUser,
  FiMail,
  FiHome,
  FiShield,
  FiCalendar,
  FiClock,
  FiKey,
  FiInfo,
  FiSave,
  FiAlertTriangle,
} from "react-icons/fi";
import { toast } from "sonner";
import axios from "axios";
import { formatAdminDate } from "@/utils/dateUtils";
import { forceCleanupDialogs } from "@/utils/dialogCleanup";
import { downloadUserCredentials } from "@/utils/credentialsDownload";

interface User {
  id: string;
  name: string;
  email: string;
  department: string;
  office_type: "main_office" | "branch_office" | "admin";
  department_id: string;
  role: "admin" | "user";
  status: "active" | "suspended";
  created_at: string;
  last_login_at: string | null;
}



interface EditUserDialogProps {
  user: User | null;
  isOpen: boolean;
  onClose: () => void;
  onUserUpdated: () => void;
  onEditSuccess?: (user: any, changes: string[]) => void;
}

interface EditUserData {
  name: string;
  email: string;
  department_id: string;
  role: "admin" | "user";
  status: "active" | "suspended";
}

export const EditUserDialog: React.FC<EditUserDialogProps> = ({
  user,
  isOpen,
  onClose,
  onUserUpdated,
  onEditSuccess,
}) => {
  const [editData, setEditData] = useState<EditUserData>({
    name: "",
    email: "",
    department_id: "",
    role: "user",
    status: "active",
  });
  const [loading, setLoading] = useState(false);
  const [hasChanges, setHasChanges] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const mountedRef = useRef(true);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      mountedRef.current = false;
    };
  }, []);

  // Safe setState to prevent updates after unmount
  const safeSetLoading = (value: boolean) => {
    if (mountedRef.current) {
      setLoading(value);
    }
  };

  const safeSetErrors = (value: Record<string, string>) => {
    if (mountedRef.current) {
      setErrors(value);
    }
  };

  // Reset form when user changes
  useEffect(() => {
    if (user) {
      const initialData = {
        name: user.name,
        email: user.email,
        department_id: user.department_id,
        role: user.role,
        status: user.status,
      };
      setEditData(initialData);
      setHasChanges(false);
      setErrors({});
    }
  }, [user]);

  // Check for changes
  useEffect(() => {
    if (!user) return;

    const hasChangesNow =
      editData.name !== user.name ||
      editData.email !== user.email ||
      editData.department_id !== user.department_id ||
      editData.role !== user.role ||
      editData.status !== user.status;

    setHasChanges(hasChangesNow);
  }, [editData, user]);

  const validateForm = (): boolean => {
    const newErrors: Record<string, string> = {};

    if (!editData.name.trim()) {
      newErrors.name = "Name is required";
    }

    if (!editData.email.trim()) {
      newErrors.email = "Email is required";
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(editData.email)) {
      newErrors.email = "Invalid email format";
    }

    if (!editData.department_id) {
      newErrors.department_id = "Department is required";
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const getChanges = (): string[] => {
    if (!user) return [];

    const changes: string[] = [];

    if (editData.name !== user.name) {
      changes.push(`Name changed from "${user.name}" to "${editData.name}"`);
    }
    if (editData.email !== user.email) {
      changes.push(`Email changed from "${user.email}" to "${editData.email}"`);
    }
    if (editData.department_id !== user.department_id) {
      changes.push(`Department changed from "${user.department || 'Unknown'}" to "New Department"`);
    }
    if (editData.role !== user.role) {
      changes.push(`Role changed from "${user.role}" to "${editData.role}"`);
    }
    if (editData.status !== user.status) {
      changes.push(
        `Status changed from "${user.status}" to "${editData.status}"`,
      );
    }

    return changes;
  };

  const handleSave = async () => {
    if (!user || !validateForm()) {
      return;
    }

    // Create abort controller for request timeout
    const abortController = new AbortController();
    const timeoutId = setTimeout(() => {
      abortController.abort();
    }, 10000); // 10 second timeout

    try {
      safeSetLoading(true);
      const token = localStorage.getItem("authToken");
      const changes = getChanges();

      const response = await axios.put(
        `/api/admin/users/${user.id}`,
        editData,
        {
          headers: { Authorization: `Bearer ${token}` },
          timeout: 10000,
          signal: abortController.signal,
        },
      );

      toast.success("User updated successfully!");

      // Call success callback with changes
      if (onEditSuccess) {
        onEditSuccess(response.data, changes);
      }

      onUserUpdated();
      onClose();
    } catch (error: any) {
      if (error.name === "AbortError") {
        toast.error("Update request timed out. Please try again.");
      } else {
        const errorMessage =
          error.response?.data?.error || "Failed to update user";
        toast.error(errorMessage);

        // Handle specific validation errors
        if (error.response?.status === 400) {
          safeSetErrors({ general: errorMessage });
        }
      }
    } finally {
      clearTimeout(timeoutId);
      safeSetLoading(false);
    }
  };

  const handleResetPassword = async () => {
    if (!user) return;

    try {
      const token = localStorage.getItem("authToken");
      const response = await axios.post(
        `/api/admin/users/${user.id}/reset-password`,
        {},
        {
          headers: { Authorization: `Bearer ${token}` },
        },
      );

      // Auto-download credentials file
      downloadUserCredentials({
        name: user.name,
        email: user.email,
        password: response.data.newPassword,
        role: user.role,
        department: user.department,
      });

      toast.success(
        `Password reset and credentials downloaded!`,
        { duration: 5000 },
      );
    } catch (error: any) {
      toast.error(error.response?.data?.error || "Failed to reset password");
    }
  };

  const getStatusColor = (status: string) => {
    return status === "active" ? "text-green-600" : "text-red-600";
  };

  const getRoleColor = (role: string) => {
    return role === "admin" ? "text-blue-600" : "text-gray-600";
  };

  if (!user) return null;

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => {
        if (!open) {
          // Clear any stuck loading states
          setLoading(false);

          // Force cleanup of any overlays after a short delay
          setTimeout(() => {
            forceCleanupDialogs();
            onClose();
          }, 100);
        }
      }}
    >
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center space-x-2">
            <FiUser className="h-5 w-5" />
            <span>Edit User: {user.name}</span>
          </DialogTitle>
          <DialogDescription>
            Update user information, permissions, and account settings.
          </DialogDescription>
        </DialogHeader>

        <Tabs defaultValue="general" className="w-full">
          <TabsList className="grid w-full grid-cols-3">
            <TabsTrigger value="general">General Info</TabsTrigger>
            <TabsTrigger value="permissions">Permissions</TabsTrigger>
            <TabsTrigger value="account">Account Details</TabsTrigger>
          </TabsList>

          <TabsContent value="general" className="space-y-4">
            <div className="grid gap-4">
              <div className="grid grid-cols-4 items-center gap-4">
                <Label htmlFor="edit-name" className="text-right">
                  <FiUser className="inline h-4 w-4 mr-1" />
                  Name
                </Label>
                <div className="col-span-3">
                  <Input
                    id="edit-name"
                    value={editData.name}
                    onChange={(e) =>
                      setEditData({ ...editData, name: e.target.value })
                    }
                    className={`${errors.name ? "border-red-500" : ""} ${
                      editData.name !== user.name && editData.name.trim() !== user.name ? "border-amber-300" : ""
                    }`}
                    disabled={loading}
                  />
                  {errors.name && (
                    <p className="text-sm text-red-500 mt-1">{errors.name}</p>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-4 items-center gap-4">
                <Label htmlFor="edit-email" className="text-right">
                  <FiMail className="inline h-4 w-4 mr-1" />
                  Email
                </Label>
                <div className="col-span-3">
                  <Input
                    id="edit-email"
                    type="email"
                    value={editData.email}
                    onChange={(e) =>
                      setEditData({ ...editData, email: e.target.value })
                    }
                    className={`${errors.email ? "border-red-500" : ""} ${
                      editData.email !== user.email && editData.email.trim() !== user.email ? "border-amber-300" : ""
                    }`}
                    disabled={loading}
                  />
                  {errors.email && (
                    <p className="text-sm text-red-500 mt-1">{errors.email}</p>
                  )}
                </div>
              </div>

              <div className="space-y-4">
                <div className="space-y-2">
                  <Label className="flex items-center">
                    <FiHome className="inline h-4 w-4 mr-1" />
                    Office Type & Department
                  </Label>
                  <p className="text-sm text-muted-foreground">
                    Select the office type first, then choose the specific department
                  </p>
                </div>
                <div className="space-y-1">
                  <HierarchicalDepartmentSelect
                    value={editData.department_id}
                    onChange={(value) => setEditData({ ...editData, department_id: value })}
                    required
                    placeholder={loading ? "Loading..." : "Select department"}
                    showAdminDepartments={true}
                    className={errors.department_id ? "border-red-500" : ""}
                  />
                  {errors.department_id && (
                    <p className="text-sm text-red-500 mt-1">
                      {errors.department_id}
                    </p>
                  )}
                </div>
              </div>
            </div>
          </TabsContent>

          <TabsContent value="permissions" className="space-y-4">
            <div className="grid gap-4">
              <div className="grid grid-cols-4 items-center gap-4">
                <Label htmlFor="edit-role" className="text-right">
                  <FiShield className="inline h-4 w-4 mr-1" />
                  Role
                </Label>
                <div className="col-span-3">
                  <Select
                    value={editData.role}
                    onValueChange={(value: "admin" | "user") =>
                      setEditData({ ...editData, role: value })
                    }
                    disabled={loading}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="user">
                        <div className="flex items-center space-x-2">
                          <FiUser className="h-4 w-4" />
                          <span>User</span>
                        </div>
                      </SelectItem>
                      <SelectItem value="admin">
                        <div className="flex items-center space-x-2">
                          <FiShield className="h-4 w-4" />
                          <span>Admin</span>
                        </div>
                      </SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="grid grid-cols-4 items-center gap-4">
                <Label className="text-right">Status</Label>
                <div className="col-span-3">
                  <Select
                    value={editData.status}
                    onValueChange={(value: "active" | "suspended") =>
                      setEditData({ ...editData, status: value })
                    }
                    disabled={loading}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="active">
                        <div className="flex items-center space-x-2">
                          <div className="h-2 w-2 bg-green-500 rounded-full" />
                          <span>Active</span>
                        </div>
                      </SelectItem>
                      <SelectItem value="suspended">
                        <div className="flex items-center space-x-2">
                          <div className="h-2 w-2 bg-red-500 rounded-full" />
                          <span>Suspended</span>
                        </div>
                      </SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="col-span-4 p-4 bg-muted rounded-lg">
                <div className="flex items-start space-x-2">
                  <FiInfo className="h-4 w-4 text-blue-500 mt-0.5" />
                  <div className="text-sm text-muted-foreground">
                    <p className="font-medium mb-1">Role Permissions:</p>
                    <ul className="space-y-1">
                      <li>
                        • <strong>User:</strong> Can access files, upload,
                        share, and manage personal content
                      </li>
                      <li>
                        • <strong>Admin:</strong> Full system access including
                        user management, system settings, and analytics
                      </li>
                    </ul>
                  </div>
                </div>
              </div>
            </div>
          </TabsContent>

          <TabsContent value="account" className="space-y-4">
            <div className="grid gap-4">
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center space-x-2 text-base">
                    <FiCalendar className="h-4 w-4" />
                    <span>Account Information</span>
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div className="flex justify-between items-center">
                    <span className="text-sm text-muted-foreground">
                      User ID:
                    </span>
                    <Badge variant="outline" className="font-mono text-xs">
                      {user.id}
                    </Badge>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-sm text-muted-foreground">
                      Current Role:
                    </span>
                    <Badge
                      variant={user.role === "admin" ? "default" : "secondary"}
                    >
                      {user.role}
                    </Badge>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-sm text-muted-foreground">
                      Status:
                    </span>
                    <Badge
                      variant={
                        user.status === "active" ? "default" : "destructive"
                      }
                      className={getStatusColor(user.status)}
                    >
                      {user.status === "suspended" ? "Suspended" : "Active"}
                    </Badge>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-sm text-muted-foreground">
                      Created:
                    </span>
                    <span className="text-sm">
                      {formatAdminDate(user.created_at)}
                    </span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-sm text-muted-foreground">
                      Last Login:
                    </span>
                    <span className="text-sm">
                      {formatAdminDate(user.last_login_at)}
                    </span>
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center space-x-2 text-base">
                    <FiKey className="h-4 w-4" />
                    <span>Security Actions</span>
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="space-y-3">
                    <div className="flex items-center justify-between p-3 border rounded-lg">
                      <div>
                        <p className="font-medium">Reset Password</p>
                        <p className="text-sm text-muted-foreground">
                          Generate a new password for this user
                        </p>
                      </div>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={handleResetPassword}
                        disabled={loading}
                      >
                        <FiKey className="h-4 w-4 mr-2" />
                        Reset
                      </Button>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </div>
          </TabsContent>
        </Tabs>

        {errors.general && (
          <div className="flex items-center space-x-2 p-3 bg-red-50 border border-red-200 rounded-lg">
            <FiAlertTriangle className="h-4 w-4 text-red-600" />
            <span className="text-sm text-red-600">{errors.general}</span>
          </div>
        )}

        <DialogFooter className="flex items-center justify-between">
          <div className="flex items-center space-x-2">
            {hasChanges && !loading && (
              <div className="flex items-center space-x-1 text-amber-600">
                <FiAlertTriangle className="h-4 w-4" />
                <span className="text-sm">Unsaved changes</span>
              </div>
            )}
            {loading && (
              <div className="flex items-center space-x-1 text-blue-600">
                <div className="animate-spin h-4 w-4 border-2 border-current border-t-transparent rounded-full" />
                <span className="text-sm">Updating user...</span>
              </div>
            )}
          </div>
          <div className="space-x-2">
            <Button variant="outline" onClick={onClose} disabled={loading}>
              Cancel
            </Button>
            <Button onClick={handleSave} disabled={loading || !hasChanges}>
              <FiSave className="h-4 w-4 mr-2" />
              {loading ? "Saving..." : "Save Changes"}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
