// Network Error Handler Utility
// This utility provides robust error handling for fetch requests and network operations

export interface NetworkErrorInfo {
  isNetworkError: boolean;
  isOffline: boolean;
  errorType: "abort" | "timeout" | "network" | "server" | "unknown";
  shouldRetry: boolean;
  retryDelay: number;
  message: string;
}

export class NetworkErrorHandler {
  private static retryAttempts = new Map<string, number>();
  private static maxRetries = 3;
  private static baseRetryDelay = 1000;
  private static isCheckingConnectivity = false;
  private static connectivityCheckTimeout = 30000; // 30 seconds
  private static lastConnectivityCheck = 0;

  /**
   * Analyzes an error and provides structured information about it
   */
  static analyzeError(error: unknown, context: string): NetworkErrorInfo {
    const defaultInfo: NetworkErrorInfo = {
      isNetworkError: false,
      isOffline: !navigator.onLine,
      errorType: "unknown",
      shouldRetry: false,
      retryDelay: 0,
      message: "Unknown error occurred",
    };

    if (!(error instanceof Error)) {
      return defaultInfo;
    }

    // Check for abort errors
    if (
      error.name === "AbortError" ||
      error.message.includes("signal is aborted") ||
      error.message.includes("aborted") ||
      error.message.includes("The operation was aborted") ||
      error.message.includes("signal is aborted without reason")
    ) {
      return {
        ...defaultInfo,
        errorType: "abort",
        message: "Request was cancelled",
        shouldRetry: false,
      };
    }

    // Check for timeout errors
    if (
      error.message.includes("signal timed out") ||
      error.message.includes("timeout")
    ) {
      const attempts = this.getRetryAttempts(context);
      return {
        ...defaultInfo,
        errorType: "timeout",
        isNetworkError: true,
        message: "Request timed out",
        shouldRetry: attempts < this.maxRetries,
        retryDelay: this.calculateRetryDelay(attempts),
      };
    }

    // Check for network errors
    if (
      error.message.includes("Failed to fetch") ||
      error.message.includes("NetworkError") ||
      error.message.includes("Network request failed") ||
      error.message.includes("fetch") ||
      error.name === "TypeError"
    ) {
      const attempts = this.getRetryAttempts(context);
      const isOffline = !navigator.onLine;

      return {
        ...defaultInfo,
        errorType: "network",
        isNetworkError: true,
        isOffline,
        message: isOffline ? "Device is offline" : "Network error occurred",
        shouldRetry: !isOffline && attempts < this.maxRetries,
        retryDelay: this.calculateRetryDelay(attempts),
      };
    }

    // Check for server errors (if we have response info)
    const serverErrorPattern = /server|5\d\d|4\d\d/i;
    if (serverErrorPattern.test(error.message)) {
      const attempts = this.getRetryAttempts(context);
      return {
        ...defaultInfo,
        errorType: "server",
        message: error.message,
        shouldRetry:
          attempts < this.maxRetries && !error.message.includes("404"),
        retryDelay: this.calculateRetryDelay(attempts),
      };
    }

    return {
      ...defaultInfo,
      message: error.message,
    };
  }

  /**
   * Enhanced fetch wrapper with automatic retry and error handling
   */
  static async enhancedFetch(
    url: string,
    options: RequestInit = {},
    context: string = "unknown",
  ): Promise<Response> {
    const attempts = this.getRetryAttempts(context);

    try {
      // Check network connectivity before attempting
      if (!navigator.onLine) {
        throw new Error("Device is offline");
      }

      // Add timeout if not specified (increased to 30 seconds for better reliability)
      if (!options.signal) {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => {
          controller.abort();
        }, this.connectivityCheckTimeout);

        // Clean up timeout if request completes normally
        const originalSignal = options.signal;
        options.signal = controller.signal;

        // Store cleanup function
        (options as any).__cleanup = () => clearTimeout(timeoutId);
      }

      const response = await fetch(url, options);

      // Clean up timeout if it exists
      if ((options as any).__cleanup) {
        (options as any).__cleanup();
      }

      // Reset retry attempts on success
      this.resetRetryAttempts(context);

      return response;
    } catch (error) {
      const errorInfo = this.analyzeError(error, context);

      // Log error with context
      console.log(`[NetworkErrorHandler] ${context}:`, {
        error: errorInfo.message,
        type: errorInfo.errorType,
        attempts: attempts + 1,
        willRetry: errorInfo.shouldRetry,
      });

      // If we should retry, increment attempts and wait
      if (errorInfo.shouldRetry && errorInfo.retryDelay > 0) {
        this.incrementRetryAttempts(context);
        console.log(
          `[NetworkErrorHandler] Retrying ${context} in ${errorInfo.retryDelay}ms`,
        );

        await this.delay(errorInfo.retryDelay);
        return this.enhancedFetch(url, options, context);
      }

      // Reset attempts if we're not retrying
      this.resetRetryAttempts(context);
      throw error;
    }
  }

  /**
   * Safe fetch that doesn't throw but returns error info
   */
  static async safeFetch(
    url: string,
    options: RequestInit = {},
    context: string = "unknown",
  ): Promise<{
    success: boolean;
    response?: Response;
    error?: NetworkErrorInfo;
  }> {
    try {
      const response = await this.enhancedFetch(url, options, context);
      return { success: true, response };
    } catch (error) {
      const errorInfo = this.analyzeError(error, context);
      return { success: false, error: errorInfo };
    }
  }

  /**
   * Check if the network is available (with rate limiting to prevent spam)
   */
  static async checkNetworkAvailability(): Promise<boolean> {
    // Basic offline check
    if (!navigator.onLine) {
      return false;
    }

    // Prevent concurrent checks
    if (this.isCheckingConnectivity) {
      return true; // Assume online if check is in progress
    }

    // Rate limit checks (minimum 5 seconds between checks)
    const now = Date.now();
    if (now - this.lastConnectivityCheck < 5000) {
      return true; // Assume online if recent check
    }

    this.isCheckingConnectivity = true;
    this.lastConnectivityCheck = now;

    try {
      // Simple connectivity test with shorter timeout
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 10000); // 10 second timeout

      const response = await fetch("/api/ping", {
        method: "GET",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
      });

      clearTimeout(timeoutId);
      const isOnline = response.ok;

      return isOnline;
    } catch (error) {
      // Network is likely down or unreachable
      console.log(
        "[NetworkErrorHandler] Connectivity check failed:",
        error instanceof Error ? error.message : "Unknown error",
      );
      return false;
    } finally {
      this.isCheckingConnectivity = false;
    }
  }

  private static getRetryAttempts(context: string): number {
    return this.retryAttempts.get(context) || 0;
  }

  private static incrementRetryAttempts(context: string): void {
    const current = this.getRetryAttempts(context);
    this.retryAttempts.set(context, current + 1);
  }

  private static resetRetryAttempts(context: string): void {
    this.retryAttempts.delete(context);
  }

  private static calculateRetryDelay(attempts: number): number {
    // Exponential backoff with jitter
    const exponentialDelay = this.baseRetryDelay * Math.pow(2, attempts);
    const jitter = Math.random() * 1000;
    return Math.min(exponentialDelay + jitter, 30000); // Cap at 30 seconds
  }

  private static delay(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  /**
   * Handle network errors in notification context
   */
  static handleNotificationError(
    error: unknown,
    context: string,
    setOfflineMode: () => void,
    stopPolling: () => void,
  ): void {
    const errorInfo = this.analyzeError(error, context);

    if (errorInfo.isNetworkError) {
      console.log(
        `[NetworkErrorHandler] Network error in ${context}, switching to offline mode`,
      );
      setOfflineMode();
      stopPolling();

      // If device comes back online, we'll get a window 'online' event
      // which can trigger a reconnection attempt
    }
  }
}

// Global network monitoring
let networkMonitorInitialized = false;
let connectivityCheckInterval: NodeJS.Timeout | null = null;

export function initializeNetworkMonitoring(): void {
  if (networkMonitorInitialized) return;

  networkMonitorInitialized = true;

  // Listen for online/offline events
  window.addEventListener("online", () => {
    console.log("[NetworkErrorHandler] Device came back online");
    // Reset all retry attempts when coming back online
    (NetworkErrorHandler as any).retryAttempts.clear();
    (NetworkErrorHandler as any).lastConnectivityCheck = 0; // Force next check
  });

  window.addEventListener("offline", () => {
    console.log("[NetworkErrorHandler] Device went offline");
  });

  // Reduced frequency periodic connectivity check (every 2 minutes instead of 30 seconds)
  const checkInterval = 120000; // 2 minutes

  connectivityCheckInterval = setInterval(async () => {
    // Only check if we think we're online but haven't checked recently
    if (!navigator.onLine) return;

    try {
      const isOnline = await NetworkErrorHandler.checkNetworkAvailability();

      if (!isOnline && navigator.onLine) {
        // Browser thinks we're online but we can't reach the server
        console.log("[NetworkErrorHandler] Connectivity issue detected");
        window.dispatchEvent(new Event("networkissue"));
      }
    } catch (error) {
      // Ignore errors in periodic check to prevent spam
      console.debug(
        "[NetworkErrorHandler] Periodic connectivity check failed:",
        error,
      );
    }
  }, checkInterval);
}

// Export cleanup function for testing/teardown
export function cleanupNetworkMonitoring(): void {
  if (connectivityCheckInterval) {
    clearInterval(connectivityCheckInterval);
    connectivityCheckInterval = null;
  }
  networkMonitorInitialized = false;
}

// Auto-initialize when module is loaded
if (typeof window !== "undefined") {
  initializeNetworkMonitoring();
}

// Export convenience functions for backward compatibility
export const enhancedFetch =
  NetworkErrorHandler.enhancedFetch.bind(NetworkErrorHandler);
export const checkNetworkAvailability =
  NetworkErrorHandler.checkNetworkAvailability.bind(NetworkErrorHandler);

// Export safeFetch with backward-compatible API and enhanced error handling
export async function safeFetch(
  url: string,
  options: RequestInit = {},
  config: { operation?: string; showToast?: boolean; timeout?: number } = {},
): Promise<Response | null> {
  const context = config.operation || "unknown";

  try {
    // Apply custom timeout if specified
    if (config.timeout && !options.signal) {
      const controller = new AbortController();
      setTimeout(() => controller.abort(), config.timeout);
      options.signal = controller.signal;
    }

    const result = await NetworkErrorHandler.safeFetch(url, options, context);
    if (result.success) {
      return result.response!;
    } else {
      // Handle error based on config
      if (config.showToast !== false) {
        console.warn(`[SafeFetch] ${context} failed:`, result.error?.message);
      }
      return null;
    }
  } catch (error) {
    // Enhanced error logging
    const errorMessage =
      error instanceof Error ? error.message : "Unknown error";
    if (config.showToast !== false) {
      console.warn(`[SafeFetch] ${context} error:`, {
        message: errorMessage,
        url,
        stack: error instanceof Error ? error.stack : undefined,
      });
    }

    // Don't let network errors crash the app
    return null;
  }
}

// Export a simple ping function for health checks
export async function quickPing(): Promise<boolean> {
  try {
    if (!navigator.onLine) return false;

    const controller = new AbortController();
    setTimeout(() => controller.abort(), 5000); // 5 second timeout

    const response = await fetch("/api/ping", {
      method: "GET",
      signal: controller.signal,
    });

    return response.ok;
  } catch {
    return false;
  }
}

// Export safeJsonParse with backward-compatible API (handles Response objects)
export function safeJsonParse(
  responseOrString: Response | string,
  fallback: any = null,
): Promise<any> | any {
  try {
    if (responseOrString instanceof Response) {
      // Handle Response object (async)
      return (async () => {
        try {
          if (!responseOrString.ok) {
            console.warn(
              "[SafeJsonParse] Response not OK:",
              responseOrString.status,
            );
            return fallback;
          }
          const text = await responseOrString.text();
          return JSON.parse(text);
        } catch (error) {
          console.warn(
            "[SafeJsonParse] Parse failed:",
            error instanceof Error ? error.message : "Unknown error",
          );
          return fallback;
        }
      })();
    } else {
      // Handle string (sync)
      try {
        return JSON.parse(responseOrString);
      } catch (error) {
        console.warn(
          "[SafeJsonParse] Parse failed:",
          error instanceof Error ? error.message : "Unknown error",
        );
        return fallback;
      }
    }
  } catch (error) {
    console.warn(
      "[SafeJsonParse] Parse failed:",
      error instanceof Error ? error.message : "Unknown error",
    );
    return fallback;
  }
}
