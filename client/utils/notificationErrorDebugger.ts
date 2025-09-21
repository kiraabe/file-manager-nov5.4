// Notification Error Debugger Utility
// This utility helps debug and monitor notification-related errors

interface ErrorLog {
  timestamp: Date;
  error: string;
  type: 'AbortError' | 'TimeoutError' | 'NetworkError' | 'UnknownError';
  context: string;
  stack?: string;
}

class NotificationErrorDebugger {
  private static instance: NotificationErrorDebugger;
  private errorLogs: ErrorLog[] = [];
  private maxLogs = 50;

  static getInstance(): NotificationErrorDebugger {
    if (!NotificationErrorDebugger.instance) {
      NotificationErrorDebugger.instance = new NotificationErrorDebugger();
    }
    return NotificationErrorDebugger.instance;
  }

  logError(error: Error | string, context: string): void {
    const errorStr = error instanceof Error ? error.message : error;
    const stack = error instanceof Error ? error.stack : undefined;
    
    let type: ErrorLog['type'] = 'UnknownError';
    
    if (errorStr.includes('AbortError') || errorStr.includes('signal is aborted')) {
      type = 'AbortError';
    } else if (errorStr.includes('TimeoutError') || errorStr.includes('signal timed out')) {
      type = 'TimeoutError';
    } else if (errorStr.includes('Failed to fetch') || errorStr.includes('NetworkError')) {
      type = 'NetworkError';
    }

    const errorLog: ErrorLog = {
      timestamp: new Date(),
      error: errorStr,
      type,
      context,
      stack: stack?.substring(0, 500) // Limit stack trace length
    };

    this.errorLogs.unshift(errorLog);
    
    // Keep only the most recent logs
    if (this.errorLogs.length > this.maxLogs) {
      this.errorLogs = this.errorLogs.slice(0, this.maxLogs);
    }

    // Only log to console for unexpected errors (not AbortError/TimeoutError in expected contexts)
    if (type !== 'AbortError' && type !== 'TimeoutError') {
      console.warn(`[NotificationDebugger] ${type} in ${context}:`, errorStr);
    } else {
      console.log(`[NotificationDebugger] Expected ${type} in ${context}`);
    }
  }

  getErrorSummary(): { [key: string]: number } {
    const summary: { [key: string]: number } = {};
    
    this.errorLogs.forEach(log => {
      const key = `${log.type}_${log.context}`;
      summary[key] = (summary[key] || 0) + 1;
    });
    
    return summary;
  }

  getRecentErrors(count = 10): ErrorLog[] {
    return this.errorLogs.slice(0, count);
  }

  clearLogs(): void {
    this.errorLogs = [];
  }

  // Check if errors are happening too frequently
  hasFrequentErrors(windowMinutes = 5): boolean {
    const cutoff = new Date(Date.now() - windowMinutes * 60 * 1000);
    const recentErrors = this.errorLogs.filter(log => 
      log.timestamp > cutoff && 
      log.type !== 'AbortError' && 
      log.type !== 'TimeoutError'
    );
    
    return recentErrors.length > 10; // More than 10 unexpected errors in window
  }

  // Generate a health report
  getHealthReport(): {
    totalErrors: number;
    errorTypes: { [key: string]: number };
    recentErrorCount: number;
    isHealthy: boolean;
    recommendations: string[];
  } {
    const errorTypes = this.getErrorSummary();
    const recentErrors = this.getRecentErrors(20);
    const recentUnexpectedErrors = recentErrors.filter(e => 
      e.type !== 'AbortError' && e.type !== 'TimeoutError'
    );

    const recommendations: string[] = [];
    
    if (recentUnexpectedErrors.length > 5) {
      recommendations.push('High number of unexpected errors - check network connectivity');
    }
    
    if (errorTypes['NetworkError_fetchNotifications'] > 3) {
      recommendations.push('Network issues detected - consider fallback mode');
    }

    if (errorTypes['AbortError_fetchNotifications'] > 20) {
      recommendations.push('Many aborted requests - check component mounting/unmounting cycles');
    }

    return {
      totalErrors: this.errorLogs.length,
      errorTypes,
      recentErrorCount: recentUnexpectedErrors.length,
      isHealthy: recentUnexpectedErrors.length < 3 && !this.hasFrequentErrors(),
      recommendations
    };
  }
}

// Global instance for easy access
export const notificationDebugger = NotificationErrorDebugger.getInstance();

// Hook to use in React components for debugging
export const useNotificationDebugger = () => {
  return {
    logError: (error: Error | string, context: string) => 
      notificationDebugger.logError(error, context),
    getHealthReport: () => notificationDebugger.getHealthReport(),
    getRecentErrors: (count?: number) => notificationDebugger.getRecentErrors(count),
    clearLogs: () => notificationDebugger.clearLogs()
  };
};

// Test function to verify error handling
export const testNotificationErrorHandling = () => {
  console.log('🧪 Testing notification error handling...');
  
  // Simulate different types of errors
  notificationDebugger.logError(new Error('AbortError: signal is aborted without reason'), 'test_abort');
  notificationDebugger.logError(new Error('TimeoutError: signal timed out'), 'test_timeout');
  notificationDebugger.logError(new Error('Failed to fetch'), 'test_network');
  
  const report = notificationDebugger.getHealthReport();
  console.log('📊 Health Report:', report);
  
  const recentErrors = notificationDebugger.getRecentErrors(5);
  console.log('🔍 Recent Errors:', recentErrors);
  
  // Clear test logs
  notificationDebugger.clearLogs();
  
  console.log('✅ Error handling test completed');
};

// Utility to wrap fetch calls with error debugging
export const debuggedFetch = async (
  url: string, 
  options: RequestInit = {}, 
  context: string = 'unknown'
): Promise<Response> => {
  try {
    const response = await fetch(url, options);
    if (!response.ok) {
      notificationDebugger.logError(
        `HTTP ${response.status}: ${response.statusText}`, 
        context
      );
    }
    return response;
  } catch (error) {
    notificationDebugger.logError(error as Error, context);
    throw error;
  }
};
