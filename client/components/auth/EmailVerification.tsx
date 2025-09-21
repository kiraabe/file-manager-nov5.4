import React, { useState, useEffect, useCallback } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { 
  Mail, 
  Clock, 
  CheckCircle, 
  AlertCircle, 
  RefreshCw,
  Send,
  Shield,
  Timer
} from 'lucide-react';
import axios from 'axios';
import { toast } from 'sonner';

interface EmailVerificationProps {
  email?: string;
  onVerificationSuccess?: (data: any) => void;
  onEmailChange?: (email: string) => void;
  showTitle?: boolean;
  autoFocus?: boolean;
}

interface VerificationStatus {
  email: string;
  user_exists: boolean;
  email_verified: boolean;
  email_verified_at: string | null;
  has_active_code: boolean;
  remaining_seconds: number;
  can_request_new_code: boolean;
}

export const EmailVerification: React.FC<EmailVerificationProps> = ({
  email: initialEmail = '',
  onVerificationSuccess,
  onEmailChange,
  showTitle = true,
  autoFocus = true
}) => {
  const [email, setEmail] = useState(initialEmail);
  const [verificationCode, setVerificationCode] = useState('');
  const [step, setStep] = useState<'email' | 'verify'>('email');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [countdown, setCountdown] = useState(0);
  const [verificationStatus, setVerificationStatus] = useState<VerificationStatus | null>(null);
  const [verificationId, setVerificationId] = useState('');

  // Countdown timer effect
  useEffect(() => {
    if (countdown > 0) {
      const timer = setInterval(() => {
        setCountdown(prev => {
          if (prev <= 1) {
            clearInterval(timer);
            return 0;
          }
          return prev - 1;
        });
      }, 1000);

      return () => clearInterval(timer);
    }
  }, [countdown]);

  // Auto-check verification status when email changes
  useEffect(() => {
    if (email && email.includes('@')) {
      checkVerificationStatus();
    }
  }, [email]);

  // Handle email prop changes
  useEffect(() => {
    if (initialEmail !== email) {
      setEmail(initialEmail);
    }
  }, [initialEmail]);

  const checkVerificationStatus = async () => {
    try {
      const response = await axios.get(`/api/email-verification/status/${encodeURIComponent(email)}`);
      setVerificationStatus(response.data);
      
      if (response.data.has_active_code && response.data.remaining_seconds > 0) {
        setCountdown(response.data.remaining_seconds);
        setStep('verify');
      }
    } catch (error) {
      console.error('Error checking verification status:', error);
    }
  };

  const sendVerificationCode = async () => {
    if (!email || !email.includes('@')) {
      setError('Please enter a valid email address');
      return;
    }

    setLoading(true);
    setError('');
    setSuccess('');

    try {
      const response = await axios.post('/api/email-verification/send', { email });
      
      setStep('verify');
      setCountdown(response.data.expiresIn || 900); // 15 minutes default
      setVerificationId(response.data.verificationId);
      setSuccess('Verification code sent to your email!');
      toast.success('Verification code sent successfully!');

    } catch (error: any) {
      const errorMessage = error.response?.data?.error || 'Failed to send verification code';
      setError(errorMessage);
      toast.error(errorMessage);
      
      if (error.response?.data?.remainingSeconds) {
        setCountdown(error.response.data.remainingSeconds);
      }
    } finally {
      setLoading(false);
    }
  };

  const verifyCode = async () => {
    if (!verificationCode || verificationCode.length !== 6) {
      setError('Please enter the 6-digit verification code');
      return;
    }

    setLoading(true);
    setError('');

    try {
      const response = await axios.post('/api/email-verification/verify', {
        email,
        code: verificationCode
      });

      setSuccess('Email verified successfully!');
      toast.success('Email verified successfully!');
      
      if (onVerificationSuccess) {
        onVerificationSuccess(response.data);
      }

    } catch (error: any) {
      const errorMessage = error.response?.data?.error || 'Invalid verification code';
      setError(errorMessage);
      toast.error(errorMessage);

      if (error.response?.data?.expired) {
        setCountdown(0);
      }
    } finally {
      setLoading(false);
    }
  };

  const resendCode = async () => {
    setLoading(true);
    setError('');

    try {
      const response = await axios.post('/api/email-verification/resend', { email });
      
      setCountdown(response.data.expiresIn || 900);
      setVerificationCode('');
      setSuccess('New verification code sent!');
      toast.success('New verification code sent!');

    } catch (error: any) {
      const errorMessage = error.response?.data?.error || 'Failed to resend code';
      setError(errorMessage);
      toast.error(errorMessage);
    } finally {
      setLoading(false);
    }
  };

  const handleEmailChange = (value: string) => {
    setEmail(value);
    if (onEmailChange) {
      onEmailChange(value);
    }
  };

  const formatTime = (seconds: number): string => {
    const minutes = Math.floor(seconds / 60);
    const remainingSeconds = seconds % 60;
    return `${minutes}:${remainingSeconds.toString().padStart(2, '0')}`;
  };

  const getProgressPercentage = (): number => {
    if (countdown <= 0) return 0;
    const maxTime = 900; // 15 minutes
    return Math.max(0, Math.min(100, (countdown / maxTime) * 100));
  };

  return (
    <Card className="w-full max-w-md mx-auto">
      <CardHeader className="text-center">
        {showTitle && (
          <CardTitle className="flex items-center justify-center gap-2">
            <Shield className="h-5 w-5 text-blue-600" />
            Email Verification
          </CardTitle>
        )}
        <div className="flex items-center justify-center gap-2 text-sm text-muted-foreground">
          {step === 'email' ? (
            <>
              <Mail className="h-4 w-4" />
              Enter your email address
            </>
          ) : (
            <>
              <CheckCircle className="h-4 w-4 text-green-600" />
              Check your inbox
            </>
          )}
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        {/* Email Input Step */}
        {step === 'email' && (
          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="email">Email Address</Label>
              <Input
                id="email"
                type="email"
                placeholder="Enter your email address"
                value={email}
                onChange={(e) => handleEmailChange(e.target.value)}
                autoFocus={autoFocus}
                disabled={loading}
              />
            </div>

            {verificationStatus && verificationStatus.email_verified && (
              <Alert>
                <CheckCircle className="h-4 w-4" />
                <AlertDescription>
                  This email is already verified!
                </AlertDescription>
              </Alert>
            )}

            <Button 
              onClick={sendVerificationCode} 
              disabled={loading || !email}
              className="w-full"
            >
              {loading ? (
                <>
                  <RefreshCw className="mr-2 h-4 w-4 animate-spin" />
                  Sending...
                </>
              ) : (
                <>
                  <Send className="mr-2 h-4 w-4" />
                  Send Verification Code
                </>
              )}
            </Button>
          </div>
        )}

        {/* Verification Code Step */}
        {step === 'verify' && (
          <div className="space-y-4">
            <div className="text-center space-y-2">
              <div className="flex items-center justify-center gap-2">
                <Mail className="h-4 w-4 text-blue-600" />
                <span className="text-sm font-medium">Code sent to:</span>
              </div>
              <Badge variant="outline" className="text-xs">
                {email}
              </Badge>
              <Button
                variant="link"
                size="sm"
                onClick={() => setStep('email')}
                className="text-xs"
              >
                Change email
              </Button>
            </div>

            {/* Countdown Timer */}
            {countdown > 0 && (
              <div className="space-y-2">
                <div className="flex items-center justify-center gap-2 text-sm">
                  <Timer className="h-4 w-4 text-orange-600" />
                  <span>Code expires in {formatTime(countdown)}</span>
                </div>
                <Progress value={getProgressPercentage()} className="h-2" />
              </div>
            )}

            <div className="space-y-2">
              <Label htmlFor="code">Verification Code</Label>
              <Input
                id="code"
                type="text"
                placeholder="Enter 6-digit code"
                value={verificationCode}
                onChange={(e) => setVerificationCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                maxLength={6}
                className="text-center text-2xl font-mono tracking-widest"
                autoFocus
                disabled={loading}
              />
            </div>

            <Button 
              onClick={verifyCode} 
              disabled={loading || verificationCode.length !== 6}
              className="w-full"
            >
              {loading ? (
                <>
                  <RefreshCw className="mr-2 h-4 w-4 animate-spin" />
                  Verifying...
                </>
              ) : (
                <>
                  <CheckCircle className="mr-2 h-4 w-4" />
                  Verify Email
                </>
              )}
            </Button>

            {/* Resend Button */}
            <div className="text-center">
              <Button
                variant="outline"
                size="sm"
                onClick={resendCode}
                disabled={loading || countdown > 300} // Can resend when less than 5 minutes left
              >
                {countdown > 300 ? (
                  <>
                    <Clock className="mr-2 h-4 w-4" />
                    Wait {Math.ceil((countdown - 300) / 60)}m to resend
                  </>
                ) : (
                  <>
                    <RefreshCw className="mr-2 h-4 w-4" />
                    Resend Code
                  </>
                )}
              </Button>
            </div>
          </div>
        )}

        {/* Error Alert */}
        {error && (
          <Alert variant="destructive">
            <AlertCircle className="h-4 w-4" />
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        {/* Success Alert */}
        {success && (
          <Alert>
            <CheckCircle className="h-4 w-4" />
            <AlertDescription>{success}</AlertDescription>
          </Alert>
        )}

        {/* Debug Info (only in development) */}
        {process.env.NODE_ENV === 'development' && verificationStatus && (
          <div className="text-xs text-gray-500 border rounded p-2">
            <div>Status: {verificationStatus.email_verified ? 'Verified' : 'Not verified'}</div>
            <div>Active code: {verificationStatus.has_active_code ? 'Yes' : 'No'}</div>
            <div>Remaining: {verificationStatus.remaining_seconds}s</div>
          </div>
        )}
      </CardContent>
    </Card>
  );
};

export default EmailVerification;
