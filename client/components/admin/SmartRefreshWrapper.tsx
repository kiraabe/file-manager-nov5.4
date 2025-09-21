import React, {
  useEffect,
  useRef,
  useState,
  useCallback,
  ReactNode,
} from "react";
import {
  useAutoRefresh,
  useRefreshSubscription,
  DataDomain,
  RefreshTrigger,
} from "@/context/AutoRefreshContext";

interface SmartRefreshWrapperProps {
  children: ReactNode;
  domains: DataDomain[];
  triggers?: RefreshTrigger[];
  refreshOnMount?: boolean;
  refreshOnVisible?: boolean;
  refreshOnFocus?: boolean;
  debounceMs?: number;
  className?: string;
}

export const SmartRefreshWrapper: React.FC<SmartRefreshWrapperProps> = ({
  children,
  domains,
  triggers = ["record_update", "record_create", "record_delete"],
  refreshOnMount = true,
  refreshOnVisible = true,
  refreshOnFocus = true,
  debounceMs = 1000,
  className,
}) => {
  const { refresh } = useAutoRefresh();
  const [isVisible, setIsVisible] = useState(false);
  const [hasFocus, setHasFocus] = useState(true);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const lastRefreshRef = useRef<number>(0);

  // Debounced refresh function
  const debouncedRefresh = useCallback(
    (() => {
      let timeoutId: NodeJS.Timeout;
      return () => {
        clearTimeout(timeoutId);
        timeoutId = setTimeout(() => {
          const now = Date.now();
          if (now - lastRefreshRef.current > debounceMs) {
            lastRefreshRef.current = now;
            refresh(domains, { silent: true, background: true });
          }
        }, debounceMs);
      };
    })(),
    [refresh, domains, debounceMs],
  );

  // Intersection Observer for visibility detection
  useEffect(() => {
    if (!refreshOnVisible || !wrapperRef.current) return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        const wasVisible = isVisible;
        const nowVisible = entry.isIntersecting;

        setIsVisible(nowVisible);

        // Refresh when becoming visible
        if (!wasVisible && nowVisible) {
          debouncedRefresh();
        }
      },
      {
        threshold: 0.1,
        rootMargin: "50px",
      },
    );

    observer.observe(wrapperRef.current);

    return () => observer.disconnect();
  }, [refreshOnVisible, isVisible, debouncedRefresh]);

  // Window focus detection
  useEffect(() => {
    if (!refreshOnFocus) return;

    const handleFocus = () => {
      const wasFocused = hasFocus;
      setHasFocus(true);

      // Refresh when regaining focus
      if (!wasFocused && isVisible) {
        debouncedRefresh();
      }
    };

    const handleBlur = () => {
      setHasFocus(false);
    };

    window.addEventListener("focus", handleFocus);
    window.addEventListener("blur", handleBlur);

    return () => {
      window.removeEventListener("focus", handleFocus);
      window.removeEventListener("blur", handleBlur);
    };
  }, [refreshOnFocus, hasFocus, isVisible, debouncedRefresh]);

  // Mount refresh
  useEffect(() => {
    if (refreshOnMount) {
      debouncedRefresh();
    }
  }, [refreshOnMount, debouncedRefresh]);

  // Subscribe to refresh events
  useRefreshSubscription(
    triggers,
    domains,
    useCallback(() => {
      if (isVisible) {
        debouncedRefresh();
      }
    }, [isVisible, debouncedRefresh]),
    [isVisible],
  );

  return (
    <div ref={wrapperRef} className={className}>
      {children}
    </div>
  );
};

// Higher-order component version
export const withSmartRefresh = <P extends object>(
  Component: React.ComponentType<P>,
  options: Omit<SmartRefreshWrapperProps, "children" | "className">,
) => {
  return React.forwardRef<any, P & { className?: string }>((props, ref) => (
    <SmartRefreshWrapper {...options} className={props.className}>
      <Component {...props} ref={ref} />
    </SmartRefreshWrapper>
  ));
};

// Hook version for functional components
export const useSmartRefresh = (
  domains: DataDomain[],
  options: {
    triggers?: RefreshTrigger[];
    refreshOnMount?: boolean;
    refreshOnVisible?: boolean;
    refreshOnFocus?: boolean;
    debounceMs?: number;
  } = {},
) => {
  const {
    triggers = ["record_update", "record_create", "record_delete"],
    refreshOnMount = true,
    refreshOnVisible = true,
    refreshOnFocus = true,
    debounceMs = 1000,
  } = options;

  const { refresh } = useAutoRefresh();
  const [isVisible, setIsVisible] = useState(false);
  const [hasFocus, setHasFocus] = useState(true);
  const elementRef = useRef<HTMLElement>(null);
  const lastRefreshRef = useRef<number>(0);

  // Debounced refresh function
  const debouncedRefresh = useCallback(
    (() => {
      let timeoutId: NodeJS.Timeout;
      return () => {
        clearTimeout(timeoutId);
        timeoutId = setTimeout(() => {
          const now = Date.now();
          if (now - lastRefreshRef.current > debounceMs) {
            lastRefreshRef.current = now;
            refresh(domains, { silent: true, background: true });
          }
        }, debounceMs);
      };
    })(),
    [refresh, domains, debounceMs],
  );

  // Visibility tracking
  useEffect(() => {
    if (!refreshOnVisible || !elementRef.current) return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        const wasVisible = isVisible;
        const nowVisible = entry.isIntersecting;

        setIsVisible(nowVisible);

        if (!wasVisible && nowVisible) {
          debouncedRefresh();
        }
      },
      { threshold: 0.1, rootMargin: "50px" },
    );

    observer.observe(elementRef.current);
    return () => observer.disconnect();
  }, [refreshOnVisible, isVisible, debouncedRefresh]);

  // Focus tracking
  useEffect(() => {
    if (!refreshOnFocus) return;

    const handleFocus = () => {
      const wasFocused = hasFocus;
      setHasFocus(true);
      if (!wasFocused && isVisible) {
        debouncedRefresh();
      }
    };

    const handleBlur = () => setHasFocus(false);

    window.addEventListener("focus", handleFocus);
    window.addEventListener("blur", handleBlur);

    return () => {
      window.removeEventListener("focus", handleFocus);
      window.removeEventListener("blur", handleBlur);
    };
  }, [refreshOnFocus, hasFocus, isVisible, debouncedRefresh]);

  // Mount refresh
  useEffect(() => {
    if (refreshOnMount) {
      debouncedRefresh();
    }
  }, [refreshOnMount, debouncedRefresh]);

  // Event subscription
  useRefreshSubscription(
    triggers,
    domains,
    useCallback(() => {
      if (isVisible) {
        debouncedRefresh();
      }
    }, [isVisible, debouncedRefresh]),
    [isVisible],
  );

  return {
    elementRef,
    isVisible,
    hasFocus,
    refresh: debouncedRefresh,
  };
};
