import React, { useState, useEffect, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Progress } from '@/components/ui/progress';
import { Badge } from '@/components/ui/badge';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Checkbox } from '@/components/ui/checkbox';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { HierarchicalDepartmentSelect } from '@/components/ui/hierarchical-department-select';
import { FiMail, FiLock, FiUser, FiShield, FiCheck, FiArrowRight, FiEye, FiEyeOff, FiUsers, FiRefreshCw, FiCopy, FiAlertTriangle, FiInfo } from 'react-icons/fi';
import { toast } from 'sonner';
import emailjs from '@emailjs/browser';
import { cn } from '@/lib/utils';

interface RegistrationStep {
  step: number;
  title: string;
  description: string;
  progress: number;
}

interface PasswordValidation {
  isValid: boolean;
  score: number;
  strength: string;
  errors: string[];
  suggestions: string[];
}

interface FormData {
  email: string;
  otp: string;
  name: string;
  password: string;
  department_id: string;
  role: 'admin' | 'user' | 'dept_manager';
  office_type: 'main_office' | 'branch_office' | 'admin';
}

interface Department {
  id: string;
  name: string;
  department_type?: 'main_office' | 'branch_office' | 'admin';
}

interface ClientSideAddUserDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onUserCreated: (user: any) => void;
  departments: Department[];
}

const STEPS: RegistrationStep[] = [
  {
    step: 1,
    title: 'Email Verification',
    description: 'Enter user email to send verification code',
    progress: 33
  },
  {
    step: 2,
    title: 'OTP Verification',
    description: 'Enter the verification code sent to email',
    progress: 67
  },
  {
    step: 3,
    title: 'User Setup',
    description: 'Complete user profile and permissions',
    progress: 100
  }
];

const EMAILJS_CONFIG = {
  serviceId: (import.meta as any).env?.VITE_EMAILJS_SERVICE_ID || 'service_5i5l5qr',
  templateId: (import.meta as any).env?.VITE_EMAILJS_TEMPLATE_ID || 'template_lhi6r2q',
  publicKey: (import.meta as any).env?.VITE_EMAILJS_PUBLIC_KEY || 'JgM_i7Wt0jcx8oAh-'
};

const EMAILJS_CREDENTIALS_CONFIG = {
  serviceId: (import.meta as any).env?.VITE_EMAILJS_SERVICE_ID || 'service_5i5l5qr',
  templateId: (import.meta as any).env?.VITE_EMAILJS_CREDENTIALS_TEMPLATE_ID || 'template_zpeda35',
  publicKey: (import.meta as any).env?.VITE_EMAILJS_PUBLIC_KEY || 'JgM_i7Wt0jcx8oAh-'
};

export function ClientSideAddUserDialog({ isOpen, onClose, onUserCreated, departments }: ClientSideAddUserDialogProps) {
  const [currentStep, setCurrentStep] = useState(1);
  const [isLoading, setIsLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [formData, setFormData] = useState<FormData>({
    email: '',
    otp: '',
    name: '',
    password: '',
    department_id: '',
    role: 'user',
    office_type: 'main_office'
  });

  // Password validation
  const [passwordValidation, setPasswordValidation] = useState<PasswordValidation | null>(null);

  // Request isolation
  const lastRequestTimeRef = useRef(0);
  const requestIdRef = useRef(0);
  const creatingUserRef = useRef(false);

  const currentStepData = STEPS[currentStep - 1];

  // No global EmailJS initialization - we'll use fresh instances

  const generateOTP = (): string => {
    return Math.floor(100000 + Math.random() * 900000).toString();
  };

  const updateFormData = (field: keyof FormData, value: string | boolean) => {
    setFormData(prev => ({ ...prev, [field]: value }));
  };

  // Password validation (simplified client-side version)
  const validatePassword = (password: string): PasswordValidation => {
    const errors: string[] = [];
    const suggestions: string[] = [];
    let score = 0;

    if (password.length < 8) {
      errors.push('Password must be at least 8 characters long');
    } else {
      score += 20;
    }

    if (!/[A-Z]/.test(password)) {
      errors.push('Password must contain at least one uppercase letter');
    } else {
      score += 20;
    }

    if (!/[a-z]/.test(password)) {
      errors.push('Password must contain at least one lowercase letter');
    } else {
      score += 20;
    }

    if (!/\d/.test(password)) {
      errors.push('Password must contain at least one number');
    } else {
      score += 20;
    }

    if (!/[!@#$%^&*()_+\-=\[\]{}|;:,.<>?]/.test(password)) {
      errors.push('Password must contain at least one special character');
    } else {
      score += 20;
    }

    let strength = 'Very Weak';
    if (score >= 80) strength = 'Very Strong';
    else if (score >= 60) strength = 'Strong';
    else if (score >= 40) strength = 'Medium';
    else if (score >= 20) strength = 'Weak';

    return {
      isValid: errors.length === 0 && score >= 60,
      score,
      strength,
      errors,
      suggestions
    };
  };

  // Generate secure password
  const generateSecurePassword = (): string => {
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
    updateFormData('password', newPassword);
    setPasswordValidation(validatePassword(newPassword));
    toast.success("Secure password generated!");
  };

  const handleCopyPassword = async () => {
    if (formData.password) {
      try {
        await navigator.clipboard.writeText(formData.password);
        toast.success("Password copied to clipboard!");
      } catch (error) {
        toast.error("Failed to copy password");
      }
    }
  };

  const getStrengthColor = (strength: number) => {
    if (strength >= 90) return "text-green-600";
    if (strength >= 80) return "text-blue-600";
    if (strength >= 60) return "text-yellow-600";
    if (strength >= 40) return "text-orange-600";
    return "text-red-600";
  };

  // Validate password on change
  React.useEffect(() => {
    if (formData.password) {
      setPasswordValidation(validatePassword(formData.password));
    } else {
      setPasswordValidation(null);
    }
  }, [formData.password]);

  // Update office_type when department changes
  React.useEffect(() => {
    if (formData.department_id && departments.length > 0) {
      const selectedDept = departments.find(dept => dept.id === formData.department_id);
      if (selectedDept && selectedDept.department_type) {
        updateFormData('office_type', selectedDept.department_type);
      }
    }
  }, [formData.department_id, departments]);

  // Export user credentials to downloadable file
  const exportUserCredentials = (userData: any) => {
    const credentials = {
      name: userData.name || formData.name,
      email: userData.email || formData.email,
      password: userData.credentials?.password || userData.password || formData.password,
      role: userData.role || formData.role,
      department: userData.department_name || 'Not specified',
      login_url: window.location.origin + '/login',
      created_date: new Date().toLocaleDateString(),
      created_time: new Date().toLocaleTimeString()
    };

    const credentialText = `
USER ACCOUNT CREDENTIALS
========================

Name: ${credentials.name}
Email: ${credentials.email}
Password: ${credentials.password}
Role: ${credentials.role}
Department: ${credentials.department}

Login URL: ${credentials.login_url}

Account Created: ${credentials.created_date} at ${credentials.created_time}

Important Notes:
- Please change your password after first login
- Keep these credentials secure and confidential
- Contact your administrator if you experience any login issues

Generated by Admin System - ${new Date().toISOString()}
    `.trim();

    const blob = new Blob([credentialText], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${credentials.name.replace(/\s+/g, '_')}_credentials.txt`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    toast.success('Credentials exported successfully!');
  };

  // Send login credentials via email
  const sendLoginCredentials = async (userData: any) => {
    try {
      const templateParams = {
        to_email: userData.email || formData.email,
        user_email: userData.email || formData.email,
        email: userData.email || formData.email,
        recipient_email: userData.email || formData.email,
        user_name: userData.name || formData.name,
        name: userData.name || formData.name,
        login_email: userData.email || formData.email,
        password: userData.credentials?.password || userData.password || formData.password,
        user_password: userData.credentials?.password || userData.password || formData.password,
        role: userData.role || formData.role,
        department: userData.department_name || 'Not specified',
        login_url: window.location.origin + '/login',
        from_name: 'Admin System',
        company_name: 'Addis Ababa City Admin'
      };

      // Use credentials template instead of OTP template
      const freshEmailJS = await import('@emailjs/browser');

      const result = await freshEmailJS.default.send(
        EMAILJS_CREDENTIALS_CONFIG.serviceId,
        EMAILJS_CREDENTIALS_CONFIG.templateId,
        templateParams,
        EMAILJS_CREDENTIALS_CONFIG.publicKey
      );

      console.log('[EmailJS] Login credentials sent successfully');
      toast.success('Login credentials sent to user email!');
      return result;
    } catch (error) {
      console.error('[EmailJS] Failed to send login credentials:', error);
      toast.error('Failed to send login credentials. Please try again.');
      throw error;
    }
  };

  const resetForm = useCallback(() => {
    setCurrentStep(1);
    setFormData({
      email: '',
      otp: '',
      name: '',
      password: '',
      department_id: '',
      role: 'user',
      office_type: 'main_office'
    });
    setPasswordValidation(null);
    // Clear sessionStorage
    sessionStorage.removeItem('otp');
    sessionStorage.removeItem('userEmail');
    sessionStorage.removeItem('otpTimestamp');
    // Reset request tracking
    lastRequestTimeRef.current = 0;
    requestIdRef.current = 0;
    creatingUserRef.current = false;
  }, []);

  const handleClose = () => {
    resetForm();
    onClose();
  };

  // Fresh EmailJS instance approach to completely avoid stream conflicts
  const sendEmailWithFreshInstance = useCallback(async (templateParams: any): Promise<any> => {
    // Prevent requests within 3 seconds of each other
    const now = Date.now();
    if (now - lastRequestTimeRef.current < 3000) {
      throw new Error('Please wait a moment before sending another request');
    }

    // Update request time and increment request ID
    lastRequestTimeRef.current = now;
    requestIdRef.current += 1;
    const currentRequestId = requestIdRef.current;

    console.log(`[EmailJS] Starting request ${currentRequestId}`);

    try {
      // Create a completely fresh EmailJS module instance
      delete (window as any).emailjs;

      // Import fresh EmailJS instance
      const freshEmailJS = await import('@emailjs/browser');

      // Add unique identifiers to prevent any caching issues
      const uniqueParams = {
        ...templateParams,
        request_timestamp: now.toString(),
        request_id: currentRequestId.toString(),
        unique_hash: Math.random().toString(36).substring(2, 15)
      };

      console.log(`[EmailJS] Sending with fresh instance (Request ${currentRequestId})`);

      // Initialize and send in one go with fresh instance
      try {
        const result = await freshEmailJS.default.send(
          EMAILJS_CONFIG.serviceId,
          EMAILJS_CONFIG.templateId,
          uniqueParams,
          EMAILJS_CONFIG.publicKey
        );

        console.log(`[EmailJS] Request ${currentRequestId} completed successfully`);
        return result;
      } catch (e: any) {
        console.warn(`[EmailJS] Request ${currentRequestId} failed on client send:`, e?.message || e);
        // Fallback: if EmailJS client fails with body stream issues, use server-side endpoint
        if (e?.message && e.message.includes('body stream')) {
          try {
            const resp = await fetch('/api/email-verification/send', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ email: uniqueParams.to_email })
            });
            if (!resp.ok) {
              const err = await resp.json().catch(() => null);
              throw new Error(err?.error || `Server fallback failed with status ${resp.status}`);
            }
            const data = await resp.json();
            console.log(`[EmailJS] Server fallback succeeded for request ${currentRequestId}`);
            return data;
          } catch (serverError) {
            console.error('[EmailJS] Server fallback failed:', serverError);
            throw serverError;
          }
        }

        throw e;
      }

    } catch (error) {
      console.error(`[EmailJS] Request ${currentRequestId} failed:`, error);
      throw error;
    }
  }, []);

  // Check if user with email already exists
  const checkUserExists = async (email: string): Promise<boolean> => {
    try {
      const token = localStorage.getItem("authToken");
      const response = await fetch('/api/admin/check-user', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ email: email.toLowerCase().trim() })
      });

      if (!response.ok) {
        throw new Error('Failed to check user existence');
      }

      const data = await response.json();
      return data.exists;
    } catch (error) {
      console.error('Error checking user existence:', error);
      toast.error('Failed to verify email. Please try again.');
      throw error;
    }
  };

  // Step 1: Send OTP
  const handleSendOTP = async (e: React.FormEvent) => {
    e.preventDefault();

    // Prevent duplicate requests
    if (isLoading) {
      return;
    }

    if (!formData.email) {
      toast.error('Please enter an email address');
      return;
    }

    setIsLoading(true);

    try {
      // First check if user with this email already exists
      const userExists = await checkUserExists(formData.email);

      if (userExists) {
        toast.error(`A user with email "${formData.email}" already exists. Please use a different email address.`, {
          duration: 6000,
        });
        setIsLoading(false);
        return;
      }

      // If user doesn't exist, proceed with OTP sending
      const otp = generateOTP();

      // Store OTP and email in sessionStorage
      sessionStorage.setItem('otp', otp);
      sessionStorage.setItem('userEmail', formData.email);
      sessionStorage.setItem('otpTimestamp', Date.now().toString());

      console.log('[EmailJS] Sending OTP to:', formData.email);

      const templateParams = {
        to_email: formData.email,
        user_email: formData.email,
        email: formData.email,
        recipient_email: formData.email,
        passcode: otp,
        otp_code: otp,
        otp: otp,
        code: otp,
        verification_code: otp,
        user_name: 'New User',
        name: 'New User',
        from_name: 'Admin System',
        company_name: 'Addis Ababa City Admin'
      };

      await sendEmailWithFreshInstance(templateParams);

      console.log('[EmailJS] OTP sent successfully');
      toast.success('OTP sent successfully to email!');
      setCurrentStep(2);
    } catch (error: any) {
      console.error('[EmailJS] Failed to send OTP:', error);

      // Simplified error handling
      if (error.message?.includes('wait a moment')) {
        toast.error(error.message);
      } else {
        toast.error('Failed to send OTP. Please try again in a moment.');
      }
    } finally {
      setIsLoading(false);
    }
  };

  // Step 2: Verify OTP
  const handleVerifyOTP = (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!formData.otp) {
      toast.error('Please enter the OTP code');
      return;
    }

    const storedOtp = sessionStorage.getItem('otp');
    const storedEmail = sessionStorage.getItem('userEmail');
    const otpTimestamp = sessionStorage.getItem('otpTimestamp');

    if (!storedOtp || !storedEmail) {
      toast.error('No OTP found. Please request a new one.');
      setCurrentStep(1);
      return;
    }

    // Check if OTP is expired (10 minutes)
    const tenMinutesAgo = Date.now() - (10 * 60 * 1000);
    if (otpTimestamp && parseInt(otpTimestamp) < tenMinutesAgo) {
      toast.error('OTP has expired. Please request a new one.');
      sessionStorage.removeItem('otp');
      sessionStorage.removeItem('otpTimestamp');
      setCurrentStep(1);
      return;
    }

    if (formData.otp === storedOtp && formData.email === storedEmail) {
      toast.success('OTP verified successfully!');
      setCurrentStep(3);
    } else {
      toast.error('Invalid OTP code. Please try again.');
    }
  };

  // Comprehensive form validation
  const validateForm = () => {
    const errors: string[] = [];

    // Full Name validation
    if (!formData.name || formData.name.trim().length === 0) {
      errors.push('Full Name is required');
    } else if (formData.name.trim().length < 2) {
      errors.push('Full Name must be at least 2 characters long');
    } else if (!/^[a-zA-Z\s]+$/.test(formData.name.trim())) {
      errors.push('Full Name can only contain letters and spaces');
    }

    // Role validation
    if (!formData.role) {
      errors.push('Role must be selected');
    } else if (!['admin', 'user', 'dept_manager'].includes(formData.role)) {
      errors.push('Invalid role selected');
    }

    // Department validation
    if (!formData.department_id) {
      errors.push('Department/Office must be selected or entered manually');
    }

    // Password validation
    if (!formData.password) {
      errors.push('Password is required');
    } else if (passwordValidation && !passwordValidation.isValid) {
      errors.push('Password must meet security requirements');
    }

    // Email validation (already done in step 1, but double-check)
    if (!formData.email) {
      errors.push('Email is required');
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email)) {
      errors.push('Valid email address is required');
    }

    return errors;
  };

  // Step 3: Create User
  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();

    // Prevent duplicate requests with multiple safety checks
    if (isLoading || creatingUserRef.current) {
      console.warn('User creation already in progress, ignoring duplicate request');
      return;
    }

    // Additional safety: prevent rapid succession calls
    const now = Date.now();
    if (now - lastRequestTimeRef.current < 2000) {
      toast.error('Please wait a moment before trying again');
      return;
    }

    lastRequestTimeRef.current = now;

    // Comprehensive validation
    const validationErrors = validateForm();
    if (validationErrors.length > 0) {
      toast.error(`Validation failed:\n${validationErrors.join('\n')}`, {
        duration: 6000,
      });
      return;
    }

    // Set flags to prevent duplicate requests
    creatingUserRef.current = true;
    setIsLoading(true);

    try {
      const response = await fetch('/api/admin/users', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${localStorage.getItem('authToken')}`
        },
        body: JSON.stringify({
          name: formData.name,
          email: formData.email,
          department_id: formData.department_id,
          role: formData.role,
          password: formData.password,
          emailVerified: true
        }),
      });

      let responseData;
      let errorMessage;

      // Read the response body only once
      if (response.ok) {
        responseData = await response.json();
      } else {
        try {
          errorMessage = await response.text();
        } catch (e) {
          errorMessage = `Request failed with status ${response.status}`;
        }
      }

      if (response.ok && responseData) {
        toast.success('User created successfully!');

        // Simple credential management with timeout to prevent race conditions
        setTimeout(async () => {
          try {
            // Auto-export credentials
            exportUserCredentials(responseData);

            // Auto-send credentials email
            try {
              await sendLoginCredentials(responseData);
            } catch (emailError) {
              console.error('Failed to send credentials email:', emailError);
            }

            // Send welcome email automatically
            try {
              const finalTemplateParams = {
                to_email: formData.email,
                user_email: formData.email,
                email: formData.email,
                user_name: formData.name,
                from_name: 'Admin System',
                account_created: 'true',
                message: 'Your account has been successfully created by an administrator.'
              };

              await sendEmailWithFreshInstance(finalTemplateParams);
              console.log('[EmailJS] Welcome email sent');
            } catch (error) {
              console.error('[EmailJS] Failed to send welcome email:', error);
            }
          } catch (error) {
            console.error('Post-creation actions error:', error);
          }
        }, 100);

        onUserCreated(responseData);
        handleClose();
      } else {
        toast.error(errorMessage || 'Failed to create user');
      }
    } catch (error) {
      console.error('User creation error:', error);
      toast.error('Failed to create user. Please try again.');
    } finally {
      setIsLoading(false);
      creatingUserRef.current = false;
    }
  };

  // Resend OTP
  const handleResendOTP = async () => {
    if (isLoading) {
      return;
    }

    setIsLoading(true);

    try {
      const otp = generateOTP();

      // Update sessionStorage with new OTP
      sessionStorage.setItem('otp', otp);
      sessionStorage.setItem('otpTimestamp', Date.now().toString());

      console.log('[EmailJS] Resending OTP to:', formData.email);

      const templateParams = {
        to_email: formData.email,
        user_email: formData.email,
        email: formData.email,
        recipient_email: formData.email,
        passcode: otp,
        otp_code: otp,
        otp: otp,
        code: otp,
        verification_code: otp,
        user_name: 'New User',
        name: 'New User',
        from_name: 'Admin System',
        company_name: 'Addis Ababa City Admin'
      };

      await sendEmailWithFreshInstance(templateParams);

      console.log('[EmailJS] OTP resent successfully');
      toast.success('New OTP sent to email!');
    } catch (error: any) {
      console.error('[EmailJS] Failed to resend OTP:', error);

      if (error.message?.includes('wait a moment')) {
        toast.error(error.message);
      } else {
        toast.error('Failed to resend OTP. Please try again in a moment.');
      }
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={handleClose}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader className="space-y-4">
          <div className="flex items-center justify-center mb-2">
            <div className="bg-primary/10 p-3 rounded-full">
              <FiUsers className="h-8 w-8 text-primary" />
            </div>
          </div>
          
          <DialogTitle className="text-2xl font-bold text-center">
            Add New User
          </DialogTitle>
          
          {/* Progress Indicator */}
          <div className="space-y-3">
            <div className="flex justify-between items-center">
              <span className="text-sm font-medium">Step {currentStep} of 3</span>
              <Badge variant="secondary" className="text-xs">
                {Math.round(currentStepData.progress)}% Complete
              </Badge>
            </div>
            
            <Progress value={currentStepData.progress} className="h-2" />
            
            <div className="flex justify-between">
              {STEPS.map((step, index) => (
                <div
                  key={step.step}
                  className={cn(
                    "flex flex-col items-center space-y-1",
                    index < currentStep - 1 && "text-green-600",
                    index === currentStep - 1 && "text-primary",
                    index > currentStep - 1 && "text-muted-foreground"
                  )}
                >
                  <div
                    className={cn(
                      "w-8 h-8 rounded-full flex items-center justify-center text-xs font-medium border-2",
                      index < currentStep - 1 && "bg-green-100 border-green-600 text-green-600",
                      index === currentStep - 1 && "bg-primary/10 border-primary text-primary",
                      index > currentStep - 1 && "bg-muted border-muted-foreground/30 text-muted-foreground"
                    )}
                  >
                    {index < currentStep - 1 ? (
                      <FiCheck className="h-4 w-4" />
                    ) : (
                      step.step
                    )}
                  </div>
                  <span className="text-xs text-center leading-tight max-w-16">
                    {step.title.split(' ')[0]}
                  </span>
                </div>
              ))}
            </div>
          </div>
          
          <div className="text-center">
            <h3 className="font-semibold">{currentStepData.title}</h3>
            <p className="text-sm text-muted-foreground">{currentStepData.description}</p>
          </div>
        </DialogHeader>

        <div className="space-y-4">
          <AnimatePresence mode="wait">
            {/* Step 1: Email Verification */}
            {currentStep === 1 && (
              <motion.form
                key="step1"
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -20 }}
                transition={{ duration: 0.3 }}
                onSubmit={handleSendOTP}
                className="space-y-4"
              >
                <div className="space-y-2">
                  <Label htmlFor="email">User Email Address</Label>
                  <div className="relative">
                    <FiMail className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                    <Input
                      id="email"
                      type="email"
                      placeholder="Enter user's email address"
                      className="pl-10"
                      value={formData.email}
                      onChange={(e) => updateFormData('email', e.target.value)}
                      required
                    />
                  </div>
                </div>

                <Alert>
                  <FiMail className="h-4 w-4" />
                  <AlertDescription>
                    A 6-digit verification code will be sent to this email address using EmailJS.
                  </AlertDescription>
                </Alert>

                <Button type="submit" className="w-full" disabled={isLoading}>
                  {isLoading ? (
                    <>
                      <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white mr-2" />
                      Sending OTP...
                    </>
                  ) : (
                    <>
                      Send Verification Code
                      <FiArrowRight className="ml-2 h-4 w-4" />
                    </>
                  )}
                </Button>
              </motion.form>
            )}

            {/* Step 2: OTP Verification */}
            {currentStep === 2 && (
              <motion.form
                key="step2"
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -20 }}
                transition={{ duration: 0.3 }}
                onSubmit={handleVerifyOTP}
                className="space-y-4"
              >
                <div className="space-y-2">
                  <Label htmlFor="otp">Verification Code</Label>
                  <div className="relative">
                    <FiShield className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                    <Input
                      id="otp"
                      type="text"
                      placeholder="Enter 6-digit code"
                      className="pl-10 text-center text-lg tracking-widest"
                      maxLength={6}
                      value={formData.otp}
                      onChange={(e) => {
                        const otpValue = e.target.value.replace(/\D/g, '');
                        updateFormData('otp', otpValue);

                        // Auto-verify when 6 digits are entered
                        if (otpValue.length === 6) {
                          const storedOtp = sessionStorage.getItem('otp');
                          const storedEmail = sessionStorage.getItem('userEmail');
                          const otpTimestamp = sessionStorage.getItem('otpTimestamp');

                          if (storedOtp && storedEmail) {
                            // Check if OTP is expired (10 minutes)
                            const tenMinutesAgo = Date.now() - (10 * 60 * 1000);
                            if (otpTimestamp && parseInt(otpTimestamp) < tenMinutesAgo) {
                              toast.error('OTP has expired. Please request a new one.');
                              sessionStorage.removeItem('otp');
                              sessionStorage.removeItem('otpTimestamp');
                              setCurrentStep(1);
                              return;
                            }

                            if (otpValue === storedOtp && formData.email === storedEmail) {
                              toast.success('OTP verified successfully!');
                              setCurrentStep(3);
                            } else {
                              toast.error('Invalid OTP code. Please try again.');
                            }
                          }
                        }
                      }}
                      required
                    />
                  </div>
                </div>

                <Alert>
                  <FiMail className="h-4 w-4" />
                  <AlertDescription>
                    Verification code sent to <strong>{formData.email}</strong>. Check your email inbox.
                  </AlertDescription>
                </Alert>

                <div className="flex gap-2">
                  <Button type="submit" className="flex-1" disabled={isLoading}>
                    Verify Code
                    <FiArrowRight className="ml-2 h-4 w-4" />
                  </Button>
                  <Button type="button" variant="outline" onClick={handleResendOTP} disabled={isLoading}>
                    {isLoading ? 'Sending...' : 'Resend'}
                  </Button>
                </div>

                <Button 
                  type="button" 
                  variant="ghost" 
                  className="w-full text-sm"
                  onClick={() => setCurrentStep(1)}
                >
                  Change Email Address
                </Button>
              </motion.form>
            )}

            {/* Step 3: User Setup */}
            {currentStep === 3 && (
              <motion.div
                key="step3"
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -20 }}
                transition={{ duration: 0.3 }}
                className="space-y-4"
              >
                <Alert>
                  <FiCheck className="h-4 w-4" />
                  <AlertDescription>
                    Email <strong>{formData.email}</strong> has been verified successfully.
                  </AlertDescription>
                </Alert>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    // Only allow one submission attempt
                    if (!isLoading && !creatingUserRef.current) {
                      handleCreateUser(e);
                    }
                  }}
                  className="space-y-4"
                >
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="name">Full Name *</Label>
                      <Input
                        id="name"
                        type="text"
                        placeholder="Enter full name"
                        value={formData.name}
                        onChange={(e) => updateFormData('name', e.target.value)}
                        className={
                          formData.name && (formData.name.trim().length < 2 || !/^[a-zA-Z\s]+$/.test(formData.name.trim()))
                            ? "border-red-300 focus:border-red-500"
                            : ""
                        }
                        required
                      />
                      {formData.name && formData.name.trim().length > 0 && formData.name.trim().length < 2 && (
                        <p className="text-xs text-red-600">Full name must be at least 2 characters long</p>
                      )}
                      {formData.name && !/^[a-zA-Z\s]+$/.test(formData.name.trim()) && formData.name.trim().length >= 2 && (
                        <p className="text-xs text-red-600">Full name can only contain letters and spaces</p>
                      )}
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="role">Role *</Label>
                      <Select
                        value={formData.role}
                        onValueChange={(value: 'admin' | 'user' | 'dept_manager') => updateFormData('role', value)}
                      >
                        <SelectTrigger className={!formData.role ? "border-red-300" : ""}>
                          <SelectValue placeholder="Select a role" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="user">User</SelectItem>
                          <SelectItem value="dept_manager">Department Manager</SelectItem>
                          <SelectItem value="admin">Admin</SelectItem>
                        </SelectContent>
                      </Select>
                      {!formData.role && (
                        <p className="text-xs text-red-600">Role selection is required</p>
                      )}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <HierarchicalDepartmentSelect
                      value={formData.department_id}
                      onChange={(value) => updateFormData('department_id', value)}
                      required
                      placeholder="Select department"
                      showAdminDepartments={true}
                    />
                  </div>

                  {/* Password Section */}
                  <Card>
                    <CardHeader>
                      <CardTitle className="text-lg">Password Security</CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-4">
                      <div>
                        <div className="flex items-center justify-between mb-2">
                          <Label htmlFor="password">Password</Label>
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
                            {formData.password && (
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
                            id="password"
                            type={showPassword ? "text" : "password"}
                            value={formData.password}
                            onChange={(e) => updateFormData('password', e.target.value)}
                            placeholder="Enter a secure password or click Generate..."
                            className="pr-10"
                            required
                          />
                          {formData.password && (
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



                  <Button
                    type="submit"
                    className="w-full"
                    disabled={
                      isLoading ||
                      creatingUserRef.current ||
                      !formData.name?.trim() ||
                      formData.name.trim().length < 2 ||
                      !/^[a-zA-Z\s]+$/.test(formData.name.trim()) ||
                      !formData.role ||
                      !formData.password ||
                      !formData.department_id ||
                      (passwordValidation && !passwordValidation.isValid)
                    }
                  >
                    {isLoading ? (
                      <>
                        <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white mr-2" />
                        Creating User...
                      </>
                    ) : (
                      <>
                        Create User Account
                        <FiCheck className="ml-2 h-4 w-4" />
                      </>
                    )}
                  </Button>

                  {/* Validation Summary */}
                  {(formData.name || formData.role || formData.department_id || formData.password) && (
                    <Alert className="mt-4">
                      <FiInfo className="h-4 w-4" />
                      <AlertDescription>
                        <div className="text-sm">
                          <p className="font-medium mb-2">Form Validation:</p>
                          <ul className="space-y-1 text-xs">
                            <li className={formData.name?.trim() && formData.name.trim().length >= 2 && /^[a-zA-Z\s]+$/.test(formData.name.trim()) ? "text-green-600" : "text-red-600"}>
                              ✓ Full Name: {formData.name?.trim() && formData.name.trim().length >= 2 && /^[a-zA-Z\s]+$/.test(formData.name.trim()) ? "Valid" : "Required (letters only, 2+ chars)"}
                            </li>
                            <li className={formData.role ? "text-green-600" : "text-red-600"}>
                              ✓ Role: {formData.role ? "Selected" : "Required"}
                            </li>
                            <li className={formData.department_id ? "text-green-600" : "text-red-600"}>
                              ✓ Department: {formData.department_id ? "Selected" : "Required"}
                            </li>
                            <li className={passwordValidation?.isValid ? "text-green-600" : "text-red-600"}>
                              ✓ Password: {passwordValidation?.isValid ? "Secure" : "Must meet security requirements"}
                            </li>
                          </ul>
                        </div>
                      </AlertDescription>
                    </Alert>
                  )}
                </form>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </DialogContent>
    </Dialog>
  );
}
