import React, { useState } from "react";
import axios from "axios";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { FiMail, FiLock, FiCheck } from "react-icons/fi";

interface ForgotPasswordDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export const ForgotPasswordDialog: React.FC<ForgotPasswordDialogProps> = ({
  open,
  onOpenChange,
}) => {
  const [step, setStep] = useState<"email" | "reset" | "success">("email");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [resetToken, setResetToken] = useState("");

  const handleClose = () => {
    setStep("email");
    setEmail("");
    setCode("");
    setNewPassword("");
    setConfirmPassword("");
    setResetToken("");
    onOpenChange(false);
  };

  const handleSendResetCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);

    try {
      const response = await axios.post("/api/secure-auth/request-reset", {
        email: email.toLowerCase().trim(),
      });

      if (response.data.success) {
        // Email sending is handled by the backend
        if (response.data.emailSent) {
          toast.success("A password reset email has been sent to your inbox. Please check your email to continue.");
        } else {
          toast.error("Unable to send reset email. Please try again later or contact support.");
          return;
        }

        // Only proceed if email was sent successfully
        if (response.data.emailSent) {
          setResetToken(response.data.resetToken || "");
          setCode(""); // Reset code input
          setStep("reset");
        }
      }
    } catch (error: any) {
      let errorMessage = "Failed to send reset code. Please try again.";

      if (error.response?.status === 404) {
        errorMessage = "This email is not registered. Please enter a valid account email.";
      } else if (error.response?.status === 403) {
        errorMessage = error.response.data?.error || "Account is not active. Please contact support.";
      } else if (error.response?.status === 429) {
        errorMessage = error.response.data?.error || "Too many reset attempts. Please wait before trying again.";
      } else if (error.response?.data?.error) {
        errorMessage = error.response.data.error;
      }

      toast.error(errorMessage);
    } finally {
      setIsLoading(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();

    if (newPassword !== confirmPassword) {
      toast.error("Passwords do not match!");
      return;
    }

    // Enhanced password validation
    if (newPassword.length < 8) {
      toast.error("Password must be at least 8 characters long!");
      return;
    }

    const hasUpper = /[A-Z]/.test(newPassword);
    const hasLower = /[a-z]/.test(newPassword);
    const hasNumber = /\d/.test(newPassword);
    const hasSpecial = /[!@#$%^&*(),.?":{}|<>]/.test(newPassword);

    if (!hasUpper || !hasLower || !hasNumber || !hasSpecial) {
      toast.error("Password must contain uppercase, lowercase, number, and special character!");
      return;
    }

    setIsLoading(true);

    try {
      // First verify OTP
      const verifyResponse = await axios.post("/api/secure-auth/verify-otp", {
        email: email.toLowerCase().trim(),
        otp: code.trim(),
        resetToken: resetToken,
      });

      if (verifyResponse.data.success) {
        // Then update password
        const updateResponse = await axios.post("/api/secure-auth/update-password", {
          email: email.toLowerCase().trim(),
          otp: code.trim(),
          newPassword,
          resetToken: resetToken,
        });

        if (updateResponse.data.success) {
          setStep("success");
          toast.success("Password reset successfully!");
        }
      }
    } catch (error: any) {
      let errorMessage = "Failed to reset password. Please try again.";

      if (error.response?.status === 400) {
        errorMessage = error.response.data?.error || "Invalid or expired reset code.";
      } else if (error.response?.status === 404) {
        errorMessage = "Reset session not found. Please start the process again.";
      } else if (error.response?.status === 429) {
        errorMessage = error.response.data?.error || "Too many failed attempts. Please request a new code.";
      } else if (error.response?.data?.error) {
        errorMessage = error.response.data.error;
      }

      toast.error(errorMessage);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            {step === "email" && "Reset Password"}
            {step === "reset" && "Enter New Password"}
            {step === "success" && "Password Reset Complete"}
          </DialogTitle>
          <DialogDescription>
            {step === "email" &&
              "Enter your registered email address to receive a reset code."}
            {step === "reset" &&
              "Enter the 6-digit code sent to your email and create a new secure password."}
            {step === "success" && "Your password has been reset successfully."}
          </DialogDescription>
        </DialogHeader>

        {step === "email" && (
          <form onSubmit={handleSendResetCode} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="reset-email">Email Address</Label>
              <div className="relative">
                <FiMail className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  id="reset-email"
                  type="email"
                  placeholder="Enter your email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  className="pl-10"
                />
              </div>
            </div>
            <div className="flex gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={handleClose}
                className="flex-1"
              >
                Cancel
              </Button>
              <Button type="submit" disabled={isLoading} className="flex-1">
                {isLoading ? "Sending..." : "Send Reset Code"}
              </Button>
            </div>
          </form>
        )}

        {step === "reset" && (
          <form onSubmit={handleResetPassword} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="reset-code">Reset Code</Label>
              <Input
                id="reset-code"
                type="text"
                placeholder="Enter 6-digit code"
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                required
                maxLength={6}
                className="text-center text-lg tracking-widest"
              />
              <div className="text-sm text-muted-foreground text-center">
                Code sent to: <span className="font-medium">{email}</span>
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="new-password">New Password</Label>
              <div className="relative">
                <FiLock className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  id="new-password"
                  type="password"
                  placeholder="Enter new password (min 8 chars)"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  required
                  className="pl-10"
                  minLength={8}
                />
              </div>
              <p className="text-xs text-muted-foreground">
                Must contain uppercase, lowercase, number, and special character
              </p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="confirm-password">Confirm Password</Label>
              <div className="relative">
                <FiLock className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  id="confirm-password"
                  type="password"
                  placeholder="Confirm new password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  required
                  className="pl-10"
                  minLength={8}
                />
              </div>
            </div>
            <div className="flex gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setStep("email")}
                className="flex-1"
              >
                Back
              </Button>
              <Button type="submit" disabled={isLoading} className="flex-1">
                {isLoading ? "Resetting..." : "Reset Password"}
              </Button>
            </div>
          </form>
        )}

        {step === "success" && (
          <div className="space-y-4 text-center">
            <div className="flex justify-center">
              <div className="h-12 w-12 rounded-full bg-green-100 flex items-center justify-center">
                <FiCheck className="h-6 w-6 text-green-600" />
              </div>
            </div>
            <p className="text-sm text-muted-foreground">
              You can now log in with your new password.
            </p>
            <Button onClick={handleClose} className="w-full">
              Continue to Login
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
};
