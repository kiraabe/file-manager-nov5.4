import React, { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { HierarchicalDepartmentSelect } from "@/components/ui/hierarchical-department-select";
import {
  FiShield,
  FiAlertTriangle,
  FiInfo,
  FiCheck,
  FiRefreshCw,
  FiCopy,
  FiEye,
  FiEyeOff,
  FiDownload,
  FiMail,
  FiClock,
  FiCheckCircle,
  FiXCircle,
} from "react-icons/fi";
import axios from "axios";
import { toast } from "sonner";
import { formatDateTime } from "@/utils/dateUtils";

interface PasswordValidation {
  isValid: boolean;
  score: number;
  strength: string;
  errors: string[];
  suggestions: string[];
}

interface EmailVerifiedUserCreationDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onUserCreated: (user: any) => void;
}

export const EmailVerifiedUserCreationDialog: React.FC<
  EmailVerifiedUserCreationDialogProps
> = ({ isOpen, onClose, onUserCreated }) => {
  const [isLoading, setIsLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [currentStep, setCurrentStep] = useState<'email' | 'verify' | 'details'>('email');

  // Form data
  const [formData, setFormData] = useState({
    name: "",
    email: "",
    department_id: "",
    role: "user",
    custom_password: "",
  });

  // Email verification state
  const [emailVerification, setEmailVerification] = useState({
    isVerified: false,
    codeSent: false,
    verificationCode: "",
    isVerifying: false,
    isSendingCode: false,
    attempts: 0,
    maxAttempts: 3,
    expiresAt: null as Date | null,
  });

  // Password validation
  const [passwordValidation, setPasswordValidation] =
    useState<PasswordValidation | null>(null);

  // Reset form when dialog opens/closes
  useEffect(() => {
    if (isOpen) {
      setCurrentStep('email');
      setFormData({
        name: "",
        email: "",
        department_id: "",
        role: "user",
        custom_password: "",
      });
      setEmailVerification({
        isVerified: false,
        codeSent: false,
        verificationCode: "",
        isVerifying: false,
        isSendingCode: false,
        attempts: 0,
        maxAttempts: 3,
        expiresAt: null,
      });
      setPasswordValidation(null);
      setShowPassword(false);
    }
  }, [isOpen]);

  // Validate custom password
  useEffect(() => {
    if (formData.custom_password) {
      validateCustomPassword(formData.custom_password);
    } else {
      setPasswordValidation(null);
    }
  }, [formData.custom_password]);

  const validateCustomPassword = async (password: string) => {
    try {
      const token = localStorage.getItem("authToken");
      const response = await axios.post(
        "/api/security/validate-password",
        { password },
        {
          headers: { Authorization: `Bearer ${token}` },
        },
      );

      if (response.data.success) {
        setPasswordValidation(response.data.validation);
      }
    } catch (error) {
      console.error("Error validating password:", error);
    }
  };

  const handleSendVerificationCode = async () => {
    if (!formData.email.trim()) {
      toast.error("Please enter an email address");
      return;
    }

    // Validate email format
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(formData.email)) {
      toast.error("Please enter a valid email address");
      return;
    }

    setEmailVerification(prev => ({ ...prev, isSendingCode: true }));

    try {
      const token = localStorage.getItem("authToken");
      const response = await axios.post(
        "/api/admin/email-verification/send-code",
        { email: formData.email },
        {
          headers: { Authorization: `Bearer ${token}` },
        },
      );

      if (response.data.success) {
        toast.success("Verification code sent to email");
        setEmailVerification(prev => ({
          ...prev,
          codeSent: true,
          expiresAt: new Date(Date.now() + 15 * 60 * 1000), // 15 minutes
        }));
        setCurrentStep('verify');
      }
    } catch (error: any) {
      toast.error(error.response?.data?.error || "Failed to send verification code");
    } finally {
      setEmailVerification(prev => ({ ...prev, isSendingCode: false }));
    }
  };

  const handleVerifyCode = async () => {
    if (!emailVerification.verificationCode.trim()) {
      toast.error("Please enter the verification code");
      return;
    }

    setEmailVerification(prev => ({ ...prev, isVerifying: true }));

    try {
      const token = localStorage.getItem("authToken");
      const response = await axios.post(
        "/api/admin/email-verification/verify-code",
        { 
          email: formData.email, 
          code: emailVerification.verificationCode 
        },
        {
          headers: { Authorization: `Bearer ${token}` },
        },
      );

      if (response.data.success) {
        toast.success("Email verified successfully");
        setEmailVerification(prev => ({ ...prev, isVerified: true }));
        setCurrentStep('details');
      }
    } catch (error: any) {
      const errorData = error.response?.data;
      toast.error(errorData?.error || "Invalid verification code");
      
      if (errorData?.status) {
        setEmailVerification(prev => ({
          ...prev,
          attempts: errorData.status.attempts || prev.attempts,
          maxAttempts: errorData.status.maxAttempts || prev.maxAttempts,
        }));
      }
    } finally {
      setEmailVerification(prev => ({ ...prev, isVerifying: false }));
    }
  };

  const handleSubmit = async () => {
    if (!emailVerification.isVerified) {
      toast.error("Please verify your email address first");
      return;
    }

    try {
      setIsLoading(true);

      // Validate custom password
      if (!formData.custom_password) {
        toast.error("Please enter a password");
        return;
      }
      if (passwordValidation && !passwordValidation.isValid) {
        toast.error("Please fix password security issues");
        return;
      }

      const token = localStorage.getItem("authToken");
      const response = await axios.post(
        "/api/admin/users",
        {
          ...formData,
          custom_password: formData.custom_password,
          force_password_change: true,
          send_email: false,
          email_verified: true, // Mark as verified
        },
        {
          headers: { Authorization: `Bearer ${token}` },
        },
      );

      if (response.data) {
        toast.success(
          `User created successfully with verified email (${response.data.security_score}% password strength)`,
        );
        onUserCreated(response.data);
        handleClose();
      }
    } catch (error: any) {
      console.error("Error creating user:", error);
      toast.error(error.response?.data?.error || "Failed to create user");
    } finally {
      setIsLoading(false);
    }
  };

  const handleClose = () => {
    setCurrentStep('email');
    setFormData({
      name: "",
      email: "",
      department_id: "",
      role: "user",
      custom_password: "",
    });
    setEmailVerification({
      isVerified: false,
      codeSent: false,
      verificationCode: "",
      isVerifying: false,
      isSendingCode: false,
      attempts: 0,
      maxAttempts: 3,
      expiresAt: null,
    });
    setPasswordValidation(null);
    setShowPassword(false);
    onClose();
  };

  const getStrengthColor = (strength: number) => {
    if (strength >= 90) return "text-green-600";
    if (strength >= 80) return "text-blue-600";
    if (strength >= 60) return "text-yellow-600";
    if (strength >= 40) return "text-orange-600";
    return "text-red-600";
  };

  const generateSecurePassword = () => {
    const uppercase = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
    const lowercase = "abcdefghijklmnopqrstuvwxyz";
    const numbers = "0123456789";
    const symbols = "!@#$%^&*()_+-=[]{}|;:,.<>?";

    let password = "";
    password += uppercase[Math.floor(Math.random() * uppercase.length)];
    password += lowercase[Math.floor(Math.random() * lowercase.length)];
    password += numbers[Math.floor(Math.random() * numbers.length)];
    password += symbols[Math.floor(Math.random() * symbols.length)];

    const allChars = uppercase + lowercase + numbers + symbols;
    const targetLength = 12;

    for (let i = password.length; i < targetLength; i++) {
      password += allChars[Math.floor(Math.random() * allChars.length)];
    }

    const passwordArray = password.split("");
    for (let i = passwordArray.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [passwordArray[i], passwordArray[j]] = [passwordArray[j], passwordArray[i]];
    }

    return passwordArray.join("");
  };

  const handleGeneratePassword = () => {
    const newPassword = generateSecurePassword();
    setFormData({
      ...formData,
      custom_password: newPassword,
    });
    toast.success("Secure password generated!");
  };

  const handleCopyPassword = async () => {
    if (formData.custom_password) {
      try {
        await navigator.clipboard.writeText(formData.custom_password);
        toast.success("Password copied to clipboard!");
      } catch (error) {
        toast.error("Failed to copy password");
      }
    }
  };

  const renderEmailStep = () => (
    <div className="space-y-4">
      <Card className="border-blue-200 bg-blue-50/50">
        <CardContent className="pt-4">
          <div className="flex items-center gap-2 text-blue-700 mb-2">
            <FiMail className="h-4 w-4" />
            <span className="font-medium">Email Verification Required</span>
          </div>
          <p className="text-sm text-blue-600">
            We need to verify that the email address is valid before creating the user account.
          </p>
        </CardContent>
      </Card>

      <div>
        <Label htmlFor="email">Email Address</Label>
        <Input
          id="email"
          type="email"
          value={formData.email}
          onChange={(e) =>
            setFormData({ ...formData, email: e.target.value })
          }
          placeholder="john@example.com"
          disabled={emailVerification.codeSent}
        />
      </div>

      {emailVerification.codeSent && (
        <Card className="border-green-200 bg-green-50/50">
          <CardContent className="pt-4">
            <div className="flex items-center gap-2 text-green-700">
              <FiCheckCircle className="h-4 w-4" />
              <span className="text-sm font-medium">Verification code sent to {formData.email}</span>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );

  const renderVerifyStep = () => (
    <div className="space-y-4">
      <Card className="border-blue-200 bg-blue-50/50">
        <CardContent className="pt-4">
          <div className="flex items-center gap-2 text-blue-700 mb-2">
            <FiClock className="h-4 w-4" />
            <span className="font-medium">Enter Verification Code</span>
          </div>
          <p className="text-sm text-blue-600">
            Please check your email and enter the 6-digit verification code.
          </p>
        </CardContent>
      </Card>

      <div>
        <Label htmlFor="verification-code">Verification Code</Label>
        <Input
          id="verification-code"
          type="text"
          maxLength={6}
          value={emailVerification.verificationCode}
          onChange={(e) => setEmailVerification(prev => ({ 
            ...prev, 
            verificationCode: e.target.value.replace(/\D/g, '') 
          }))}
          placeholder="123456"
          className="text-center text-lg tracking-widest"
        />
        {emailVerification.attempts > 0 && (
          <p className="text-sm text-red-600 mt-1">
            {emailVerification.maxAttempts - emailVerification.attempts} attempts remaining
          </p>
        )}
      </div>

      <div className="flex gap-2">
        <Button
          onClick={handleVerifyCode}
          disabled={
            emailVerification.isVerifying ||
            emailVerification.verificationCode.length !== 6
          }
          className="flex-1"
        >
          {emailVerification.isVerifying ? "Verifying..." : "Verify Code"}
        </Button>
        <Button
          variant="outline"
          onClick={handleSendVerificationCode}
          disabled={emailVerification.isSendingCode}
        >
          Resend
        </Button>
      </div>
    </div>
  );

  const renderDetailsStep = () => (
    <div className="space-y-4">
      <Card className="border-green-200 bg-green-50/50">
        <CardContent className="pt-4">
          <div className="flex items-center gap-2 text-green-700">
            <FiCheckCircle className="h-4 w-4" />
            <span className="font-medium">Email verified: {formData.email}</span>
          </div>
        </CardContent>
      </Card>

      <div className="grid grid-cols-2 gap-4">
        <div>
          <Label htmlFor="name">Full Name</Label>
          <Input
            id="name"
            value={formData.name}
            onChange={(e) =>
              setFormData({ ...formData, name: e.target.value })
            }
            placeholder="John Doe"
          />
        </div>
        <div>
          <Label htmlFor="role">Role</Label>
          <Select
            value={formData.role}
            onValueChange={(value) =>
              setFormData({ ...formData, role: value })
            }
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="user">User</SelectItem>
              <SelectItem value="dept_manager">Department Manager</SelectItem>
              <SelectItem value="admin">Admin</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      <HierarchicalDepartmentSelect
        value={formData.department_id}
        onChange={(value) => setFormData({ ...formData, department_id: value })}
        required
        placeholder="Select department"
        showAdminDepartments={true}
      />

      {/* Password Section */}
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Password Security</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div>
            <div className="flex items-center justify-between mb-2">
              <Label htmlFor="custom_password">Password</Label>
              <div className="flex space-x-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleGeneratePassword}
                  className="text-xs"
                >
                  <FiRefreshCw className="h-3 w-3 mr-1" />
                  Generate
                </Button>
                {formData.custom_password && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleCopyPassword}
                    className="text-xs"
                  >
                    <FiCopy className="h-3 w-3 mr-1" />
                    Copy
                  </Button>
                )}
              </div>
            </div>
            <div className="relative">
              <Input
                id="custom_password"
                type={showPassword ? "text" : "password"}
                value={formData.custom_password}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    custom_password: e.target.value,
                  })
                }
                placeholder="Enter a secure password or click Generate..."
                className="pr-10"
              />
              {formData.custom_password && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="absolute right-0 top-0 h-full px-3 py-2 hover:bg-transparent"
                  onClick={() => setShowPassword(!showPassword)}
                >
                  {showPassword ? (
                    <FiEyeOff className="h-4 w-4 text-muted-foreground" />
                  ) : (
                    <FiEye className="h-4 w-4 text-muted-foreground" />
                  )}
                </Button>
              )}
            </div>
          </div>

          {passwordValidation && (
            <Card
              className={
                passwordValidation.isValid
                  ? "border-green-200"
                  : "border-red-200"
              }
            >
              <CardContent className="pt-4">
                <div className="flex items-center justify-between mb-3">
                  <span className="font-medium">Password Strength</span>
                  <div className="flex items-center">
                    <span
                      className={`font-bold ${getStrengthColor(passwordValidation.score)}`}
                    >
                      {passwordValidation.strength} ({passwordValidation.score}%)
                    </span>
                    {passwordValidation.isValid ? (
                      <FiCheck className="h-4 w-4 text-green-500 ml-2" />
                    ) : (
                      <FiAlertTriangle className="h-4 w-4 text-red-500 ml-2" />
                    )}
                  </div>
                </div>
                <Progress value={passwordValidation.score} className="mb-3" />
                {passwordValidation.errors.length > 0 && (
                  <div className="space-y-1 mb-3">
                    <p className="text-sm font-medium text-red-600">Issues:</p>
                    {passwordValidation.errors.map((error, index) => (
                      <p
                        key={index}
                        className="text-xs text-red-600 flex items-center"
                      >
                        <FiAlertTriangle className="h-3 w-3 mr-1" />
                        {error}
                      </p>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          )}
        </CardContent>
      </Card>
    </div>
  );

  const getStepIndicator = () => {
    const steps = [
      { id: 'email', label: 'Email', icon: FiMail },
      { id: 'verify', label: 'Verify', icon: FiCheckCircle },
      { id: 'details', label: 'Details', icon: FiShield },
    ];

    return (
      <div className="flex items-center justify-between mb-6">
        {steps.map((step, index) => {
          const Icon = step.icon;
          const isActive = currentStep === step.id;
          const isCompleted = 
            (step.id === 'email' && emailVerification.codeSent) ||
            (step.id === 'verify' && emailVerification.isVerified) ||
            (step.id === 'details' && false); // Never completed until form is submitted

          return (
            <div key={step.id} className="flex items-center">
              <div
                className={`flex items-center justify-center w-8 h-8 rounded-full border-2 ${
                  isCompleted
                    ? 'bg-green-500 border-green-500 text-white'
                    : isActive
                    ? 'bg-blue-500 border-blue-500 text-white'
                    : 'border-gray-300 text-gray-300'
                }`}
              >
                <Icon className="h-4 w-4" />
              </div>
              <span
                className={`ml-2 text-sm ${
                  isActive ? 'text-blue-600 font-medium' : 'text-gray-500'
                }`}
              >
                {step.label}
              </span>
              {index < steps.length - 1 && (
                <div className="w-8 h-px bg-gray-300 mx-4" />
              )}
            </div>
          );
        })}
      </div>
    );
  };

  return (
    <Dialog open={isOpen} onOpenChange={handleClose}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center">
            <FiShield className="h-5 w-5 mr-2" />
            Create User with Email Verification
          </DialogTitle>
          <DialogDescription>
            Create a new user account with email verification to ensure valid contact information.
          </DialogDescription>
        </DialogHeader>

        <div className="py-4">
          {getStepIndicator()}
          
          {currentStep === 'email' && renderEmailStep()}
          {currentStep === 'verify' && renderVerifyStep()}
          {currentStep === 'details' && renderDetailsStep()}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={handleClose} disabled={isLoading}>
            Cancel
          </Button>
          
          {currentStep === 'email' && (
            <Button
              onClick={handleSendVerificationCode}
              disabled={
                emailVerification.isSendingCode ||
                !formData.email.trim() ||
                emailVerification.codeSent
              }
            >
              {emailVerification.isSendingCode ? "Sending..." : "Send Verification Code"}
            </Button>
          )}
          
          {currentStep === 'verify' && (
            <Button
              onClick={handleVerifyCode}
              disabled={
                emailVerification.isVerifying ||
                emailVerification.verificationCode.length !== 6
              }
            >
              {emailVerification.isVerifying ? "Verifying..." : "Verify Email"}
            </Button>
          )}
          
          {currentStep === 'details' && (
            <Button
              onClick={handleSubmit}
              disabled={
                isLoading ||
                !formData.name.trim() ||
                !formData.department_id ||
                !formData.custom_password ||
                (passwordValidation && !passwordValidation.isValid)
              }
            >
              {isLoading ? "Creating..." : "Create User"}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
