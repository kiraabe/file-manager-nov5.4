/**
 * Utility for consistent timeout and cancellation error handling
 */

export interface TimeoutError extends Error {
  isTimeout: boolean;
  isCancelled: boolean;
}

/**
 * Check if an error is a timeout or cancellation error
 */
export function isTimeoutError(error: any): boolean {
  return (
    error?.name === "AbortError" ||
    error?.code === "ECONNABORTED" ||
    error?.message?.includes("aborted") ||
    error?.message?.includes("timeout") ||
    error?.message?.includes("timed out") ||
    error?.message?.includes("cancelled")
  );
}

/**
 * Get a user-friendly message for timeout/cancellation errors
 */
export function getTimeoutErrorMessage(error: any): string {
  if (error?.name === "AbortError") {
    return "Request was cancelled. Please try again.";
  }
  
  if (error?.code === "ECONNABORTED") {
    return "Request timed out. Please check your connection and try again.";
  }
  
  if (error?.message?.includes("timeout")) {
    return "Request timed out. Please check your connection and try again.";
  }
  
  if (error?.message?.includes("cancelled")) {
    return "Request was cancelled. Please try again.";
  }
  
  return "Request failed due to timeout. Please check your connection and try again.";
}

/**
 * Create an AbortController with automatic timeout
 */
export function createTimeoutController(timeoutMs: number = 15000): {
  controller: AbortController;
  timeoutId: NodeJS.Timeout;
  cleanup: () => void;
} {
  const controller = new AbortController();
  
  const timeoutId = setTimeout(() => {
    controller.abort();
  }, timeoutMs);
  
  const cleanup = () => {
    clearTimeout(timeoutId);
  };
  
  return { controller, timeoutId, cleanup };
}

/**
 * Handle timeout errors consistently across the application
 */
export function handleTimeoutError(error: any, context: string = "operation"): void {
  if (isTimeoutError(error)) {
    console.warn(`${context} timed out or was cancelled:`, error.message);
  } else {
    console.error(`${context} failed:`, error);
  }
}

/**
 * Configuration for different timeout scenarios
 */
export const TIMEOUT_CONFIG = {
  AUTH_LOGIN: 15000,     // 15 seconds for login
  AUTH_CHECK: 8000,      // 8 seconds for auth status check
  API_REQUEST: 10000,    // 10 seconds for general API requests
  FILE_UPLOAD: 30000,    // 30 seconds for file uploads
  LONG_OPERATION: 60000, // 1 minute for long operations
} as const;
