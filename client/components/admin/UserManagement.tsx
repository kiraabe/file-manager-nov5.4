import React, { useState, useEffect, useRef, useCallback } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { SimplePagination } from "@/components/ui/simple-pagination";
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
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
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
  FiPlus,
  FiSearch,
  FiMoreHorizontal,
  FiEdit2,
  FiKey,
  FiUserX,
  FiUserCheck,
  FiTrash2,
  FiUsers,
} from "react-icons/fi";
import axios from "axios";
import { toast } from "sonner";
import emailjs from "@emailjs/browser";
import { CreateUserSuccessNotification } from "./CreateUserSuccessNotification";
import { EditUserDialog } from "./EditUserDialog";
import { EditUserSuccessNotification } from "./EditUserSuccessNotification";
import { UserActivityTracker } from "./UserActivityTracker";
import { ClientSideAddUserDialog } from "./ClientSideAddUserDialog";

import { usePermissions } from "@/hooks/usePermissions";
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
  created_at: string;
  last_login_at: string | null;
  status: "active" | "suspended";
}

interface Department {
  id: string;
  name: string;
}

interface NewUser {
  name: string;
  email: string;
  department_id: string;
  role: "admin" | "user";
  send_email: boolean;
}

interface PaginationInfo {
  currentPage: number;
  totalPages: number;
  totalItems: number;
  itemsPerPage: number;
  hasNextPage: boolean;
  hasPrevPage: boolean;
}

interface UsersResponse {
  users: User[];
  pagination: PaginationInfo;
}

export const UserManagement: React.FC = () => {
  const mountedRef = useRef(true);
  const {
    canCreateUsers,
    canEditUsers,
    canDeleteUsers,
    canResetPasswords,
    canChangeUserStatus,
    canViewUsers,
  } = usePermissions();

  const [users, setUsers] = useState<User[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [showCreateDialog, setShowCreateDialog] = useState(false);
  const [showEditDialog, setShowEditDialog] = useState(false);
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);

  // Pagination state
  const [currentPage, setCurrentPage] = useState(1);
  const [pagination, setPagination] = useState<PaginationInfo>({
    currentPage: 1,
    totalPages: 1,
    totalItems: 0,
    itemsPerPage: 10,
    hasNextPage: false,
    hasPrevPage: false,
  });

  const [selectedUser, setSelectedUser] = useState<User | null>(null);
  const [createdUser, setCreatedUser] = useState<any>(null);
  const [editedUser, setEditedUser] = useState<{
    user: any;
    changes: string[];
  } | null>(null);
  const [newUser, setNewUser] = useState<NewUser>({
    name: "",
    email: "",
    department_id: "",
    role: "user",
    send_email: true,
  });

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      mountedRef.current = false;
    };
  }, []);

  // Safe state updater
  const safeSetState = useCallback((updater: () => void) => {
    if (mountedRef.current) {
      try {
        updater();
      } catch (error) {
        console.warn("State update failed:", error);
      }
    }
  }, []);

  const fetchUsers = async (page: number = 1, search: string = "") => {
    try {
      safeSetState(() => setLoading(true));
      const token = localStorage.getItem("authToken");

      if (!token) {
        console.warn("No auth token available");
        safeSetState(() => {
          setUsers([]);
          setDepartments([]);
        });
        return;
      }

      // Build query parameters
      const params = new URLSearchParams({
        page: page.toString(),
        limit: "10",
      });

      if (search.trim()) {
        params.append("search", search.trim());
      }

      const [usersResponse, deptResponse] = await Promise.all([
        axios.get(`/api/admin/users?${params.toString()}`, {
          headers: { Authorization: `Bearer ${token}` },
          timeout: 5000,
        }),
        axios.get("/api/admin/departments", {
          headers: { Authorization: `Bearer ${token}` },
          timeout: 5000,
        }),
      ]);

      console.log("Users loaded successfully:", usersResponse.data);
      console.log("Departments loaded successfully:", deptResponse.data.length);

      safeSetState(() => {
        // Handle the new paginated response structure
        if (usersResponse.data.users) {
          setUsers(
            Array.isArray(usersResponse.data.users)
              ? usersResponse.data.users
              : [],
          );
          setPagination(usersResponse.data.pagination);
          setCurrentPage(usersResponse.data.pagination.currentPage);
        } else {
          // Fallback for old response format
          setUsers(Array.isArray(usersResponse.data) ? usersResponse.data : []);
        }

        setDepartments(Array.isArray(deptResponse.data) ? deptResponse.data : []);
      });
    } catch (error: any) {
      console.error("Error fetching users:", error);

      if (error.response?.status === 403) {
        toast.error("Admin access required for user management");
      } else if (error.response?.status === 401) {
        toast.error("Authentication expired - please login again");
      } else {
        console.warn(
          "Admin user management APIs not available, using empty data",
        );
        safeSetState(() => {
          setUsers([]);
          setDepartments([]);
        });
      }
    } finally {
      safeSetState(() => setLoading(false));
    }
  };

  useEffect(() => {
    fetchUsers(1, searchTerm);
  }, []);

  // Handle search with debouncing
  useEffect(() => {
    const timeoutId = setTimeout(() => {
      if (currentPage === 1) {
        fetchUsers(1, searchTerm);
      } else {
        setCurrentPage(1);
        fetchUsers(1, searchTerm);
      }
    }, 300);

    return () => clearTimeout(timeoutId);
  }, [searchTerm]);

  const handlePageChange = (page: number) => {
    safeSetState(() => setCurrentPage(page));
    fetchUsers(page, searchTerm);
  };

  const handleCreateUser = async () => {
    try {
      // Validation
      if (!newUser.name.trim()) {
        toast.error("Name is required");
        return;
      }
      if (!newUser.email.trim()) {
        toast.error("Email is required");
        return;
      }
      if (!newUser.department_id) {
        toast.error("Department is required");
        return;
      }

      const token = localStorage.getItem("authToken");
      const response = await axios.post("/api/admin/users", newUser, {
        headers: { Authorization: `Bearer ${token}` },
      });

      // Show success notification
      safeSetState(() => {
        setCreatedUser(response.data);
        setShowCreateDialog(false);
        setNewUser({
          name: "",
          email: "",
          department_id: "",
          role: "user",
          send_email: true,
        });
      });
      
      fetchUsers(currentPage, searchTerm);

      // Also show toast for immediate feedback
      const successMessage = response.data.email_sent
        ? "User created and email sent!"
        : "User created successfully!";
      toast.success(successMessage);
    } catch (error: any) {
      toast.error(error.response?.data?.error || "Failed to create user");
    }
  };

  const handleToggleUserStatus = async (user: User) => {
    try {
      const token = localStorage.getItem("authToken");
      const newStatus = user.status === "active" ? "suspended" : "active";
      await axios.patch(
        `/api/admin/users/${user.id}/status`,
        { status: newStatus },
        {
          headers: { Authorization: `Bearer ${token}` },
        },
      );
      toast.success(
        `User ${newStatus === "active" ? "enabled" : "suspended"} successfully`,
      );
      fetchUsers(currentPage, searchTerm);
    } catch (error: any) {
      toast.error(
        error.response?.data?.error || "Failed to update user status",
      );
    }
  };

  const handleResetPassword = async (user: User) => {
    try {
      const token = localStorage.getItem("authToken");
      const response = await axios.post(
        `/api/admin/users/${user.id}/reset-password`,
        {},
        {
          headers: { Authorization: `Bearer ${token}` },
        },
      );

      const newPassword = response.data.newPassword;

      // Auto-download credentials file
      downloadUserCredentials({
        name: user.name,
        email: user.email,
        password: newPassword,
        role: user.role,
        department: user.department,
      });

      // Attempt to email credentials to the user via EmailJS
      try {
        const SERVICE_ID = (import.meta as any).env?.VITE_EMAILJS_SERVICE_ID || 'service_5i5l5qr';
        const TEMPLATE_ID = (import.meta as any).env?.VITE_EMAILJS_CREDENTIALS_TEMPLATE_ID || 'template_zpeda35';
        const PUBLIC_KEY = (import.meta as any).env?.VITE_EMAILJS_PUBLIC_KEY || '';

        const templateParams: any = {
          to_email: user.email,
          email: user.email,
          user_email: user.email,
          user_name: user.name,
          name: user.name,
          password: newPassword,
          new_password: newPassword,
          role: user.role,
          department: user.department,
        };

        await emailjs.send(SERVICE_ID, TEMPLATE_ID, templateParams, PUBLIC_KEY);
        toast.success('Credentials emailed to the user.');
      } catch (emailErr: any) {
        console.error('Failed to send credentials email:', emailErr);
        toast.message('Credentials download complete. Email sending failed; please share manually.');
      }

      toast.success(
        `Password reset and credentials downloaded!`,
        { duration: 5000 }
      );
    } catch (error: any) {
      toast.error(error.response?.data?.error || "Failed to reset password");
    }
  };

  const handleDeleteUser = async () => {
    if (!selectedUser) return;

    try {
      const token = localStorage.getItem("authToken");
      await axios.delete(`/api/admin/users/${selectedUser.id}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      toast.success(`User "${selectedUser.name}" deleted successfully`);

      // Safe dialog cleanup
      safeSetState(() => {
        setShowDeleteDialog(false);
        setSelectedUser(null);
      });

      fetchUsers(currentPage, searchTerm);
    } catch (error: any) {
      toast.error(error.response?.data?.error || "Failed to delete user");

      // Also cleanup on error to prevent stuck state
      safeSetState(() => {
        setShowDeleteDialog(false);
        setSelectedUser(null);
      });
    }
  };

  // Safe dialog close handlers
  const handleCloseCreateDialog = useCallback(() => {
    safeSetState(() => setShowCreateDialog(false));
  }, [safeSetState]);

  const handleCloseEditDialog = useCallback(() => {
    safeSetState(() => {
      setShowEditDialog(false);
      setSelectedUser(null);
    });
  }, [safeSetState]);

  const handleCloseDeleteDialog = useCallback(() => {
    safeSetState(() => {
      setShowDeleteDialog(false);
      setSelectedUser(null);
    });
  }, [safeSetState]);

  const handleOpenDeleteDialog = useCallback((user: User) => {
    try {
      safeSetState(() => {
        setSelectedUser(user);
        setShowDeleteDialog(true);
      });
    } catch (error) {
      console.error('Error opening delete dialog:', error);
      toast.error('Failed to open delete dialog');
    }
  }, [safeSetState]);

  // Check if user has permission to view users
  if (!canViewUsers) {
    return (
      <div className="space-y-6 lg:grid lg:grid-cols-3 lg:gap-6 lg:space-y-0">
        <div className="lg:col-span-2 space-y-6">
          <Card>
            <CardContent className="p-6">
              <div className="text-center">
                <div className="mb-4">
                  <FiUsers className="h-12 w-12 text-muted-foreground mx-auto" />
                </div>
                <h3 className="text-lg font-medium mb-2">Access Restricted</h3>
                <p className="text-muted-foreground">
                  You don't have permission to view user management.
                </p>
              </div>
            </CardContent>
          </Card>
        </div>
        <div className="lg:col-span-1">
          <UserActivityTracker />
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <Card>
        <CardContent className="p-6">
          <div className="animate-pulse space-y-4">
            <div className="h-4 bg-muted rounded w-1/4"></div>
            <div className="space-y-2">
              {Array.from({ length: 5 }).map((_, i) => (
                <div key={i} className="h-10 bg-muted rounded"></div>
              ))}
            </div>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      {/* Success Notifications */}
      {createdUser && (
        <CreateUserSuccessNotification
          user={createdUser}
          onClose={() => safeSetState(() => setCreatedUser(null))}
        />
      )}

      {editedUser && (
        <EditUserSuccessNotification
          user={editedUser.user}
          changes={editedUser.changes}
          onClose={() => safeSetState(() => setEditedUser(null))}
        />
      )}

      {/* Header */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="flex items-center">
                User Management
              </CardTitle>
              <p className="text-sm text-muted-foreground mt-1">
                Manage system users and their permissions (
                {pagination.totalItems} total)
              </p>
            </div>
            <div className="flex gap-2">
              {canCreateUsers && (
                <Button onClick={() => safeSetState(() => setShowCreateDialog(true))}>
                  <FiPlus className="h-4 w-4 mr-2" />
                  Add User
                </Button>
              )}
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <div className="flex items-center space-x-2 mb-6">
            <div className="relative flex-1">
              <FiSearch className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search users by name, email, or department..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-10"
              />
            </div>
          </div>

          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Email</TableHead>
                <TableHead>Department</TableHead>
                <TableHead>Office Type</TableHead>
                <TableHead>Role</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Last Login</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {users.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={8} className="text-center py-8">
                    <div className="text-muted-foreground">
                      {searchTerm
                        ? "No users found matching your search."
                        : "No users found."}
                    </div>
                  </TableCell>
                </TableRow>
              ) : (
                users.map((user) => (
                  <TableRow key={user.id}>
                    <TableCell className="font-medium">{user.name}</TableCell>
                    <TableCell>{user.email}</TableCell>
                    <TableCell>{user.department}</TableCell>
                    <TableCell>
                      <Badge
                        variant={
                          user.office_type === "admin" ? "default" :
                          user.office_type === "main_office" ? "secondary" : "outline"
                        }
                      >
                        {user.office_type === "main_office" ? "Main Office" :
                         user.office_type === "branch_office" ? "Branch Office" : "Admin"}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant={
                          user.role === "admin" ? "default" : "secondary"
                        }
                      >
                        {user.role}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant={
                          user.status === "active" ? "default" : "destructive"
                        }
                      >
                        {user.status === "suspended" ? "Suspended" : "Active"}
                      </Badge>
                    </TableCell>
                    <TableCell>{formatAdminDate(user.last_login_at)}</TableCell>
                    <TableCell className="text-right">
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" className="h-8 w-8 p-0">
                            <FiMoreHorizontal className="h-4 w-4" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          {canEditUsers && (
                            <DropdownMenuItem
                              onClick={() => {
                                safeSetState(() => {
                                  setSelectedUser(user);
                                  setShowEditDialog(true);
                                });
                              }}
                            >
                              <FiEdit2 className="mr-2 h-4 w-4" />
                              Edit
                            </DropdownMenuItem>
                          )}
                          {canResetPasswords && (
                            <DropdownMenuItem
                              onClick={() => handleResetPassword(user)}
                            >
                              <FiKey className="mr-2 h-4 w-4" />
                              Reset Password
                            </DropdownMenuItem>
                          )}
                          <DropdownMenuSeparator />
                          <DropdownMenuItem
                            onClick={() => handleOpenDeleteDialog(user)}
                            className="text-destructive focus:text-destructive"
                          >
                            <FiTrash2 className="mr-2 h-4 w-4" />
                            Delete User
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>

          {/* Pagination */}
          <SimplePagination
            currentPage={pagination.currentPage}
            totalPages={pagination.totalPages}
            totalItems={pagination.totalItems}
            itemsPerPage={pagination.itemsPerPage}
            onPageChange={handlePageChange}
          />
        </CardContent>
      </Card>

      {/* User Creation Dialog */}
      <ClientSideAddUserDialog
        isOpen={showCreateDialog}
        onClose={handleCloseCreateDialog}
        onUserCreated={(user) => {
          safeSetState(() => setCreatedUser(user));
          fetchUsers(currentPage, searchTerm);
        }}
        departments={departments}
      />

      {/* Edit User Dialog */}
      <EditUserDialog
        user={selectedUser}
        isOpen={showEditDialog}
        onClose={handleCloseEditDialog}
        onUserUpdated={() => fetchUsers(currentPage, searchTerm)}
        onEditSuccess={(user, changes) => {
          safeSetState(() => setEditedUser({ user, changes }));
        }}
      />

      {/* Delete User Confirmation Dialog */}
      <AlertDialog
        open={showDeleteDialog}
        onOpenChange={(open) => {
          if (!open) {
            handleCloseDeleteDialog();
          }
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete User</AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div>
                <p>
                  Are you sure you want to delete{" "}
                  <strong>{selectedUser?.name}</strong> ({selectedUser?.email}
                  )?
                </p>
                <p className="mt-4 text-destructive font-medium">
                  This action cannot be undone. This will permanently:
                </p>
                <ul className="list-disc list-inside mt-2 space-y-1">
                  <li>Remove the user's account</li>
                  <li>Delete all their files and folders</li>
                  <li>Remove their access to the system</li>
                </ul>
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={handleCloseDeleteDialog}>
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDeleteUser}
              className="bg-destructive hover:bg-destructive/90"
            >
              Delete User
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Recent User Activity */}
      <UserActivityTracker />
    </div>
  );
};
