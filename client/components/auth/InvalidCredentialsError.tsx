import React, { useEffect, useRef } from 'react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { FiAlertCircle, FiEye, FiEyeOff, FiHelpCircle } from 'react-icons/fi';
import { InvalidCredentialsError } from '@shared/error-types';

interface InvalidCredentialsErrorProps {
  error: InvalidCredentialsError;
  onForgotPassword: () => void;
  onDismiss?: () => void;
  showAttemptsWarning?: boolean;
}

export const InvalidCredentialsErrorComponent: React.FC<InvalidCredentialsErrorProps> = ({
  error,
  onForgotPassword,
  onDismiss,
  showAttemptsWarning = true
}) => {
  const alertRef = useRef<HTMLDivElement>(null);

  // Announce error to screen readers
  useEffect(() => {
    if (alertRef.current) {
      // Set focus to alert for screen reader announcement
      alertRef.current.focus();
    }
  }, [error]);

  const formatAttemptsMessage = () => {
    if (!error.attemptsRemaining) return null;
    
    const remaining = error.attemptsRemaining;
    const total = error.lockoutThreshold;
    
    if (remaining <= 2) {
      return (
        <div className="mt-3 p-3 bg-orange-50 border border-orange-200 rounded-md">
          <div className="flex items-start">
            <FiAlertCircle className="h-4 w-4 text-orange-600 mt-0.5 mr-2 flex-shrink-0" />
            <div className="text-sm">
              <p className="font-medium text-orange-800">
                ⚠️ Warning: {remaining} attempt{remaining !== 1 ? 's' : ''} remaining
              </p>
              <p className="text-orange-700 mt-1">
                Your account will be temporarily locked after {remaining} more failed attempt{remaining !== 1 ? 's' : ''}.
              </p>
            </div>
          </div>
        </div>
      );
    }
    
    return (
      <div className="mt-2 text-sm text-gray-600">
        <span>{total - remaining} of {total} attempts used</span>
      </div>
    );
  };

  return (
    <div
      ref={alertRef}
      tabIndex={-1}
      role="alert"
      aria-live="polite"
      aria-label="Login error notification"
      className="space-y-3"
    >
      {/* Main Error Alert */}
      <Alert variant="destructive" className="border-red-300 bg-red-50">
        <FiAlertCircle className="h-4 w-4" />
        <AlertDescription className="ml-2">
          <div className="space-y-2">
            <p className="font-medium text-red-800">
              {error.userMessage}
            </p>
            <div className="flex flex-col sm:flex-row gap-2 mt-3">
              {error.showForgotPassword && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={onForgotPassword}
                  className="text-red-700 border-red-300 hover:bg-red-100 focus:ring-red-500"
                  aria-label="Reset your password"
                >
                  <FiHelpCircle className="h-3 w-3 mr-1" />
                  Forgot Password?
                </Button>
              )}
              {onDismiss && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={onDismiss}
                  className="text-red-700 hover:bg-red-100"
                  aria-label="Dismiss error message"
                >
                  Dismiss
                </Button>
              )}
            </div>
          </div>
        </AlertDescription>
      </Alert>

      {/* Attempts Warning */}
      {showAttemptsWarning && formatAttemptsMessage()}

      {/* Security Tips */}
      <div className="bg-blue-50 border border-blue-200 rounded-md p-3">
        <div className="flex items-start">
          <FiHelpCircle className="h-4 w-4 text-blue-600 mt-0.5 mr-2 flex-shrink-0" />
          <div className="text-sm text-blue-800">
            <p className="font-medium mb-1">Security Tips:</p>
            <ul className="text-blue-700 space-y-1 text-xs list-disc list-inside">
              <li>Ensure your email address is correct</li>
              <li>Check that Caps Lock is off</li>
              <li>Use the "Show Password" option to verify your input</li>
              <li>Contact support if you continue having issues</li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
};

// Enhanced Input Component with Error State
interface ErrorAwareInputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  hasError?: boolean;
  errorMessage?: string;
  preserveValue?: boolean;
  onErrorClear?: () => void;
  label: string;
  showLabel?: boolean;
}

export const ErrorAwareInput = React.forwardRef<HTMLInputElement, ErrorAwareInputProps>(
  ({ 
    hasError = false, 
    errorMessage, 
    preserveValue = true,
    onErrorClear,
    label,
    showLabel = true,
    className = '',
    value,
    onChange,
    ...props 
  }, ref) => {
    const inputRef = useRef<HTMLInputElement>(null);
    
    // Combine refs
    React.useImperativeHandle(ref, () => inputRef.current!);

    const baseClasses = `
      w-full px-3 py-2 border rounded-md shadow-sm
      focus:outline-none focus:ring-2 focus:ring-offset-2
      transition-all duration-200 ease-in-out
      placeholder-gray-400
    `;

    const errorClasses = hasError
      ? `border-red-300 bg-red-50 focus:border-red-500 focus:ring-red-500
         text-red-900 placeholder-red-400`
      : `border-gray-300 bg-white focus:border-blue-500 focus:ring-blue-500
         text-gray-900`;

    const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
      // Clear error state when user starts typing
      if (hasError && onErrorClear) {
        onErrorClear();
      }
      onChange?.(e);
    };

    // Generate unique IDs for accessibility
    const inputId = React.useId();
    const errorId = React.useId();

    return (
      <div className="space-y-1">
        {showLabel && (
          <label 
            htmlFor={inputId}
            className={`block text-sm font-medium ${
              hasError ? 'text-red-700' : 'text-gray-700'
            }`}
          >
            {label}
          </label>
        )}
        
        <div className="relative">
          <input
            ref={inputRef}
            id={inputId}
            value={value}
            onChange={handleChange}
            className={`${baseClasses} ${errorClasses} ${className}`}
            aria-invalid={hasError}
            aria-describedby={hasError && errorMessage ? errorId : undefined}
            {...props}
          />
          
          {/* Error icon */}
          {hasError && (
            <div className="absolute inset-y-0 right-0 pr-3 flex items-center pointer-events-none">
              <FiAlertCircle 
                className="h-4 w-4 text-red-500" 
                aria-hidden="true"
              />
            </div>
          )}
        </div>

        {/* Field-specific error message */}
        {hasError && errorMessage && (
          <p 
            id={errorId}
            className="text-sm text-red-600 flex items-center mt-1"
            role="alert"
            aria-live="polite"
          >
            <FiAlertCircle className="h-3 w-3 mr-1 flex-shrink-0" />
            {errorMessage}
          </p>
        )}
      </div>
    );
  }
);

ErrorAwareInput.displayName = 'ErrorAwareInput';

// Enhanced Password Input with Show/Hide functionality
interface PasswordInputProps extends Omit<ErrorAwareInputProps, 'type'> {
  showPassword?: boolean;
  onTogglePassword?: () => void;
  autoComplete?: 'current-password' | 'new-password';
}

export const PasswordInput = React.forwardRef<HTMLInputElement, PasswordInputProps>(
  ({ 
    showPassword = false, 
    onTogglePassword,
    hasError,
    className = '',
    autoComplete = 'current-password',
    ...props 
  }, ref) => {
    const inputRef = useRef<HTMLInputElement>(null);
    
    React.useImperativeHandle(ref, () => inputRef.current!);

    return (
      <div className="relative">
        <ErrorAwareInput
          ref={inputRef}
          type={showPassword ? 'text' : 'password'}
          hasError={hasError}
          className={`pr-10 ${className}`}
          autoComplete={autoComplete}
          {...props}
        />
        
        {onTogglePassword && (
          <button
            type="button"
            onClick={onTogglePassword}
            className={`
              absolute inset-y-0 right-0 pr-3 flex items-center
              text-gray-400 hover:text-gray-600 focus:outline-none focus:text-gray-600
              transition-colors duration-200
              ${hasError ? 'top-6' : 'top-0'}
            `}
            aria-label={showPassword ? 'Hide password' : 'Show password'}
            tabIndex={0}
          >
            {showPassword ? (
              <FiEyeOff className="h-4 w-4" aria-hidden="true" />
            ) : (
              <FiEye className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
        )}
      </div>
    );
  }
);

PasswordInput.displayName = 'PasswordInput';

// Hook for managing invalid credentials state
export const useInvalidCredentialsHandler = () => {
  const [emailError, setEmailError] = React.useState<string | null>(null);
  const [passwordError, setPasswordError] = React.useState<string | null>(null);
  const [showPasswordErrors, setShowPasswordErrors] = React.useState(false);

  const handleInvalidCredentials = React.useCallback((error: InvalidCredentialsError) => {
    // Set field-specific errors
    setPasswordError('Password is incorrect');
    
    // Only set email error if it's likely an email issue
    if (!error.preserveEmail) {
      setEmailError('Email address not found');
    }
    
    setShowPasswordErrors(true);
  }, []);

  const clearErrors = React.useCallback(() => {
    setEmailError(null);
    setPasswordError(null);
    setShowPasswordErrors(false);
  }, []);

  const clearEmailError = React.useCallback(() => {
    setEmailError(null);
  }, []);

  const clearPasswordError = React.useCallback(() => {
    setPasswordError(null);
  }, []);

  return {
    emailError,
    passwordError,
    showPasswordErrors,
    handleInvalidCredentials,
    clearErrors,
    clearEmailError,
    clearPasswordError,
  };
};
