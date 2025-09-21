// Global error handler to catch and suppress AbortErrors
export function setupGlobalErrorHandler() {
  // Handle unhandled promise rejections
  window.addEventListener('unhandledrejection', (event) => {
    const error = event.reason;
    
    // Check if this is an AbortError
    if (error instanceof Error &&
        (error.name === 'AbortError' ||
         error.message.includes('signal is aborted') ||
         error.message.includes('aborted') ||
         error.message.includes('The operation was aborted'))) {
      
      console.log('[GlobalErrorHandler] Caught unhandled AbortError, preventing default behavior');
      
      // Prevent the default browser behavior of logging to console
      event.preventDefault();
      return;
    }
    
    // Let other errors continue to be handled normally
    console.warn('[GlobalErrorHandler] Unhandled promise rejection:', error);
  });

  // Handle general errors
  window.addEventListener('error', (event) => {
    const error = event.error;
    
    // Check if this is an AbortError
    if (error instanceof Error &&
        (error.name === 'AbortError' ||
         error.message.includes('signal is aborted') ||
         error.message.includes('aborted') ||
         error.message.includes('The operation was aborted'))) {
      
      console.log('[GlobalErrorHandler] Caught global AbortError, preventing default behavior');
      
      // Prevent the default browser behavior
      event.preventDefault();
      return;
    }
    
    // Let other errors continue to be handled normally
    console.warn('[GlobalErrorHandler] Global error:', error);
  });
}

// Function to clean up global error handlers if needed
export function cleanupGlobalErrorHandler() {
  // Note: In practice, we usually don't need to remove these listeners
  // as they should persist for the lifetime of the application
  console.log('[GlobalErrorHandler] Cleanup requested');
}
