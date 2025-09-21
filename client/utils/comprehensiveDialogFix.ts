/**
 * Comprehensive Dialog Fix Script
 * 
 * This script provides multiple approaches to fix stuck dialog states
 * that can occur with Radix UI dialogs in React applications.
 */

interface FixResult {
  success: boolean;
  message: string;
  details: string[];
}

/**
 * Method 1: Fix aria-hidden attributes on document and body
 */
export function fixAriaHiddenStuck(): FixResult {
  const details: string[] = [];
  let fixed = false;
  
  try {
    // Check and fix document element
    const docEl = document.documentElement;
    const body = document.body;
    
    // Fix document aria-hidden
    ['aria-hidden', 'data-aria-hidden'].forEach(attr => {
      if (docEl.getAttribute(attr) === 'true') {
        docEl.removeAttribute(attr);
        details.push(`Removed ${attr} from document element`);
        fixed = true;
      }
      
      if (body.getAttribute(attr) === 'true') {
        body.removeAttribute(attr);
        details.push(`Removed ${attr} from body element`);
        fixed = true;
      }
    });
    
    // Fix pointer-events
    if (body.style.pointerEvents === 'none') {
      body.style.pointerEvents = '';
      details.push('Removed pointer-events: none from body');
      fixed = true;
    }
    
    // Fix inert attribute
    if (body.hasAttribute('inert')) {
      body.removeAttribute('inert');
      details.push('Removed inert attribute from body');
      fixed = true;
    }
    
    return {
      success: fixed,
      message: fixed ? 'Fixed aria-hidden attributes' : 'No aria-hidden issues found',
      details
    };
    
  } catch (error) {
    return {
      success: false,
      message: 'Error fixing aria-hidden attributes',
      details: [`Error: ${error}`]
    };
  }
}

/**
 * Method 2: Remove stuck overlay elements
 */
export function removeStuckOverlays(): FixResult {
  const details: string[] = [];
  let fixed = false;
  
  try {
    const stuckSelectors = [
      '[data-radix-portal]',
      '[role="dialog"]',
      '[data-state="closed"]',
      '.fixed.inset-0',
      '[aria-hidden="true"]'
    ];
    
    stuckSelectors.forEach(selector => {
      const elements = document.querySelectorAll(selector);
      elements.forEach(el => {
        const computedStyle = window.getComputedStyle(el);
        const isHidden = computedStyle.display === 'none' || 
                        el.getAttribute('data-state') === 'closed' ||
                        el.getAttribute('aria-hidden') === 'true';
        const hasHighZIndex = parseInt(computedStyle.zIndex) >= 50;
        
        if (isHidden && hasHighZIndex) {
          try {
            el.remove();
            details.push(`Removed stuck element: ${selector}`);
            fixed = true;
          } catch (removeError) {
            details.push(`Could not remove element: ${selector} - ${removeError}`);
          }
        }
      });
    });
    
    return {
      success: fixed,
      message: fixed ? 'Removed stuck overlay elements' : 'No stuck overlays found',
      details
    };
    
  } catch (error) {
    return {
      success: false,
      message: 'Error removing stuck overlays',
      details: [`Error: ${error}`]
    };
  }
}

/**
 * Method 3: Reset focus and scroll
 */
export function resetFocusAndScroll(): FixResult {
  const details: string[] = [];
  let fixed = false;
  
  try {
    // Reset focus to body if nothing has focus
    if (!document.activeElement || document.activeElement === document.documentElement) {
      document.body.focus();
      details.push('Reset focus to body');
      fixed = true;
    }
    
    // Remove any scroll locks
    document.body.style.overflow = '';
    document.documentElement.style.overflow = '';
    details.push('Reset overflow styles');
    
    // Remove any transform styles that might be stuck
    document.body.style.transform = '';
    document.documentElement.style.transform = '';
    details.push('Reset transform styles');
    
    return {
      success: true,
      message: 'Reset focus and scroll',
      details
    };
    
  } catch (error) {
    return {
      success: false,
      message: 'Error resetting focus and scroll',
      details: [`Error: ${error}`]
    };
  }
}

/**
 * Method 4: Force remove all modal-related classes and attributes
 */
export function forceRemoveModalClasses(): FixResult {
  const details: string[] = [];
  let fixed = false;
  
  try {
    const body = document.body;
    const docEl = document.documentElement;
    
    // Remove common modal-related classes
    const modalClasses = [
      'modal-open',
      'dialog-open',
      'overflow-hidden',
      'scroll-locked',
      'no-scroll'
    ];
    
    modalClasses.forEach(className => {
      if (body.classList.contains(className)) {
        body.classList.remove(className);
        details.push(`Removed class: ${className} from body`);
        fixed = true;
      }
      
      if (docEl.classList.contains(className)) {
        docEl.classList.remove(className);
        details.push(`Removed class: ${className} from document element`);
        fixed = true;
      }
    });
    
    // Remove any data attributes that might be stuck
    const modalAttributes = [
      'data-dialog-open',
      'data-modal-open',
      'data-scroll-locked',
      'data-overlay-open'
    ];
    
    modalAttributes.forEach(attr => {
      if (body.hasAttribute(attr)) {
        body.removeAttribute(attr);
        details.push(`Removed attribute: ${attr} from body`);
        fixed = true;
      }
      
      if (docEl.hasAttribute(attr)) {
        docEl.removeAttribute(attr);
        details.push(`Removed attribute: ${attr} from document element`);
        fixed = true;
      }
    });
    
    return {
      success: fixed,
      message: fixed ? 'Removed modal classes and attributes' : 'No modal classes found',
      details
    };
    
  } catch (error) {
    return {
      success: false,
      message: 'Error removing modal classes',
      details: [`Error: ${error}`]
    };
  }
}

/**
 * Comprehensive fix that runs all methods
 */
export function comprehensiveDialogFix(): FixResult {
  console.log('🚑 Running comprehensive dialog fix...');
  
  const allDetails: string[] = [];
  let anyFixed = false;
  
  // Run all fix methods
  const fixes = [
    fixAriaHiddenStuck(),
    removeStuckOverlays(),
    forceRemoveModalClasses(),
    resetFocusAndScroll()
  ];
  
  fixes.forEach((fix, index) => {
    if (fix.success) {
      anyFixed = true;
    }
    allDetails.push(`Method ${index + 1}: ${fix.message}`);
    fix.details.forEach(detail => allDetails.push(`  - ${detail}`));
  });
  
  const result = {
    success: anyFixed,
    message: anyFixed ? '✅ Successfully fixed stuck dialog state' : 'ℹ️ No stuck dialog state detected',
    details: allDetails
  };
  
  console.log(result.message);
  if (result.details.length > 0) {
    console.log('Details:', result.details);
  }
  
  return result;
}

/**
 * Emergency nuclear fix - use only as last resort
 */
export function nuclearDialogFix(): FixResult {
  console.warn('💥 Running NUCLEAR dialog fix - this may break things!');
  
  const details: string[] = [];
  
  try {
    // Force remove ALL fixed positioned elements with high z-index
    const allElements = document.querySelectorAll('*');
    let removed = 0;
    
    allElements.forEach(el => {
      const style = window.getComputedStyle(el);
      if (style.position === 'fixed' && parseInt(style.zIndex) >= 50) {
        try {
          el.remove();
          removed++;
        } catch (e) {
          // Ignore removal errors
        }
      }
    });
    
    details.push(`Removed ${removed} fixed positioned elements`);
    
    // Reset ALL styles on body and document
    document.body.removeAttribute('style');
    document.documentElement.removeAttribute('style');
    details.push('Reset all inline styles');
    
    // Clear all attributes on body and document (except essential ones)
    const keepAttributes = ['class', 'id', 'lang', 'dir'];
    Array.from(document.body.attributes).forEach(attr => {
      if (!keepAttributes.includes(attr.name)) {
        document.body.removeAttribute(attr.name);
      }
    });
    
    Array.from(document.documentElement.attributes).forEach(attr => {
      if (!keepAttributes.includes(attr.name)) {
        document.documentElement.removeAttribute(attr.name);
      }
    });
    details.push('Cleared non-essential attributes');
    
    return {
      success: true,
      message: '💥 Nuclear fix completed - page should be interactive',
      details
    };
    
  } catch (error) {
    return {
      success: false,
      message: 'Nuclear fix failed',
      details: [`Error: ${error}`]
    };
  }
}

// Expose functions globally for debugging
if (typeof window !== 'undefined') {
  (window as any).fixAriaHidden = fixAriaHiddenStuck;
  (window as any).removeStuckOverlays = removeStuckOverlays;
  (window as any).resetFocusAndScroll = resetFocusAndScroll;
  (window as any).forceRemoveModalClasses = forceRemoveModalClasses;
  (window as any).comprehensiveDialogFix = comprehensiveDialogFix;
  (window as any).nuclearDialogFix = nuclearDialogFix;
  
  // Master fix function
  (window as any).fixStuckDialogNow = () => {
    const result = comprehensiveDialogFix();
    if (!result.success) {
      console.warn('Comprehensive fix failed, trying nuclear option...');
      return nuclearDialogFix();
    }
    return result;
  };
}
