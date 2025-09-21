import React, { useState, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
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
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  FiShield,
  FiUsers,
  FiEye,
  FiUpload,
  FiShare2,
  FiDownload,
  FiEdit2,
  FiPlus,
  FiSettings,
  FiCheck,
  FiX,
} from "react-icons/fi";
import axios from "axios";
import { toast } from "sonner";
import { formatDate } from "@/utils/dateUtils";

interface Permission {
  id: string;
  name: string;
  description: string;
  category: "files" | "folders" | "sharing" | "admin";
}

interface Role {
  id: string;
  name: string;
  description: string;
  permissions: string[];
  user_count: number;
  is_system_role: boolean;
  created_at: string;
}

interface UserPermission {
  user_id: string;
  user_name: string;
  user_email: string;
  role_name: string;
  department: string;
  custom_permissions: string[];
}

const PERMISSION_CATEGORIES = {
  files: {
    name: "File Management",
    icon: FiUpload,
    color: "text-blue-600",
  },
  folders: {
    name: "Folder Management",
    icon: FiEdit2,
    color: "text-green-600",
  },
  sharing: {
    name: "Sharing & Collaboration",
    icon: FiShare2,
    color: "text-purple-600",
  },
  admin: {
    name: "Administration",
    icon: FiShield,
    color: "text-red-600",
  },
} as const;

const SYSTEM_PERMISSIONS = [
  {
    id: "files.view",
    name: "View Files",
    description: "Can view and browse files",
    category: "files" as const,
  },
  {
    id: "files.upload",
    name: "Upload Files",
    description: "Can upload new files",
    category: "files" as const,
  },
  {
    id: "files.download",
    name: "Download Files",
    description: "Can download files",
    category: "files" as const,
  },
  {
    id: "files.edit",
    name: "Edit Files",
    description: "Can edit file metadata and rename files",
    category: "files" as const,
  },
  {
    id: "folders.create",
    name: "Create Folders",
    description: "Can create new folders",
    category: "folders" as const,
  },
  {
    id: "folders.edit",
    name: "Edit Folders",
    description: "Can rename and organize folders",
    category: "folders" as const,
  },
  {
    id: "sharing.create",
    name: "Share Files",
    description: "Can share files with other users",
    category: "sharing" as const,
  },
  {
    id: "sharing.manage",
    name: "Manage Shares",
    description: "Can manage existing shares and permissions",
    category: "sharing" as const,
  },
  {
    id: "admin.users",
    name: "User Management",
    description: "Can manage users and their permissions",
    category: "admin" as const,
  },
  {
    id: "admin.settings",
    name: "System Settings",
    description: "Can modify system-wide settings",
    category: "admin" as const,
  },
];

export const PermissionsControl: React.FC = () => {
  const [roles, setRoles] = useState<Role[]>([]);
  const [userPermissions, setUserPermissions] = useState<UserPermission[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<"roles" | "users">("roles");
  const [showCreateRoleDialog, setShowCreateRoleDialog] = useState(false);
  const [newRole, setNewRole] = useState({
    name: "",
    description: "",
    permissions: [] as string[],
  });

  const fetchData = async () => {
    try {
      setLoading(true);
      const token = localStorage.getItem("authToken");

      try {
        const [rolesResponse, usersResponse] = await Promise.all([
          axios.get("/api/admin/roles", {
            headers: { Authorization: `Bearer ${token}` },
          }),
          axios.get("/api/admin/user-permissions", {
            headers: { Authorization: `Bearer ${token}` },
          }),
        ]);
        setRoles(Array.isArray(rolesResponse.data) ? rolesResponse.data : []);
        setUserPermissions(
          Array.isArray(usersResponse.data) ? usersResponse.data : [],
        );
      } catch (apiError) {
        console.warn("Permissions management APIs not available");
        setRoles([]);
        setUserPermissions([]);
        toast.error("Permissions management requires server-side setup");
      }
    } catch (error) {
      console.error("Error fetching permissions data:", error);
      setRoles([]);
      setUserPermissions([]);
      toast.error("Admin features not available");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const createRole = async () => {
    try {
      const token = localStorage.getItem("authToken");
      await axios.post("/api/admin/roles", newRole, {
        headers: { Authorization: `Bearer ${token}` },
      });
      toast.success("Role created successfully");
      setShowCreateRoleDialog(false);
      setNewRole({ name: "", description: "", permissions: [] });
      fetchData();
    } catch (error: any) {
      toast.error(error.response?.data?.error || "Failed to create role");
    }
  };

  const toggleRolePermission = (roleId: string, permissionId: string) => {
    setRoles(
      roles.map((role) => {
        if (role.id === roleId) {
          const hasPermission = role.permissions.includes(permissionId);
          return {
            ...role,
            permissions: hasPermission
              ? role.permissions.filter((p) => p !== permissionId)
              : [...role.permissions, permissionId],
          };
        }
        return role;
      }),
    );
  };

  const saveRolePermissions = async (role: Role) => {
    try {
      const token = localStorage.getItem("authToken");
      await axios.put(
        `/api/admin/roles/${role.id}`,
        { permissions: role.permissions },
        {
          headers: { Authorization: `Bearer ${token}` },
        },
      );
      toast.success("Role permissions updated successfully");
    } catch (error: any) {
      toast.error(
        error.response?.data?.error || "Failed to update permissions",
      );
      fetchData(); // Revert changes
    }
  };

  const getPermissionsByCategory = (
    category: keyof typeof PERMISSION_CATEGORIES,
  ) => {
    return SYSTEM_PERMISSIONS.filter((p) => p.category === category);
  };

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
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold">Permissions Control</h2>
          <p className="text-muted-foreground">
            Manage roles and fine-grained permissions
          </p>
        </div>
        <div className="flex space-x-2">
          <Select
            value={activeTab}
            onValueChange={(value) => setActiveTab(value as "roles" | "users")}
          >
            <SelectTrigger className="w-48">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="roles">Role Management</SelectItem>
              <SelectItem value="users">User Permissions</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Role Management Tab */}
      {activeTab === "roles" && (
        <div className="space-y-6">
          {/* Create Role Dialog */}
          <div className="flex justify-end">
            <Dialog
              open={showCreateRoleDialog}
              onOpenChange={setShowCreateRoleDialog}
            >
              <DialogTrigger asChild>
                <Button>
                  <FiPlus className="h-4 w-4 mr-2" />
                  Create Role
                </Button>
              </DialogTrigger>
              <DialogContent className="max-w-2xl">
                <DialogHeader>
                  <DialogTitle>Create New Role</DialogTitle>
                  <DialogDescription>
                    Define a new role with specific permissions for your
                    organization.
                  </DialogDescription>
                </DialogHeader>
                <div className="grid gap-4 py-4">
                  <div className="grid grid-cols-4 items-center gap-4">
                    <Label htmlFor="role-name" className="text-right">
                      Role Name
                    </Label>
                    <Input
                      id="role-name"
                      value={newRole.name}
                      onChange={(e) =>
                        setNewRole({ ...newRole, name: e.target.value })
                      }
                      className="col-span-3"
                      placeholder="e.g., Content Manager"
                    />
                  </div>
                  <div className="grid grid-cols-4 items-start gap-4">
                    <Label htmlFor="role-description" className="text-right">
                      Description
                    </Label>
                    <Textarea
                      id="role-description"
                      value={newRole.description}
                      onChange={(e) =>
                        setNewRole({ ...newRole, description: e.target.value })
                      }
                      className="col-span-3"
                      rows={3}
                      placeholder="Describe the role's responsibilities"
                    />
                  </div>
                  <div className="grid grid-cols-4 items-start gap-4">
                    <Label className="text-right">Permissions</Label>
                    <div className="col-span-3 space-y-4">
                      {Object.entries(PERMISSION_CATEGORIES).map(
                        ([category, config]) => (
                          <div key={category} className="space-y-2">
                            <div className="flex items-center space-x-2">
                              <config.icon
                                className={`h-4 w-4 ${config.color}`}
                              />
                              <span className="font-medium">{config.name}</span>
                            </div>
                            <div className="pl-6 space-y-2">
                              {getPermissionsByCategory(
                                category as keyof typeof PERMISSION_CATEGORIES,
                              ).map((permission) => (
                                <div
                                  key={permission.id}
                                  className="flex items-center space-x-2"
                                >
                                  <Switch
                                    checked={newRole.permissions.includes(
                                      permission.id,
                                    )}
                                    onCheckedChange={(checked) => {
                                      if (checked) {
                                        setNewRole({
                                          ...newRole,
                                          permissions: [
                                            ...newRole.permissions,
                                            permission.id,
                                          ],
                                        });
                                      } else {
                                        setNewRole({
                                          ...newRole,
                                          permissions:
                                            newRole.permissions.filter(
                                              (p) => p !== permission.id,
                                            ),
                                        });
                                      }
                                    }}
                                  />
                                  <div>
                                    <p className="text-sm font-medium">
                                      {permission.name}
                                    </p>
                                    <p className="text-xs text-muted-foreground">
                                      {permission.description}
                                    </p>
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>
                        ),
                      )}
                    </div>
                  </div>
                </div>
                <DialogFooter>
                  <Button
                    onClick={createRole}
                    disabled={
                      !newRole.name.trim() || newRole.permissions.length === 0
                    }
                  >
                    Create Role
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          </div>

          {/* Roles Table */}
          <Card>
            <CardHeader>
              <CardTitle>System Roles</CardTitle>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Role</TableHead>
                    <TableHead>Users</TableHead>
                    <TableHead>Permissions</TableHead>
                    <TableHead>Created</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {roles.map((role) => (
                    <TableRow key={role.id}>
                      <TableCell>
                        <div>
                          <p className="font-medium">{role.name}</p>
                          <p className="text-sm text-muted-foreground">
                            {role.description}
                          </p>
                          {role.is_system_role && (
                            <Badge variant="outline" className="mt-1">
                              System Role
                            </Badge>
                          )}
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center">
                          <FiUsers className="h-4 w-4 mr-2 text-muted-foreground" />
                          <Badge variant="secondary">
                            {role.user_count} users
                          </Badge>
                        </div>
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline">
                          {role.permissions.length} permissions
                        </Badge>
                      </TableCell>
                      <TableCell>{formatDate(role.created_at)}</TableCell>
                      <TableCell className="text-right">
                        <Button variant="outline" size="sm">
                          <FiSettings className="h-4 w-4 mr-2" />
                          Configure
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>

          {/* Permission Matrix */}
          <Card>
            <CardHeader>
              <CardTitle>Permission Matrix</CardTitle>
              <p className="text-sm text-muted-foreground">
                Quickly view and modify permissions for each role
              </p>
            </CardHeader>
            <CardContent>
              <div className="space-y-6">
                {Object.entries(PERMISSION_CATEGORIES).map(
                  ([category, config]) => (
                    <div key={category} className="space-y-4">
                      <div className="flex items-center space-x-2">
                        <config.icon className={`h-5 w-5 ${config.color}`} />
                        <h3 className="text-lg font-semibold">{config.name}</h3>
                      </div>
                      <div className="overflow-x-auto">
                        <table className="w-full">
                          <thead>
                            <tr className="border-b">
                              <th className="text-left py-2 pr-4 font-medium">
                                Permission
                              </th>
                              {roles.map((role) => (
                                <th
                                  key={role.id}
                                  className="text-center py-2 px-2 font-medium min-w-24"
                                >
                                  {role.name}
                                </th>
                              ))}
                            </tr>
                          </thead>
                          <tbody>
                            {getPermissionsByCategory(
                              category as keyof typeof PERMISSION_CATEGORIES,
                            ).map((permission) => (
                              <tr key={permission.id} className="border-b">
                                <td className="py-3 pr-4">
                                  <div>
                                    <p className="font-medium">
                                      {permission.name}
                                    </p>
                                    <p className="text-sm text-muted-foreground">
                                      {permission.description}
                                    </p>
                                  </div>
                                </td>
                                {roles.map((role) => (
                                  <td
                                    key={role.id}
                                    className="text-center py-3 px-2"
                                  >
                                    <button
                                      onClick={() => {
                                        toggleRolePermission(
                                          role.id,
                                          permission.id,
                                        );
                                        saveRolePermissions({
                                          ...role,
                                          permissions:
                                            role.permissions.includes(
                                              permission.id,
                                            )
                                              ? role.permissions.filter(
                                                  (p) => p !== permission.id,
                                                )
                                              : [
                                                  ...role.permissions,
                                                  permission.id,
                                                ],
                                        });
                                      }}
                                      disabled={role.is_system_role}
                                      className={`p-1 rounded ${
                                        role.permissions.includes(permission.id)
                                          ? "text-green-600 hover:text-green-700"
                                          : "text-gray-400 hover:text-gray-500"
                                      } ${
                                        role.is_system_role
                                          ? "cursor-not-allowed opacity-50"
                                          : "cursor-pointer"
                                      }`}
                                    >
                                      {role.permissions.includes(
                                        permission.id,
                                      ) ? (
                                        <FiCheck className="h-5 w-5" />
                                      ) : (
                                        <FiX className="h-5 w-5" />
                                      )}
                                    </button>
                                  </td>
                                ))}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  ),
                )}
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* User Permissions Tab */}
      {activeTab === "users" && (
        <Card>
          <CardHeader>
            <CardTitle>User Permissions Overview</CardTitle>
            <p className="text-sm text-muted-foreground">
              View and manage individual user permissions
            </p>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>User</TableHead>
                  <TableHead>Department</TableHead>
                  <TableHead>Role</TableHead>
                  <TableHead>Custom Permissions</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {userPermissions.map((user) => (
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
                      <Badge variant="outline">{user.role_name}</Badge>
                    </TableCell>
                    <TableCell>
                      {user.custom_permissions.length > 0 ? (
                        <Badge variant="secondary">
                          {user.custom_permissions.length} custom
                        </Badge>
                      ) : (
                        <span className="text-muted-foreground">None</span>
                      )}
                    </TableCell>
                    <TableCell className="text-right">
                      <Button variant="outline" size="sm">
                        <FiEdit2 className="h-4 w-4 mr-2" />
                        Edit
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}
    </div>
  );
};
