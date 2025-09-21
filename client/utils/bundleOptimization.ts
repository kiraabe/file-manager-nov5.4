// Modern bundle optimization utilities

import { lazy, ComponentType } from "react";

// Dynamic import with error boundary and retry logic
export const createLazyComponent = <T extends ComponentType<any>>(
  importFunc: () => Promise<{ default: T }>,
  retries: number = 3,
): ComponentType<any> => {
  return lazy(() => {
    return new Promise<{ default: T }>((resolve, reject) => {
      let attempts = 0;

      const tryImport = async () => {
        try {
          attempts++;
          const module = await importFunc();
          resolve(module);
        } catch (error) {
          console.error(`Dynamic import failed (attempt ${attempts}):`, error);

          if (attempts < retries) {
            // Exponential backoff
            const delay = Math.pow(2, attempts) * 1000;
            setTimeout(tryImport, delay);
          } else {
            reject(error);
          }
        }
      };

      tryImport();
    });
  });
};

// Preload critical components
export const preloadComponent = (importFunc: () => Promise<any>) => {
  if (typeof window !== "undefined") {
    // Use requestIdleCallback for better performance
    const preload = () => {
      importFunc().catch((error) => {
        console.warn("Component preload failed:", error);
      });
    };

    if ("requestIdleCallback" in window) {
      requestIdleCallback(preload);
    } else {
      setTimeout(preload, 100);
    }
  }
};

// Resource hints for better loading
export const addResourceHints = () => {
  if (typeof document === "undefined") return;

  const hints = [
    // DNS prefetch for external resources
    {
      rel: "dns-prefetch",
      href: "https://www.google.com",
    },
    {
      rel: "dns-prefetch",
      href: "https://cdn.builder.io",
    },
    // Preconnect for critical resources
    {
      rel: "preconnect",
      href: "https://cdn.builder.io",
    },
  ];

  hints.forEach((hint) => {
    const existing = document.querySelector(
      `link[rel="${hint.rel}"][href="${hint.href}"]`,
    );
    if (!existing) {
      const link = document.createElement("link");
      link.rel = hint.rel;
      link.href = hint.href;
      document.head.appendChild(link);
    }
  });
};

// Web Workers for heavy computations
export const createWebWorker = (workerScript: string) => {
  if (typeof Worker === "undefined") {
    console.warn("Web Workers not supported");
    return null;
  }

  try {
    const worker = new Worker(workerScript);
    return worker;
  } catch (error) {
    console.error("Failed to create Web Worker:", error);
    return null;
  }
};

// Service Worker registration
export const registerServiceWorker = async () => {
  if ("serviceWorker" in navigator && process.env.NODE_ENV === "production") {
    try {
      const registration = await navigator.serviceWorker.register("/sw.js");
      console.log("Service Worker registered successfully:", registration);
      return registration;
    } catch (error) {
      console.error("Service Worker registration failed:", error);
      return null;
    }
  }
  return null;
};

// Critical CSS extraction
export const extractCriticalCSS = () => {
  if (typeof document === "undefined") return;

  // Mark non-critical CSS for lazy loading
  const stylesheets = document.querySelectorAll(
    'link[rel="stylesheet"]:not([data-critical])',
  );

  stylesheets.forEach((stylesheet) => {
    const link = stylesheet as HTMLLinkElement;
    link.media = "print";
    link.onload = () => {
      link.media = "all";
    };
  });
};

// Image optimization utilities
export const optimizeImage = (
  src: string,
  options: {
    width?: number;
    height?: number;
    quality?: number;
    format?: "webp" | "avif" | "auto";
  } = {},
) => {
  const { width, height, quality = 80, format = "auto" } = options;

  // Builder.io image optimization
  if (src.includes("cdn.builder.io")) {
    const url = new URL(src);
    if (width) url.searchParams.set("width", width.toString());
    if (height) url.searchParams.set("height", height.toString());
    url.searchParams.set("quality", quality.toString());
    if (format !== "auto") url.searchParams.set("format", format);
    return url.toString();
  }

  return src;
};

// Intersection Observer for lazy loading
export const createIntersectionObserver = (
  callback: IntersectionObserverCallback,
  options: IntersectionObserverInit = {},
) => {
  if (typeof IntersectionObserver === "undefined") {
    console.warn("Intersection Observer not supported");
    return null;
  }

  const defaultOptions: IntersectionObserverInit = {
    root: null,
    rootMargin: "50px",
    threshold: 0.1,
    ...options,
  };

  return new IntersectionObserver(callback, defaultOptions);
};

// Memory management utilities
export const cleanupMemory = () => {
  // Force garbage collection in development
  if (process.env.NODE_ENV === "development" && "gc" in window) {
    (window as any).gc();
  }

  // Clear any cached data that's no longer needed
  if ("caches" in window) {
    caches.keys().then((names) => {
      names.forEach((name) => {
        if (name.includes("old") || name.includes("temp")) {
          caches.delete(name);
        }
      });
    });
  }
};

// Performance monitoring
export const measurePerformance = (name: string, fn: () => void) => {
  if (typeof performance === "undefined") {
    fn();
    return;
  }

  const start = performance.now();
  fn();
  const end = performance.now();
  const duration = end - start;

  console.log(`Performance [${name}]: ${duration.toFixed(2)}ms`);

  // Send to analytics in production
  if (process.env.NODE_ENV === "production") {
    // Could integrate with analytics service
    console.debug("Performance metric:", { name, duration });
  }
};

// Bundle analyzer helper
export const analyzeBundle = () => {
  if (process.env.NODE_ENV === "development") {
    import("webpack-bundle-analyzer").then(({ BundleAnalyzerPlugin }) => {
      console.log("Bundle analyzer available");
    });
  }
};

// Code splitting by route
export const createRouteComponent = (importFunc: () => Promise<any>) => {
  return createLazyComponent(importFunc);
};

// Feature detection for progressive enhancement
export const getFeatureSupport = () => {
  return {
    webp: (() => {
      const canvas = document.createElement("canvas");
      return canvas.toDataURL("image/webp").indexOf("data:image/webp") === 0;
    })(),
    avif: (() => {
      const canvas = document.createElement("canvas");
      return canvas.toDataURL("image/avif").indexOf("data:image/avif") === 0;
    })(),
    intersectionObserver: "IntersectionObserver" in window,
    serviceWorker: "serviceWorker" in navigator,
    webWorkers: "Worker" in window,
    localStorage: (() => {
      try {
        localStorage.setItem("test", "test");
        localStorage.removeItem("test");
        return true;
      } catch {
        return false;
      }
    })(),
    indexedDB: "indexedDB" in window,
    requestIdleCallback: "requestIdleCallback" in window,
  };
};

// Initialize optimizations
export const initializeOptimizations = () => {
  addResourceHints();
  extractCriticalCSS();
  registerServiceWorker();

  // Preload critical components
  preloadComponent(() => import("@/components/auth/ForgotPasswordDialog"));
  preloadComponent(
    () => import("@/components/ui/MaintenanceNotificationDialog"),
  );

  // Set up performance monitoring
  if ("PerformanceObserver" in window) {
    const observer = new PerformanceObserver((list) => {
      list.getEntries().forEach((entry) => {
        if (entry.entryType === "largest-contentful-paint") {
          console.log("LCP:", entry.startTime);
        }
        if (entry.entryType === "first-input") {
          console.log("FID:", entry.processingStart - entry.startTime);
        }
      });
    });

    observer.observe({
      entryTypes: ["largest-contentful-paint", "first-input"],
    });
  }
};
