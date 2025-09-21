/**
 * Chart.js Optimizations
 * 
 * Global optimizations for Chart.js to prevent ResizeObserver issues
 * and improve performance across all chart components.
 */

// Patch Chart.js ResizeObserver usage
if (typeof window !== 'undefined') {
  // Store original ResizeObserver
  const OriginalResizeObserver = window.ResizeObserver;

  // Create a patched version for Chart.js
  window.ResizeObserver = class PatchedResizeObserver extends OriginalResizeObserver {
    constructor(callback: ResizeObserverCallback) {
      // Wrap callback to handle errors gracefully
      const wrappedCallback: ResizeObserverCallback = (entries, observer) => {
        try {
          // Use requestAnimationFrame to prevent loop issues
          requestAnimationFrame(() => {
            try {
              callback(entries, observer);
            } catch (error) {
              // Silently handle Chart.js resize errors
              if (error instanceof Error && 
                  (error.message.includes('ResizeObserver loop') || 
                   error.message.includes('chart'))) {
                console.debug('Chart resize error handled gracefully');
                return;
              }
              // Re-throw non-Chart.js errors
              throw error;
            }
          });
        } catch (error) {
          // Handle any outer errors
          if (error instanceof Error && error.message.includes('ResizeObserver loop')) {
            console.debug('ResizeObserver loop handled in Chart.js patch');
            return;
          }
          console.warn('Unexpected ResizeObserver error:', error);
        }
      };

      super(wrappedCallback);
    }
  };

  // Chart.js specific optimizations
  const optimizeChartJS = () => {
    // Check if Chart.js is available
    if (typeof window !== 'undefined' && (window as any).Chart) {
      const Chart = (window as any).Chart;
      
      // Global defaults for performance
      Chart.defaults.responsive = true;
      Chart.defaults.maintainAspectRatio = false;
      
      // Optimize animations
      Chart.defaults.animation = {
        duration: 300,
        easing: 'easeOutQuart',
      };

      // Optimize interactions
      Chart.defaults.interaction = {
        intersect: false,
        mode: 'index',
      };

      // Optimize scales
      Chart.defaults.scales = {
        ...Chart.defaults.scales,
        x: {
          ...Chart.defaults.scales?.x,
          grid: {
            display: true,
            drawBorder: false,
          },
        },
        y: {
          ...Chart.defaults.scales?.y,
          beginAtZero: true,
          grid: {
            display: true,
            drawBorder: false,
          },
        },
      };

      // Optimize plugins
      Chart.defaults.plugins = {
        ...Chart.defaults.plugins,
        legend: {
          display: true,
          position: 'top',
          labels: {
            usePointStyle: true,
            padding: 15,
          },
        },
        tooltip: {
          enabled: true,
          mode: 'index',
          intersect: false,
          backgroundColor: 'rgba(0, 0, 0, 0.8)',
          titleColor: 'white',
          bodyColor: 'white',
          borderColor: 'rgba(255, 255, 255, 0.1)',
          borderWidth: 1,
        },
      };

      console.debug('Chart.js optimizations applied');
    }
  };

  // Apply optimizations when Chart.js is loaded
  if ((window as any).Chart) {
    optimizeChartJS();
  } else {
    // Wait for Chart.js to load
    const checkForChart = () => {
      if ((window as any).Chart) {
        optimizeChartJS();
      } else {
        setTimeout(checkForChart, 100);
      }
    };
    setTimeout(checkForChart, 100);
  }

  // Additional ResizeObserver error suppression for Chart.js
  const originalAddEventListener = Element.prototype.addEventListener;
  Element.prototype.addEventListener = function(type, listener, options) {
    if (type === 'resize' && typeof listener === 'function') {
      // Wrap resize listeners with error handling
      const wrappedListener = function(event: Event) {
        try {
          return (listener as EventListener).call(this, event);
        } catch (error) {
          if (error instanceof Error && error.message.includes('ResizeObserver loop')) {
            console.debug('Resize event error handled gracefully');
            return;
          }
          throw error;
        }
      };
      return originalAddEventListener.call(this, type, wrappedListener, options);
    }
    return originalAddEventListener.call(this, type, listener, options);
  };
}

export default {};
