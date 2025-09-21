import { toast } from "sonner";

interface ConnectionHealthOptions {
  showNotification?: boolean;
  timeout?: number;
}

export interface ConnectionStatus {
  isOnline: boolean;
  serverReachable: boolean;
  lastChecked: Date;
  latency?: number;
}

class ConnectionHealthChecker {
  private static isChecking = false;
  private static lastCheckTime = 0;
  private static status: ConnectionStatus = {
    isOnline: navigator.onLine,
    serverReachable: true,
    lastChecked: new Date(),
  };
  private static checkInterval = 30000; // 30 seconds
  private static listeners: ((status: ConnectionStatus) => void)[] = [];
  private static monitoringActive = false;

  static async checkConnection(
    options: ConnectionHealthOptions = {},
  ): Promise<boolean> {
    const { showNotification = false, timeout = 15000 } = options;

    // Prevent concurrent checks
    if (this.isChecking) {
      return this.status.serverReachable && this.status.isOnline;
    }

    this.isChecking = true;
    const startTime = Date.now();

    try {
      // First check if browser is online
      const browserOnline = navigator.onLine;

      if (!browserOnline) {
        this.updateStatus({
          isOnline: false,
          serverReachable: false,
          lastChecked: new Date(),
        });

        if (showNotification) {
          toast.error("You appear to be offline. Please check your internet connection.");
        }

        return false;
      }

      // Test server connectivity with a lightweight ping using an absolute URL (avoids relative origin issues)
      const pingUrl = `${window.location.origin}/api/ping`;
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), timeout);

      try {
        const response = await fetch(pingUrl, {
          method: 'GET',
          cache: 'no-cache',
          signal: controller.signal,
          mode: 'cors',
          credentials: 'same-origin',
          headers: {
            Accept: 'application/json',
            'Content-Type': 'application/json',
          },
        });

        clearTimeout(timeoutId);
        const latency = Date.now() - startTime;
        const serverReachable = Boolean(response && response.ok);

        this.updateStatus({
          isOnline: browserOnline,
          serverReachable,
          lastChecked: new Date(),
          latency,
        });

        if (!serverReachable && showNotification) {
          toast.error('Server is currently unavailable. Please try again later.');
        }

        return serverReachable;
      } catch (err) {
        clearTimeout(timeoutId);
        const error = err as any;

        // Log error for debugging but avoid undefined properties
        console.debug('Connection check failed:', {
          message: error?.message ?? String(error),
          name: error?.name ?? 'UnknownError',
          url: pingUrl,
          timestamp: new Date().toISOString(),
        });

        this.updateStatus({
          isOnline: browserOnline,
          serverReachable: false,
          lastChecked: new Date(),
        });

        if (showNotification) {
          if (error?.name === 'AbortError') {
            toast.error('Connection timeout. Retrying...', { duration: 3000 });
          } else if (error?.name === 'TypeError') {
            // Generic network or CORS error
            toast.error('Network error. Please check your connection or server CORS settings.', { duration: 4000 });
          } else {
            toast.error('Unable to reach server. Please check your connection.');
          }
        }

        return false;
      }
    } catch (unexpectedError: any) {
      console.error('Unexpected error in checkConnection:', unexpectedError);

      this.updateStatus({
        isOnline: navigator.onLine,
        serverReachable: false,
        lastChecked: new Date(),
      });

      return false;
    } finally {
      this.isChecking = false;
    }
  }

  private static updateStatus(newStatus: ConnectionStatus): void {
    const wasOnline = this.status.isOnline && this.status.serverReachable;
    const isOnline = newStatus.isOnline && newStatus.serverReachable;

    this.status = newStatus;

    // Notify listeners
    this.listeners.forEach(listener => {
      try {
        listener(newStatus);
      } catch (error) {
        console.warn('Connection status listener error:', error);
      }
    });

    // Show automatic notifications for status changes
    if (wasOnline && !isOnline) {
      toast.error("Connection lost. Working in offline mode.", {
        duration: 5000,
        id: 'connection-lost',
      });
    } else if (!wasOnline && isOnline) {
      toast.success("Connection restored!", {
        duration: 3000,
        id: 'connection-restored',
      });
    }
  }

  static addConnectionListener(listener: (status: ConnectionStatus) => void): () => void {
    this.listeners.push(listener);
    
    // Immediately call with current status
    listener(this.status);
    
    // Return cleanup function
    return () => {
      const index = this.listeners.indexOf(listener);
      if (index > -1) {
        this.listeners.splice(index, 1);
      }
    };
  }

  static startHealthMonitoring(): void {
    if (this.monitoringActive) {
      return;
    }

    this.monitoringActive = true;
    console.log("Connection health monitoring started");

    // Monitor browser online/offline events
    window.addEventListener('online', () => {
      console.log('Browser came online');
      // Add a small delay to ensure network is stable
      setTimeout(() => {
        this.checkConnection({ showNotification: true }).catch(() => {
          // Silently handle initial connection errors
        });
      }, 1000);
    });

    window.addEventListener('offline', () => {
      console.log('Browser went offline');
      this.updateStatus({
        isOnline: false,
        serverReachable: false,
        lastChecked: new Date(),
      });
    });

    // Periodic server checks with error handling
    const startPeriodicChecks = () => {
      setInterval(async () => {
        // Only check if browser is online and not already checking
        if (navigator.onLine && !this.isChecking) {
          try {
            await this.checkConnection({ showNotification: false });
          } catch (error) {
            // Log but don't throw - periodic checks should be silent
            console.debug('Periodic connection check failed:', error);
          }
        }
      }, this.checkInterval);
    };

    // Delayed initial check to ensure server has time to start
    const performInitialCheck = async () => {
      // Wait a bit for the server to be ready (especially during development)
      await new Promise(resolve => setTimeout(resolve, 2000));

      try {
        await this.checkConnection({ showNotification: false });
      } catch (error) {
        // Silently handle initial connection errors during startup
        console.debug('Initial connection check failed (this is normal during startup):', error);
      } finally {
        // Always start periodic checks regardless of initial check result
        startPeriodicChecks();
      }
    };

    // Start the initial check process
    performInitialCheck();
  }

  static stopHealthMonitoring(): void {
    this.monitoringActive = false;
    this.listeners = [];
    console.log("Connection health monitoring stopped");
  }

  static isServerAvailable(): boolean {
    return this.status.serverReachable && this.status.isOnline;
  }

  static getConnectionStatus(): ConnectionStatus {
    return { ...this.status };
  }

  static async retryWithConnection<T>(
    operation: () => Promise<T>,
    maxRetries: number = 3,
    retryDelay: number = 1000,
  ): Promise<T> {
    let lastError: Error;

    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      try {
        // Check connection before attempting
        const isConnected = await this.checkConnection();
        
        if (!isConnected && attempt === 1) {
          throw new Error('No network connection available');
        }

        return await operation();
      } catch (error: any) {
        lastError = error;
        
        if (attempt === maxRetries) {
          break;
        }

        // Wait before retrying
        await new Promise(resolve => setTimeout(resolve, retryDelay * attempt));
        
        toast.info(`Retrying... (${attempt}/${maxRetries})`, {
          duration: 2000,
        });
      }
    }

    throw lastError!;
  }
}

export { ConnectionHealthChecker };
