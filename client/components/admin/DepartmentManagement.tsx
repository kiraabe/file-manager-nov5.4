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
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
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
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  FiPlus,
  FiSearch,
  FiMoreHorizontal,
  FiEdit2,
  FiTrash2,
  FiUsers,
  FiHome,
  FiRefreshCw,
} from "react-icons/fi";
import axios from "axios";
import { toast } from "sonner";
import { formatDate } from "@/utils/dateUtils";
import { useAuth } from "@/context/AuthContext";

interface Department {
  id: number;
  name: string;
  description?: string;
  parent_id?: number | null;
  level: number;
  department_type: 'main_office' | 'branch_office' | 'admin';
  user_count: number;
  storage_used: number;
  created_at: string;
}

interface NewDepartment {
  name: string;
  description: string;
  parent_id: number | null;
  level: number;
  department_type: 'main_office' | 'branch_office' | 'admin';
}

export const DepartmentManagement: React.FC = () => {
  const { user } = useAuth();
  const [departments, setDepartments] = useState<Department[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [showCreateDialog, setShowCreateDialog] = useState(false);
  const [showEditDialog, setShowEditDialog] = useState(false);
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);
  const [selectedDepartment, setSelectedDepartment] =
    useState<Department | null>(null);
  const [newDepartment, setNewDepartment] = useState<NewDepartment>({
    name: "",
    description: "",
    parent_id: null,
    level: 1,
    department_type: 'main_office',
  });
  const [availableParents, setAvailableParents] = useState<Department[]>([]);

  const fetchDepartments = async () => {
    setLoading(true);
    try {
      const token = localStorage.getItem("authToken");
      console.log("Token available:", !!token);
      console.log("Token (first 20 chars):", token?.substring(0, 20) + "...");

      if (!token) {
        console.warn("No auth token available");
        toast.error("Please log in to view departments");
        setDepartments([]);
        setLoading(false);
        return;
      }

      console.log("Fetching departments from /api/admin/departments...");

      // Use the hierarchical departments endpoint that includes the new fields
      const response = await axios.get("/api/admin/departments", {
        headers: { Authorization: `Bearer ${token}` },
        timeout: 10000,
      });

      console.log("Departments response status:", response.status);
      console.log("Departments response data:", response.data);

      // The response should be an array of departments with hierarchy fields
      const departmentsData = Array.isArray(response.data) ? response.data : [];

      // Ensure all departments have the required hierarchy fields with defaults
      const processedDepartments = departmentsData.map(dept => ({
        ...dept,
        level: dept.level || 1,
        department_type: dept.department_type || 'main_office',
        parent_id: dept.parent_id || null
      }));

      console.log("Processed departments:", processedDepartments);
      setDepartments(processedDepartments);

      if (processedDepartments.length === 0) {
        console.log("No departments found in response");
      }
    } catch (error: any) {
      console.error("Error fetching departments:", error);
      console.error("Error details:", {
        status: error.response?.status,
        statusText: error.response?.statusText,
        data: error.response?.data,
        message: error.message
      });

      if (error.response?.status === 403) {
        console.log("403 Forbidden - Admin access required");
        toast.error("Admin access required. Please ensure you are logged in as an administrator.");
      } else if (error.response?.status === 401) {
        console.log("401 Unauthorized - Authentication expired");
        toast.error("Your session has expired. Please log in again.");
        // Optionally redirect to login
        // window.location.href = '/login';
      } else if (error.code === 'ECONNABORTED') {
        toast.error("Request timeout - departments loading slowly");
      } else if (error.response?.status === 500) {
        toast.error("Server error - please try again later");
      } else {
        toast.error("Failed to load departments. Please check your connection and try again.");
        console.warn("Admin departments API error:", error.message);
      }
      setDepartments([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    console.log("DepartmentManagement component mounted");
    console.log("Current user:", user);
    console.log("User role:", user?.role);

    // Always try to fetch departments - let the backend handle authentication
    // The admin layout should already protect this route
    console.log("Attempting to fetch departments...");
    fetchDepartments();
  }, []); // Remove user dependency to avoid re-fetching

  // Load available parent departments based on type and level
  const loadAvailableParents = (departmentType: string, level: number) => {
    const eligibleParents = departments.filter(dept => {
      // For level 1, no parent needed
      if (level === 1) return false;

      // Must be same office type and one level less
      return dept.department_type === departmentType && dept.level === level - 1;
    });
    setAvailableParents(eligibleParents);
  };

  // Handle department type change
  const handleDepartmentTypeChange = (type: 'main_office' | 'branch_office' | 'admin') => {
    const newLevel = type === 'admin' ? 0 : 1; // Admin is level 0, others start at level 1
    setNewDepartment({
      ...newDepartment,
      department_type: type,
      level: newLevel,
      parent_id: null
    });
    loadAvailableParents(type, newLevel);
  };

  // Handle level change
  const handleLevelChange = (level: number) => {
    setNewDepartment({
      ...newDepartment,
      level,
      parent_id: null
    });
    loadAvailableParents(newDepartment.department_type, level);
  };

  // Open create dialog and load initial parent options
  const openCreateDialog = () => {
    setShowCreateDialog(true);
    loadAvailableParents(newDepartment.department_type, newDepartment.level);
  };

  const handleCreateDepartment = async () => {
    try {
      const token = localStorage.getItem("authToken");
      await axios.post("/api/admin/departments", newDepartment, {
        headers: { Authorization: `Bearer ${token}` },
      });
      toast.success("Department created successfully");
      setShowCreateDialog(false);
      setNewDepartment({
        name: "",
        description: "",
        parent_id: null,
        level: 1,
        department_type: 'main_office'
      });
      fetchDepartments();
    } catch (error: any) {
      toast.error(error.response?.data?.error || "Failed to create department");
    }
  };

  const handleUpdateDepartment = async () => {
    if (!selectedDepartment) return;
    try {
      const token = localStorage.getItem("authToken");
      await axios.put(
        `/api/admin/departments/${selectedDepartment.id}`,
        {
          name: selectedDepartment.name,
          description: selectedDepartment.description,
        },
        {
          headers: { Authorization: `Bearer ${token}` },
        },
      );
      toast.success("Department updated successfully");
      setShowEditDialog(false);
      setSelectedDepartment(null);
      fetchDepartments();
    } catch (error: any) {
      toast.error(error.response?.data?.error || "Failed to update department");
    }
  };

  const handleDeleteDepartment = async () => {
    if (!selectedDepartment) return;
    try {
      const token = localStorage.getItem("authToken");
      await axios.delete(`/api/admin/departments/${selectedDepartment.id}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      toast.success("Department deleted successfully");
      setShowDeleteDialog(false);
      setSelectedDepartment(null);
      fetchDepartments();
    } catch (error: any) {
      toast.error(error.response?.data?.error || "Failed to delete department");
    }
  };

  const formatBytes = (bytes: number) => {
    if (bytes === 0) return "0 Bytes";
    const k = 1024;
    const sizes = ["Bytes", "KB", "MB", "GB", "TB"];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + " " + sizes[i];
  };

  const filteredDepartments = departments.filter((dept) =>
    dept.name.toLowerCase().includes(searchTerm.toLowerCase()),
  );

  // Note: Authentication is handled by the backend endpoints
  // If user is not admin, the API calls will return 403 errors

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
      {/* Header */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle>Department Management</CardTitle>
              <p className="text-sm text-muted-foreground mt-1">
                Manage organizational departments and their settings
              </p>
            </div>
            <Dialog open={showCreateDialog} onOpenChange={setShowCreateDialog}>
              <DialogTrigger asChild>
                <Button onClick={openCreateDialog}>
                  <FiPlus className="h-4 w-4 mr-2" />
                  Add Department
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Create New Department</DialogTitle>
                  <DialogDescription>
                    Add a new department to organize users and resources.
                  </DialogDescription>
                </DialogHeader>
                <div className="grid gap-4 py-4">
                  <div className="grid grid-cols-4 items-center gap-4">
                    <Label htmlFor="name" className="text-right">
                      Name
                    </Label>
                    <Input
                      id="name"
                      value={newDepartment.name}
                      onChange={(e) =>
                        setNewDepartment({
                          ...newDepartment,
                          name: e.target.value,
                        })
                      }
                      className="col-span-3"
                      placeholder="e.g., Human Resources"
                    />
                  </div>

                  <div className="grid grid-cols-4 items-center gap-4">
                    <Label htmlFor="department-type" className="text-right">
                      Office Type
                    </Label>
                    <Select
                      value={newDepartment.department_type}
                      onValueChange={(value: 'main_office' | 'branch_office' | 'admin') =>
                        handleDepartmentTypeChange(value)
                      }
                    >
                      <SelectTrigger className="col-span-3">
                        <SelectValue placeholder="Select office type" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="main_office">Main Office</SelectItem>
                        <SelectItem value="branch_office">Branch Office</SelectItem>
                        <SelectItem value="admin">System Administrator</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="grid grid-cols-4 items-center gap-4">
                    <Label htmlFor="level" className="text-right">
                      Level
                    </Label>
                    <Select
                      value={newDepartment.level.toString()}
                      onValueChange={(value) => handleLevelChange(parseInt(value))}
                      disabled={newDepartment.department_type === 'admin'}
                    >
                      <SelectTrigger className="col-span-3">
                        <SelectValue placeholder="Select level" />
                      </SelectTrigger>
                      <SelectContent>
                        {newDepartment.department_type === 'admin' ? (
                          <SelectItem value="0">Level 0 (Independent)</SelectItem>
                        ) : (
                          <>
                            <SelectItem value="1">Level 1 (Top Level)</SelectItem>
                            <SelectItem value="2">Level 2</SelectItem>
                            <SelectItem value="3">Level 3</SelectItem>
                            <SelectItem value="4">Level 4</SelectItem>
                          </>
                        )}
                      </SelectContent>
                    </Select>
                  </div>

                  {newDepartment.level > 1 && availableParents.length > 0 && (
                    <div className="grid grid-cols-4 items-center gap-4">
                      <Label htmlFor="parent" className="text-right">
                        Parent Department
                      </Label>
                      <Select
                        value={newDepartment.parent_id?.toString() || ""}
                        onValueChange={(value) =>
                          setNewDepartment({
                            ...newDepartment,
                            parent_id: value ? parseInt(value) : null
                          })
                        }
                      >
                        <SelectTrigger className="col-span-3">
                          <SelectValue placeholder="Select parent department" />
                        </SelectTrigger>
                        <SelectContent>
                          {availableParents.map((dept) => (
                            <SelectItem key={dept.id} value={dept.id.toString()}>
                              {dept.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  )}

                  <div className="grid grid-cols-4 items-start gap-4">
                    <Label htmlFor="description" className="text-right">
                      Description
                    </Label>
                    <Textarea
                      id="description"
                      value={newDepartment.description}
                      onChange={(e) =>
                        setNewDepartment({
                          ...newDepartment,
                          description: e.target.value,
                        })
                      }
                      className="col-span-3"
                      placeholder="Department description (optional)"
                      rows={3}
                    />
                  </div>
                </div>
                <DialogFooter>
                  <Button
                    onClick={handleCreateDepartment}
                    disabled={!newDepartment.name.trim()}
                  >
                    Create Department
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          </div>
        </CardHeader>
        <CardContent>
          <div className="flex items-center space-x-2 mb-6">
            <div className="relative flex-1">
              <FiSearch className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search departments..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-10"
              />
            </div>
          </div>

          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Department</TableHead>
                <TableHead>Type & Level</TableHead>
                <TableHead>Description</TableHead>
                <TableHead>Users</TableHead>
                <TableHead>Storage Used</TableHead>
                <TableHead>Created</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredDepartments.map((department) => (
                <TableRow key={department.id}>
                  <TableCell>
                    <div className="flex items-center">
                      <FiHome className="h-4 w-4 mr-2 text-muted-foreground" />
                      <span className="font-medium">{department.name}</span>
                    </div>
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-col">
                      <Badge
                        variant={
                          department.department_type === 'admin' ? 'default' :
                          department.department_type === 'main_office' ? 'secondary' : 'outline'
                        }
                        className="w-fit mb-1"
                      >
                        {department.department_type === 'admin' ? 'System Admin' :
                         department.department_type === 'main_office' ? 'Main Office' : 'Branch Office'}
                      </Badge>
                      <span className="text-xs text-muted-foreground">
                        Level {department.level}
                      </span>
                    </div>
                  </TableCell>
                  <TableCell className="max-w-xs">
                    <p className="truncate text-sm text-muted-foreground">
                      {department.description || "No description"}
                    </p>
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center">
                      <FiUsers className="h-4 w-4 mr-1 text-muted-foreground" />
                      <Badge variant="secondary">
                        {department.user_count} users
                      </Badge>
                    </div>
                  </TableCell>
                  <TableCell>{formatBytes(department.storage_used)}</TableCell>
                  <TableCell>
                    {formatDate(department.created_at) === "Never"
                      ? "���"
                      : formatDate(department.created_at)}
                  </TableCell>
                  <TableCell className="text-right">
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" className="h-8 w-8 p-0">
                          <FiMoreHorizontal className="h-4 w-4" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem
                          onClick={() => {
                            setSelectedDepartment(department);
                            setShowEditDialog(true);
                          }}
                        >
                          <FiEdit2 className="mr-2 h-4 w-4" />
                          Edit
                        </DropdownMenuItem>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem
                          onClick={() => {
                            setSelectedDepartment(department);
                            setShowDeleteDialog(true);
                          }}
                          className="text-destructive"
                          disabled={department.user_count > 0}
                        >
                          <FiTrash2 className="mr-2 h-4 w-4" />
                          Delete
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>

          {filteredDepartments.length === 0 && (
            <div className="text-center py-8">
              <FiHome className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
              <p className="text-muted-foreground mb-4">
                {searchTerm
                  ? "No departments found matching your search"
                  : "No departments found. Create your first department to get started."}
              </p>
              {!searchTerm && departments.length === 0 && (
                <Button
                  variant="outline"
                  onClick={() => {
                    console.log("Retrying department fetch...");
                    fetchDepartments();
                  }}
                >
                  <FiRefreshCw className="h-4 w-4 mr-2" />
                  Retry Loading
                </Button>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Edit Department Dialog */}
      <Dialog open={showEditDialog} onOpenChange={setShowEditDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit Department</DialogTitle>
            <DialogDescription>
              Update department information and settings.
            </DialogDescription>
          </DialogHeader>
          {selectedDepartment && (
            <div className="grid gap-4 py-4">
              <div className="grid grid-cols-4 items-center gap-4">
                <Label htmlFor="edit-name" className="text-right">
                  Name
                </Label>
                <Input
                  id="edit-name"
                  value={selectedDepartment.name}
                  onChange={(e) =>
                    setSelectedDepartment({
                      ...selectedDepartment,
                      name: e.target.value,
                    })
                  }
                  className="col-span-3"
                />
              </div>
              <div className="grid grid-cols-4 items-start gap-4">
                <Label htmlFor="edit-description" className="text-right">
                  Description
                </Label>
                <Textarea
                  id="edit-description"
                  value={selectedDepartment.description || ""}
                  onChange={(e) =>
                    setSelectedDepartment({
                      ...selectedDepartment,
                      description: e.target.value,
                    })
                  }
                  className="col-span-3"
                  rows={3}
                />
              </div>
            </div>
          )}
          <DialogFooter>
            <Button onClick={handleUpdateDepartment}>Update Department</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <AlertDialog open={showDeleteDialog} onOpenChange={setShowDeleteDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Are you absolutely sure?</AlertDialogTitle>
            <AlertDialogDescription>
              This action cannot be undone. This will permanently delete the
              department "{selectedDepartment?.name}".
              {selectedDepartment?.user_count > 0 && (
                <span className="block mt-2 text-destructive font-medium">
                  This department has {selectedDepartment.user_count} users.
                  Please reassign all users before deleting.
                </span>
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDeleteDepartment}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              disabled={selectedDepartment?.user_count > 0}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};
