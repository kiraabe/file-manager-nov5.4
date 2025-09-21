/**
 * Accessibility Provider and Components for Login System
 * Provides comprehensive accessibility features including ARIA support,
 * keyboard navigation, and screen reader optimizations
 */

import React, { useEffect, useRef, useCallback, useState, createContext, useContext } from 'react';

// Skip link component
export const SkipLink: React.FC<{ 
  href: string; 
  children: React.ReactNode;
  className?: string;
}> = ({ href, children, className = '' }) => (
  <a
    href={href}
    className={`
      sr-only focus:not-sr-only focus:absolute focus:top-4 focus:left-4 
      bg-blue-600 text-white px-4 py-2 rounded-md font-medium
      focus:z-50 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2
      ${className}
    `.trim()}
    tabIndex={0}
  >
    {children}
  </a>
);

// Screen reader only text component
export const ScreenReaderOnly: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <span className="sr-only">{children}</span>
);

// Visually hidden but available to screen readers
export const VisuallyHidden: React.FC<{ 
  children: React.ReactNode;
  asChild?: boolean;
}> = ({ children, asChild = false }) => {
  const classes = `
    absolute w-px h-px p-0 -m-px overflow-hidden 
    whitespace-nowrap border-0 clip-[rect(0,0,0,0)]
  `.trim();

  if (asChild && React.isValidElement(children)) {
    return React.cloneElement(children, {
      className: `${children.props.className || ''} ${classes}`.trim()
    });
  }

  return <span className={classes}>{children}</span>;
};

// ARIA Live Region Component
export const AriaLiveRegion: React.FC<{
  message: string;
  level?: 'polite' | 'assertive';
  atomic?: boolean;
  relevant?: string;
}> = ({ 
  message, 
  level = 'polite', 
  atomic = true, 
  relevant = 'text' 
}) => (
  <div
    aria-live={level}
    aria-atomic={atomic}
    aria-relevant={relevant}
    className="sr-only"
  >
    {message}
  </div>
);

// Focus Trap Component
export const FocusTrap: React.FC<{
  children: React.ReactNode;
  isActive: boolean;
  restoreFocus?: boolean;
  className?: string;
}> = ({ children, isActive, restoreFocus = true, className = '' }) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const previousActiveElement = useRef<Element | null>(null);

  useEffect(() => {
    if (!isActive) return;

    // Store the currently focused element
    if (restoreFocus) {
      previousActiveElement.current = document.activeElement;
    }

    // Focus the first focusable element in the container
    const focusFirstElement = () => {
      if (containerRef.current) {
        const focusableElements = getFocusableElements(containerRef.current);
        if (focusableElements.length > 0) {
          focusableElements[0].focus();
        }
      }
    };

    setTimeout(focusFirstElement, 0);

    // Handle keyboard navigation
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Tab' && containerRef.current) {
        trapFocus(containerRef.current, event);
      }
    };

    document.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      
      // Restore focus when trap is deactivated
      if (restoreFocus && previousActiveElement.current && 'focus' in previousActiveElement.current) {
        try {
          (previousActiveElement.current as HTMLElement).focus();
        } catch (error) {
          console.warn('Failed to restore focus:', error);
        }
      }
    };
  }, [isActive, restoreFocus]);

  return (
    <div ref={containerRef} className={className}>
      {children}
    </div>
  );
};

// Keyboard Navigation Component
export const KeyboardNavigable: React.FC<{
  children: React.ReactNode;
  onEscape?: () => void;
  onEnter?: () => void;
  onArrowUp?: () => void;
  onArrowDown?: () => void;
  onArrowLeft?: () => void;
  onArrowRight?: () => void;
  onHome?: () => void;
  onEnd?: () => void;
  className?: string;
}> = ({ 
  children, 
  onEscape, 
  onEnter, 
  onArrowUp, 
  onArrowDown, 
  onArrowLeft, 
  onArrowRight, 
  onHome, 
  onEnd,
  className = '' 
}) => {
  const handleKeyDown = useCallback((event: React.KeyboardEvent) => {
    switch (event.key) {
      case 'Escape':
        onEscape?.();
        break;
      case 'Enter':
        onEnter?.();
        break;
      case 'ArrowUp':
        event.preventDefault();
        onArrowUp?.();
        break;
      case 'ArrowDown':
        event.preventDefault();
        onArrowDown?.();
        break;
      case 'ArrowLeft':
        onArrowLeft?.();
        break;
      case 'ArrowRight':
        onArrowRight?.();
        break;
      case 'Home':
        event.preventDefault();
        onHome?.();
        break;
      case 'End':
        event.preventDefault();
        onEnd?.();
        break;
    }
  }, [onEscape, onEnter, onArrowUp, onArrowDown, onArrowLeft, onArrowRight, onHome, onEnd]);

  return (
    <div onKeyDown={handleKeyDown} className={className}>
      {children}
    </div>
  );
};

// Accessibility Context
interface AccessibilityContextType {
  prefersReducedMotion: boolean;
  prefersHighContrast: boolean;
  announceToScreenReader: (message: string, priority?: 'polite' | 'assertive') => void;
  announceError: (message: string) => void;
  announceSuccess: (message: string) => void;
  announceLoading: (message?: string) => void;
  announceLoadingComplete: (message?: string) => void;
}

const AccessibilityContext = createContext<AccessibilityContextType | undefined>(undefined);

// Accessibility Provider
export const AccessibilityProvider: React.FC<{
  children: React.ReactNode;
}> = ({ children }) => {
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);
  const [prefersHighContrast, setPrefersHighContrast] = useState(false);
  const [liveMessage, setLiveMessage] = useState('');
  const [liveRegion, setLiveRegion] = useState<'polite' | 'assertive'>('polite');

  // Initialize media query listeners
  useEffect(() => {
    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    const contrastQuery = window.matchMedia('(prefers-contrast: high)');

    setPrefersReducedMotion(motionQuery.matches);
    setPrefersHighContrast(contrastQuery.matches);

    const handleMotionChange = (e: MediaQueryListEvent) => {
      setPrefersReducedMotion(e.matches);
    };

    const handleContrastChange = (e: MediaQueryListEvent) => {
      setPrefersHighContrast(e.matches);
    };

    motionQuery.addEventListener('change', handleMotionChange);
    contrastQuery.addEventListener('change', handleContrastChange);

    return () => {
      motionQuery.removeEventListener('change', handleMotionChange);
      contrastQuery.removeEventListener('change', handleContrastChange);
    };
  }, []);

  const announceToScreenReader = useCallback((message: string, priority: 'polite' | 'assertive' = 'polite') => {
    setLiveMessage(''); // Clear first
    setLiveRegion(priority);
    
    setTimeout(() => {
      setLiveMessage(message);
    }, 100);

    // Clear after announcement
    setTimeout(() => {
      setLiveMessage('');
    }, 1000);
  }, []);

  const announceError = useCallback((message: string) => {
    announceToScreenReader(`Error: ${message}`, 'assertive');
  }, [announceToScreenReader]);

  const announceSuccess = useCallback((message: string) => {
    announceToScreenReader(`Success: ${message}`, 'polite');
  }, [announceToScreenReader]);

  const announceLoading = useCallback((message: string = 'Loading, please wait') => {
    announceToScreenReader(message, 'polite');
  }, [announceToScreenReader]);

  const announceLoadingComplete = useCallback((message: string = 'Loading complete') => {
    announceToScreenReader(message, 'polite');
  }, [announceToScreenReader]);

  const contextValue: AccessibilityContextType = {
    prefersReducedMotion,
    prefersHighContrast,
    announceToScreenReader,
    announceError,
    announceSuccess,
    announceLoading,
    announceLoadingComplete,
  };

  return (
    <AccessibilityContext.Provider value={contextValue}>
      {children}
      <AriaLiveRegion message={liveMessage} level={liveRegion} />
    </AccessibilityContext.Provider>
  );
};

// Hook to use accessibility context
export const useAccessibility = () => {
  const context = useContext(AccessibilityContext);
  if (context === undefined) {
    throw new Error('useAccessibility must be used within an AccessibilityProvider');
  }
  return context;
};

// Utility functions (moved from accessibility.ts)
const focusableSelectors = [
  'a[href]',
  'button:not([disabled])',
  'textarea:not([disabled])',
  'input:not([disabled])',
  'select:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
  '[contenteditable="true"]',
].join(', ');

export const getFocusableElements = (container: HTMLElement): HTMLElement[] => {
  return Array.from(container.querySelectorAll(focusableSelectors));
};

export const trapFocus = (container: HTMLElement, event: KeyboardEvent): void => {
  const focusableElements = getFocusableElements(container);
  if (focusableElements.length === 0) return;

  const firstElement = focusableElements[0];
  const lastElement = focusableElements[focusableElements.length - 1];
  
  if (event.key === 'Tab') {
    if (event.shiftKey) {
      // Shift + Tab (moving backwards)
      if (document.activeElement === firstElement) {
        event.preventDefault();
        lastElement.focus();
      }
    } else {
      // Tab (moving forwards)
      if (document.activeElement === lastElement) {
        event.preventDefault();
        firstElement.focus();
      }
    }
  }
};

export const generateId = (prefix: string = 'id'): string => {
  return `${prefix}-${Math.random().toString(36).substr(2, 9)}`;
};

// ARIA attributes builder
export class AriaAttributesBuilder {
  private attributes: Record<string, string | boolean | number> = {};

  label(text: string): this {
    this.attributes['aria-label'] = text;
    return this;
  }

  labelledBy(id: string): this {
    this.attributes['aria-labelledby'] = id;
    return this;
  }

  describedBy(id: string): this {
    this.attributes['aria-describedby'] = id;
    return this;
  }

  role(role: string): this {
    this.attributes['role'] = role;
    return this;
  }

  expanded(expanded: boolean): this {
    this.attributes['aria-expanded'] = expanded;
    return this;
  }

  invalid(invalid: boolean): this {
    this.attributes['aria-invalid'] = invalid;
    return this;
  }

  required(required: boolean): this {
    this.attributes['aria-required'] = required;
    return this;
  }

  describedByError(hasError: boolean, errorId: string): this {
    if (hasError) {
      this.attributes['aria-describedby'] = errorId;
      this.attributes['aria-invalid'] = true;
    }
    return this;
  }

  build(): Record<string, string | boolean | number> {
    return { ...this.attributes };
  }

  static create(): AriaAttributesBuilder {
    return new AriaAttributesBuilder();
  }
}

export const createAriaAttributes = AriaAttributesBuilder.create;

// Enhanced Input Component with Accessibility
export const AccessibleInput = React.forwardRef<
  HTMLInputElement,
  React.InputHTMLAttributes<HTMLInputElement> & {
    label: string;
    error?: string;
    helpText?: string;
    showLabel?: boolean;
    isRequired?: boolean;
  }
>(({ 
  label, 
  error, 
  helpText, 
  showLabel = true, 
  isRequired = false,
  className = '', 
  id,
  ...props 
}, ref) => {
  const inputId = id || generateId('input');
  const errorId = generateId('error');
  const helpId = generateId('help');

  const ariaAttributes = createAriaAttributes()
    .required(isRequired)
    .invalid(!!error)
    .build();

  const describedByIds = [
    error ? errorId : null,
    helpText ? helpId : null,
  ].filter(Boolean).join(' ');

  return (
    <div className="space-y-1">
      {showLabel && (
        <label 
          htmlFor={inputId}
          className={`block text-sm font-medium ${error ? 'text-red-700' : 'text-gray-700'}`}
        >
          {label}
          {isRequired && <span aria-label="required" className="text-red-500 ml-1">*</span>}
        </label>
      )}
      
      <input
        ref={ref}
        id={inputId}
        className={`
          w-full px-3 py-2 border rounded-md shadow-sm transition-colors
          focus:outline-none focus:ring-2 focus:ring-offset-2
          ${error 
            ? 'border-red-300 bg-red-50 focus:border-red-500 focus:ring-red-500' 
            : 'border-gray-300 bg-white focus:border-blue-500 focus:ring-blue-500'
          }
          ${className}
        `.trim()}
        aria-describedby={describedByIds || undefined}
        {...ariaAttributes}
        {...props}
      />

      {helpText && !error && (
        <p id={helpId} className="text-sm text-gray-600">
          {helpText}
        </p>
      )}

      {error && (
        <p 
          id={errorId} 
          className="text-sm text-red-600 flex items-center"
          role="alert"
          aria-live="polite"
        >
          <span className="sr-only">Error: </span>
          {error}
        </p>
      )}
    </div>
  );
});

AccessibleInput.displayName = 'AccessibleInput';

// Enhanced Button Component with Accessibility
export const AccessibleButton = React.forwardRef<
  HTMLButtonElement,
  React.ButtonHTMLAttributes<HTMLButtonElement> & {
    variant?: 'primary' | 'secondary' | 'danger';
    size?: 'sm' | 'md' | 'lg';
    loading?: boolean;
    loadingText?: string;
    fullWidth?: boolean;
  }
>(({ 
  variant = 'primary', 
  size = 'md', 
  loading = false, 
  loadingText = 'Loading...', 
  fullWidth = false,
  children, 
  disabled, 
  className = '', 
  ...props 
}, ref) => {
  const baseClasses = `
    inline-flex items-center justify-center font-medium rounded-md
    focus:outline-none focus:ring-2 focus:ring-offset-2
    transition-colors disabled:opacity-50 disabled:cursor-not-allowed
  `;

  const variantClasses = {
    primary: 'bg-blue-600 text-white hover:bg-blue-700 focus:ring-blue-500',
    secondary: 'bg-gray-200 text-gray-900 hover:bg-gray-300 focus:ring-gray-500',
    danger: 'bg-red-600 text-white hover:bg-red-700 focus:ring-red-500',
  };

  const sizeClasses = {
    sm: 'px-3 py-1.5 text-sm',
    md: 'px-4 py-2 text-base',
    lg: 'px-6 py-3 text-lg',
  };

  const isDisabled = disabled || loading;

  return (
    <button
      ref={ref}
      disabled={isDisabled}
      aria-disabled={isDisabled}
      className={`
        ${baseClasses}
        ${variantClasses[variant]}
        ${sizeClasses[size]}
        ${fullWidth ? 'w-full' : ''}
        ${className}
      `.trim()}
      {...props}
    >
      {loading && (
        <>
          <svg 
            className="animate-spin -ml-1 mr-2 h-4 w-4" 
            xmlns="http://www.w3.org/2000/svg" 
            fill="none" 
            viewBox="0 0 24 24"
            aria-hidden="true"
          >
            <circle 
              className="opacity-25" 
              cx="12" 
              cy="12" 
              r="10" 
              stroke="currentColor" 
              strokeWidth="4"
            />
            <path 
              className="opacity-75" 
              fill="currentColor" 
              d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
            />
          </svg>
          <ScreenReaderOnly>{loadingText}</ScreenReaderOnly>
        </>
      )}
      <span aria-hidden={loading}>{children}</span>
    </button>
  );
});

AccessibleButton.displayName = 'AccessibleButton';
