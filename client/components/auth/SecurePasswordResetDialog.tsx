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
import { Progress } from "@/components/ui/progress";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { FiMail, FiLock, FiCheck, FiShield, FiAlertCircle, FiLink, FiClock } from "react-icons/fi";

interface SecurePasswordResetDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

type ResetStep = "email" | "sent" | "verify" | "reset" | "success";

export const SecurePasswordResetDialog: React.FC<SecurePasswordResetDialogProps> = ({
  open,
  onOpenChange,
}) => {
  const [step, setStep] = useState<ResetStep>("email");
  const [email, setEmail] = useState("");
  const [verificationCode, setVerificationCode] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [resetToken, setResetToken] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  const handleClose = () => {
    setStep("email");
    setEmail("");
    setVerificationCode("");
    setNewPassword("");
    setConfirmPassword("");
    setResetToken("");
    onOpenChange(false);
  };

  const getStepProgress = (): number => {
    switch (step) {
      case "email": return 20;
      case "sent": return 40;
      case "verify": return 60;
      case "reset": return 80;
      case "success": return 100;
      default: return 0;
    }
  };

  // Client-side email validation
  const validateEmail = (email: string): boolean => {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return emailRegex.test(email);
  };

  // Step 1: Email submission for reset link
  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    // Client-side email validation before submission
    if (!validateEmail(email)) {
      toast.error("Please enter a valid email address");
      return;
    }
    
    setIsLoading(true);

    try {
      // Request password reset using SendGrid backend service
      const response = await axios.post("/api/secure-auth/request-reset", {
        email: email.toLowerCase().trim(),
      });

      if (response.data.success) {
        toast.success("Password reset code sent successfully!");
        if (response.data.resetToken) {
          setResetToken(response.data.resetToken);
        }
        setStep("sent");
      }
    } catch (error: any) {
      let errorMessage = "Failed to send reset email. Please try again.";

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

  // Resend reset email functionality
  const handleResendEmail = async () => {
    setIsLoading(true);

    try {
      const response = await axios.post("/api/secure-auth/request-reset", {
        email: email.toLowerCase().trim(),
      });

      if (response.data.success) {
        toast.success("Reset code sent again!");
        if (response.data.resetToken) {
          setResetToken(response.data.resetToken);
        }
      }
    } catch (error: any) {
      toast.error("Unable to send reset code. Please try again later.");
    } finally {
      setIsLoading(false);
    }
  };

  // Code verification functionality
  const handleVerifyCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);

    try {
      const response = await axios.post("/api/secure-auth/verify-otp", {
        email: email.toLowerCase().trim(),
        otp: verificationCode,
        resetToken: resetToken,
      });

      if (response.data.success) {
        toast.success("Code verified successfully!");
        setStep("reset");
      }
    } catch (error: any) {
      let errorMessage = "Invalid code. Please try again.";

      if (error.response?.status === 400) {
        errorMessage = error.response.data?.error || "Invalid or expired code.";
      } else if (error.response?.status === 404) {
        errorMessage = "Reset session not found. Please start over.";
      } else if (error.response?.data?.error) {
        errorMessage = error.response.data.error;
      }

      toast.error(errorMessage);
    } finally {
      setIsLoading(false);
    }
  };

  // Password reset functionality
  const handlePasswordReset = async (e: React.FormEvent) => {
    e.preventDefault();

    if (newPassword !== confirmPassword) {
      toast.error("Passwords do not match.");
      return;
    }

    if (newPassword.length < 8) {
      toast.error("Password must be at least 8 characters long.");
      return;
    }

    setIsLoading(true);

    try {
      const response = await axios.post("/api/secure-auth/update-password", {
        email: email.toLowerCase().trim(),
        otp: verificationCode,
        newPassword: newPassword,
        resetToken: resetToken,
      });

      if (response.data.success) {
        toast.success("Password updated successfully!");
        setStep("success");
      }
    } catch (error: any) {
      let errorMessage = "Failed to update password. Please try again.";

      if (error.response?.status === 400) {
        errorMessage = error.response.data?.error || "Invalid request.";
      } else if (error.response?.status === 404) {
        errorMessage = "Reset session not found. Please start over.";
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
          <DialogTitle className="flex items-center gap-2">
            <FiShield className="h-5 w-5 text-primary" />
            Secure Password Reset
          </DialogTitle>
          <DialogDescription>
            Follow the secure 3-step process to reset your password
          </DialogDescription>
          <Progress value={getStepProgress()} className="mt-2" />
        </DialogHeader>

        {/* Step 1: Email Entry */}
        {step === "email" && (
          <form onSubmit={handleEmailSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="reset-email" className="flex items-center gap-2">
                <FiMail className="h-4 w-4" />
                Email Address
              </Label>
              <Input
                id="reset-email"
                type="email"
                placeholder="Enter your registered email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                className="pl-3"
                autoComplete="email"
                disabled={isLoading}
              />
              <p className="text-sm text-muted-foreground">
                We'll send you a secure reset code valid for 1 hour.
              </p>
            </div>

            <Alert>
              <FiAlertCircle className="h-4 w-4" />
              <AlertDescription>
                <strong>3-Step Security Process:</strong><br />
                1. Check your email for the reset code<br />
                2. Enter the 6-digit code to access reset page<br />
                3. Create a strong, unique new password
              </AlertDescription>
            </Alert>

            <div className="flex gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={handleClose}
                className="flex-1"
                disabled={isLoading}
              >
                Cancel
              </Button>
              <Button 
                type="submit" 
                disabled={isLoading || !email.trim()} 
                className="flex-1"
              >
                {isLoading ? "Sending..." : "Send Reset Code"}
              </Button>
            </div>
          </form>
        )}

        {/* Step 2: Email Sent Confirmation with Instructions */}
        {step === "sent" && (
          <div className="space-y-4">
            <div className="text-center">
              <div className="h-16 w-16 rounded-full bg-blue-100 flex items-center justify-center mx-auto mb-4">
                <FiMail className="h-8 w-8 text-blue-600" />
              </div>
              <h3 className="text-lg font-semibold text-blue-700 mb-2">
                Check Your Email
              </h3>
              <p className="text-sm text-muted-foreground mb-4">
                We've sent a secure password reset code to:
                <br />
                <span className="font-medium">{email}</span>
              </p>
            </div>

            <Alert>
              <FiLink className="h-4 w-4" />
              <AlertDescription>
                <strong>Next Steps:</strong><br />
                1. Check your email inbox (and spam folder)<br />
                2. Enter the 6-digit code from the email below<br />
                3. Create a new password<br /><br />
                <span className="flex items-center gap-1 text-orange-600">
                  <FiClock className="h-4 w-4" />
                  <strong>Code expires in 1 hour</strong>
                </span>
              </AlertDescription>
            </Alert>

            <Alert>
              <FiShield className="h-4 w-4" />
              <AlertDescription>
                <strong>Security Notice:</strong><br />
                If you didn't request this reset, please ignore the email or contact our support team immediately. Your account remains secure.
              </AlertDescription>
            </Alert>

            <div className="space-y-2">
              <Button onClick={() => setStep("verify")} className="w-full">
                I Have the Code - Continue
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={handleResendEmail}
                disabled={isLoading}
                className="w-full"
              >
                {isLoading ? "Sending..." : "Resend Reset Code"}
              </Button>
            </div>
          </div>
        )}

        {/* Step 3: Code Verification */}
        {step === "verify" && (
          <form onSubmit={handleVerifyCode} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="verification-code" className="flex items-center gap-2">
                <FiShield className="h-4 w-4" />
                Enter 6-Digit Code
              </Label>
              <Input
                id="verification-code"
                type="text"
                placeholder="000000"
                value={verificationCode}
                onChange={(e) => setVerificationCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                required
                maxLength={6}
                className="text-center text-lg tracking-widest"
                disabled={isLoading}
              />
              <p className="text-sm text-muted-foreground">
                Enter the 6-digit code sent to <strong>{email}</strong>
              </p>
            </div>

            <Alert>
              <FiClock className="h-4 w-4" />
              <AlertDescription>
                Code expires in 1 hour. If you don't see the email, check your spam folder.
              </AlertDescription>
            </Alert>

            <div className="flex gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setStep("sent")}
                className="flex-1"
                disabled={isLoading}
              >
                Back
              </Button>
              <Button
                type="submit"
                disabled={isLoading || verificationCode.length !== 6}
                className="flex-1"
              >
                {isLoading ? "Verifying..." : "Verify Code"}
              </Button>
            </div>
          </form>
        )}

        {/* Step 4: New Password */}
        {step === "reset" && (
          <form onSubmit={handlePasswordReset} className="space-y-4">
            <div className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="new-password" className="flex items-center gap-2">
                  <FiLock className="h-4 w-4" />
                  New Password
                </Label>
                <Input
                  id="new-password"
                  type="password"
                  placeholder="Enter new password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  required
                  disabled={isLoading}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="confirm-password" className="flex items-center gap-2">
                  <FiLock className="h-4 w-4" />
                  Confirm Password
                </Label>
                <Input
                  id="confirm-password"
                  type="password"
                  placeholder="Confirm new password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  required
                  disabled={isLoading}
                />
              </div>
            </div>

            <Alert>
              <FiShield className="h-4 w-4" />
              <AlertDescription>
                <strong>Password Requirements:</strong><br />
                • At least 8 characters<br />
                • One uppercase letter<br />
                • One lowercase letter<br />
                • One number<br />
                • One special character
              </AlertDescription>
            </Alert>

            <div className="flex gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setStep("verify")}
                className="flex-1"
                disabled={isLoading}
              >
                Back
              </Button>
              <Button
                type="submit"
                disabled={isLoading || newPassword !== confirmPassword || newPassword.length < 8}
                className="flex-1"
              >
                {isLoading ? "Updating..." : "Update Password"}
              </Button>
            </div>
          </form>
        )}

        {/* Step 5: Success */}
        {step === "success" && (
          <div className="space-y-4 text-center">
            <div className="flex justify-center">
              <div className="h-16 w-16 rounded-full bg-green-100 flex items-center justify-center">
                <FiCheck className="h-8 w-8 text-green-600" />
              </div>
            </div>
            <div className="space-y-2">
              <h3 className="text-lg font-semibold text-green-700">
                Password Reset Successful!
              </h3>
              <p className="text-sm text-muted-foreground">
                Your password has been securely updated. You can now log in with your new password.
              </p>
            </div>
            <Button onClick={handleClose} className="w-full">
              Continue to Login
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
};
