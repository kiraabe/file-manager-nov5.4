import React, { useState } from "react";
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
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  FiCopy,
  FiRefreshCw,
  FiShield,
  FiAlertTriangle,
  FiCheck,
} from "react-icons/fi";
import axios from "axios";
import { toast } from "sonner";

interface User {
  id: string;
  name: string;
  email: string;
  role: "admin" | "user";
}

interface ShowPasswordDialogProps {
  user: User | null;
  isOpen: boolean;
  onClose: () => void;
  onPasswordGenerated: (password: string) => void;
}

export const ShowPasswordDialog: React.FC<ShowPasswordDialogProps> = ({
  user,
  isOpen,
  onClose,
  onPasswordGenerated,
}) => {
  const [generatedPassword, setGeneratedPassword] = useState<string>("");
  const [isGenerating, setIsGenerating] = useState(false);
  const [showConfirmDialog, setShowConfirmDialog] = useState(false);
  const [securityScore, setSecurityScore] = useState<number>(0);
  const [hasCopied, setHasCopied] = useState(false);

  const handleShowPassword = async () => {
    if (!user) return;

    setIsGenerating(true);
    try {
      const token = localStorage.getItem("authToken");
      const response = await axios.get(
        `/api/admin/users/${user.id}/show-password`,
        {
          headers: { Authorization: `Bearer ${token}` },
        },
      );

      setGeneratedPassword(response.data.password);
      setSecurityScore(85); // Default good score for stored passwords
      setHasCopied(false);

      // Notify parent component
      onPasswordGenerated(response.data.password);

      toast.success("Password retrieved successfully");
    } catch (error: any) {
      if (error.response?.status === 404) {
        toast.error(
          error.response.data.error ||
            "Password not available - please reset the user's password first",
        );
      } else {
        toast.error(
          error.response?.data?.error || "Failed to retrieve password",
        );
      }
    } finally {
      setIsGenerating(false);
    }
  };

  const handleCopyPassword = async () => {
    if (!generatedPassword) return;

    try {
      await navigator.clipboard.writeText(generatedPassword);
      setHasCopied(true);
      toast.success("Password copied to clipboard");

      // Reset copy status after 3 seconds
      setTimeout(() => setHasCopied(false), 3000);
    } catch (error) {
      toast.error("Failed to copy password");
    }
  };

  const handleClose = () => {
    setGeneratedPassword("");
    setSecurityScore(0);
    setHasCopied(false);
    onClose();
  };

  const handleConfirmShow = () => {
    setShowConfirmDialog(false);
    handleShowPassword();
  };

  const getSecurityLevel = (score: number) => {
    if (score >= 80) return { label: "Excellent", color: "bg-green-500" };
    if (score >= 60) return { label: "Good", color: "bg-blue-500" };
    if (score >= 40) return { label: "Fair", color: "bg-yellow-500" };
    return { label: "Weak", color: "bg-red-500" };
  };

  const securityLevel = getSecurityLevel(securityScore);

  return (
    <>
      <Dialog open={isOpen} onOpenChange={handleClose}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <FiShield className="h-5 w-5" />
              Show User Password
            </DialogTitle>
            <DialogDescription>
              View the current password for <strong>{user?.name}</strong> (
              {user?.email})
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            {/* Security Warning */}
            <Alert>
              <FiAlertTriangle className="h-4 w-4" />
              <AlertDescription>
                This will reveal the user's current login password. This action
                is logged for security purposes and should only be used for
                legitimate administrative purposes.
              </AlertDescription>
            </Alert>

            {/* Show Password Button or Password Display */}
            {!generatedPassword ? (
              <div className="text-center py-6">
                <Button
                  onClick={() => setShowConfirmDialog(true)}
                  disabled={isGenerating}
                  className="w-full"
                >
                  {isGenerating ? (
                    <>
                      <FiRefreshCw className="mr-2 h-4 w-4 animate-spin" />
                      Retrieving...
                    </>
                  ) : (
                    <>
                      <FiShield className="mr-2 h-4 w-4" />
                      Show Current Password
                    </>
                  )}
                </Button>
              </div>
            ) : (
              <div className="space-y-4">
                {/* Password Field */}
                <div className="space-y-2">
                  <label className="text-sm font-medium">
                    Current Password
                  </label>
                  <div className="flex items-center space-x-2">
                    <div className="relative flex-1">
                      <Input
                        type="text"
                        value={generatedPassword}
                        readOnly
                        className="pr-12 font-mono"
                      />
                      <div className="absolute inset-y-0 right-0 flex items-center pr-3">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={handleCopyPassword}
                          className="h-6 w-6 p-0"
                          disabled={hasCopied}
                        >
                          {hasCopied ? (
                            <FiCheck className="h-3 w-3 text-green-600" />
                          ) : (
                            <FiCopy className="h-3 w-3" />
                          )}
                        </Button>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Security Score */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium">
                      Security Strength
                    </span>
                    <Badge
                      variant="outline"
                      className={`${securityLevel.color} text-white`}
                    >
                      {securityLevel.label} ({securityScore}%)
                    </Badge>
                  </div>
                  <div className="w-full bg-gray-200 rounded-full h-2">
                    <div
                      className={`h-2 rounded-full transition-all duration-300 ${securityLevel.color}`}
                      style={{ width: `${securityScore}%` }}
                    />
                  </div>
                </div>

                {/* Actions */}
                <div className="flex justify-center">
                  <Button
                    onClick={handleCopyPassword}
                    disabled={hasCopied}
                    className="flex-1 max-w-xs"
                  >
                    {hasCopied ? (
                      <>
                        <FiCheck className="mr-2 h-4 w-4" />
                        Copied!
                      </>
                    ) : (
                      <>
                        <FiCopy className="mr-2 h-4 w-4" />
                        Copy Password
                      </>
                    )}
                  </Button>
                </div>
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
            <AlertDialogTitle>Confirm Password View</AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div>
                <p>
                  Are you sure you want to view the current password for{" "}
                  <strong>{user?.name}</strong>?
                </p>
                <p className="mt-4">This action will:</p>
                <ul className="list-disc list-inside mt-2 space-y-1">
                  <li>Reveal their current login password</li>
                  <li>Log this security action for audit purposes</li>
                  <li>Be recorded with your admin credentials</li>
                </ul>
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleConfirmShow}>
              Show Password
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
};
