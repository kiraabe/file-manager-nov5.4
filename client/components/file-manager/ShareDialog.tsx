import React, { useState, useEffect } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { cleanupStuckDialogs } from "@/utils/dialogCleanup";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent } from "@/components/ui/card";
import { FiShare2, FiUsers, FiArrowUp, FiArrowDown, FiArrowRight, FiInfo } from "react-icons/fi";
import { toast } from "sonner";
import { useDialogState } from "@/hooks/useDialogState";
import { useAuth } from "@/context/AuthContext";
import {
  ShareFileRequest,
  ShareFileResponse,
} from "@shared/api";

interface FileItem {
  id: string;
  name: string;
  type: "file" | "folder";
}

interface ShareDialogProps {
  file: FileItem;
  trigger?: React.ReactNode;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  onShare?: (userIds: string[]) => void;
}

interface Department {
  id: number;
  name: string;
  level: number;
  department_type: 'main_office' | 'branch_office' | 'admin';
  parent_id?: number | null;
}

interface User {
  id: string;
  name: string;
  email: string;
  department: string;
  department_id: number;
}

interface EligibleUser extends User {
  departmentName: string;
  departmentLevel: number;
  relationship: string;
}

export const ShareDialog: React.FC<ShareDialogProps> = ({
  file,
  trigger,
  open: controlledOpen,
  onOpenChange,
  onShare,
}) => {
  const dialogState = useDialogState(controlledOpen);
  const { user } = useAuth();
  const isOpen =
    controlledOpen !== undefined ? controlledOpen : dialogState.isOpen;

  // Enhanced setIsOpen with cleanup
  const setIsOpen = (open: boolean) => {
    if (onOpenChange) {
      onOpenChange(open);
    } else {
      dialogState.setIsOpen(open);
    }

    // Cleanup stuck dialogs when closing
    if (!open) {
      setTimeout(() => {
        cleanupStuckDialogs({ verbose: false });
      }, 100);
    }
  };

  const [eligibleUsers, setEligibleUsers] = useState<EligibleUser[]>([]);
  const [selectedUserId, setSelectedUserId] = useState<string>("");
  const [caption, setCaption] = useState<string>("");
  const [isLoading, setIsLoading] = useState(false);
  const [currentDepartment, setCurrentDepartment] = useState<Department | null>(null);
  const [isDepartmentLoading, setIsDepartmentLoading] = useState(false);

  useEffect(() => {
    if (isOpen && user?.department_id) {
      loadEligibleUsers();
    }
  }, [isOpen, user?.department_id]);

  const loadCurrentDepartment = async () => {
    // This will be loaded together with users in loadEligibleUsers
  };

  const loadEligibleUsers = async () => {
    if (!user?.department_id) return;

    setIsLoading(true);
    setIsDepartmentLoading(true);
    try {
      const token = localStorage.getItem('authToken');

      // Get eligible users and current department info in one call
      const response = await fetch(`/api/users/eligible-for-sharing`, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        }
      });

      if (!response.ok) {
        throw new Error('Failed to load eligible users for sharing');
      }

      const data = await response.json();

      // Set current department
      setCurrentDepartment(data.currentDepartment);

      // Set eligible users
      setEligibleUsers(data.eligibleUsers || []);

      if (data.eligibleUsers.length === 0) {
        toast.info('No users available for file sharing from your current department level');
      }

    } catch (error) {
      console.error('Error loading eligible users:', error);
      toast.error('Error loading eligible users for sharing');
      setEligibleUsers([]);
      setCurrentDepartment(null);
    } finally {
      setIsLoading(false);
      setIsDepartmentLoading(false);
    }
  };



  const getUserIcon = (relationship: string) => {
    switch (relationship) {
      case "Parent Department":
        return <FiArrowUp className="h-4 w-4 text-blue-500" />;
      case "Child Department":
        return <FiArrowDown className="h-4 w-4 text-green-500" />;
      case "Cross-Office":
        return <FiArrowRight className="h-4 w-4 text-purple-500" />;
      case "Sibling Department":
        return <FiArrowRight className="h-4 w-4 text-orange-500" />;
      default:
        return <FiUsers className="h-4 w-4 text-gray-500" />;
    }
  };

  const handleShare = async () => {
    if (!selectedUserId) {
      toast.error("Please select a user to share with");
      return;
    }

    if (file.type === "folder") {
      toast.error(
        "Folder sharing is not yet supported. Please share individual files.",
      );
      return;
    }

    dialogState.setLoadingState(true);
    try {
      const requestBody: ShareFileRequest = {
        userIds: [selectedUserId],
        caption: caption.trim() || undefined,
      };

      const token =
        sessionStorage.getItem("authToken") ||
        localStorage.getItem("authToken");
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 10000);

      const response = await fetch(`/api/files/${file.id}/share`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: token ? `Bearer ${token}` : "",
        },
        body: JSON.stringify(requestBody),
        signal: controller.signal,
      });

      clearTimeout(timeoutId);

      if (response.ok) {
        const data: ShareFileResponse = await response.json();
        toast.success(data.message);
        onShare?.([selectedUserId]);

        // Clean up state
        setSelectedUserId("");
        setCaption("");
        setIsOpen(false);
      } else {
        const errorData = await response.json().catch(() => ({}));
        console.error("Share failed:", response.status, errorData);

        if (response.status === 404) {
          toast.error("File not found - it may have been deleted");
        } else if (response.status === 403) {
          toast.error("You don't have permission to share this file");
        } else if (response.status === 400) {
          toast.error(
            errorData.error || "Invalid request - check if user still exists",
          );
        } else {
          toast.error(errorData.error || "Failed to share file");
        }
      }
    } catch (error: any) {
      if (error.name === "AbortError") {
        toast.error("Request timed out. Please try again.");
        dialogState.forceReset();
      } else {
        toast.error("Failed to share file");
      }
    } finally {
      dialogState.setLoadingState(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogTrigger asChild>
        {trigger || (
          <Button variant="outline" size="sm">
            <FiShare2 className="h-4 w-4 mr-2" />
            Share
          </Button>
        )}
      </DialogTrigger>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FiUsers className="h-5 w-5" />
            Share "{file.name}"
          </DialogTitle>
          <DialogDescription>
            {file.type === "folder"
              ? "Folder sharing is currently not supported. Please share individual files instead."
              : "Share this file with users in departments based on your organization's hierarchy rules."}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-6">
          {/* Current User Department Info */}
          {isDepartmentLoading ? (
            <Card className="bg-muted/50">
              <CardContent className="pt-4">
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <div className="animate-spin h-4 w-4 border-2 border-current border-t-transparent rounded-full"></div>
                  <span>Loading your department information...</span>
                </div>
              </CardContent>
            </Card>
          ) : currentDepartment ? (
            <Card className="bg-blue-50 border-blue-200 dark:bg-blue-950/30 dark:border-blue-800">
              <CardContent className="pt-4">
                <div className="flex flex-col gap-2">
                  <div className="flex items-center gap-2 text-sm font-medium text-blue-900 dark:text-blue-100">
                    <FiUsers className="h-4 w-4" />
                    <span>Your Department:</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-blue-800 dark:text-blue-200">{currentDepartment.name}</span>
                    <Badge variant="secondary" className="bg-blue-100 text-blue-800 border-blue-300">
                      Level {currentDepartment.level}
                    </Badge>
                    <Badge variant="outline" className="border-blue-300 text-blue-700">
                      {currentDepartment.department_type.replace('_', ' ').toUpperCase()}
                    </Badge>
                  </div>
                  <p className="text-xs text-blue-700 dark:text-blue-300">
                    You can share files with departments at your level ±1 (parent, siblings, children)
                  </p>
                </div>
              </CardContent>
            </Card>
          ) : (
            <Card className="bg-red-50 border-red-200 dark:bg-red-950/30 dark:border-red-800">
              <CardContent className="pt-4">
                <div className="flex items-center gap-2 text-sm text-red-700 dark:text-red-300">
                  <span>⚠️ Could not load your department information. Please try again.</span>
                </div>
              </CardContent>
            </Card>
          )}

          {/* User Selection */}
          <div className="space-y-2">
            <Label htmlFor="user">Select User to Share With</Label>
            <Select value={selectedUserId} onValueChange={setSelectedUserId} disabled={isLoading}>
              <SelectTrigger>
                <SelectValue
                  placeholder={isLoading ? "Loading eligible users..." : "Choose a user from allowed departments"}
                />
              </SelectTrigger>
              <SelectContent>
                {eligibleUsers.map((user) => (
                  <SelectItem key={user.id} value={user.id}>
                    <div className="flex items-center gap-3 py-1">
                      {getUserIcon(user.relationship)}
                      <div className="flex flex-col flex-1">
                        <div className="flex items-center gap-2">
                          <span className="font-medium">{user.name}</span>
                          <Badge variant="outline" className="text-xs">
                            {user.relationship}
                          </Badge>
                        </div>
                        <div className="flex items-center gap-2 text-xs text-muted-foreground">
                          <span>{user.email}</span>
                          <span>•</span>
                          <span>{user.departmentName} (Level {user.departmentLevel})</span>
                        </div>
                      </div>
                    </div>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            {!isLoading && eligibleUsers.length === 0 && (
              <p className="text-sm text-muted-foreground">
                No users available for file sharing from your current department level
              </p>
            )}
          </div>

          {/* Caption Field */}
          <div className="space-y-2">
            <Label htmlFor="caption">Caption <span className="text-xs text-muted-foreground">(Help recipient understand the file purpose)</span></Label>
            <Textarea
              id="caption"
              placeholder="Brief description of what this file contains..."
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              rows={3}
              maxLength={200}
              className="resize-none"
            />
            <p className="text-xs text-muted-foreground">
              {caption.length}/200 characters • This caption will be visible to the recipient
            </p>
          </div>
        </div>

        {/* Actions */}
        <div className="flex justify-end space-x-2 pt-4">
          <Button
            variant="outline"
            onClick={() => setIsOpen(false)}
            disabled={dialogState.isLoading}
          >
            Cancel
          </Button>
          <Button
            onClick={handleShare}
            disabled={!selectedUserId || dialogState.isLoading}
          >
            {dialogState.isLoading ? "Sharing..." : "Share File"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
};
