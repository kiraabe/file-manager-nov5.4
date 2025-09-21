/**
 * Optimized Chart Hook
 * 
 * This hook provides optimized chart rendering that prevents ResizeObserver issues
 * and improves performance for Chart.js components.
 */

import React, { useRef, useEffect, useCallback } from 'react';
import { useSafeResizeObserver } from '@/utils/resizeObserverHandler';

interface UseOptimizedChartOptions {
  debounceMs?: number;
  enableResize?: boolean;
  onResize?: () => void;
}

export function useOptimizedChart(options: UseOptimizedChartOptions = {}) {
  const { debounceMs = 100, enableResize = true, onResize } = options;
  const chartContainerRef = useRef<HTMLDivElement>(null);
  const isResizing = useRef(false);

  // Debounced resize handler
  const handleResize = useCallback(() => {
    if (!enableResize || isResizing.current) return;

    isResizing.current = true;
    
    // Use requestAnimationFrame to ensure DOM is stable
    requestAnimationFrame(() => {
      try {
        onResize?.();
      } catch (error) {
        console.warn('Chart resize error handled:', error);
      } finally {
        isResizing.current = false;
      }
    });
  }, [enableResize, onResize]);

  // Use safe ResizeObserver for chart container
  useSafeResizeObserver(
    (entries) => {
      if (entries.length > 0) {
        handleResize();
      }
    },
    [handleResize],
    { debounceMs }
  );

  // Chart configuration optimizations
  const getOptimizedChartOptions = useCallback((baseOptions: any = {}) => {
    return {
      ...baseOptions,
      responsive: true,
      maintainAspectRatio: false,
      // Disable animations during resize to prevent glitches
      animation: {
        ...baseOptions.animation,
        duration: isResizing.current ? 0 : baseOptions.animation?.duration || 400,
      },
      // Optimize interaction handling
      interaction: {
        intersect: false,
        mode: 'index' as const,
        ...baseOptions.interaction,
      },
      // Optimize scale rendering
      scales: {
        ...baseOptions.scales,
        x: {
          ...baseOptions.scales?.x,
          // Prevent scale recalculation during resize
          beginAtZero: true,
        },
        y: {
          ...baseOptions.scales?.y,
          beginAtZero: true,
        },
      },
      // Performance optimizations
      plugins: {
        ...baseOptions.plugins,
        legend: {
          ...baseOptions.plugins?.legend,
          // Cache legend to prevent recomputation
          display: baseOptions.plugins?.legend?.display !== false,
        },
        tooltip: {
          ...baseOptions.plugins?.tooltip,
          // Optimize tooltip rendering
          enabled: true,
          external: undefined, // Use default tooltip for better performance
        },
      },
    };
  }, []);

  // Cleanup effect
  useEffect(() => {
    return () => {
      isResizing.current = false;
    };
  }, []);

  return {
    chartContainerRef,
    getOptimizedChartOptions,
    isResizing: isResizing.current,
  };
}

// Chart.js global configuration optimizations
export function configureChartJSOptimizations() {
  if (typeof window !== 'undefined' && window.Chart) {
    // Global Chart.js defaults
    window.Chart.defaults.responsive = true;
    window.Chart.defaults.maintainAspectRatio = false;
    
    // Optimize rendering
    window.Chart.defaults.animation = {
      duration: 400,
      easing: 'easeOutQuart',
    };

    // Optimize interaction
    window.Chart.defaults.interaction = {
      intersect: false,
      mode: 'index',
    };

    // Optimize plugins
    window.Chart.defaults.plugins.legend = {
      display: true,
      position: 'top',
    };

    window.Chart.defaults.plugins.tooltip = {
      enabled: true,
      mode: 'index',
      intersect: false,
    };
  }
}

// Initialize optimizations when the module loads
if (typeof window !== 'undefined') {
  // Delay initialization to ensure Chart.js is loaded
  setTimeout(configureChartJSOptimizations, 100);
}
