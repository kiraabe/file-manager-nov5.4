/**
 * Utility to check if the system is in maintenance mode
 * This helps detect maintenance mode when login timeouts occur
 */

export interface MaintenanceStatus {
  isMaintenanceMode: boolean;
  message?: string;
  error?: string;
}

/**
 * Quick check to see if the system is in maintenance mode
 * Uses a fast, lightweight endpoint
 */
export async function checkMaintenanceMode(): Promise<MaintenanceStatus> {
  try {
    // Use the ping endpoint which is not blocked by maintenance mode
    const response = await fetch('/api/ping', {
      method: 'GET',
      cache: 'no-cache',
      headers: {
        'Cache-Control': 'no-cache',
        'Pragma': 'no-cache'
      }
    });

    if (response.ok) {
      // Server is responding, maintenance mode is likely off
      return { isMaintenanceMode: false };
    } else if (response.status === 503) {
      // 503 could indicate maintenance mode
      const data = await response.json().catch(() => ({}));
      return {
        isMaintenanceMode: true,
        message: data.message || 'System is under maintenance. Please check back later.'
      };
    } else {
      // Other error
      return { 
        isMaintenanceMode: false,
        error: `Server returned ${response.status}`
      };
    }
  } catch (error: any) {
    // Network error or timeout
    if (error.name === 'AbortError' || error.message?.includes('timeout')) {
      // Could be maintenance mode causing slow responses
      return {
        isMaintenanceMode: true,
        message: 'System appears to be under maintenance. Please check back later.',
        error: 'Connection timeout - possible maintenance mode'
      };
    }
    
    return {
      isMaintenanceMode: false,
      error: error.message || 'Network error'
    };
  }
}

/**
 * Check if a login error might be due to maintenance mode
 * This is used when login fails with timeout or network errors
 */
export function isLikelyMaintenanceError(error: any): boolean {
  if (!error) return false;

  // Direct maintenance indicators
  if (error.response?.status === 503) return true;
  if (error.response?.data?.maintenance) return true;
  if (error.message?.includes('maintenance')) return true;

  // Timeout indicators that might be maintenance-related
  if (error.name === 'AbortError') return true;
  if (error.code === 'ECONNABORTED') return true;
  if (error.message?.includes('timeout')) return true;
  if (error.message?.includes('aborted')) return true;

  // Network errors during potential maintenance
  if (error.code === 'NETWORK_ERROR') return true;
  if (error.message?.includes('Network Error')) return true;

  return false;
}

/**
 * Get a user-friendly message for maintenance-related errors
 */
export function getMaintenanceErrorMessage(error: any): string {
  if (error.response?.data?.message) {
    return error.response.data.message;
  }
  
  if (error.response?.status === 503) {
    return 'System is currently under maintenance. Please check back later.';
  }
  
  if (isLikelyMaintenanceError(error)) {
    return 'Connection timeout. The system may be under maintenance. Please try again later.';
  }
  
  return error.message || 'An unexpected error occurred.';
}
