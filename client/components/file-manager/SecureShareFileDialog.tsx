import React, { useState, useEffect } from "react";
import { toast } from "sonner";
import axios from "axios";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { FiUser, FiUsers, FiShare2, FiAlertTriangle, FiHome } from "react-icons/fi";

interface FileItem {
  id: string;
  name: string;
  type: "file" | "folder";
  size?: number;
}

interface EligibleUser {
  id: string;
  name: string;
  email: string;
  department: string;
  department_id: number;
  departmentName: string;
  departmentLevel: number;
  relationship: string;
}

interface DepartmentInfo {
  id: number;
  name: string;
  level: number;
  path: string;
}

interface EligibleUsersResponse {
  currentDepartment: DepartmentInfo;
  eligibleUsers: EligibleUser[];
}

interface SecureShareFileDialogProps {
  file: FileItem | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onShareComplete?: () => void;
}

export const SecureShareFileDialog: React.FC<SecureShareFileDialogProps> = ({
  file,
  open,
  onOpenChange,
  onShareComplete,
}) => {
  const [selectedUserId, setSelectedUserId] = useState<string>("");
  const [caption, setCaption] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [isLoadingUsers, setIsLoadingUsers] = useState(false);
  const [eligibleUsers, setEligibleUsers] = useState<EligibleUser[]>([]);
  const [currentDepartment, setCurrentDepartment] = useState<DepartmentInfo | null>(null);
  const [error, setError] = useState<string>("");

  // Load eligible users when dialog opens
  useEffect(() => {
    if (open && file) {
      loadEligibleUsers();
    } else {
      // Reset state when dialog closes
      setSelectedUserId("");
      setCaption("");
      setError("");
      setEligibleUsers([]);
      setCurrentDepartment(null);
    }
  }, [open, file]);

  const loadEligibleUsers = async () => {
    setIsLoadingUsers(true);
    setError("");

    try {
      const token = localStorage.getItem('authToken');
      if (!token) {
        setError("Authentication required. Please log in again.");
        return;
      }

      const response = await axios.get<EligibleUsersResponse>("/api/users/eligible-for-sharing", {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        }
      });

      if (response.data && response.data.currentDepartment && Array.isArray(response.data.eligibleUsers)) {
        setCurrentDepartment(response.data.currentDepartment);
        setEligibleUsers(response.data.eligibleUsers);

        if (response.data.eligibleUsers.length === 0) {
          setError("No users available for sharing in your organizational hierarchy.");
        }
      } else {
        console.error("Invalid API response structure:", response.data);
        setError("⚠️ Could not load your department information. Please try again.");
      }
    } catch (error: any) {
      console.error("Error loading eligible users:", error);
      
      if (error.response?.status === 404) {
        setError("⚠️ Could not load your department information. Please try again.");
      } else if (error.response?.status === 401) {
        setError("Authentication required. Please log in again.");
      } else if (error.response?.status === 500) {
        setError("��️ Could not load your department information. Please try again.");
      } else {
        setError("Network error. Please check your connection and try again.");
      }
    } finally {
      setIsLoadingUsers(false);
    }
  };

  const handleShare = async () => {
    if (!file || !selectedUserId) {
      toast.error("Please select a user to share with.");
      return;
    }

    // Prevent folder sharing
    if (file.type === "folder") {
      toast.error("Folder sharing is not currently supported. Please share individual files.");
      return;
    }

    // Additional validation: ensure selected user is in the eligible list
    const isUserEligible = eligibleUsers.some(user => user.id === selectedUserId);
    if (!isUserEligible) {
      toast.error("Selected user is not eligible for sharing according to hierarchy rules.");
      return;
    }

    setIsLoading(true);

    try {
      const token = localStorage.getItem('authToken');
      if (!token) {
        toast.error("Authentication required. Please log in again.");
        return;
      }

      const response = await axios.post(`/api/files/${file.id}/share`, {
        userId: selectedUserId,
        permission: 'read',
        message: caption.trim() || undefined,
      }, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        }
      });

      if (response.data) {
        toast.success("File shared successfully!");
        onOpenChange(false);
        onShareComplete?.();
      } else {
        toast.error("File sharing response was invalid. Please verify the sharing was successful.");
      }
    } catch (error: any) {
      console.error("Error sharing file:", error);
      
      let errorMessage = "Failed to share file. Please try again.";
      
      if (error.response?.status === 403) {
        errorMessage = "Access denied. You don't have permission to share this file.";
      } else if (error.response?.status === 404) {
        errorMessage = "File not found or user not found.";
      } else if (error.response?.status === 400) {
        errorMessage = error.response.data?.error || "Invalid sharing request.";
      } else if (error.response?.data?.error) {
        errorMessage = error.response.data.error;
      }
      
      toast.error(errorMessage);
    } finally {
      setIsLoading(false);
    }
  };

  const getRelationshipBadgeColor = (relationship: string) => {
    switch (relationship.toLowerCase()) {
      case "parent": return "bg-blue-100 text-blue-800 border-blue-200";
      case "child": return "bg-green-100 text-green-800 border-green-200";
      case "sibling": return "bg-yellow-100 text-yellow-800 border-yellow-200";
      case "cross-office": return "bg-purple-100 text-purple-800 border-purple-200";
      default: return "bg-gray-100 text-gray-800 border-gray-200";
    }
  };

  const getRelationshipDisplayName = (relationship: string) => {
    switch (relationship.toLowerCase()) {
      case "parent": return "Parent Dept";
      case "child": return "Child Dept";
      case "sibling": return "Sibling Dept";
      case "cross-office": return "Cross-Office";
      default: return relationship;
    }
  };

  const selectedUser = eligibleUsers.find(user => user.id === selectedUserId);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl max-w-[95vw] max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-lg font-semibold">
            <FiShare2 className="h-5 w-5" />
            Share File
          </DialogTitle>
          <DialogDescription>
            {file?.type === "folder"
              ? "Folder sharing is not currently supported. Please share individual files."
              : "Share with users in your organizational hierarchy."
            }
          </DialogDescription>

          {/* File Info Section - Outside of DialogDescription to avoid nesting issues */}
          {file?.type !== "folder" && (
            <div className="flex items-center gap-2 p-2 bg-blue-50 rounded-md border mt-2">
              <span className="text-xs font-medium text-blue-700">File:</span>
              <span
                className="text-sm font-medium text-blue-900 break-all"
                title={file?.name}
              >
                {file?.name}
              </span>
            </div>
          )}
        </DialogHeader>

        <div className="space-y-4">
          {/* Current Department Info */}
          {currentDepartment && (
            <div className="space-y-2">
              <Label className="flex items-center gap-2 text-sm font-medium">
                <FiHome className="h-4 w-4" />
                Your Department
              </Label>
              <div className="flex items-center gap-2 p-3 bg-blue-50 rounded-lg border border-blue-200">
                <div className="text-sm">
                  <span
                    className="font-medium text-blue-900 break-words"
                    title={currentDepartment.name}
                  >
                    {currentDepartment.name}
                  </span>
                  <div className="text-xs text-blue-600 mt-1">
                    {currentDepartment.path}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Error Message */}
          {error && (
            <Alert variant="destructive">
              <FiAlertTriangle className="h-4 w-4" />
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}

          {/* Folder Sharing Warning */}
          {file?.type === "folder" && (
            <Alert variant="destructive">
              <FiAlertTriangle className="h-4 w-4" />
              <AlertDescription>
                Folder sharing is not currently supported. Please share individual files instead.
              </AlertDescription>
            </Alert>
          )}

          {/* User Selection */}
          {!error && file?.type !== "folder" && (
            <div className="space-y-3">
              <Label htmlFor="user-select" className="flex items-center gap-2 text-sm font-medium">
                <FiUsers className="h-4 w-4" />
                Select User to Share With *
              </Label>
              
              {isLoadingUsers ? (
                <div className="flex items-center justify-center p-3 border rounded-md">
                  <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-primary"></div>
                  <span className="ml-2 text-sm text-muted-foreground">Loading eligible users...</span>
                </div>
              ) : (
                <Select value={selectedUserId} onValueChange={setSelectedUserId}>
                  <SelectTrigger className="h-auto min-h-[2.5rem]">
                    <SelectValue placeholder="Choose a user from your organization" />
                  </SelectTrigger>
                  <SelectContent
                    className="max-h-[350px] w-full min-w-[500px] z-50"
                    position="popper"
                    align="start"
                    sideOffset={4}
                    avoidCollisions={true}
                    collisionPadding={8}
                  >
                    <div className="max-h-[330px] overflow-y-auto scrollbar-thin">
                      {eligibleUsers.map((user) => (
                        <SelectItem
                          key={user.id}
                          value={user.id}
                          className="cursor-pointer hover:bg-accent focus:bg-accent p-4 border-b border-border/50 last:border-b-0"
                        >
                          <div className="w-full space-y-3">
                            {/* User Info Row */}
                            <div className="flex items-start gap-3">
                              <FiUser className="h-4 w-4 mt-1 text-muted-foreground flex-shrink-0" />
                              <div className="flex-1 min-w-0 space-y-1">
                                <div
                                  className="font-medium text-sm leading-tight break-words"
                                  title={user.name}
                                >
                                  {user.name}
                                </div>
                                <div
                                  className="text-xs text-muted-foreground leading-tight break-all"
                                  title={user.email}
                                >
                                  {user.email}
                                </div>
                              </div>
                            </div>

                            {/* Department & Role Tags */}
                            <div className="flex flex-wrap gap-2 ml-7">
                              <Badge
                                variant="outline"
                                className="text-xs px-2 py-1 leading-tight whitespace-normal break-words"
                                title={user.departmentName}
                              >
                                {user.departmentName}
                              </Badge>
                              <Badge
                                className={`text-xs px-2 py-1 leading-tight whitespace-nowrap ${getRelationshipBadgeColor(user.relationship)}`}
                                title={`Department Relationship: ${user.relationship}`}
                              >
                                {getRelationshipDisplayName(user.relationship)}
                              </Badge>
                            </div>
                          </div>
                        </SelectItem>
                      ))}
                    </div>
                  </SelectContent>
                </Select>
              )}

              {eligibleUsers.length > 0 && (
                <p className="text-xs text-muted-foreground">
                  Showing {eligibleUsers.length} eligible user{eligibleUsers.length !== 1 ? 's' : ''} based on organizational hierarchy rules.
                </p>
              )}
            </div>
          )}

          {/* Selected User Info */}
          {selectedUser && (
            <div className="p-4 bg-green-50 rounded-lg border border-green-200">
              <div className="flex items-start gap-3">
                <FiUser className="h-5 w-5 text-green-600 mt-1 flex-shrink-0" />
                <div className="flex-1 min-w-0 space-y-2">
                  <div
                    className="font-medium text-green-900 break-words leading-tight"
                    title={selectedUser.name}
                  >
                    {selectedUser.name}
                  </div>
                  <div
                    className="text-green-700 text-sm break-all leading-tight"
                    title={selectedUser.email}
                  >
                    {selectedUser.email}
                  </div>
                  <div className="flex flex-wrap gap-2 mt-3">
                    <Badge
                      variant="outline"
                      className="text-xs bg-white border-green-300 text-green-800 px-2 py-1 leading-tight whitespace-normal break-words"
                      title={selectedUser.departmentName}
                    >
                      {selectedUser.departmentName}
                    </Badge>
                    <Badge
                      className={`text-xs px-2 py-1 leading-tight whitespace-nowrap ${getRelationshipBadgeColor(selectedUser.relationship)}`}
                      title={`Department Relationship: ${selectedUser.relationship}`}
                    >
                      {getRelationshipDisplayName(selectedUser.relationship)}
                    </Badge>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Caption Field */}
          {!error && file?.type !== "folder" && (
            <div className="space-y-3">
              <Label htmlFor="caption" className="text-sm font-medium">
                Caption
                <span className="ml-1 text-xs text-muted-foreground">(Help recipients understand what this file is about)</span>
              </Label>
              <Textarea
                id="caption"
                placeholder="Brief description of what this file contains or its purpose..."
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
                rows={3}
                maxLength={200}
                className="resize-none"
              />
              <p className="text-xs text-muted-foreground">
                {caption.length}/200 characters
              </p>
            </div>
          )}

          {/* Action Buttons */}
          <div className="flex gap-2 pt-4">
            <Button
              variant="outline"
              onClick={() => onOpenChange(false)}
              className="flex-1"
              disabled={isLoading}
            >
              Cancel
            </Button>
            <Button
              onClick={handleShare}
              disabled={!selectedUserId || isLoading || !!error || isLoadingUsers || file?.type === "folder"}
              className="flex-1"
            >
              {isLoading ? "Sharing..." : "Share File"}
            </Button>
          </div>

          {/* Security Notice */}
          <div className="p-3 bg-gray-50 rounded-lg">
            <p className="text-xs text-gray-600">
              <strong>Security Notice:</strong> File sharing is restricted by organizational hierarchy. 
              Only users within your department's parent, children, sibling departments, or cross-office 
              communication rules can receive shared files.
            </p>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};
