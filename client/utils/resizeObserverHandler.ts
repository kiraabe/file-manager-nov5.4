/**
 * ResizeObserver Error Handler Utility
 *
 * This utility provides enhanced ResizeObserver error handling and performance optimizations
 * to prevent the common "ResizeObserver loop completed with undelivered notifications" error.
 */

import React from 'react';

// Debounce utility for resize callbacks
export function debounce<T extends (...args: any[]) => any>(
  func: T,
  wait: number
): (...args: Parameters<T>) => void {
  let timeout: NodeJS.Timeout | null = null;
  
  return (...args: Parameters<T>) => {
    if (timeout) {
      clearTimeout(timeout);
    }
    
    timeout = setTimeout(() => {
      func(...args);
    }, wait);
  };
}

// Enhanced ResizeObserver that handles errors gracefully
export class SafeResizeObserver {
  private observer: ResizeObserver;
  private isActive = true;

  constructor(
    callback: ResizeObserverCallback,
    options: { debounceMs?: number } = {}
  ) {
    const { debounceMs = 16 } = options; // Default to ~60fps

    const safeCallback: ResizeObserverCallback = debounce((entries, observer) => {
      if (!this.isActive) return;

      try {
        // Use requestAnimationFrame to ensure DOM is ready
        requestAnimationFrame(() => {
          if (!this.isActive) return;
          callback(entries, observer);
        });
      } catch (error) {
        if (error instanceof Error && error.message.includes('ResizeObserver loop')) {
          // Silently handle ResizeObserver loop errors
          console.debug('ResizeObserver loop detected and handled gracefully');
          return;
        }
        // Re-throw other errors
        console.error('ResizeObserver error:', error);
      }
    }, debounceMs);

    this.observer = new ResizeObserver(safeCallback);
  }

  observe(target: Element, options?: ResizeObserverOptions): void {
    if (!this.isActive) return;
    
    try {
      this.observer.observe(target, options);
    } catch (error) {
      console.warn('Failed to observe element:', error);
    }
  }

  unobserve(target: Element): void {
    try {
      this.observer.unobserve(target);
    } catch (error) {
      console.warn('Failed to unobserve element:', error);
    }
  }

  disconnect(): void {
    this.isActive = false;
    try {
      this.observer.disconnect();
    } catch (error) {
      console.warn('Failed to disconnect ResizeObserver:', error);
    }
  }
}

// React hook for safe ResizeObserver usage
export function useSafeResizeObserver(
  callback: ResizeObserverCallback,
  deps: React.DependencyList = [],
  options: { debounceMs?: number } = {}
) {
  const observerRef = React.useRef<SafeResizeObserver | null>(null);

  React.useEffect(() => {
    // Clean up previous observer
    if (observerRef.current) {
      observerRef.current.disconnect();
    }

    // Create new observer
    observerRef.current = new SafeResizeObserver(callback, options);

    return () => {
      if (observerRef.current) {
        observerRef.current.disconnect();
      }
    };
  }, deps);

  return observerRef.current;
}

// Global error suppression for ResizeObserver
export function setupResizeObserverErrorSuppression(): void {
  // Suppress console errors
  const originalConsoleError = console.error;
  console.error = (...args) => {
    if (args[0] && typeof args[0] === 'string' && 
        args[0].includes('ResizeObserver loop completed with undelivered notifications')) {
      return; // Silently ignore
    }
    originalConsoleError.apply(console, args);
  };

  // Handle window errors
  window.addEventListener('error', (event) => {
    if (event.message && event.message.includes('ResizeObserver loop completed with undelivered notifications')) {
      event.preventDefault();
      event.stopPropagation();
      return false;
    }
  });

  // Handle unhandled promise rejections
  window.addEventListener('unhandledrejection', (event) => {
    if (event.reason && typeof event.reason === 'string' && 
        event.reason.includes('ResizeObserver loop completed with undelivered notifications')) {
      event.preventDefault();
      return false;
    }
  });
}

// Initialize error suppression immediately
if (typeof window !== 'undefined') {
  setupResizeObserverErrorSuppression();
}
