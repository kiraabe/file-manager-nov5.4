import React from "react";
import { AlertTriangle, Wifi, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ConnectionHealthChecker } from "@/utils/connectionHealth";
import { useConnectionStatus } from "./offline-indicator";

interface NetworkErrorProps {
  title?: string;
  message?: string;
  onRetry?: () => void;
  showConnectionStatus?: boolean;
  className?: string;
}

export function NetworkError({
  title = "Network Error",
  message = "Unable to connect to the server. Please check your internet connection.",
  onRetry,
  showConnectionStatus = true,
  className = "",
}: NetworkErrorProps) {
  const connectionStatus = useConnectionStatus();
  const [isRetrying, setIsRetrying] = React.useState(false);

  const handleRetry = async () => {
    if (onRetry) {
      setIsRetrying(true);
      try {
        // Check connection first
        const isConnected = await ConnectionHealthChecker.checkConnection({ 
          showNotification: true 
        });
        
        if (isConnected) {
          onRetry();
        }
      } catch (error) {
        console.warn('Retry failed:', error);
      } finally {
        setIsRetrying(false);
      }
    }
  };

  const getErrorDetails = () => {
    if (!connectionStatus) {
      return {
        icon: <AlertTriangle className="h-5 w-5 text-orange-500" />,
        status: "Unknown",
        details: "Checking connection status...",
      };
    }

    if (!connectionStatus.isOnline) {
      return {
        icon: <Wifi className="h-5 w-5 text-red-500" />,
        status: "Offline",
        details: "No internet connection detected. Please check your network settings.",
      };
    }

    if (!connectionStatus.serverReachable) {
      return {
        icon: <AlertTriangle className="h-5 w-5 text-orange-500" />,
        status: "Server Unreachable",
        details: "The server is currently unavailable. This may be temporary.",
      };
    }

    return {
      icon: <AlertTriangle className="h-5 w-5 text-red-500" />,
      status: "Connection Error",
      details: "An unexpected network error occurred.",
    };
  };

  const errorDetails = getErrorDetails();

  return (
    <Card className={`w-full max-w-md mx-auto ${className}`}>
      <CardHeader className="text-center">
        <div className="flex justify-center mb-2">
          {errorDetails.icon}
        </div>
        <CardTitle className="text-lg">{title}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="text-center space-y-2">
          <p className="text-sm text-muted-foreground">{message}</p>
          
          {showConnectionStatus && (
            <div className="p-3 bg-muted rounded-lg">
              <div className="text-xs font-medium mb-1">
                Status: {errorDetails.status}
              </div>
              <div className="text-xs text-muted-foreground">
                {errorDetails.details}
              </div>
              {connectionStatus?.lastChecked && (
                <div className="text-xs text-muted-foreground mt-1">
                  Last checked: {connectionStatus.lastChecked.toLocaleTimeString()}
                </div>
              )}
            </div>
          )}
        </div>

        {onRetry && (
          <div className="space-y-2">
            <Button 
              onClick={handleRetry} 
              disabled={isRetrying}
              className="w-full"
            >
              {isRetrying ? (
                <>
                  <RefreshCw className="h-4 w-4 mr-2 animate-spin" />
                  Checking Connection...
                </>
              ) : (
                <>
                  <RefreshCw className="h-4 w-4 mr-2" />
                  Try Again
                </>
              )}
            </Button>
            
            <div className="text-center">
              <Button 
                variant="ghost" 
                size="sm"
                onClick={() => window.location.reload()}
                className="text-xs"
              >
                Reload Page
              </Button>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

interface NetworkErrorBoundaryState {
  hasError: boolean;
  error?: Error;
}

export class NetworkErrorBoundary extends React.Component<
  React.PropsWithChildren<{ fallback?: React.ComponentType<any> }>,
  NetworkErrorBoundaryState
> {
  constructor(props: React.PropsWithChildren<{ fallback?: React.ComponentType<any> }>) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(error: Error): NetworkErrorBoundaryState {
    // Check if it's a network-related error
    const isNetworkError = 
      error.message.includes('fetch') ||
      error.message.includes('network') ||
      error.message.includes('connection') ||
      error.name === 'TypeError';

    return { 
      hasError: isNetworkError, 
      error: isNetworkError ? error : undefined 
    };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    console.warn('Network error boundary caught:', error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      const Fallback = this.props.fallback || NetworkError;
      return (
        <Fallback 
          title="Network Connection Error"
          message="A network error occurred while loading this section."
          onRetry={() => {
            this.setState({ hasError: false, error: undefined });
          }}
        />
      );
    }

    return this.props.children;
  }
}
