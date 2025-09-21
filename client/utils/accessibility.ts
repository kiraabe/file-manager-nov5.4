/**
 * Accessibility utilities for the login system
 * Provides ARIA support, keyboard navigation, and screen reader optimizations
 */

import { useEffect, useRef, useCallback, useState } from 'react';

// ARIA live region types
export type AriaLiveType = 'polite' | 'assertive' | 'off';

// Keyboard event handlers
export interface KeyboardNavigationHandlers {
  onEscape?: () => void;
  onEnter?: () => void;
  onTab?: (event: KeyboardEvent) => void;
  onArrowUp?: () => void;
  onArrowDown?: () => void;
  onArrowLeft?: () => void;
  onArrowRight?: () => void;
  onHome?: () => void;
  onEnd?: () => void;
}

// Focus management utilities
export class FocusManager {
  private static focusableSelectors = [
    'a[href]',
    'button:not([disabled])',
    'textarea:not([disabled])',
    'input:not([disabled])',
    'select:not([disabled])',
    '[tabindex]:not([tabindex="-1"])',
    '[contenteditable="true"]',
  ].join(', ');

  static getFocusableElements(container: HTMLElement): HTMLElement[] {
    return Array.from(container.querySelectorAll(this.focusableSelectors));
  }

  static getFirstFocusableElement(container: HTMLElement): HTMLElement | null {
    const focusable = this.getFocusableElements(container);
    return focusable.length > 0 ? focusable[0] : null;
  }

  static getLastFocusableElement(container: HTMLElement): HTMLElement | null {
    const focusable = this.getFocusableElements(container);
    return focusable.length > 0 ? focusable[focusable.length - 1] : null;
  }

  static trapFocus(container: HTMLElement, event: KeyboardEvent): void {
    const focusableElements = this.getFocusableElements(container);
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
  }

  static focusElement(element: HTMLElement | null, options?: FocusOptions): boolean {
    if (!element) return false;
    
    try {
      element.focus(options);
      return document.activeElement === element;
    } catch (error) {
      console.warn('Failed to focus element:', error);
      return false;
    }
  }

  static restoreFocus(previousActiveElement: Element | null): void {
    if (previousActiveElement && 'focus' in previousActiveElement) {
      try {
        (previousActiveElement as HTMLElement).focus();
      } catch (error) {
        console.warn('Failed to restore focus:', error);
      }
    }
  }
}

// Screen reader announcer
export class ScreenReaderAnnouncer {
  private static instance: ScreenReaderAnnouncer;
  private politeRegion: HTMLElement;
  private assertiveRegion: HTMLElement;

  private constructor() {
    this.politeRegion = this.createLiveRegion('polite');
    this.assertiveRegion = this.createLiveRegion('assertive');
  }

  static getInstance(): ScreenReaderAnnouncer {
    if (!this.instance) {
      this.instance = new ScreenReaderAnnouncer();
    }
    return this.instance;
  }

  private createLiveRegion(level: 'polite' | 'assertive'): HTMLElement {
    const region = document.createElement('div');
    region.setAttribute('aria-live', level);
    region.setAttribute('aria-atomic', 'true');
    region.setAttribute('aria-relevant', 'text');
    region.style.position = 'absolute';
    region.style.left = '-10000px';
    region.style.width = '1px';
    region.style.height = '1px';
    region.style.overflow = 'hidden';
    document.body.appendChild(region);
    return region;
  }

  announce(message: string, priority: AriaLiveType = 'polite'): void {
    if (!message.trim()) return;

    const region = priority === 'assertive' ? this.assertiveRegion : this.politeRegion;
    
    // Clear previous announcement
    region.textContent = '';
    
    // Add new announcement after a brief delay to ensure it's read
    setTimeout(() => {
      region.textContent = message;
    }, 100);

    // Clear after announcement to avoid repetition
    setTimeout(() => {
      region.textContent = '';
    }, 1000);
  }

  announceError(message: string): void {
    this.announce(`Error: ${message}`, 'assertive');
  }

  announceSuccess(message: string): void {
    this.announce(`Success: ${message}`, 'polite');
  }

  announceLoading(message: string = 'Loading, please wait'): void {
    this.announce(message, 'polite');
  }

  announceLoadingComplete(message: string = 'Loading complete'): void {
    this.announce(message, 'polite');
  }
}

// Reduced motion utilities
export class MotionPreferences {
  static prefersReducedMotion(): boolean {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  static respectMotionPreferences<T>(
    normalValue: T,
    reducedValue: T
  ): T {
    return this.prefersReducedMotion() ? reducedValue : normalValue;
  }

  static getAnimationDuration(normalDuration: number): number {
    return this.prefersReducedMotion() ? 0 : normalDuration;
  }
}

// High contrast mode detection
export class ContrastPreferences {
  static prefersHighContrast(): boolean {
    return window.matchMedia('(prefers-contrast: high)').matches;
  }

  static getContrastAwareStyles(
    normalStyles: Record<string, string>,
    highContrastStyles: Record<string, string>
  ): Record<string, string> {
    return this.prefersHighContrast() ? { ...normalStyles, ...highContrastStyles } : normalStyles;
  }
}

// React hooks for accessibility

export const useScreenReader = () => {
  const announcer = ScreenReaderAnnouncer.getInstance();

  const announce = useCallback((message: string, priority?: AriaLiveType) => {
    announcer.announce(message, priority);
  }, [announcer]);

  const announceError = useCallback((message: string) => {
    announcer.announceError(message);
  }, [announcer]);

  const announceSuccess = useCallback((message: string) => {
    announcer.announceSuccess(message);
  }, [announcer]);

  const announceLoading = useCallback((message?: string) => {
    announcer.announceLoading(message);
  }, [announcer]);

  const announceLoadingComplete = useCallback((message?: string) => {
    announcer.announceLoadingComplete(message);
  }, [announcer]);

  return {
    announce,
    announceError,
    announceSuccess,
    announceLoading,
    announceLoadingComplete,
  };
};

export const useFocusManager = () => {
  const containerRef = useRef<HTMLElement>(null);

  const focusFirst = useCallback(() => {
    if (containerRef.current) {
      const firstElement = FocusManager.getFirstFocusableElement(containerRef.current);
      return FocusManager.focusElement(firstElement);
    }
    return false;
  }, []);

  const focusLast = useCallback(() => {
    if (containerRef.current) {
      const lastElement = FocusManager.getLastFocusableElement(containerRef.current);
      return FocusManager.focusElement(lastElement);
    }
    return false;
  }, []);

  const trapFocus = useCallback((event: KeyboardEvent) => {
    if (containerRef.current) {
      FocusManager.trapFocus(containerRef.current, event);
    }
  }, []);

  const getFocusableElements = useCallback(() => {
    if (containerRef.current) {
      return FocusManager.getFocusableElements(containerRef.current);
    }
    return [];
  }, []);

  return {
    containerRef,
    focusFirst,
    focusLast,
    trapFocus,
    getFocusableElements,
  };
};

export const useKeyboardNavigation = (handlers: KeyboardNavigationHandlers) => {
  const handleKeyDown = useCallback((event: KeyboardEvent) => {
    switch (event.key) {
      case 'Escape':
        handlers.onEscape?.();
        break;
      case 'Enter':
        handlers.onEnter?.();
        break;
      case 'Tab':
        handlers.onTab?.(event);
        break;
      case 'ArrowUp':
        event.preventDefault();
        handlers.onArrowUp?.();
        break;
      case 'ArrowDown':
        event.preventDefault();
        handlers.onArrowDown?.();
        break;
      case 'ArrowLeft':
        handlers.onArrowLeft?.();
        break;
      case 'ArrowRight':
        handlers.onArrowRight?.();
        break;
      case 'Home':
        event.preventDefault();
        handlers.onHome?.();
        break;
      case 'End':
        event.preventDefault();
        handlers.onEnd?.();
        break;
    }
  }, [handlers]);

  useEffect(() => {
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [handleKeyDown]);

  return { handleKeyDown };
};

export const useFocusTrap = (isActive: boolean) => {
  const { containerRef, trapFocus } = useFocusManager();
  const previousActiveElement = useRef<Element | null>(null);

  useEffect(() => {
    if (isActive) {
      // Store the currently focused element
      previousActiveElement.current = document.activeElement;
      
      // Focus the first element in the container
      setTimeout(() => {
        if (containerRef.current) {
          const firstElement = FocusManager.getFirstFocusableElement(containerRef.current);
          FocusManager.focusElement(firstElement);
        }
      }, 0);

      // Add keyboard event listener for focus trapping
      const handleKeyDown = (event: KeyboardEvent) => {
        if (event.key === 'Tab') {
          trapFocus(event);
        }
      };

      document.addEventListener('keydown', handleKeyDown);

      return () => {
        document.removeEventListener('keydown', handleKeyDown);
        // Restore focus when trap is deactivated
        FocusManager.restoreFocus(previousActiveElement.current);
      };
    }
  }, [isActive, containerRef, trapFocus]);

  return containerRef;
};

export const useAriaLive = () => {
  const [liveMessage, setLiveMessage] = useState('');
  const [liveRegion, setLiveRegion] = useState<AriaLiveType>('polite');
  const timeoutRef = useRef<NodeJS.Timeout>();

  const announceToRegion = useCallback((message: string, region: AriaLiveType = 'polite') => {
    setLiveMessage(''); // Clear first to ensure change is detected
    setLiveRegion(region);
    
    setTimeout(() => {
      setLiveMessage(message);
    }, 100);

    // Clear message after announcement
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
    }
    
    timeoutRef.current = setTimeout(() => {
      setLiveMessage('');
    }, 1000);
  }, []);

  useEffect(() => {
    return () => {
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
      }
    };
  }, []);

  return {
    liveMessage,
    liveRegion,
    announceToRegion,
  };
};

// Accessibility preferences hook
export const useAccessibilityPreferences = () => {
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(
    MotionPreferences.prefersReducedMotion()
  );
  const [prefersHighContrast, setPrefersHighContrast] = useState(
    ContrastPreferences.prefersHighContrast()
  );

  useEffect(() => {
    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    const contrastQuery = window.matchMedia('(prefers-contrast: high)');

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

  return {
    prefersReducedMotion,
    prefersHighContrast,
    getAnimationDuration: MotionPreferences.getAnimationDuration,
    getContrastAwareStyles: ContrastPreferences.getContrastAwareStyles,
  };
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

  selected(selected: boolean): this {
    this.attributes['aria-selected'] = selected;
    return this;
  }

  checked(checked: boolean): this {
    this.attributes['aria-checked'] = checked;
    return this;
  }

  disabled(disabled: boolean): this {
    this.attributes['aria-disabled'] = disabled;
    return this;
  }

  hidden(hidden: boolean): this {
    this.attributes['aria-hidden'] = hidden;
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

  live(live: AriaLiveType): this {
    this.attributes['aria-live'] = live;
    return this;
  }

  atomic(atomic: boolean): this {
    this.attributes['aria-atomic'] = atomic;
    return this;
  }

  relevant(relevant: string): this {
    this.attributes['aria-relevant'] = relevant;
    return this;
  }

  controls(id: string): this {
    this.attributes['aria-controls'] = id;
    return this;
  }

  owns(id: string): this {
    this.attributes['aria-owns'] = id;
    return this;
  }

  hasPopup(popup: boolean | 'menu' | 'listbox' | 'tree' | 'grid' | 'dialog'): this {
    this.attributes['aria-haspopup'] = popup;
    return this;
  }

  posInSet(position: number): this {
    this.attributes['aria-posinset'] = position;
    return this;
  }

  setSize(size: number): this {
    this.attributes['aria-setsize'] = size;
    return this;
  }

  level(level: number): this {
    this.attributes['aria-level'] = level;
    return this;
  }

  valueNow(value: number): this {
    this.attributes['aria-valuenow'] = value;
    return this;
  }

  valueMin(min: number): this {
    this.attributes['aria-valuemin'] = min;
    return this;
  }

  valueMax(max: number): this {
    this.attributes['aria-valuemax'] = max;
    return this;
  }

  valueText(text: string): this {
    this.attributes['aria-valuetext'] = text;
    return this;
  }

  build(): Record<string, string | boolean | number> {
    return { ...this.attributes };
  }

  static create(): AriaAttributesBuilder {
    return new AriaAttributesBuilder();
  }
}

// Utility functions for common accessibility patterns
export const createAriaAttributes = AriaAttributesBuilder.create;

export const generateId = (prefix: string = 'id'): string => {
  return `${prefix}-${Math.random().toString(36).substr(2, 9)}`;
};

export const announceToScreenReader = (message: string, priority?: AriaLiveType): void => {
  ScreenReaderAnnouncer.getInstance().announce(message, priority);
};

export const announceError = (message: string): void => {
  ScreenReaderAnnouncer.getInstance().announceError(message);
};

export const announceSuccess = (message: string): void => {
  ScreenReaderAnnouncer.getInstance().announceSuccess(message);
};
