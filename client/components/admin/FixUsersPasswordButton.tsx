import React, { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import {
  FiTool,
  FiAlertTriangle,
  FiRefreshCw,
  FiCheck,
  FiUsers,
} from "react-icons/fi";
import axios from "axios";
import { toast } from "sonner";

interface FixUsersPasswordButtonProps {
  onUsersFixed?: () => void;
}

export const FixUsersPasswordButton: React.FC<FixUsersPasswordButtonProps> = ({
  onUsersFixed,
}) => {
  const [showDialog, setShowDialog] = useState(false);
  const [showConfirmDialog, setShowConfirmDialog] = useState(false);
  const [isFixing, setIsFixing] = useState(false);
  const [fixResults, setFixResults] = useState<any>(null);

  const handleFixUsers = async () => {
    setIsFixing(true);
    try {
      const token = localStorage.getItem("authToken");
      const response = await axios.post(
        "/api/admin/fix-users-plain-passwords",
        {},
        {
          headers: { Authorization: `Bearer ${token}` },
        },
      );

      setFixResults(response.data);
      toast.success(`Fixed ${response.data.fixed_users} users successfully`);

      if (onUsersFixed) {
        onUsersFixed();
      }
    } catch (error: any) {
      toast.error(error.response?.data?.error || "Failed to fix users");
    } finally {
      setIsFixing(false);
    }
  };

  const handleConfirmFix = () => {
    setShowConfirmDialog(false);
    handleFixUsers();
  };

  const handleClose = () => {
    setShowDialog(false);
    setFixResults(null);
  };

  return (
    <>
      <Button
        variant="outline"
        size="sm"
        onClick={() => setShowDialog(true)}
        className="text-orange-600 border-orange-200 hover:bg-orange-50"
      >
        <FiTool className="mr-2 h-4 w-4" />
        Fix Legacy Users
      </Button>

      <Dialog open={showDialog} onOpenChange={handleClose}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <FiUsers className="h-5 w-5" />
              Fix Legacy Users
            </DialogTitle>
            <DialogDescription>
              Some users may not have their passwords stored for admin access.
              This tool will fix existing users.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            {!fixResults ? (
              <>
                <Alert>
                  <FiAlertTriangle className="h-4 w-4" />
                  <AlertDescription>
                    This will generate temporary passwords for users who don't
                    have their passwords stored for admin access. Users will
                    need to change these temporary passwords.
                  </AlertDescription>
                </Alert>

                <div className="text-center py-6">
                  <Button
                    onClick={() => setShowConfirmDialog(true)}
                    disabled={isFixing}
                    className="w-full"
                  >
                    {isFixing ? (
                      <>
                        <FiRefreshCw className="mr-2 h-4 w-4 animate-spin" />
                        Fixing Users...
                      </>
                    ) : (
                      <>
                        <FiTool className="mr-2 h-4 w-4" />
                        Fix Legacy Users
                      </>
                    )}
                  </Button>
                </div>
              </>
            ) : (
              <div className="space-y-4">
                <div className="text-center">
                  <FiCheck className="h-8 w-8 text-green-600 mx-auto mb-2" />
                  <h3 className="font-medium">Users Fixed Successfully</h3>
                </div>

                <div className="space-y-2">
                  <div className="flex justify-between items-center">
                    <span className="text-sm text-muted-foreground">
                      Total Users Processed:
                    </span>
                    <Badge variant="outline">{fixResults.total_users}</Badge>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-sm text-muted-foreground">
                      Users Fixed:
                    </span>
                    <Badge variant="default">{fixResults.fixed_users}</Badge>
                  </div>
                </div>

                {fixResults.user_details &&
                  fixResults.user_details.length > 0 && (
                    <Alert>
                      <FiAlertTriangle className="h-4 w-4" />
                      <AlertDescription>
                        Users have been assigned temporary passwords. They
                        should change these passwords on their next login.
                      </AlertDescription>
                    </Alert>
                  )}
              </div>
            )}
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={handleClose}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Confirmation Dialog */}
      <AlertDialog open={showConfirmDialog} onOpenChange={setShowConfirmDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Confirm User Fix</AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div>
                <p>Are you sure you want to fix legacy users?</p>
                <p className="mt-4">This will:</p>
                <ul className="list-disc list-inside mt-2 space-y-1">
                  <li>Find users without stored passwords</li>
                  <li>Generate temporary passwords for them</li>
                  <li>
                    Allow you to use "Show Password" feature for these users
                  </li>
                  <li>Log this action for security purposes</li>
                </ul>
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleConfirmFix}>
              Fix Users
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
};
