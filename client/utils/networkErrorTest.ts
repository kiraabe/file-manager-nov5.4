// Network Error Test Utility
// This utility helps test and verify the network error handling improvements

import { NetworkErrorHandler } from './networkErrorHandler';

export class NetworkErrorTest {
  static async runTests(): Promise<void> {
    console.log('🧪 Starting Network Error Handler Tests...');
    
    try {
      // Test 1: Analyze different error types
      console.log('\n📋 Test 1: Error Type Analysis');
      
      const abortError = new Error('AbortError: signal is aborted without reason');
      abortError.name = 'AbortError';
      const abortInfo = NetworkErrorHandler.analyzeError(abortError, 'test-abort');
      console.log('✅ Abort Error:', { type: abortInfo.errorType, shouldRetry: abortInfo.shouldRetry });

      const networkError = new Error('Failed to fetch');
      networkError.name = 'TypeError';
      const networkInfo = NetworkErrorHandler.analyzeError(networkError, 'test-network');
      console.log('✅ Network Error:', { type: networkInfo.errorType, shouldRetry: networkInfo.shouldRetry });

      const timeoutError = new Error('signal timed out');
      const timeoutInfo = NetworkErrorHandler.analyzeError(timeoutError, 'test-timeout');
      console.log('✅ Timeout Error:', { type: timeoutInfo.errorType, shouldRetry: timeoutInfo.shouldRetry });

      // Test 2: Network availability check
      console.log('\n🌐 Test 2: Network Availability Check');
      const isAvailable = await NetworkErrorHandler.checkNetworkAvailability();
      console.log('✅ Network Available:', isAvailable);

      // Test 3: Safe fetch test (only if network is available)
      if (isAvailable) {
        console.log('\n📡 Test 3: Safe Fetch Test');
        const result = await NetworkErrorHandler.safeFetch('/api/ping', {
          method: 'GET',
          headers: { 'Content-Type': 'application/json' }
        }, 'test-ping');
        console.log('✅ Safe Fetch Result:', { success: result.success, status: result.response?.status });
      }

      console.log('\n🎉 All network error handler tests completed successfully!');
      
    } catch (error) {
      console.error('❌ Network error handler test failed:', error);
    }
  }

  static simulateNetworkErrors(): void {
    console.log('🔧 Simulating network error scenarios...');
    
    // Override fetch temporarily to simulate errors
    const originalFetch = window.fetch;
    let errorCount = 0;
    
    window.fetch = async (...args) => {
      errorCount++;
      
      if (errorCount <= 2) {
        // Simulate network errors for first few calls
        throw new Error('Failed to fetch - simulated network error');
      } else if (errorCount <= 4) {
        // Simulate timeout errors
        throw new Error('signal timed out - simulated timeout');
      } else {
        // Restore normal behavior
        window.fetch = originalFetch;
        console.log('✅ Network simulation completed, restored normal fetch');
        return originalFetch(...args);
      }
    };
    
    console.log('🎭 Network errors will be simulated for the next few requests');
  }

  static monitorNotificationErrors(): void {
    console.log('📊 Starting notification error monitoring...');
    
    let errorCount = 0;
    const originalConsoleLog = console.log;
    const originalConsoleWarn = console.warn;
    const originalConsoleError = console.error;
    
    const logInterceptor = (level: string, ...args: any[]) => {
      const message = args.join(' ');
      
      if (message.includes('[Notifications]') && 
          (message.includes('error') || message.includes('failed'))) {
        errorCount++;
        console.log(`🚨 Notification Error #${errorCount}:`, ...args);
      }
      
      // Call original method
      if (level === 'log') originalConsoleLog(...args);
      else if (level === 'warn') originalConsoleWarn(...args);
      else if (level === 'error') originalConsoleError(...args);
    };
    
    console.log = (...args) => logInterceptor('log', ...args);
    console.warn = (...args) => logInterceptor('warn', ...args);
    console.error = (...args) => logInterceptor('error', ...args);
    
    // Restore after 60 seconds
    setTimeout(() => {
      console.log = originalConsoleLog;
      console.warn = originalConsoleWarn;
      console.error = originalConsoleError;
      console.log(`📈 Notification error monitoring completed. Detected ${errorCount} errors.`);
    }, 60000);
  }

  static testErrorRecovery(): void {
    console.log('🔄 Testing error recovery mechanisms...');
    
    // Test online/offline event handling
    console.log('📴 Simulating offline state...');
    window.dispatchEvent(new Event('offline'));
    
    setTimeout(() => {
      console.log('📶 Simulating online state...');
      window.dispatchEvent(new Event('online'));
    }, 5000);
    
    setTimeout(() => {
      console.log('⚠️ Simulating network issue...');
      window.dispatchEvent(new Event('networkissue'));
    }, 10000);
  }
}

// Auto-run basic tests in development
if (process.env.NODE_ENV === 'development') {
  // Run tests after a short delay to allow app initialization
  setTimeout(() => {
    NetworkErrorTest.runTests();
  }, 5000);
}

// Global helper functions for testing
(window as any).testNetworkErrors = NetworkErrorTest.simulateNetworkErrors;
(window as any).monitorNotificationErrors = NetworkErrorTest.monitorNotificationErrors;
(window as any).testErrorRecovery = NetworkErrorTest.testErrorRecovery;
(window as any).runNetworkTests = NetworkErrorTest.runTests;

export default NetworkErrorTest;
