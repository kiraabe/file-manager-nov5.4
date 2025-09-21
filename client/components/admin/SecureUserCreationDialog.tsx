import React, { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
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

interface SecureUserCreationDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onUserCreated: (user: any) => void;
}

export const SecureUserCreationDialog: React.FC<
  SecureUserCreationDialogProps
> = ({ isOpen, onClose, onUserCreated }) => {
  const [isLoading, setIsLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  // Form data
  const [formData, setFormData] = useState({
    name: "",
    email: "",
    department_id: "",
    role: "user",
    custom_password: "",
  });

  // Password validation
  const [passwordValidation, setPasswordValidation] =
    useState<PasswordValidation | null>(null);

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

  const handleSubmit = async () => {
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
          force_password_change: true, // Always force password change for new users
          send_email: false, // No email sending, use export instead
        },
        {
          headers: { Authorization: `Bearer ${token}` },
        },
      );

      if (response.data) {
        toast.success(
          `User created successfully with secure password (${response.data.security_score}% strength)`,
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
    setFormData({
      name: "",
      email: "",
      department_id: "",
      role: "user",
      custom_password: "",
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
    // Character sets for password generation
    const uppercase = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
    const lowercase = "abcdefghijklmnopqrstuvwxyz";
    const numbers = "0123456789";
    const symbols = "!@#$%^&*()_+-=[]{}|;:,.<>?";

    // Ensure at least one character from each set
    let password = "";
    password += uppercase[Math.floor(Math.random() * uppercase.length)];
    password += lowercase[Math.floor(Math.random() * lowercase.length)];
    password += numbers[Math.floor(Math.random() * numbers.length)];
    password += symbols[Math.floor(Math.random() * symbols.length)];

    // Fill the rest with random characters from all sets
    const allChars = uppercase + lowercase + numbers + symbols;
    const targetLength = 8; // Minimum 8 characters for strong password

    for (let i = password.length; i < targetLength; i++) {
      password += allChars[Math.floor(Math.random() * allChars.length)];
    }

    // Shuffle the password to avoid predictable patterns
    const passwordArray = password.split("");
    for (let i = passwordArray.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [passwordArray[i], passwordArray[j]] = [
        passwordArray[j],
        passwordArray[i],
      ];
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

  const handleExportCredentials = async () => {
    if (!formData.email || !formData.custom_password) {
      toast.error("Please enter email and generate a password first");
      return;
    }

    const credentials = `Login Credentials
==================

Username: ${formData.email}
Password: ${formData.custom_password}

Generated on: ${formatDateTime(new Date())}`;

    // Create and download the file
    const blob = new Blob([credentials], { type: "text/plain" });
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `login_credentials_${formData.email.replace("@", "_at_")}.txt`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.URL.revokeObjectURL(url);

    // Also copy to clipboard
    try {
      await navigator.clipboard.writeText(credentials);
      toast.success("Login credentials exported and copied to clipboard!");
    } catch (error) {
      toast.success("Login credentials file downloaded!");
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={handleClose}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center">
            <FiShield className="h-5 w-5 mr-2" />
            Create Secure User Account
          </DialogTitle>
          <DialogDescription>
            Create a new user with enhanced security features and automatically
            generated secure passwords.
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-6 py-4">
          {/* Basic User Information */}
          <div className="grid gap-4">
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
                <Label htmlFor="email">Email Address</Label>
                <Input
                  id="email"
                  type="email"
                  value={formData.email}
                  onChange={(e) =>
                    setFormData({ ...formData, email: e.target.value })
                  }
                  placeholder="john@example.com"
                />
              </div>
            </div>

            <div className="space-y-4">
              <HierarchicalDepartmentSelect
                value={formData.department_id}
                onChange={(value) => setFormData({ ...formData, department_id: value })}
                required
                placeholder="Select department"
                showAdminDepartments={true}
              />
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
                    <SelectItem value="dept_manager">
                      Department Manager
                    </SelectItem>
                    <SelectItem value="admin">Admin</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          </div>

          {/* Password Security Section */}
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
                <div className="text-xs text-muted-foreground mt-1">
                  <p>
                    Password requirements: minimum 8 characters with uppercase,
                    lowercase, numbers, and symbols
                  </p>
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
                          {passwordValidation.strength} (
                          {passwordValidation.score}%)
                        </span>
                        {passwordValidation.isValid ? (
                          <FiCheck className="h-4 w-4 text-green-500 ml-2" />
                        ) : (
                          <FiAlertTriangle className="h-4 w-4 text-red-500 ml-2" />
                        )}
                      </div>
                    </div>

                    <Progress
                      value={passwordValidation.score}
                      className="mb-3"
                    />

                    {passwordValidation.errors.length > 0 && (
                      <div className="space-y-1 mb-3">
                        <p className="text-sm font-medium text-red-600">
                          Issues:
                        </p>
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

                    {passwordValidation.suggestions.length > 0 && (
                      <div className="space-y-1">
                        <p className="text-sm font-medium text-blue-600">
                          Suggestions:
                        </p>
                        {passwordValidation.suggestions.map(
                          (suggestion, index) => (
                            <p
                              key={index}
                              className="text-xs text-blue-600 flex items-center"
                            >
                              <FiInfo className="h-3 w-3 mr-1" />
                              {suggestion}
                            </p>
                          ),
                        )}
                      </div>
                    )}
                  </CardContent>
                </Card>
              )}
            </CardContent>
          </Card>

          {/* Export Credentials Section */}
          {formData.email && formData.custom_password && formData.name && (
            <Card className="border-blue-200 bg-blue-50/50">
              <CardContent className="pt-4">
                <div className="flex flex-col space-y-3">
                  <div>
                    <h4 className="text-sm font-medium text-blue-900">
                      Export User Credentials
                    </h4>
                    <p className="text-xs text-blue-700 mt-1">
                      Download secure credentials file for the new user. User
                      will be required to change password on first login.
                    </p>
                  </div>
                  <div className="flex justify-end">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={handleExportCredentials}
                      className="bg-blue-100 border-blue-300 text-blue-700 hover:bg-blue-200"
                    >
                      <FiDownload className="h-4 w-4 mr-2" />
                      Export Credentials
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={handleClose}>
            Cancel
          </Button>
          <Button
            onClick={handleSubmit}
            disabled={
              isLoading ||
              !formData.name.trim() ||
              !formData.email.trim() ||
              !formData.department_id ||
              !formData.custom_password ||
              (passwordValidation && !passwordValidation.isValid)
            }
          >
            {isLoading ? "Creating..." : "Create Secure User"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
