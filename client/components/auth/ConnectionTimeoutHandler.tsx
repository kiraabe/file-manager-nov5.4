import React, { useState, useCallback, useEffect, useRef } from 'react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { Badge } from '@/components/ui/badge';
import { 
  FiWifi, 
  FiRefreshCw, 
  FiAlertCircle, 
  FiClock,
  FiHelpCircle,
  FiShield,
  FiSettings,
  FiPhone,
  FiCheckCircle,
  FiXCircle
} from 'react-icons/fi';
import { ConnectionTimeoutError } from '@shared/error-types';

interface ConnectionTimeoutHandlerProps {
  error: ConnectionTimeoutError;
  onRetry: () => Promise<void>;
  onDismiss?: () => void;
  className?: string;
}

export const ConnectionTimeoutHandler: React.FC<ConnectionTimeoutHandlerProps> = ({
  error,
  onRetry,
  onDismiss,
  className = ''
}) => {
  const [isRetrying, setIsRetrying] = useState(false);
  const [retryCountdown, setRetryCountdown] = useState(0);
  const [connectionStatus, setConnectionStatus] = useState<'checking' | 'online' | 'offline'>('checking');
  const retryTimeoutRef = useRef<NodeJS.Timeout>();

  // Check connection status
  useEffect(() => {
    const checkConnection = () => {
      setConnectionStatus(navigator.onLine ? 'online' : 'offline');
    };

    checkConnection();
    window.addEventListener('online', checkConnection);
    window.addEventListener('offline', checkConnection);

    return () => {
      window.removeEventListener('online', checkConnection);
      window.removeEventListener('offline', checkConnection);
    };
  }, []);

  // Handle retry countdown
  useEffect(() => {
    if (retryCountdown > 0) {
      const timer = setTimeout(() => {
        setRetryCountdown(prev => prev - 1);
      }, 1000);
      return () => clearTimeout(timer);
    }
  }, [retryCountdown]);

  const handleRetry = useCallback(async () => {
    if (!error.retryable || isRetrying) return;

    setIsRetrying(true);
    
    try {
      await onRetry();
    } catch (retryError) {
      console.error('Retry failed:', retryError);
      
      // Set countdown for next retry
      const nextDelay = Math.ceil(error.backoffDelay / 1000);
      setRetryCountdown(nextDelay);
    } finally {
      setIsRetrying(false);
    }
  }, [error, onRetry, isRetrying]);

  const handleAutoRetry = useCallback(() => {
    if (error.retryable && error.retryCount < error.maxRetries) {
      const delay = error.backoffDelay;
      const countdownSeconds = Math.ceil(delay / 1000);
      
      setRetryCountdown(countdownSeconds);
      
      retryTimeoutRef.current = setTimeout(() => {
        handleRetry();
      }, delay);
    }
  }, [error, handleRetry]);

  // Auto retry if enabled
  useEffect(() => {
    if (error.retryable && error.retryCount > 0 && !isRetrying) {
      handleAutoRetry();
    }

    return () => {
      if (retryTimeoutRef.current) {
        clearTimeout(retryTimeoutRef.current);
      }
    };
  }, [error.retryCount, handleAutoRetry, isRetrying]);

  const getConnectionStatusIcon = () => {
    switch (connectionStatus) {
      case 'online':
        return <FiCheckCircle className="h-4 w-4 text-green-500" />;
      case 'offline':
        return <FiXCircle className="h-4 w-4 text-red-500" />;
      default:
        return <FiWifi className="h-4 w-4 text-gray-500 animate-pulse" />;
    }
  };

  const getConnectionStatusText = () => {
    switch (connectionStatus) {
      case 'online':
        return 'Internet connection detected';
      case 'offline':
        return 'No internet connection';
      default:
        return 'Checking connection...';
    }
  };

  const retryProgress = error.maxRetries > 0 ? 
    ((error.retryCount) / error.maxRetries) * 100 : 0;

  return (
    <div className={`space-y-4 ${className}`}>
      {/* Main Timeout Alert */}
      <Alert variant="destructive" className="border-orange-300 bg-orange-50">
        <FiClock className="h-4 w-4" />
        <AlertDescription className="ml-2">
          <div className="space-y-3">
            <div>
              <p className="font-medium text-orange-800 mb-1">
                {error.userMessage}
              </p>
              <p className="text-sm text-orange-700">
                Request timed out after {error.timeoutDuration / 1000} seconds.
              </p>
            </div>

            {/* Connection Status */}
            <div className="flex items-center space-x-2 text-sm">
              {getConnectionStatusIcon()}
              <span className={
                connectionStatus === 'online' ? 'text-green-700' : 
                connectionStatus === 'offline' ? 'text-red-700' : 
                'text-gray-700'
              }>
                {getConnectionStatusText()}
              </span>
            </div>

            {/* Retry Information */}
            {error.retryable && (
              <div className="bg-white border border-orange-200 rounded-md p-3">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-sm font-medium text-gray-900">
                    Retry Attempts
                  </span>
                  <Badge variant="outline" className="text-xs">
                    {error.retryCount} / {error.maxRetries}
                  </Badge>
                </div>
                
                {error.maxRetries > 0 && (
                  <div className="space-y-2">
                    <Progress 
                      value={retryProgress} 
                      className="h-2"
                      aria-label={`Retry progress: ${error.retryCount} of ${error.maxRetries} attempts`}
                    />
                    <p className="text-xs text-gray-600">
                      {error.retryCount >= error.maxRetries 
                        ? 'Maximum retry attempts reached'
                        : `${error.maxRetries - error.retryCount} attempts remaining`
                      }
                    </p>
                  </div>
                )}
              </div>
            )}

            {/* Action Buttons */}
            <div className="flex flex-col sm:flex-row gap-2">
              {error.retryable && error.retryCount < error.maxRetries && (
                <Button
                  onClick={handleRetry}
                  disabled={isRetrying || retryCountdown > 0}
                  className="bg-orange-600 hover:bg-orange-700 text-white"
                  size="sm"
                >
                  {isRetrying ? (
                    <>
                      <FiRefreshCw className="h-3 w-3 mr-2 animate-spin" />
                      Retrying...
                    </>
                  ) : retryCountdown > 0 ? (
                    <>
                      <FiClock className="h-3 w-3 mr-2" />
                      Retry in {retryCountdown}s
                    </>
                  ) : (
                    <>
                      <FiRefreshCw className="h-3 w-3 mr-2" />
                      Retry Now
                    </>
                  )}
                </Button>
              )}
              
              {onDismiss && (
                <Button
                  onClick={onDismiss}
                  variant="outline"
                  size="sm"
                  className="border-orange-300 text-orange-700 hover:bg-orange-100"
                >
                  Dismiss
                </Button>
              )}
            </div>
          </div>
        </AlertDescription>
      </Alert>

      {/* Troubleshooting Guide */}
      {error.troubleshooting && (
        <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
          <div className="flex items-center mb-3">
            <FiHelpCircle className="h-4 w-4 text-blue-600 mr-2" />
            <span className="font-medium text-blue-900">Troubleshooting Steps</span>
          </div>
          
          <div className="space-y-3 ml-6">
            {error.troubleshooting.checkConnection && (
              <TroubleshootingStep
                icon={<FiWifi className="h-4 w-4" />}
                title="Check Your Internet Connection"
                description="Ensure you're connected to the internet and try visiting other websites."
                status={connectionStatus === 'online' ? 'success' : connectionStatus === 'offline' ? 'error' : 'pending'}
              />
            )}
            
            {error.troubleshooting.checkFirewall && (
              <TroubleshootingStep
                icon={<FiShield className="h-4 w-4" />}
                title="Check Firewall Settings"
                description="Ensure your firewall or antivirus isn't blocking the connection."
              />
            )}
            
            {error.troubleshooting.checkProxy && (
              <TroubleshootingStep
                icon={<FiSettings className="h-4 w-4" />}
                title="Check Proxy Settings"
                description="If you're using a proxy, verify the settings are correct."
              />
            )}
            
            {error.troubleshooting.contactSupport && (
              <TroubleshootingStep
                icon={<FiPhone className="h-4 w-4" />}
                title="Contact Support"
                description="If the problem persists, contact technical support for assistance."
                action={
                  <Button
                    variant="link"
                    size="sm"
                    className="h-auto p-0 text-blue-600"
                    onClick={() => {
                      const subject = encodeURIComponent('Connection Timeout Issue');
                      const body = encodeURIComponent(`
I'm experiencing connection timeout issues with the login system.

Error Details:
- Timeout Duration: ${error.timeoutDuration}ms
- Retry Count: ${error.retryCount}/${error.maxRetries}
- Connection Status: ${connectionStatus}
- Timestamp: ${new Date(error.timestamp).toISOString()}
- User Agent: ${navigator.userAgent}

Please assist with resolving this issue.
                      `.trim());
                      
                      window.open(`mailto:support@aacalria.gov.et?subject=${subject}&body=${body}`);
                    }}
                  >
                    Contact Support →
                  </Button>
                }
              />
            )}
          </div>
        </div>
      )}

      {/* Network Information */}
      <NetworkDiagnostics />
    </div>
  );
};

// Troubleshooting Step Component
interface TroubleshootingStepProps {
  icon: React.ReactNode;
  title: string;
  description: string;
  status?: 'pending' | 'success' | 'error';
  action?: React.ReactNode;
}

const TroubleshootingStep: React.FC<TroubleshootingStepProps> = ({
  icon,
  title,
  description,
  status,
  action
}) => {
  const getStatusIcon = () => {
    switch (status) {
      case 'success':
        return <FiCheckCircle className="h-3 w-3 text-green-500" />;
      case 'error':
        return <FiXCircle className="h-3 w-3 text-red-500" />;
      default:
        return null;
    }
  };

  return (
    <div className="flex items-start space-x-3">
      <div className="flex items-center space-x-1 flex-shrink-0">
        <div className="text-blue-600">{icon}</div>
        {getStatusIcon()}
      </div>
      <div className="flex-1">
        <p className="text-sm font-medium text-blue-900">{title}</p>
        <p className="text-xs text-blue-700">{description}</p>
        {action && <div className="mt-1">{action}</div>}
      </div>
    </div>
  );
};

// Network Diagnostics Component
const NetworkDiagnostics: React.FC = () => {
  const [diagnostics, setDiagnostics] = useState<{
    effectiveType?: string;
    downlink?: number;
    rtt?: number;
  }>({});

  useEffect(() => {
    // Get network information if available
    const connection = (navigator as any).connection || 
                      (navigator as any).mozConnection || 
                      (navigator as any).webkitConnection;
    
    if (connection) {
      setDiagnostics({
        effectiveType: connection.effectiveType,
        downlink: connection.downlink,
        rtt: connection.rtt
      });
    }
  }, []);

  if (!diagnostics.effectiveType) return null;

  return (
    <div className="bg-gray-50 border border-gray-200 rounded-lg p-3">
      <div className="flex items-center mb-2">
        <FiWifi className="h-3 w-3 text-gray-600 mr-2" />
        <span className="text-sm font-medium text-gray-900">Network Information</span>
      </div>
      
      <div className="ml-5 grid grid-cols-2 gap-3 text-xs text-gray-600">
        {diagnostics.effectiveType && (
          <div>
            <span className="font-medium">Connection Type:</span> {diagnostics.effectiveType}
          </div>
        )}
        {diagnostics.downlink && (
          <div>
            <span className="font-medium">Speed:</span> {diagnostics.downlink} Mbps
          </div>
        )}
        {diagnostics.rtt && (
          <div>
            <span className="font-medium">Latency:</span> {diagnostics.rtt}ms
          </div>
        )}
      </div>
    </div>
  );
};

// Hook for managing connection timeout state
export const useConnectionTimeoutHandler = () => {
  const [timeoutError, setTimeoutError] = useState<ConnectionTimeoutError | null>(null);
  const [isRetrying, setIsRetrying] = useState(false);

  const handleConnectionTimeout = useCallback((error: ConnectionTimeoutError) => {
    setTimeoutError(error);
  }, []);

  const retry = useCallback(async (retryFunction: () => Promise<void>) => {
    if (!timeoutError || isRetrying) return;

    setIsRetrying(true);
    
    try {
      await retryFunction();
      // If successful, clear the timeout error
      setTimeoutError(null);
    } catch (error) {
      // Update the retry count
      if (timeoutError) {
        const updatedError: ConnectionTimeoutError = {
          ...timeoutError,
          retryCount: timeoutError.retryCount + 1,
          backoffDelay: Math.min(
            timeoutError.backoffDelay * 2, 
            30000 // Max 30 seconds
          )
        };
        setTimeoutError(updatedError);
      }
      throw error;
    } finally {
      setIsRetrying(false);
    }
  }, [timeoutError, isRetrying]);

  const clearTimeoutError = useCallback(() => {
    setTimeoutError(null);
  }, []);

  return {
    timeoutError,
    isRetrying,
    handleConnectionTimeout,
    retry,
    clearTimeoutError
  };
};

// Utility function to create timeout error with exponential backoff
export const createTimeoutErrorWithBackoff = (
  baseTimeout: number = 15000,
  retryCount: number = 0,
  maxRetries: number = 3
): ConnectionTimeoutError => {
  const backoffDelay = Math.min(1000 * Math.pow(2, retryCount), 30000);
  
  return {
    type: 'CONNECTION_TIMEOUT' as const,
    severity: 'MEDIUM' as const,
    statusCode: 408,
    message: 'Request timed out while attempting to authenticate',
    userMessage: 'Connection timed out. Please check your internet connection and try again.',
    timestamp: Date.now(),
    timeoutDuration: baseTimeout,
    retryable: retryCount < maxRetries,
    retryCount,
    maxRetries,
    backoffDelay,
    troubleshooting: {
      checkConnection: true,
      checkFirewall: true,
      checkProxy: false,
      contactSupport: retryCount >= maxRetries
    }
  };
};
