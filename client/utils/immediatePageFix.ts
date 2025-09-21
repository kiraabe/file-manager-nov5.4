/**
 * Immediate Page Fix Script
 * 
 * This script runs immediately when imported to fix any stuck dialog states
 * that might be preventing the page from being interactive.
 */

/**
 * Immediate fix for stuck aria-hidden states
 */
function immediateAriaHiddenFix(): boolean {
  let fixed = false;
  
  try {
    // Fix document element
    const docEl = document.documentElement;
    if (docEl.getAttribute('aria-hidden') === 'true') {
      docEl.removeAttribute('aria-hidden');
      fixed = true;
      console.log('🔧 Fixed: Removed aria-hidden from document element');
    }
    
    if (docEl.getAttribute('data-aria-hidden') === 'true') {
      docEl.removeAttribute('data-aria-hidden');
      fixed = true;
      console.log('🔧 Fixed: Removed data-aria-hidden from document element');
    }
    
    // Fix body element
    const body = document.body;
    if (body && body.getAttribute('aria-hidden') === 'true') {
      body.removeAttribute('aria-hidden');
      fixed = true;
      console.log('🔧 Fixed: Removed aria-hidden from body');
    }
    
    if (body && body.getAttribute('data-aria-hidden') === 'true') {
      body.removeAttribute('data-aria-hidden');
      fixed = true;
      console.log('🔧 Fixed: Removed data-aria-hidden from body');
    }
    
    // Fix pointer-events
    if (body && body.style.pointerEvents === 'none') {
      body.style.pointerEvents = '';
      fixed = true;
      console.log('🔧 Fixed: Removed pointer-events: none from body');
    }
    
    // Remove inert attribute if present
    if (body && body.hasAttribute('inert')) {
      body.removeAttribute('inert');
      fixed = true;
      console.log('🔧 Fixed: Removed inert attribute from body');
    }
    
  } catch (error) {
    console.warn('Error during immediate aria-hidden fix:', error);
  }
  
  return fixed;
}

/**
 * Remove obviously stuck overlay elements
 */
function removeStuckOverlaysImmediate(): boolean {
  let fixed = false;
  
  try {
    // Find elements that look like stuck overlays
    const stuckSelectors = [
      '[data-state="closed"][style*="pointer-events"]',
      '.fixed[style*="z-index: 50"][style*="display: none"]',
      '[role="dialog"][style*="display: none"]',
      '[data-radix-portal][style*="display: none"]',
    ];
    
    stuckSelectors.forEach(selector => {
      const elements = document.querySelectorAll(selector);
      elements.forEach(el => {
        try {
          el.remove();
          fixed = true;
          console.log('🔧 Fixed: Removed stuck overlay element');
        } catch (removeError) {
          console.warn('Could not remove stuck element:', removeError);
        }
      });
    });
    
  } catch (error) {
    console.warn('Error during immediate overlay cleanup:', error);
  }
  
  return fixed;
}

/**
 * Main immediate fix function
 */
export function runImmediatePageFix(): boolean {
  console.log('🚑 Running immediate page fix...');
  
  let totalFixed = false;
  
  // Fix aria-hidden issues
  const ariaFixed = immediateAriaHiddenFix();
  totalFixed = totalFixed || ariaFixed;
  
  // Remove stuck overlays
  const overlaysFixed = removeStuckOverlaysImmediate();
  totalFixed = totalFixed || overlaysFixed;
  
  if (totalFixed) {
    console.log('✅ Page fix completed - page should now be interactive');
    
    // Try to restore focus
    try {
      if (!document.activeElement || document.activeElement === document.body) {
        document.body.focus();
      }
    } catch (focusError) {
      console.warn('Could not restore focus:', focusError);
    }
  } else {
    console.log('ℹ️ No stuck states detected');
  }
  
  return totalFixed;
}

// Run the fix immediately when this module is imported
if (typeof window !== 'undefined' && document.readyState !== 'loading') {
  // Run immediately if DOM is ready
  runImmediatePageFix();
} else if (typeof window !== 'undefined') {
  // Wait for DOM to be ready
  document.addEventListener('DOMContentLoaded', runImmediatePageFix);
}

// Expose as global function for manual use
if (typeof window !== 'undefined') {
  (window as any).fixPageNow = runImmediatePageFix;
}
