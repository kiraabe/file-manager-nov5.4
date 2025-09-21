/**
 * Dialog Cleanup Utility
 * 
 * Fixes stuck dialog states that can make the entire page non-interactive.
 * Specifically handles Radix UI dialogs that leave aria-hidden="true" on the document.
 */

interface DialogCleanupOptions {
  forceCleanup?: boolean;
  verbose?: boolean;
}

/**
 * Detects if the page is stuck due to dialog overlay issues
 */
export function isPageStuck(): boolean {
  // Check if document or body has aria-hidden="true"
  const documentElement = document.documentElement;
  const body = document.body;
  
  const documentAriaHidden = documentElement.getAttribute('aria-hidden') === 'true' ||
    documentElement.getAttribute('data-aria-hidden') === 'true';
    
  const bodyAriaHidden = body.getAttribute('aria-hidden') === 'true' ||
    body.getAttribute('data-aria-hidden') === 'true';
  
  // Check for stuck overlay elements
  const overlays = document.querySelectorAll('[data-radix-portal], [role="dialog"], .fixed.inset-0');
  const hasStuckOverlays = Array.from(overlays).some(overlay => {
    const style = window.getComputedStyle(overlay);
    return style.zIndex === '50' && style.display !== 'none';
  });
  
  return documentAriaHidden || bodyAriaHidden || hasStuckOverlays;
}

/**
 * Removes stuck aria-hidden attributes from document and body
 */
export function removeStuckAriaHidden(options: DialogCleanupOptions = {}): boolean {
  const { verbose = false } = options;
  let cleaned = false;
  
  try {
    const documentElement = document.documentElement;
    const body = document.body;
    
    // Clean document element
    if (documentElement.hasAttribute('aria-hidden')) {
      documentElement.removeAttribute('aria-hidden');
      cleaned = true;
      if (verbose) console.log('Removed aria-hidden from document element');
    }
    
    if (documentElement.hasAttribute('data-aria-hidden')) {
      documentElement.removeAttribute('data-aria-hidden');
      cleaned = true;
      if (verbose) console.log('Removed data-aria-hidden from document element');
    }
    
    // Clean body element
    if (body.hasAttribute('aria-hidden')) {
      body.removeAttribute('aria-hidden');
      cleaned = true;
      if (verbose) console.log('Removed aria-hidden from body');
    }
    
    if (body.hasAttribute('data-aria-hidden')) {
      body.removeAttribute('data-aria-hidden');
      cleaned = true;
      if (verbose) console.log('Removed data-aria-hidden from body');
    }
    
    // Remove pointer-events: none style that might be stuck
    if (body.style.pointerEvents === 'none') {
      body.style.pointerEvents = '';
      cleaned = true;
      if (verbose) console.log('Removed stuck pointer-events: none from body');
    }
    
  } catch (error) {
    console.warn('Error during aria-hidden cleanup:', error);
  }
  
  return cleaned;
}

/**
 * Removes stuck dialog overlay elements
 */
export function removeStuckOverlays(options: DialogCleanupOptions = {}): boolean {
  const { forceCleanup = false, verbose = false } = options;
  let cleaned = false;
  
  try {
    // Find potential stuck overlays
    const selectors = [
      '[data-radix-portal]',
      '[role="dialog"][style*="position: fixed"]',
      '.fixed.inset-0[style*="z-index"]',
      '[data-state="closed"][style*="pointer-events"]'
    ];
    
    selectors.forEach(selector => {
      const elements = document.querySelectorAll(selector);
      elements.forEach(element => {
        const style = window.getComputedStyle(element);
        const isHidden = style.display === 'none' || element.getAttribute('data-state') === 'closed';
        const hasHighZIndex = parseInt(style.zIndex) >= 50;
        
        // Only remove if it's clearly a stuck overlay
        if ((isHidden && hasHighZIndex) || forceCleanup) {
          try {
            // Only remove if it's not actively being used by React
            if (!element.closest('[data-react-root]') || forceCleanup) {
              element.remove();
              cleaned = true;
              if (verbose) console.log('Removed stuck overlay element:', selector);
            }
          } catch (removeError) {
            if (verbose) console.warn('Could not remove overlay element:', removeError);
          }
        }
      });
    });
  } catch (error) {
    console.warn('Error during overlay cleanup:', error);
  }
  
  return cleaned;
}

/**
 * Comprehensive dialog cleanup function
 */
export function cleanupStuckDialogs(options: DialogCleanupOptions = {}): boolean {
  const { verbose = false } = options;
  
  if (verbose) console.log('Starting dialog cleanup...');
  
  let totalCleaned = false;
  
  // Step 1: Remove stuck aria-hidden attributes
  const ariaHiddenCleaned = removeStuckAriaHidden(options);
  totalCleaned = totalCleaned || ariaHiddenCleaned;
  
  // Step 2: Remove stuck overlay elements (be conservative by default)
  const overlaysCleaned = removeStuckOverlays({ ...options, forceCleanup: false });
  totalCleaned = totalCleaned || overlaysCleaned;
  
  // Step 3: Restore focus if needed
  if (totalCleaned) {
    try {
      // If no element has focus, focus the document body
      if (!document.activeElement || document.activeElement === document.body) {
        document.body.focus();
      }
    } catch (error) {
      if (verbose) console.warn('Could not restore focus:', error);
    }
  }
  
  if (verbose && totalCleaned) {
    console.log('Dialog cleanup completed successfully');
  } else if (verbose) {
    console.log('No stuck dialogs found');
  }
  
  return totalCleaned;
}

/**
 * Emergency cleanup function for severe stuck states
 */
export function forceCleanupDialogs(): boolean {
  console.warn('Performing FORCE cleanup of stuck dialogs');
  
  return cleanupStuckDialogs({
    forceCleanup: true,
    verbose: true
  });
}

/**
 * Sets up automatic monitoring for stuck dialog states
 */
export function setupDialogMonitoring(): () => void {
  let monitoringInterval: NodeJS.Timeout;
  let lastCleanupTime = 0;
  const CLEANUP_COOLDOWN = 5000; // 5 seconds
  
  const checkForStuckDialogs = () => {
    try {
      const now = Date.now();
      
      // Only run cleanup if enough time has passed since last cleanup
      if (now - lastCleanupTime < CLEANUP_COOLDOWN) {
        return;
      }
      
      if (isPageStuck()) {
        console.log('Detected stuck dialog state, attempting cleanup...');
        const cleaned = cleanupStuckDialogs({ verbose: true });
        
        if (cleaned) {
          lastCleanupTime = now;
          console.log('Successfully cleaned up stuck dialog state');
        }
      }
    } catch (error) {
      console.warn('Error during dialog monitoring:', error);
    }
  };
  
  // Check every 5 seconds
  monitoringInterval = setInterval(checkForStuckDialogs, 5000);
  
  // Return cleanup function
  return () => {
    if (monitoringInterval) {
      clearInterval(monitoringInterval);
    }
  };
}

// Expose emergency functions globally for debugging
if (typeof window !== 'undefined') {
  (window as any).fixStuckPage = () => {
    console.log('Emergency page fix initiated...');
    const fixed = forceCleanupDialogs();
    if (fixed) {
      console.log('✅ Page should now be interactive');
    } else {
      console.log('ℹ️ No stuck dialogs detected');
    }
    return fixed;
  };
  
  (window as any).forceCleanupDialogs = forceCleanupDialogs;
  (window as any).checkPageStuck = isPageStuck;
  (window as any).dialogCleanup = cleanupStuckDialogs;
}
