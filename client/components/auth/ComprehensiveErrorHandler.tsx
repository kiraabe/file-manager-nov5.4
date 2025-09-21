/**
 * Comprehensive Error Handler for Login System
 * Provides unified error handling with proper user guidance for all login scenarios
 */

import React, { useState, useEffect, useCallback } from 'react';
import { 
  LoginError, 
  LoginErrorType, 
  InvalidCredentialsError,
  AccountLockoutError,
  MaintenanceModeError,
  ConnectionTimeoutError,
  RateLimitError,
  ValidationError,
  isInvalidCredentialsError,
  isAccountLockoutError,
  isMaintenanceModeError,
  isConnectionTimeoutError,
  isRateLimitError,
  isValidationError
} from '@shared/error-types';

import { InvalidCredentialsErrorComponent, useInvalidCredentialsHandler } from './InvalidCredentialsError';
import { AccountLockoutHandler, useAccountLockoutHandler, LockoutPreventionWarning } from './AccountLockoutHandler';
import { MaintenanceModeDialog, useMaintenanceModeHandler } from './MaintenanceModeDialog';
import { ConnectionTimeoutHandler, useConnectionTimeoutHandler } from './ConnectionTimeoutHandler';
import { AccessibilityProvider, useAccessibility } from './AccessibilityProvider';
import { useLoginI18n } from '@/i18n/error-messages';
import { useSecurityMonitor } from '@/utils/security-monitor';
import { useFormValidation, useRateLimit } from '@/utils/validation-and-rate-limiting';

import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { Separator } from '@/components/ui/separator';
import { 
  FiAlertCircle, 
  FiClock, 
  FiShield, 
  FiWifi, 
  FiTrendingUp,
  FiInfo,
  FiHelpCircle,
  FiRefreshCw
} from 'react-icons/fi';

// Main Error Handler Props
interface ComprehensiveErrorHandlerProps {
  error: LoginError | null;
  onRetry?: () => Promise<void>;
  onForgotPassword?: () => void;
  onContactSupport?: () => void;
  onDismiss?: () => void;
  context?: {
    email?: string;
    ipAddress?: string;
    userAgent?: string;
    attemptsRemaining?: number;
    maxAttempts?: number;
  };
  className?: string;
}

export const ComprehensiveErrorHandler: React.FC<ComprehensiveErrorHandlerProps> = ({
  error,
  onRetry,
  onForgotPassword,
  onContactSupport,
  onDismiss,
  context = {},
  className = ''
}) => {
  const { messages, formatMessage, formatTime } = useLoginI18n();
  const { announceError, announceSuccess } = useAccessibility();
  const { logSecurityEvent } = useSecurityMonitor();
  
  // Error-specific handlers
  const invalidCredentialsHandler = useInvalidCredentialsHandler();
  const accountLockoutHandler = useAccountLockoutHandler();
  const maintenanceHandler = useMaintenanceModeHandler();
  const connectionTimeoutHandler = useConnectionTimeoutHandler();

  // Track error state
  const [currentError, setCurrentError] = useState<LoginError | null>(error);
  const [isRetrying, setIsRetrying] = useState(false);

  // Update error when prop changes
  useEffect(() => {
    setCurrentError(error);
    
    if (error) {
      // Announce error to screen readers
      announceError(error.userMessage);
      
      // Log error for security monitoring
      logSecurityEvent(
        getSecurityEventType(error.type),
        {
          errorType: error.type,
          errorMessage: error.message,
          userMessage: error.userMessage,
          statusCode: error.statusCode,
          ...context
        },
        error.severity
      );
    }
  }, [error, announceError, logSecurityEvent, context]);

  const handleRetry = useCallback(async () => {
    if (!onRetry || isRetrying) return;

    setIsRetrying(true);
    
    try {
      await onRetry();
      announceSuccess('Retry attempt completed');
      setCurrentError(null);
    } catch (retryError) {
      console.error('Retry failed:', retryError);
    } finally {
      setIsRetrying(false);
    }
  }, [onRetry, isRetrying, announceSuccess]);

  const handleDismiss = useCallback(() => {
    setCurrentError(null);
    onDismiss?.();
  }, [onDismiss]);

  if (!currentError) return null;

  // Render error-specific components
  return (
    <AccessibilityProvider>
      <div className={`space-y-4 ${className}`} role="alert" aria-live="polite">
        {renderErrorComponent(currentError, {
          onRetry: handleRetry,
          onForgotPassword,
          onContactSupport,
          onDismiss: handleDismiss,
          isRetrying,
          context,
          messages,
          formatMessage,
          formatTime,
          handlers: {
            invalidCredentials: invalidCredentialsHandler,
            accountLockout: accountLockoutHandler,
            maintenance: maintenanceHandler,
            connectionTimeout: connectionTimeoutHandler,
          }
        })}
        
        {/* Error Summary and Guidance */}
        <ErrorSummary error={currentError} context={context} />
        
        {/* Prevention Tips */}
        <PreventionTips error={currentError} />
      </div>
    </AccessibilityProvider>
  );
};

// Error component renderer
const renderErrorComponent = (
  error: LoginError,
  props: any
) => {
  if (isInvalidCredentialsError(error)) {
    return (
      <InvalidCredentialsErrorComponent
        error={error}
        onForgotPassword={props.onForgotPassword}
        onDismiss={props.onDismiss}
        showAttemptsWarning={true}
      />
    );
  }

  if (isAccountLockoutError(error)) {
    return (
      <AccountLockoutHandler
        error={error}
        onUnlockRequest={props.onRetry}
        onContactSupport={props.onContactSupport}
      />
    );
  }

  if (isMaintenanceModeError(error)) {
    return (
      <MaintenanceModeDialog
        open={true}
        onOpenChange={(open) => !open && props.onDismiss?.()}
        error={error}
        onCheckStatus={props.onRetry}
        onContactSupport={props.onContactSupport}
      />
    );
  }

  if (isConnectionTimeoutError(error)) {
    return (
      <ConnectionTimeoutHandler
        error={error}
        onRetry={props.onRetry}
        onDismiss={props.onDismiss}
      />
    );
  }

  if (isRateLimitError(error)) {
    return <RateLimitErrorComponent error={error} onDismiss={props.onDismiss} />;
  }

  if (isValidationError(error)) {
    return <ValidationErrorComponent error={error} onDismiss={props.onDismiss} />;
  }

  // Generic error fallback
  return <GenericErrorComponent error={error} {...props} />;
};

// Rate Limit Error Component
const RateLimitErrorComponent: React.FC<{
  error: RateLimitError;
  onDismiss?: () => void;
}> = ({ error, onDismiss }) => {
  const [timeRemaining, setTimeRemaining] = useState(error.retryAfter * 1000);

  useEffect(() => {
    if (timeRemaining <= 0) return;

    const interval = setInterval(() => {
      setTimeRemaining(prev => Math.max(0, prev - 1000));
    }, 1000);

    return () => clearInterval(interval);
  }, [timeRemaining]);

  const formatTimeRemaining = (ms: number) => {
    const minutes = Math.floor(ms / 60000);
    const seconds = Math.floor((ms % 60000) / 1000);
    return `${minutes}m ${seconds}s`;
  };

  return (
    <Alert variant="destructive" className="border-orange-300 bg-orange-50">
      <FiClock className="h-4 w-4" />
      <AlertDescription className="ml-2">
        <div className="space-y-3">
          <div>
            <h3 className="font-bold text-orange-800 mb-1">Rate Limit Exceeded</h3>
            <p className="text-orange-700">{error.userMessage}</p>
          </div>

          <div className="bg-white border border-orange-200 rounded-lg p-3">
            <div className="flex items-center justify-between mb-2">
              <span className="text-sm font-medium text-gray-900">Time Until Reset</span>
              <Badge variant="outline" className="font-mono">
                {formatTimeRemaining(timeRemaining)}
              </Badge>
            </div>
            
            <Progress 
              value={((error.retryAfter * 1000 - timeRemaining) / (error.retryAfter * 1000)) * 100} 
              className="h-2"
            />
            
            <div className="flex justify-between text-xs text-gray-500 mt-1">
              <span>{error.remaining} attempts remaining</span>
              <span>Limit: {error.limit} per {Math.round(error.windowSize / 60)} minutes</span>
            </div>
          </div>

          {onDismiss && (
            <Button onClick={onDismiss} variant="outline" size="sm">
              Dismiss
            </Button>
          )}
        </div>
      </AlertDescription>
    </Alert>
  );
};

// Validation Error Component
const ValidationErrorComponent: React.FC<{
  error: ValidationError;
  onDismiss?: () => void;
}> = ({ error, onDismiss }) => (
  <Alert variant="destructive" className="border-red-300 bg-red-50">
    <FiAlertCircle className="h-4 w-4" />
    <AlertDescription className="ml-2">
      <div className="space-y-2">
        <h3 className="font-bold text-red-800">Validation Error</h3>
        <p className="text-red-700">{error.userMessage}</p>
        
        {error.suggestions && (
          <div className="text-sm text-red-600">
            <p className="font-medium">Suggestions:</p>
            <ul className="list-disc list-inside">
              {error.suggestions.map((suggestion, index) => (
                <li key={index}>{suggestion}</li>
              ))}
            </ul>
          </div>
        )}
        
        {onDismiss && (
          <Button onClick={onDismiss} variant="outline" size="sm">
            Dismiss
          </Button>
        )}
      </div>
    </AlertDescription>
  </Alert>
);

// Generic Error Component
const GenericErrorComponent: React.FC<{
  error: LoginError;
  onRetry?: () => void;
  onDismiss?: () => void;
  isRetrying?: boolean;
}> = ({ error, onRetry, onDismiss, isRetrying }) => (
  <Alert variant="destructive">
    <FiAlertCircle className="h-4 w-4" />
    <AlertDescription className="ml-2">
      <div className="space-y-3">
        <div>
          <h3 className="font-bold text-red-800 mb-1">Error</h3>
          <p className="text-red-700">{error.userMessage}</p>
        </div>
        
        <div className="flex gap-2">
          {onRetry && (
            <Button 
              onClick={onRetry} 
              disabled={isRetrying}
              variant="outline" 
              size="sm"
            >
              {isRetrying ? (
                <>
                  <FiRefreshCw className="h-3 w-3 mr-1 animate-spin" />
                  Retrying...
                </>
              ) : (
                <>
                  <FiRefreshCw className="h-3 w-3 mr-1" />
                  Retry
                </>
              )}
            </Button>
          )}
          
          {onDismiss && (
            <Button onClick={onDismiss} variant="ghost" size="sm">
              Dismiss
            </Button>
          )}
        </div>
      </div>
    </AlertDescription>
  </Alert>
);

// Error Summary Component
const ErrorSummary: React.FC<{
  error: LoginError;
  context: Record<string, any>;
}> = ({ error, context }) => (
  <div className="bg-gray-50 border border-gray-200 rounded-lg p-4">
    <div className="flex items-center mb-3">
      <FiInfo className="h-4 w-4 text-gray-600 mr-2" />
      <span className="font-medium text-gray-900">Error Details</span>
    </div>
    
    <div className="grid grid-cols-2 gap-4 text-sm">
      <div>
        <span className="font-medium text-gray-700">Error Type:</span>
        <p className="text-gray-600">{error.type.replace(/_/g, ' ').toLowerCase()}</p>
      </div>
      <div>
        <span className="font-medium text-gray-700">Severity:</span>
        <p className="text-gray-600">{error.severity}</p>
      </div>
      <div>
        <span className="font-medium text-gray-700">Time:</span>
        <p className="text-gray-600">{new Date(error.timestamp).toLocaleTimeString()}</p>
      </div>
      <div>
        <span className="font-medium text-gray-700">Status Code:</span>
        <p className="text-gray-600">{error.statusCode}</p>
      </div>
    </div>
  </div>
);

// Prevention Tips Component
const PreventionTips: React.FC<{
  error: LoginError;
}> = ({ error }) => {
  const getTips = (errorType: LoginErrorType): string[] => {
    switch (errorType) {
      case LoginErrorType.INVALID_CREDENTIALS:
        return [
          'Double-check your email address for typos',
          'Ensure Caps Lock is turned off',
          'Use the password visibility toggle to verify your password',
          'Try the "Forgot Password" option if you\'re unsure',
        ];
      case LoginErrorType.ACCOUNT_LOCKED:
        return [
          'Wait for the lockout period to expire automatically',
          'Contact support if you need immediate access',
          'Use strong, unique passwords to prevent future issues',
          'Consider using a password manager',
        ];
      case LoginErrorType.CONNECTION_TIMEOUT:
        return [
          'Check your internet connection stability',
          'Try refreshing the page and logging in again',
          'Disable VPN temporarily if you\'re using one',
          'Clear your browser cache and cookies',
        ];
      case LoginErrorType.RATE_LIMITED:
        return [
          'Wait for the rate limit to reset',
          'Avoid repeated login attempts',
          'Use "Forgot Password" instead of guessing',
          'Contact support if you believe this is an error',
        ];
      default:
        return [
          'Try refreshing the page',
          'Check your internet connection',
          'Clear browser cache and cookies',
          'Contact support if the problem persists',
        ];
    }
  };

  const tips = getTips(error.type);

  return (
    <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
      <div className="flex items-center mb-3">
        <FiHelpCircle className="h-4 w-4 text-blue-600 mr-2" />
        <span className="font-medium text-blue-900">How to Resolve This</span>
      </div>
      
      <ul className="space-y-2 text-sm text-blue-800">
        {tips.map((tip, index) => (
          <li key={index} className="flex items-start">
            <span className="w-1.5 h-1.5 bg-blue-400 rounded-full mt-2 mr-3 flex-shrink-0" />
            {tip}
          </li>
        ))}
      </ul>
    </div>
  );
};

// Helper function to map error types to security event types
const getSecurityEventType = (errorType: LoginErrorType) => {
  const mapping = {
    [LoginErrorType.INVALID_CREDENTIALS]: 'LOGIN_FAILURE',
    [LoginErrorType.ACCOUNT_LOCKED]: 'ACCOUNT_LOCKOUT',
    [LoginErrorType.CONNECTION_TIMEOUT]: 'LOGIN_FAILURE',
    [LoginErrorType.RATE_LIMITED]: 'RATE_LIMIT_EXCEEDED',
    [LoginErrorType.MAINTENANCE_MODE]: 'MAINTENANCE_MODE_BYPASS',
    [LoginErrorType.VALIDATION_ERROR]: 'SUSPICIOUS_ACTIVITY',
    [LoginErrorType.SUSPICIOUS_ACTIVITY]: 'SUSPICIOUS_ACTIVITY',
  } as const;

  return mapping[errorType] || 'LOGIN_FAILURE';
};

// Hook for managing comprehensive error state
export const useComprehensiveErrorHandler = () => {
  const [error, setError] = useState<LoginError | null>(null);
  const [errorHistory, setErrorHistory] = useState<LoginError[]>([]);

  const handleError = useCallback((newError: LoginError) => {
    setError(newError);
    setErrorHistory(prev => [newError, ...prev.slice(0, 9)]); // Keep last 10 errors
  }, []);

  const clearError = useCallback(() => {
    setError(null);
  }, []);

  const clearErrorHistory = useCallback(() => {
    setErrorHistory([]);
  }, []);

  return {
    error,
    errorHistory,
    handleError,
    clearError,
    clearErrorHistory,
  };
};

export default ComprehensiveErrorHandler;
