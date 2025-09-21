import React, { useState, useEffect, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Progress } from '@/components/ui/progress';
import { Badge } from '@/components/ui/badge';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { HierarchicalDepartmentSelect } from '@/components/ui/hierarchical-department-select';
import { FiMail, FiLock, FiUser, FiShield, FiCheck, FiArrowRight, FiEye, FiEyeOff } from 'react-icons/fi';
import { toast } from 'sonner';
import emailjs from '@emailjs/browser';
import { cn } from '@/lib/utils';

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
  department: string;
}

const STEPS: RegistrationStep[] = [
  {
    step: 1,
    title: 'Email Verification',
    description: 'Enter your email to receive verification code',
    progress: 33
  },
  {
    step: 2,
    title: 'OTP Verification',
    description: 'Enter the verification code sent to your email',
    progress: 67
  },
  {
    step: 3,
    title: 'Account Setup',
    description: 'Complete your profile and create password',
    progress: 100
  }
];

const EMAILJS_CONFIG = {
  serviceId: (import.meta as any).env?.VITE_EMAILJS_SERVICE_ID || 'service_5i5l5qr',
  templateId: (import.meta as any).env?.VITE_EMAILJS_TEMPLATE_ID || 'template_lhi6r2q',
  publicKey: (import.meta as any).env?.VITE_EMAILJS_PUBLIC_KEY || 'JgM_i7Wt0jcx8oAh-'
};

export function ClientSideVerifiedRegistration() {
  const [currentStep, setCurrentStep] = useState(1);
  const [isLoading, setIsLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [formData, setFormData] = useState<FormData>({
    email: '',
    otp: '',
    firstName: '',
    lastName: '',
    password: '',
    confirmPassword: '',
    department: ''
  });

  // Request isolation
  const lastRequestTimeRef = useRef(0);
  const requestIdRef = useRef(0);

  const currentStepData = STEPS[currentStep - 1];

  // No global EmailJS initialization - we'll use fresh instances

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
        // Fallback to server-side endpoint for OTP if client send fails due to stream issues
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

  const generateOTP = (): string => {
    return Math.floor(100000 + Math.random() * 900000).toString();
  };

  const updateFormData = (field: keyof FormData, value: string) => {
    setFormData(prev => ({ ...prev, [field]: value }));
  };

  // Step 1: Send OTP
  const handleSendOTP = async (e: React.FormEvent) => {
    e.preventDefault();

    // Prevent duplicate requests
    if (isLoading) {
      return;
    }

    if (!formData.email) {
      toast.error('Please enter your email address');
      return;
    }

    setIsLoading(true);

    try {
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
        from_name: 'Registration System',
        company_name: 'Addis Ababa City Admin'
      };

      await sendEmailWithFreshInstance(templateParams);

      console.log('[EmailJS] OTP sent successfully');
      toast.success('OTP sent successfully to your email!');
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

  // Step 3: Complete Registration
  const handleCompleteRegistration = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!formData.firstName || !formData.lastName || !formData.password || !formData.confirmPassword || !formData.department) {
      toast.error('Please fill in all required fields');
      return;
    }

    if (formData.password !== formData.confirmPassword) {
      toast.error('Passwords do not match');
      return;
    }

    if (formData.password.length < 8) {
      toast.error('Password must be at least 8 characters long');
      return;
    }

    setIsLoading(true);

    try {
      const response = await fetch('/api/auth/verified-register', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          firstName: formData.firstName,
          lastName: formData.lastName,
          email: formData.email,
          password: formData.password,
          department: formData.department,
          emailVerified: true
        }),
      });

      if (response.ok) {
        toast.success('Account created successfully!');

        // Send final account creation email
        try {
          const finalTemplateParams = {
            to_email: formData.email,
            user_email: formData.email,
            email: formData.email,
            user_name: `${formData.firstName} ${formData.lastName}`,
            from_name: 'Registration System',
            account_created: 'true',
            message: 'Welcome! Your account has been successfully created.'
          };

          await sendEmailWithFreshInstance(finalTemplateParams);
          console.log('[EmailJS] Final account creation email sent');
        } catch (error) {
          console.error('[EmailJS] Failed to send final email:', error);
          // Don't fail the whole process if final email fails
        }

        // Clear sessionStorage
        sessionStorage.removeItem('otp');
        sessionStorage.removeItem('userEmail');
        sessionStorage.removeItem('otpTimestamp');
        // Redirect to login page
        window.location.href = '/login';
      } else {
        const error = await response.text();
        toast.error(error || 'Registration failed');
      }
    } catch (error) {
      console.error('Registration error:', error);
      toast.error('Registration failed. Please try again.');
    } finally {
      setIsLoading(false);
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
        from_name: 'Registration System',
        company_name: 'Addis Ababa City Admin'
      };

      await sendEmailWithFreshInstance(templateParams);

      console.log('[EmailJS] OTP resent successfully');
      toast.success('New OTP sent to your email!');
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
    <div className="min-h-screen bg-gradient-to-br from-blue-50 via-white to-purple-50 dark:from-gray-900 dark:via-gray-800 dark:to-gray-900 flex items-center justify-center p-4">
      <Card className="w-full max-w-md shadow-xl">
        <CardHeader className="space-y-4">
          <div className="flex items-center justify-center mb-2">
            <div className="bg-primary/10 p-3 rounded-full">
              <FiShield className="h-8 w-8 text-primary" />
            </div>
          </div>
          
          <CardTitle className="text-2xl font-bold text-center">
            Create Account
          </CardTitle>
          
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
        </CardHeader>

        <CardContent>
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
                  <Label htmlFor="email">Email Address</Label>
                  <div className="relative">
                    <FiMail className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                    <Input
                      id="email"
                      type="email"
                      placeholder="Enter your email address"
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
                    A 6-digit verification code will be sent to your email address using EmailJS.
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

            {/* Step 3: Account Setup */}
            {currentStep === 3 && (
              <motion.form
                key="step3"
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -20 }}
                transition={{ duration: 0.3 }}
                onSubmit={handleCompleteRegistration}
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

                <div className="space-y-2">
                  <Label>Department</Label>
                  <HierarchicalDepartmentSelect
                    value={formData.department}
                    onValueChange={(value) => updateFormData('department', value)}
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="password">Password</Label>
                  <div className="relative">
                    <FiLock className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                    <Input
                      id="password"
                      type={showPassword ? "text" : "password"}
                      placeholder="Create a strong password"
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
                      placeholder="Confirm your password"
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

                <Alert>
                  <FiCheck className="h-4 w-4" />
                  <AlertDescription>
                    Your email <strong>{formData.email}</strong> has been verified with EmailJS.
                  </AlertDescription>
                </Alert>

                <Button type="submit" className="w-full" disabled={isLoading}>
                  {isLoading ? (
                    <>
                      <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white mr-2" />
                      Creating Account...
                    </>
                  ) : (
                    <>
                      Complete Registration
                      <FiCheck className="ml-2 h-4 w-4" />
                    </>
                  )}
                </Button>
              </motion.form>
            )}
          </AnimatePresence>
        </CardContent>
      </Card>
    </div>
  );
}
