import React, { useState, useRef, useEffect } from 'react';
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
import { FiMail, FiLock, FiUser, FiShield, FiCheck, FiArrowRight, FiEye, FiEyeOff, FiUsers } from 'react-icons/fi';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import { CascadingDepartmentSelect } from './CascadingDepartmentSelect';

interface RegistrationStep {
  step: number;
  title: string;
  description: string;
  progress: number;
}

interface FormData {
  email: string;
  otp: string;
  firstName: string;
  lastName: string;
  password: string;
  confirmPassword: string;
  department_id: string;
  role: 'admin' | 'user';
  send_email: boolean;
}

interface Department {
  id: string;
  name: string;
}

interface AdminAddUserDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onUserCreated: (user: any) => void;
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

// No longer need EmailJS config - using backend endpoint

export function AdminAddUserDialog({ isOpen, onClose, onUserCreated }: AdminAddUserDialogProps) {
  const [currentStep, setCurrentStep] = useState(1);
  const [isLoading, setIsLoading] = useState(false);
// OTP is now handled by backend
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [formData, setFormData] = useState<FormData>({
    email: '',
    otp: '',
    firstName: '',
    lastName: '',
    password: '',
    confirmPassword: '',
    department_id: '',
    role: 'user',
    send_email: false
  });

  // Use refs for preventing duplicate requests
  const sendingEmailRef = useRef(false);

  const currentStepData = STEPS[currentStep - 1];

  const generateOTP = (): string => {
    return Math.floor(100000 + Math.random() * 900000).toString();
  };

  const updateFormData = (field: keyof FormData, value: string | boolean) => {
    setFormData(prev => ({ ...prev, [field]: value }));
  };

  const resetForm = () => {
    setCurrentStep(1);
    setFormData({
      email: '',
      otp: '',
      firstName: '',
      lastName: '',
      password: '',
      confirmPassword: '',
      department_id: '',
      role: 'user',
      send_email: false
    });
    // Reset refs
    sendingEmailRef.current = false;
  };

  const handleClose = () => {
    resetForm();
    onClose();
  };

  const sendOTPEmail = async (email: string, otp: string): Promise<void> => {
    const response = await fetch('/api/otp/send', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        email,
        otp,
        type: 'admin_user_creation'
      }),
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || 'Failed to send OTP');
    }

    return response.json();
  };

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

  const handleSendOTP = async (e: React.FormEvent) => {
    e.preventDefault();

    // Robust duplicate prevention using ref
    if (sendingEmailRef.current || isLoading) {
      return;
    }

    if (!formData.email) {
      toast.error('Please enter an email address');
      return;
    }

    sendingEmailRef.current = true;
    setIsLoading(true);

    try {
      // First check if user with this email already exists
      const userExists = await checkUserExists(formData.email);

      if (userExists) {
        toast.error(`A user with email "${formData.email}" already exists. Please use a different email address.`, {
          duration: 6000,
        });
        setIsLoading(false);
        sendingEmailRef.current = false;
        return;
      }

      // If user doesn't exist, proceed with OTP sending
      const newOtp = generateOTP();
      await sendOTPEmail(formData.email, newOtp);

      toast.success('OTP sent successfully to email!');
      setCurrentStep(2);
    } catch (error) {
      console.error('Failed to send OTP:', error);

      if (error instanceof Error) {
        toast.error(error.message);
      } else {
        toast.error('Failed to send OTP. Please try again.');
      }
    } finally {
      setIsLoading(false);
      sendingEmailRef.current = false;
    }
  };

  const handleVerifyOTP = async (e: React.FormEvent) => {
    e.preventDefault();

    // Prevent multiple submissions
    if (isLoading) {
      return;
    }

    if (!formData.otp) {
      toast.error('Please enter the OTP code');
      return;
    }

    setIsLoading(true);

    try {
      const response = await fetch('/api/otp/verify', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          email: formData.email,
          otp: formData.otp
        }),
      });

      if (response.ok) {
        toast.success('OTP verified successfully!');
        setCurrentStep(3);
      } else {
        const error = await response.json();
        toast.error(error.error || 'Invalid OTP code. Please try again.');
      }
    } catch (error) {
      console.error('OTP verification error:', error);
      toast.error('Failed to verify OTP. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();

    // Prevent multiple submissions
    if (isLoading) {
      return;
    }

    if (!formData.firstName || !formData.lastName || !formData.password || !formData.confirmPassword || !formData.department_id) {
      toast.error('Please fill in all required fields');
      return;
    }

    if (formData.password !== formData.confirmPassword) {
      toast.error('Passwords do not match');
      return;
    }

    if (formData.password.length < 6) {
      toast.error('Password must be at least 6 characters long');
      return;
    }

    setIsLoading(true);

    try {
      const response = await fetch('/api/admin/users', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${localStorage.getItem('authToken') || sessionStorage.getItem('authToken')}`
        },
        body: JSON.stringify({
          name: `${formData.firstName} ${formData.lastName}`,
          email: formData.email,
          department_id: formData.department_id,
          role: formData.role,
          send_email: formData.send_email,
          password: formData.password,
          emailVerified: true
        }),
      });

      if (response.ok) {
        const newUser = await response.json();
        toast.success('User created successfully!');
        onUserCreated(newUser);
        handleClose();
      } else {
        const error = await response.text();
        toast.error(error || 'Failed to create user');
      }
    } catch (error) {
      console.error('User creation error:', error);
      toast.error('Failed to create user. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleResendOTP = async () => {
    // Robust duplicate prevention
    if (sendingEmailRef.current || isLoading) {
      return;
    }

    sendingEmailRef.current = true;
    setIsLoading(true);

    const newOtp = generateOTP();

    try {
      await sendOTPEmail(formData.email, newOtp);
      toast.success('New OTP sent to email!');
    } catch (error) {
      console.error('Failed to resend OTP:', error);

      if (error instanceof Error) {
        toast.error(error.message);
      } else {
        toast.error('Failed to resend OTP. Please try again.');
      }
    } finally {
      setIsLoading(false);
      sendingEmailRef.current = false;
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={handleClose}>
      <DialogContent className="max-w-md max-h-[90vh] overflow-y-auto">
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
                    A 6-digit verification code will be sent to this email address.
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
                      onChange={(e) => updateFormData('otp', e.target.value.replace(/\D/g, ''))}
                      required
                    />
                  </div>
                </div>

                <Alert>
                  <FiMail className="h-4 w-4" />
                  <AlertDescription>
                    Verification code sent to <strong>{formData.email}</strong>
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
              <motion.form
                key="step3"
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -20 }}
                transition={{ duration: 0.3 }}
                onSubmit={handleCreateUser}
                className="space-y-4"
              >
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-2">
                    <Label htmlFor="firstName">First Name</Label>
                    <div className="relative">
                      <FiUser className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                      <Input
                        id="firstName"
                        type="text"
                        placeholder="John"
                        className="pl-10"
                        value={formData.firstName}
                        onChange={(e) => updateFormData('firstName', e.target.value)}
                        required
                      />
                    </div>
                  </div>
                  
                  <div className="space-y-2">
                    <Label htmlFor="lastName">Last Name</Label>
                    <Input
                      id="lastName"
                      type="text"
                      placeholder="Doe"
                      value={formData.lastName}
                      onChange={(e) => updateFormData('lastName', e.target.value)}
                      required
                    />
                  </div>
                </div>

                <CascadingDepartmentSelect
                  value={formData.department_id}
                  onChange={(value) => updateFormData('department_id', value)}
                  disabled={isLoading}
                />

                <div className="space-y-2">
                  <Label>Role</Label>
                  <Select value={formData.role} onValueChange={(value: 'admin' | 'user') => updateFormData('role', value)}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="user">User</SelectItem>
                      <SelectItem value="admin">Admin</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="password">Password</Label>
                  <div className="relative">
                    <FiLock className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                    <Input
                      id="password"
                      type={showPassword ? "text" : "password"}
                      placeholder="Create password"
                      className="pl-10 pr-10"
                      value={formData.password}
                      onChange={(e) => updateFormData('password', e.target.value)}
                      required
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="absolute right-0 top-0 h-full px-3 py-2 hover:bg-transparent"
                      onClick={() => setShowPassword(!showPassword)}
                    >
                      {showPassword ? <FiEyeOff className="h-4 w-4" /> : <FiEye className="h-4 w-4" />}
                    </Button>
                  </div>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="confirmPassword">Confirm Password</Label>
                  <div className="relative">
                    <FiLock className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                    <Input
                      id="confirmPassword"
                      type={showConfirmPassword ? "text" : "password"}
                      placeholder="Confirm password"
                      className="pl-10 pr-10"
                      value={formData.confirmPassword}
                      onChange={(e) => updateFormData('confirmPassword', e.target.value)}
                      required
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="absolute right-0 top-0 h-full px-3 py-2 hover:bg-transparent"
                      onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                    >
                      {showConfirmPassword ? <FiEyeOff className="h-4 w-4" /> : <FiEye className="h-4 w-4" />}
                    </Button>
                  </div>
                </div>

                <div className="flex items-center space-x-2">
                  <Checkbox 
                    id="send_email" 
                    checked={formData.send_email}
                    onCheckedChange={(checked) => updateFormData('send_email', !!checked)}
                  />
                  <Label htmlFor="send_email" className="text-sm">
                    Send welcome email to user
                  </Label>
                </div>

                <Alert>
                  <FiCheck className="h-4 w-4" />
                  <AlertDescription>
                    Email <strong>{formData.email}</strong> has been verified successfully.
                  </AlertDescription>
                </Alert>

                <Button type="submit" className="w-full" disabled={isLoading}>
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
              </motion.form>
            )}
          </AnimatePresence>
        </div>
      </DialogContent>
    </Dialog>
  );
}
