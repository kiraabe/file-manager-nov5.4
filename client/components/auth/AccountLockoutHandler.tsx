import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { 
  FiLock, 
  FiClock, 
  FiMail, 
  FiPhone, 
  FiShield,
  FiAlertTriangle,
  FiInfo,
  FiRefreshCw,
  FiUser,
  FiActivity
} from 'react-icons/fi';
import { AccountLockoutError } from '@shared/error-types';

interface AccountLockoutHandlerProps {
  error: AccountLockoutError;
  onUnlockRequest?: () => void;
  onContactSupport?: () => void;
  className?: string;
}

export const AccountLockoutHandler: React.FC<AccountLockoutHandlerProps> = ({
  error,
  onUnlockRequest,
  onContactSupport,
  className = ''
}) => {
  const [timeRemaining, setTimeRemaining] = useState(0);
  const [isExpired, setIsExpired] = useState(false);
  const [progress, setProgress] = useState(0);
  const intervalRef = useRef<NodeJS.Timeout>();

  // Calculate time remaining and progress
  useEffect(() => {
    const updateCountdown = () => {
      const now = Date.now();
      const remaining = Math.max(0, error.lockedUntil - now);
      
      setTimeRemaining(remaining);
      setIsExpired(remaining === 0);
      
      // Calculate progress (0-100%)
      const totalDuration = error.lockoutDuration;
      const elapsed = totalDuration - remaining;
      const progressPercent = Math.min(100, (elapsed / totalDuration) * 100);
      setProgress(progressPercent);
    };

    updateCountdown();
    intervalRef.current = setInterval(updateCountdown, 1000);

    return () => {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
      }
    };
  }, [error.lockedUntil, error.lockoutDuration]);

  const formatTimeRemaining = (ms: number): string => {
    if (ms === 0) return 'Account unlocked';
    
    const totalSeconds = Math.ceil(ms / 1000);
    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;

    if (hours > 0) {
      return `${hours}h ${minutes}m ${seconds}s`;
    } else if (minutes > 0) {
      return `${minutes}m ${seconds}s`;
    } else {
      return `${seconds}s`;
    }
  };

  const formatLockoutDuration = (ms: number): string => {
    const minutes = Math.ceil(ms / 60000);
    if (minutes >= 60) {
      const hours = Math.floor(minutes / 60);
      const remainingMinutes = minutes % 60;
      return `${hours} hour${hours !== 1 ? 's' : ''}${remainingMinutes > 0 ? ` ${remainingMinutes} minute${remainingMinutes !== 1 ? 's' : ''}` : ''}`;
    }
    return `${minutes} minute${minutes !== 1 ? 's' : ''}`;
  };

  const handleContactSupport = useCallback(() => {
    if (error.supportContact?.email) {
      const subject = encodeURIComponent('Account Lockout - Immediate Assistance Required');
      const body = encodeURIComponent(`
Dear Support Team,

My account has been locked due to multiple failed login attempts and I need immediate assistance.

Account Details:
- Lockout Time: ${new Date(error.timestamp).toLocaleString()}
- Attempts Made: ${error.attemptsMade}/${error.maxAttempts}
- Lockout Duration: ${formatLockoutDuration(error.lockoutDuration)}
- Error Code: ${error.code || 'N/A'}

I need access to the system urgently. Please help unlock my account or provide alternative access.

Thank you for your immediate attention.
      `.trim());
      
      window.open(`mailto:${error.supportContact.email}?subject=${subject}&body=${body}`);
    }
    onContactSupport?.();
  }, [error, onContactSupport]);

  const getSeverityColor = () => {
    if (isExpired) return 'bg-green-50 border-green-300';
    if (timeRemaining < 300000) return 'bg-red-50 border-red-300'; // Less than 5 minutes
    return 'bg-orange-50 border-orange-300';
  };

  const getSeverityIcon = () => {
    if (isExpired) return <FiRefreshCw className="h-5 w-5 text-green-600" />;
    return <FiLock className="h-5 w-5 text-red-600" />;
  };

  return (
    <div className={`space-y-4 ${className}`}>
      {/* Main Lockout Alert */}
      <Alert className={`border-2 ${getSeverityColor()}`}>
        <div className="flex items-center">
          {getSeverityIcon()}
          <AlertDescription className="ml-3 flex-1">
            <div className="space-y-3">
              <div>
                <h3 className="font-bold text-lg text-gray-900 mb-1">
                  {isExpired ? 'Account Unlocked' : 'Account Temporarily Locked'}
                </h3>
                <p className={`text-sm ${isExpired ? 'text-green-700' : 'text-gray-700'}`}>
                  {isExpired 
                    ? 'Your account lockout has expired. You may now attempt to log in again.'
                    : error.userMessage
                  }
                </p>
              </div>

              {/* Countdown Timer */}
              {!isExpired && (
                <div className="bg-white border border-gray-200 rounded-lg p-4">
                  <div className="flex items-center justify-between mb-3">
                    <div className="flex items-center">
                      <FiClock className="h-4 w-4 text-gray-500 mr-2" />
                      <span className="font-medium text-gray-900">Time Remaining</span>
                    </div>
                    <Badge variant="outline" className="font-mono text-sm">
                      {formatTimeRemaining(timeRemaining)}
                    </Badge>
                  </div>
                  
                  <div className="space-y-2">
                    <Progress 
                      value={progress} 
                      className="h-3"
                      aria-label={`Lockout progress: ${Math.round(progress)}% complete`}
                    />
                    <div className="flex justify-between text-xs text-gray-500">
                      <span>Locked at {new Date(error.timestamp).toLocaleTimeString()}</span>
                      <span>Unlocks at {new Date(error.lockedUntil).toLocaleTimeString()}</span>
                    </div>
                  </div>
                </div>
              )}

              {/* Action Buttons */}
              <div className="flex flex-col sm:flex-row gap-2">
                {isExpired && onUnlockRequest && (
                  <Button
                    onClick={onUnlockRequest}
                    className="bg-green-600 hover:bg-green-700 text-white"
                  >
                    <FiRefreshCw className="h-4 w-4 mr-2" />
                    Try Login Again
                  </Button>
                )}
                
                {error.supportContact && (
                  <Button
                    onClick={handleContactSupport}
                    variant={isExpired ? "outline" : "default"}
                    className={isExpired ? "border-gray-300" : "bg-red-600 hover:bg-red-700 text-white"}
                  >
                    <FiMail className="h-4 w-4 mr-2" />
                    Contact Support
                  </Button>
                )}
              </div>
            </div>
          </AlertDescription>
        </div>
      </Alert>

      {/* Security Information */}
      <Card className="border-gray-200">
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center text-sm font-medium text-gray-900">
            <FiShield className="h-4 w-4 mr-2 text-blue-600" />
            Security Information
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {/* Attempt Statistics */}
          <div className="grid grid-cols-2 gap-4">
            <div className="bg-red-50 border border-red-200 rounded-lg p-3">
              <div className="flex items-center">
                <FiActivity className="h-4 w-4 text-red-600 mr-2" />
                <div>
                  <p className="text-sm font-medium text-red-800">Failed Attempts</p>
                  <p className="text-lg font-bold text-red-900">
                    {error.attemptsMade} / {error.maxAttempts}
                  </p>
                </div>
              </div>
            </div>
            
            <div className="bg-orange-50 border border-orange-200 rounded-lg p-3">
              <div className="flex items-center">
                <FiClock className="h-4 w-4 text-orange-600 mr-2" />
                <div>
                  <p className="text-sm font-medium text-orange-800">Lockout Duration</p>
                  <p className="text-lg font-bold text-orange-900">
                    {formatLockoutDuration(error.lockoutDuration)}
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Security Tips */}
          <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
            <div className="flex items-start">
              <FiInfo className="h-4 w-4 text-blue-600 mt-0.5 mr-2 flex-shrink-0" />
              <div className="text-sm text-blue-800">
                <p className="font-medium mb-2">Why was my account locked?</p>
                <ul className="space-y-1 text-blue-700 list-disc list-inside text-xs">
                  <li>Multiple incorrect password attempts trigger automatic security lockout</li>
                  <li>This prevents unauthorized access to your account</li>
                  <li>The lockout duration increases with repeated violations</li>
                  <li>Your account will automatically unlock after the time period expires</li>
                </ul>
              </div>
            </div>
          </div>

          {/* Prevention Tips */}
          <div className="bg-green-50 border border-green-200 rounded-lg p-4">
            <div className="flex items-start">
              <FiUser className="h-4 w-4 text-green-600 mt-0.5 mr-2 flex-shrink-0" />
              <div className="text-sm text-green-800">
                <p className="font-medium mb-2">Prevent future lockouts:</p>
                <ul className="space-y-1 text-green-700 list-disc list-inside text-xs">
                  <li>Use the "Forgot Password" option if you're unsure of your password</li>
                  <li>Ensure you're using the correct email address</li>
                  <li>Check that Caps Lock is off when typing your password</li>
                  <li>Consider using a password manager for secure storage</li>
                </ul>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Support Contact Information */}
      {error.supportContact && (
        <Card className="border-gray-200">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center text-sm font-medium text-gray-900">
              <FiMail className="h-4 w-4 mr-2 text-purple-600" />
              Need Immediate Help?
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Email Support */}
              <div className="flex items-center space-x-3">
                <div className="bg-purple-100 p-2 rounded-full">
                  <FiMail className="h-4 w-4 text-purple-600" />
                </div>
                <div>
                  <p className="text-sm font-medium text-gray-900">Email Support</p>
                  <a 
                    href={`mailto:${error.supportContact.email}`}
                    className="text-sm text-purple-600 hover:text-purple-800 hover:underline"
                  >
                    {error.supportContact.email}
                  </a>
                </div>
              </div>

              {/* Phone Support */}
              {error.supportContact.phone && (
                <div className="flex items-center space-x-3">
                  <div className="bg-purple-100 p-2 rounded-full">
                    <FiPhone className="h-4 w-4 text-purple-600" />
                  </div>
                  <div>
                    <p className="text-sm font-medium text-gray-900">Phone Support</p>
                    <a 
                      href={`tel:${error.supportContact.phone}`}
                      className="text-sm text-purple-600 hover:text-purple-800 hover:underline"
                    >
                      {error.supportContact.phone}
                    </a>
                  </div>
                </div>
              )}
            </div>

            {/* Support Hours */}
            {error.supportContact.hours && (
              <div className="bg-gray-50 border border-gray-200 rounded-lg p-3">
                <p className="text-xs text-gray-600">
                  <span className="font-medium">Support Hours:</span> {error.supportContact.hours}
                </p>
              </div>
            )}

            {/* Emergency Contact Notice */}
            <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-3">
              <div className="flex items-start">
                <FiAlertTriangle className="h-4 w-4 text-yellow-600 mt-0.5 mr-2 flex-shrink-0" />
                <div className="text-sm text-yellow-800">
                  <p className="font-medium mb-1">For urgent access needs:</p>
                  <p className="text-xs text-yellow-700">
                    Contact support immediately if you need access for critical business operations. 
                    Include your employee ID and business justification in your request.
                  </p>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
};

// Hook for managing account lockout state
export const useAccountLockoutHandler = () => {
  const [lockoutError, setLockoutError] = useState<AccountLockoutError | null>(null);
  const [isUnlocked, setIsUnlocked] = useState(false);

  const handleAccountLockout = useCallback((error: AccountLockoutError) => {
    setLockoutError(error);
    setIsUnlocked(false);
  }, []);

  const checkLockoutStatus = useCallback(() => {
    if (!lockoutError) return false;
    
    const now = Date.now();
    const unlocked = now >= lockoutError.lockedUntil;
    
    if (unlocked && !isUnlocked) {
      setIsUnlocked(true);
    }
    
    return unlocked;
  }, [lockoutError, isUnlocked]);

  const clearLockout = useCallback(() => {
    setLockoutError(null);
    setIsUnlocked(false);
  }, []);

  const requestUnlock = useCallback(() => {
    // This would typically make an API call to request account unlock
    // For now, we'll just clear the lockout if the time has expired
    if (checkLockoutStatus()) {
      clearLockout();
      return true;
    }
    return false;
  }, [checkLockoutStatus, clearLockout]);

  return {
    lockoutError,
    isUnlocked: isUnlocked || checkLockoutStatus(),
    handleAccountLockout,
    checkLockoutStatus,
    clearLockout,
    requestUnlock
  };
};

// Lockout Prevention Component
export const LockoutPreventionWarning: React.FC<{
  attemptsRemaining: number;
  maxAttempts: number;
  onForgotPassword: () => void;
}> = ({ attemptsRemaining, maxAttempts, onForgotPassword }) => {
  if (attemptsRemaining > 2) return null;

  const isLastAttempt = attemptsRemaining === 1;
  
  return (
    <Alert 
      variant={isLastAttempt ? "destructive" : "default"}
      className={`border-2 ${isLastAttempt ? 'border-red-300 bg-red-50' : 'border-yellow-300 bg-yellow-50'}`}
    >
      <FiAlertTriangle className="h-4 w-4" />
      <AlertDescription className="ml-2">
        <div className="space-y-2">
          <p className={`font-medium ${isLastAttempt ? 'text-red-800' : 'text-yellow-800'}`}>
            {isLastAttempt 
              ? '🚨 Final Warning: Last attempt before lockout!'
              : `⚠️ Warning: ${attemptsRemaining} attempts remaining`
            }
          </p>
          <p className={`text-sm ${isLastAttempt ? 'text-red-700' : 'text-yellow-700'}`}>
            Your account will be locked for security if you exceed {maxAttempts} failed attempts.
          </p>
          <Button
            onClick={onForgotPassword}
            size="sm"
            variant="outline"
            className={`${
              isLastAttempt 
                ? 'border-red-300 text-red-700 hover:bg-red-100' 
                : 'border-yellow-300 text-yellow-700 hover:bg-yellow-100'
            }`}
          >
            Use "Forgot Password" instead
          </Button>
        </div>
      </AlertDescription>
    </Alert>
  );
};
