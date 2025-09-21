import React, { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogPortal,
  DialogOverlay,
} from "@/components/ui/dialog";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { cn } from "@/lib/utils";
import { FiLock, FiAlertTriangle, FiCheck, FiX, FiEye, FiEyeOff } from "react-icons/fi";
import { toast } from "sonner";
import { useAuth } from "@/context/AuthContext";

interface PasswordValidation {
  isValid: boolean;
  score: number;
  strength: string;
  errors: string[];
  suggestions: string[];
}

// Custom DialogContent without close button for forced password change
const DialogContentWithoutClose = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Content>
>(({ className, children, ...props }, ref) => (
  <DialogPortal>
    <DialogOverlay />
    <DialogPrimitive.Content
      ref={ref}
      className={cn(
        "fixed left-[50%] top-[50%] z-50 grid w-full max-w-lg translate-x-[-50%] translate-y-[-50%] gap-4 border bg-background p-6 shadow-lg duration-200 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95 data-[state=closed]:slide-out-to-left-1/2 data-[state=closed]:slide-out-to-top-[48%] data-[state=open]:slide-in-from-left-1/2 data-[state=open]:slide-in-from-top-[48%] sm:rounded-lg",
        className,
      )}
      {...props}
    >
      {children}
      {/* No close button here - unlike the standard DialogContent */}
    </DialogPrimitive.Content>
  </DialogPortal>
));
DialogContentWithoutClose.displayName = "DialogContentWithoutClose";

interface ForcePasswordChangeDialogProps {
  isOpen: boolean;
  onPasswordChanged: () => void;
}

export const ForcePasswordChangeDialog: React.FC<
  ForcePasswordChangeDialogProps
> = ({ isOpen, onPasswordChanged }) => {
  const [isLoading, setIsLoading] = useState(false);
  const [showPasswords, setShowPasswords] = useState({
    current: false,
    new: false,
    confirm: false,
  });
  const [passwordForm, setPasswordForm] = useState({
    currentPassword: "",
    newPassword: "",
    confirmPassword: "",
  });
  const [passwordValidation, setPasswordValidation] = useState<PasswordValidation | null>(null);

  const { user, logout, refreshAuth } = useAuth();

  // Enhanced password validation function
  const validatePassword = (password: string): PasswordValidation => {
    const errors: string[] = [];
    const suggestions: string[] = [];

    // Length check
    if (password.length < 8) {
      errors.push("Password must be at least 8 characters long");
      suggestions.push("Use at least 8 characters");
    }

    // Uppercase check
    if (!/[A-Z]/.test(password)) {
      errors.push("Password must contain at least one uppercase letter");
      suggestions.push("Add uppercase letters (A-Z)");
    }

    // Lowercase check
    if (!/[a-z]/.test(password)) {
      errors.push("Password must contain at least one lowercase letter");
      suggestions.push("Add lowercase letters (a-z)");
    }

    // Number check
    if (!/\d/.test(password)) {
      errors.push("Password must contain at least one number");
      suggestions.push("Add numbers (0-9)");
    }

    // Special character check
    if (!/[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]/.test(password)) {
      errors.push("Password must contain at least one special character");
      suggestions.push("Add special characters (!@#$%^&*)");
    }

    // Common patterns check
    const commonPatterns = [
      /123456/,
      /password/i,
      /qwerty/i,
      /admin/i,
      /123/,
      /abc/i,
    ];

    commonPatterns.forEach(pattern => {
      if (pattern.test(password)) {
        errors.push("Password contains common patterns that are easy to guess");
        suggestions.push("Avoid common words and patterns");
      }
    });

    // Sequential characters check
    if (/(.)\1{2,}/.test(password)) {
      errors.push("Password should not contain repeated characters");
      suggestions.push("Avoid repeating the same character");
    }

    // Calculate strength score
    let score = 0;
    if (password.length >= 8) score += 20;
    if (password.length >= 12) score += 10;
    if (/[A-Z]/.test(password)) score += 15;
    if (/[a-z]/.test(password)) score += 15;
    if (/\d/.test(password)) score += 15;
    if (/[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]/.test(password)) score += 15;
    if (password.length >= 16) score += 10;

    // Bonus for variety
    const uniqueChars = new Set(password).size;
    if (uniqueChars >= password.length * 0.8) score += 5;

    // Determine strength level
    let strength = "Very Weak";
    if (score >= 90) strength = "Excellent";
    else if (score >= 70) strength = "Strong";
    else if (score >= 50) strength = "Good";
    else if (score >= 30) strength = "Fair";
    else if (score >= 20) strength = "Weak";

    return {
      isValid: errors.length === 0 && score >= 50,
      score: Math.min(score, 100),
      strength,
      errors,
      suggestions: errors.length > 0 ? suggestions : [],
    };
  };

  // Get strength color for progress bar
  const getStrengthColor = (score: number) => {
    if (score >= 90) return "text-green-600";
    if (score >= 70) return "text-green-500";
    if (score >= 50) return "text-yellow-500";
    if (score >= 30) return "text-orange-500";
    return "text-red-500";
  };

  // Update password validation when new password changes
  useEffect(() => {
    if (passwordForm.newPassword) {
      setPasswordValidation(validatePassword(passwordForm.newPassword));
    } else {
      setPasswordValidation(null);
    }
  }, [passwordForm.newPassword]);

  const handleChangePassword = async () => {
    // Enhanced validation
    if (!passwordForm.currentPassword) {
      toast.error("Please enter your current password");
      return;
    }

    if (!passwordForm.newPassword) {
      toast.error("Please enter a new password");
      return;
    }

    if (!passwordValidation?.isValid) {
      toast.error("Please ensure your new password meets all security requirements");
      return;
    }

    if (passwordForm.newPassword !== passwordForm.confirmPassword) {
      toast.error("New passwords don't match");
      return;
    }

    if (passwordForm.currentPassword === passwordForm.newPassword) {
      toast.error("New password must be different from current password");
      return;
    }

    // Check for common default passwords
    const defaultPasswords = ['password123', 'admin123', 'user123', '12345678', 'password'];
    if (defaultPasswords.includes(passwordForm.newPassword.toLowerCase())) {
      toast.error("Please choose a more secure password that is not commonly used");
      return;
    }

    setIsLoading(true);

    // Create abort controller for request timeout
    const abortController = new AbortController();
    const timeoutId = setTimeout(() => {
      abortController.abort();
    }, 10000); // 10 second timeout

    try {
      // Get token using same logic as AuthContext
      const getValidToken = () => {
        const sessionToken = sessionStorage.getItem("authToken");
        const localToken = localStorage.getItem("authToken");
        const isPersistent = localStorage.getItem("authTokenPersistent") === "true";
        const expirationStr = localStorage.getItem("authTokenExpiration");

        // Prefer session token
        if (sessionToken) return sessionToken;

        // Check persistent token validity
        if (localToken && isPersistent && expirationStr) {
          const expiration = new Date(expirationStr);
          if (expiration > new Date()) {
            return localToken;
          }
        }

        // Fallback to local token
        return localToken;
      };

      const token = getValidToken();

      if (!token) {
        toast.error("Authentication token not found. Please log in again.");
        return;
      }

      const response = await fetch("/api/profile/change-password", {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          currentPassword: passwordForm.currentPassword,
          newPassword: passwordForm.newPassword,
          forceChange: true, // Flag to indicate this is a forced change
        }),
        signal: abortController.signal,
      });

      clearTimeout(timeoutId);

      if (response.ok) {
        // Reset form
        setPasswordForm({
          currentPassword: "",
          newPassword: "",
          confirmPassword: "",
        });

        toast.success("Password changed successfully!");

        // Refresh user data to get updated force_password_change status
        try {
          await refreshAuth();
        } catch (refreshError) {
          console.warn("Failed to refresh auth after password change:", refreshError);
        }

        onPasswordChanged();
      } else {
        // Safely handle error response
        let errorMessage = "Failed to change password";
        try {
          const errorData = await response.json();
          errorMessage = errorData.error || errorMessage;
        } catch (jsonError) {
          // If JSON parsing fails, use status text or default message
          errorMessage = response.statusText || errorMessage;
        }
        toast.error(errorMessage);
      }
    } catch (error: any) {
      console.error("Error changing password:", error);

      if (error.name === "AbortError") {
        toast.error("Request timed out. Please try again.");
      } else {
        toast.error("Failed to change password. Please try again.");
      }
    } finally {
      clearTimeout(timeoutId);
      setIsLoading(false);
    }
  };

  const handleInputChange = (
    field: keyof typeof passwordForm,
    value: string,
  ) => {
    setPasswordForm((prev) => ({
      ...prev,
      [field]: value,
    }));
  };

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => {
        // Prevent closing the dialog at all costs
        // If user somehow tries to close without changing password, log them out
        if (!open && user?.force_password_change === true) {
          console.warn("User attempted to bypass password change requirement. Logging out for security.");
          logout();
        }
      }}
    >
      <DialogContentWithoutClose
        className="sm:max-w-[425px]"
        onPointerDownOutside={(e) => {
          // Prevent ALL outside clicks - password change is mandatory
          e.preventDefault();
        }}
        onEscapeKeyDown={(e) => {
          // Prevent Escape key from closing the dialog
          e.preventDefault();
        }}
      >
        <DialogHeader className="text-center">
          <div className="mx-auto mb-4 h-12 w-12 rounded-full bg-amber-100 dark:bg-amber-900/20 flex items-center justify-center">
            <FiAlertTriangle className="h-6 w-6 text-amber-600 dark:text-amber-400" />
          </div>
          <DialogTitle className="text-xl text-center">
            Password Change Required
          </DialogTitle>
          <DialogDescription className="text-center">
            You must change your password before continuing. This is required for security purposes.
          </DialogDescription>
          <div className="text-sm bg-muted p-2 rounded text-foreground text-center mt-2">
            <strong>Important:</strong> This dialog cannot be closed until you change your password.
            Attempting to bypass this will log you out automatically.
          </div>
        </DialogHeader>

        <div className="space-y-4 mt-6">
          <div>
            <Label
              htmlFor="currentPassword"
              className="flex items-center gap-2"
            >
              <FiLock className="h-4 w-4" />
              Current Password
            </Label>
            <div className="relative">
              <Input
                id="currentPassword"
                type={showPasswords.current ? "text" : "password"}
                placeholder="Enter your current password"
                value={passwordForm.currentPassword}
                onChange={(e) =>
                  handleInputChange("currentPassword", e.target.value)
                }
                disabled={isLoading}
                className="mt-1 pr-10"
              />
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="absolute right-0 top-1 h-9 w-9 px-0"
                onClick={() => setShowPasswords(prev => ({ ...prev, current: !prev.current }))}
              >
                {showPasswords.current ? <FiEyeOff className="h-4 w-4" /> : <FiEye className="h-4 w-4" />}
              </Button>
            </div>
          </div>

          <div>
            <Label htmlFor="newPassword">New Password</Label>
            <div className="relative">
              <Input
                id="newPassword"
                type={showPasswords.new ? "text" : "password"}
                placeholder="Enter your new secure password"
                value={passwordForm.newPassword}
                onChange={(e) => handleInputChange("newPassword", e.target.value)}
                disabled={isLoading}
                className={`mt-1 pr-10 ${passwordValidation && !passwordValidation.isValid ? "border-red-500" : passwordValidation?.isValid ? "border-green-500" : ""}`}
              />
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="absolute right-0 top-1 h-9 w-9 px-0"
                onClick={() => setShowPasswords(prev => ({ ...prev, new: !prev.new }))}
              >
                {showPasswords.new ? <FiEyeOff className="h-4 w-4" /> : <FiEye className="h-4 w-4" />}
              </Button>
            </div>

            {/* Password Strength Indicator */}
            {passwordValidation && (
              <Card className={`mt-3 ${passwordValidation.isValid ? "border-green-200" : "border-red-200"}`}>
                <CardContent className="p-3">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-sm font-medium">Password Strength:</span>
                    <span className={`font-bold ${getStrengthColor(passwordValidation.score)}`}>
                      {passwordValidation.strength} ({passwordValidation.score}%)
                    </span>
                    {passwordValidation.isValid ? (
                      <FiCheck className="h-4 w-4 text-green-500 ml-2" />
                    ) : (
                      <FiX className="h-4 w-4 text-red-500 ml-2" />
                    )}
                  </div>
                  <Progress value={passwordValidation.score} className="mb-3" />

                  {passwordValidation.errors.length > 0 && (
                    <div className="space-y-1 mb-3">
                      <p className="text-sm font-medium text-red-600">Security Requirements:</p>
                      {passwordValidation.errors.map((error, index) => (
                        <p key={index} className="text-xs text-red-600 flex items-center">
                          <FiX className="h-3 w-3 mr-1" />
                          {error}
                        </p>
                      ))}
                    </div>
                  )}

                  {passwordValidation.suggestions.length > 0 && (
                    <div className="space-y-1">
                      <p className="text-sm font-medium text-blue-600">Suggestions:</p>
                      {passwordValidation.suggestions.slice(0, 3).map((suggestion, index) => (
                        <p key={index} className="text-xs text-blue-600">
                          • {suggestion}
                        </p>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            )}
          </div>

          <div>
            <Label htmlFor="confirmPassword">Confirm New Password</Label>
            <div className="relative">
              <Input
                id="confirmPassword"
                type={showPasswords.confirm ? "text" : "password"}
                placeholder="Confirm your new password"
                value={passwordForm.confirmPassword}
                onChange={(e) =>
                  handleInputChange("confirmPassword", e.target.value)
                }
                disabled={isLoading}
                className={`mt-1 pr-10 ${
                  passwordForm.confirmPassword && passwordForm.confirmPassword !== passwordForm.newPassword
                    ? "border-red-500"
                    : passwordForm.confirmPassword && passwordForm.confirmPassword === passwordForm.newPassword && passwordForm.newPassword
                    ? "border-green-500"
                    : ""
                }`}
              />
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="absolute right-0 top-1 h-9 w-9 px-0"
                onClick={() => setShowPasswords(prev => ({ ...prev, confirm: !prev.confirm }))}
              >
                {showPasswords.confirm ? <FiEyeOff className="h-4 w-4" /> : <FiEye className="h-4 w-4" />}
              </Button>
            </div>
            {passwordForm.confirmPassword && passwordForm.confirmPassword !== passwordForm.newPassword && (
              <p className="text-xs text-red-500 mt-1 flex items-center">
                <FiX className="h-3 w-3 mr-1" />
                Passwords do not match
              </p>
            )}
            {passwordForm.confirmPassword && passwordForm.confirmPassword === passwordForm.newPassword && passwordForm.newPassword && (
              <p className="text-xs text-green-500 mt-1 flex items-center">
                <FiCheck className="h-3 w-3 mr-1" />
                Passwords match
              </p>
            )}
          </div>

          <div className="pt-4">
            <Button
              onClick={handleChangePassword}
              disabled={
                isLoading ||
                !passwordForm.currentPassword ||
                !passwordForm.newPassword ||
                !passwordForm.confirmPassword ||
                !passwordValidation?.isValid ||
                passwordForm.newPassword !== passwordForm.confirmPassword
              }
              className="w-full"
            >
              {isLoading ? (
                <>
                  <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white mr-2"></div>
                  Changing Password...
                </>
              ) : (
                "Save New Password"
              )}
            </Button>

            <div className="mt-3 text-center">
              <p className="text-xs text-muted-foreground">
                This change will take effect immediately and you'll remain logged in.
              </p>
            </div>
          </div>
        </div>
      </DialogContentWithoutClose>
    </Dialog>
  );
};
