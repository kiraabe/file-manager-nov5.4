import React, { useState, useEffect } from "react";
import { AlertTriangle, Wifi, WifiOff, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ConnectionHealthChecker, type ConnectionStatus } from "@/utils/connectionHealth";
import { toast } from "sonner";

export function OfflineIndicator() {
  const [status, setStatus] = useState<ConnectionStatus | null>(null);
  const [isRetrying, setIsRetrying] = useState(false);

  useEffect(() => {
    // Subscribe to connection status changes
    const unsubscribe = ConnectionHealthChecker.addConnectionListener(setStatus);
    
    return unsubscribe;
  }, []);

  const handleRetry = async () => {
    setIsRetrying(true);
    try {
      const isConnected = await ConnectionHealthChecker.checkConnection({ 
        showNotification: true 
      });
      
      if (isConnected) {
        toast.success("Connection restored!");
      }
    } catch (error) {
      toast.error("Still unable to connect. Please check your network.");
    } finally {
      setIsRetrying(false);
    }
  };

  // Don't show if we don't have status yet or if everything is working
  if (!status || (status.isOnline && status.serverReachable)) {
    return null;
  }

  const getStatusInfo = () => {
    if (!status.isOnline) {
      return {
        title: "No Internet Connection",
        message: "You appear to be offline. Please check your internet connection.",
        icon: <WifiOff className="h-4 w-4" />,
        variant: "destructive" as const,
        showRetry: true,
      };
    }
    
    if (!status.serverReachable) {
      return {
        title: "Server Unavailable",
        message: "Unable to reach the server. The service may be temporarily down.",
        icon: <AlertTriangle className="h-4 w-4" />,
        variant: "secondary" as const,
        showRetry: true,
      };
    }

    return null;
  };

  const statusInfo = getStatusInfo();
  if (!statusInfo) return null;

  return (
    <div className="fixed top-4 left-1/2 transform -translate-x-1/2 z-50 max-w-md w-full mx-4">
      <Card className="border-2 shadow-lg">
        <CardContent className="p-4">
          <div className="flex items-start space-x-3">
            <div className="flex-shrink-0">
              {statusInfo.icon}
            </div>
            
            <div className="flex-1 min-w-0">
              <div className="flex items-center space-x-2 mb-1">
                <h3 className="text-sm font-medium">{statusInfo.title}</h3>
                <Badge variant={statusInfo.variant}>
                  Offline
                </Badge>
              </div>
              
              <p className="text-xs text-muted-foreground mb-3">
                {statusInfo.message}
              </p>
              
              {statusInfo.showRetry && (
                <div className="flex items-center space-x-2">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={handleRetry}
                    disabled={isRetrying}
                    className="text-xs"
                  >
                    {isRetrying ? (
                      <>
                        <RefreshCw className="h-3 w-3 mr-1 animate-spin" />
                        Checking...
                      </>
                    ) : (
                      <>
                        <RefreshCw className="h-3 w-3 mr-1" />
                        Retry
                      </>
                    )}
                  </Button>
                  
                  {status.lastChecked && (
                    <span className="text-xs text-muted-foreground">
                      Last checked: {status.lastChecked.toLocaleTimeString()}
                    </span>
                  )}
                </div>
              )}
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

interface ConnectionStatusProps {
  showDetails?: boolean;
  className?: string;
}

export function ConnectionStatus({ showDetails = false, className = "" }: ConnectionStatusProps) {
  const [status, setStatus] = useState<ConnectionStatus | null>(null);

  useEffect(() => {
    const unsubscribe = ConnectionHealthChecker.addConnectionListener(setStatus);
    return unsubscribe;
  }, []);

  if (!status) return null;

  const isConnected = status.isOnline && status.serverReachable;

  return (
    <div className={`flex items-center space-x-2 ${className}`}>
      {isConnected ? (
        <Wifi className="h-4 w-4 text-green-500" />
      ) : (
        <WifiOff className="h-4 w-4 text-red-500" />
      )}
      
      {showDetails && (
        <div className="text-xs">
          <span className={isConnected ? "text-green-600" : "text-red-600"}>
            {isConnected ? "Online" : "Offline"}
          </span>
          {status.latency && (
            <span className="text-muted-foreground ml-2">
              ({status.latency}ms)
            </span>
          )}
        </div>
      )}
    </div>
  );
}

export function useConnectionStatus() {
  const [status, setStatus] = useState<ConnectionStatus | null>(null);

  useEffect(() => {
    const unsubscribe = ConnectionHealthChecker.addConnectionListener(setStatus);
    return unsubscribe;
  }, []);

  return status;
}
