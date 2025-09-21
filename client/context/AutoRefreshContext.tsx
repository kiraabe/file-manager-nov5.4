import React, {
  createContext,
  useContext,
  useCallback,
  useEffect,
  useRef,
  useState,
  useMemo,
} from "react";
import { toast } from "sonner";

// Event types that trigger refreshes
export type RefreshTrigger =
  | "dialog_close"
  | "record_update"
  | "record_create"
  | "record_delete"
  | "status_change"
  | "permission_change"
  | "bulk_operation"
  | "file_upload"
  | "settings_change"
  | "manual_refresh"
  | "realtime_update";

// Data domains that can be refreshed
export type DataDomain =
  | "users"
  | "departments"
  | "statistics"
  | "activity_logs"
  | "files"
  | "folders"
  | "permissions"
  | "settings"
  | "notifications"
  | "all";

// Refresh strategy options
export interface RefreshOptions {
  domains?: DataDomain[];
  debounceMs?: number;
  silent?: boolean;
  force?: boolean;
  optimistic?: boolean;
  background?: boolean;
}

// Event subscription system
interface RefreshEvent {
  trigger: RefreshTrigger;
  domains: DataDomain[];
  timestamp: number;
  metadata?: Record<string, any>;
}

interface RefreshSubscription {
  id: string;
  triggers: RefreshTrigger[];
  domains: DataDomain[];
  callback: (event: RefreshEvent) => void | Promise<void>;
  once?: boolean;
}

// Auto-refresh configuration
interface AutoRefreshConfig {
  enabled: boolean;
  intervalMs: number;
  maxRetries: number;
  retryDelayMs: number;
  backgroundRefresh: boolean;
  smartRefresh: boolean; // Only refresh visible data
}

// Refresh state tracking
interface RefreshState {
  isRefreshing: boolean;
  lastRefresh: Date | null;
  errors: Map<DataDomain, string>;
  pendingRefreshes: Set<DataDomain>;
  refreshCounts: Map<DataDomain, number>;
}

interface AutoRefreshContextType {
  // State
  config: AutoRefreshConfig;
  state: RefreshState;

  // Core refresh functions
  refresh: (domains: DataDomain[], options?: RefreshOptions) => Promise<void>;
  refreshAll: (options?: RefreshOptions) => Promise<void>;

  // Event system
  triggerRefresh: (
    trigger: RefreshTrigger,
    domains?: DataDomain[],
    metadata?: Record<string, any>,
  ) => Promise<void>;
  subscribe: (subscription: Omit<RefreshSubscription, "id">) => string;
  unsubscribe: (id: string) => void;

  // Configuration
  updateConfig: (config: Partial<AutoRefreshConfig>) => void;

  // Utilities
  isRefreshing: (domain?: DataDomain) => boolean;
  getLastRefresh: (domain?: DataDomain) => Date | null;
  clearErrors: (domain?: DataDomain) => void;
}

const AutoRefreshContext = createContext<AutoRefreshContextType | undefined>(
  undefined,
);

export const useAutoRefresh = () => {
  const context = useContext(AutoRefreshContext);
  if (!context) {
    throw new Error(
      "useAutoRefresh must be used within an AutoRefreshProvider",
    );
  }
  return context;
};

// Hook for triggering refresh on component events
export const useRefreshOnEvent = (
  trigger: RefreshTrigger,
  domains: DataDomain[] = ["all"],
  options?: RefreshOptions,
) => {
  const { triggerRefresh } = useAutoRefresh();

  return useCallback(
    (metadata?: Record<string, any>) => {
      return triggerRefresh(trigger, domains, metadata);
    },
    [triggerRefresh, trigger, domains],
  );
};

// Hook for subscribing to refresh events
export const useRefreshSubscription = (
  triggers: RefreshTrigger[],
  domains: DataDomain[],
  callback: (event: RefreshEvent) => void | Promise<void>,
  deps: any[] = [],
) => {
  const { subscribe, unsubscribe } = useAutoRefresh();

  useEffect(() => {
    const id = subscribe({
      triggers,
      domains,
      callback,
    });

    return () => unsubscribe(id);
  }, [subscribe, unsubscribe, triggers, domains, ...deps]);
};

// Default configuration
const defaultConfig: AutoRefreshConfig = {
  enabled: true,
  intervalMs: 30000, // 30 seconds
  maxRetries: 3,
  retryDelayMs: 2000,
  backgroundRefresh: true,
  smartRefresh: true,
};

interface AutoRefreshProviderProps {
  children: React.ReactNode;
  config?: Partial<AutoRefreshConfig>;
  refreshHandlers?: Map<DataDomain, () => Promise<void>>;
}

export const AutoRefreshProvider: React.FC<AutoRefreshProviderProps> = ({
  children,
  config: initialConfig,
  refreshHandlers = new Map(),
}) => {
  const [config, setConfig] = useState<AutoRefreshConfig>({
    ...defaultConfig,
    ...initialConfig,
  });

  const [state, setState] = useState<RefreshState>({
    isRefreshing: false,
    lastRefresh: null,
    errors: new Map(),
    pendingRefreshes: new Set(),
    refreshCounts: new Map(),
  });

  // Subscription management
  const subscriptions = useRef<Map<string, RefreshSubscription>>(new Map());
  const subscriptionCounter = useRef(0);

  // Debounce tracking
  const debounceTimers = useRef<Map<string, NodeJS.Timeout>>(new Map());

  // Auto-refresh interval
  const intervalRef = useRef<NodeJS.Timeout | null>(null);

  // Visibility tracking for smart refresh
  const [isVisible, setIsVisible] = useState(!document.hidden);

  useEffect(() => {
    const handleVisibilityChange = () => {
      setIsVisible(!document.hidden);
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () =>
      document.removeEventListener("visibilitychange", handleVisibilityChange);
  }, []);

  // Core refresh function
  const refresh = useCallback(
    async (domains: DataDomain[], options: RefreshOptions = {}) => {
      const {
        debounceMs = 1000,
        silent = false,
        force = false,
        optimistic = false,
        background = false,
      } = options;

      // Debounce logic
      if (debounceMs > 0 && !force) {
        const debounceKey = domains.sort().join(",");
        const existingTimer = debounceTimers.current.get(debounceKey);

        if (existingTimer) {
          clearTimeout(existingTimer);
        }

        const timer = setTimeout(() => {
          refresh(domains, { ...options, debounceMs: 0 });
          debounceTimers.current.delete(debounceKey);
        }, debounceMs);

        debounceTimers.current.set(debounceKey, timer);
        return;
      }

      // Smart refresh - skip if not visible and background refresh disabled
      if (config.smartRefresh && !isVisible && !background && !force) {
        return;
      }

      const domainsToRefresh = domains.includes("all")
        ? Array.from(refreshHandlers.keys())
        : domains.filter((d) => d !== "all");

      // Update state
      setState((prev) => ({
        ...prev,
        isRefreshing: true,
        pendingRefreshes: new Set([
          ...prev.pendingRefreshes,
          ...domainsToRefresh,
        ]),
      }));

      if (!silent) {
        toast.loading("Refreshing data...", { id: "auto-refresh" });
      }

      const errors = new Map<DataDomain, string>();
      const refreshPromises = domainsToRefresh.map(async (domain) => {
        const handler = refreshHandlers.get(domain);
        if (!handler) {
          console.warn(`No refresh handler found for domain: ${domain}`);
          return;
        }

        let retries = 0;
        while (retries <= config.maxRetries) {
          try {
            await handler();

            // Update refresh count
            setState((prev) => ({
              ...prev,
              refreshCounts: new Map(
                prev.refreshCounts.set(
                  domain,
                  (prev.refreshCounts.get(domain) || 0) + 1,
                ),
              ),
            }));

            return;
          } catch (error: any) {
            retries++;
            console.error(
              `Refresh failed for ${domain} (attempt ${retries}):`,
              error,
            );

            if (retries <= config.maxRetries) {
              await new Promise((resolve) =>
                setTimeout(resolve, config.retryDelayMs),
              );
            } else {
              errors.set(
                domain,
                error.message || `Failed to refresh ${domain}`,
              );
            }
          }
        }
      });

      await Promise.allSettled(refreshPromises);

      // Update final state
      setState((prev) => ({
        ...prev,
        isRefreshing: false,
        lastRefresh: new Date(),
        errors,
        pendingRefreshes: new Set(),
      }));

      if (!silent) {
        toast.dismiss("auto-refresh");

        if (errors.size > 0) {
          toast.error(
            `Failed to refresh: ${Array.from(errors.keys()).join(", ")}`,
          );
        } else {
          toast.success("Data refreshed successfully");
        }
      }
    },
    [config, isVisible, refreshHandlers],
  );

  const refreshAll = useCallback(
    (options?: RefreshOptions) => refresh(["all"], options),
    [refresh],
  );

  // Event system
  const triggerRefresh = useCallback(
    async (
      trigger: RefreshTrigger,
      domains: DataDomain[] = ["all"],
      metadata?: Record<string, any>,
    ) => {
      const event: RefreshEvent = {
        trigger,
        domains,
        timestamp: Date.now(),
        metadata,
      };

      // Notify subscribers
      const relevantSubscriptions = Array.from(
        subscriptions.current.values(),
      ).filter(
        (sub) =>
          sub.triggers.includes(trigger) &&
          sub.domains.some(
            (domain) => domains.includes(domain) || domains.includes("all"),
          ),
      );

      await Promise.all(
        relevantSubscriptions.map(async (sub) => {
          try {
            await sub.callback(event);

            // Remove one-time subscriptions
            if (sub.once) {
              subscriptions.current.delete(sub.id);
            }
          } catch (error) {
            console.error("Subscription callback error:", error);
          }
        }),
      );

      // Trigger actual refresh
      await refresh(domains, {
        silent: trigger === "realtime_update",
        background: trigger === "realtime_update",
      });
    },
    [refresh],
  );

  const subscribe = useCallback(
    (subscription: Omit<RefreshSubscription, "id">) => {
      const id = `sub_${++subscriptionCounter.current}`;
      subscriptions.current.set(id, { ...subscription, id });
      return id;
    },
    [],
  );

  const unsubscribe = useCallback((id: string) => {
    subscriptions.current.delete(id);
  }, []);

  const updateConfig = useCallback((newConfig: Partial<AutoRefreshConfig>) => {
    setConfig((prev) => ({ ...prev, ...newConfig }));
  }, []);

  // Utility functions
  const isRefreshing = useCallback(
    (domain?: DataDomain) => {
      if (!domain) return state.isRefreshing;
      return state.pendingRefreshes.has(domain);
    },
    [state],
  );

  const getLastRefresh = useCallback(
    (domain?: DataDomain) => {
      // For now, return global last refresh
      // Could be enhanced to track per-domain
      return state.lastRefresh;
    },
    [state.lastRefresh],
  );

  const clearErrors = useCallback((domain?: DataDomain) => {
    setState((prev) => {
      const newErrors = new Map(prev.errors);
      if (domain) {
        newErrors.delete(domain);
      } else {
        newErrors.clear();
      }
      return { ...prev, errors: newErrors };
    });
  }, []);

  // Auto-refresh interval
  useEffect(() => {
    if (!config.enabled || !config.backgroundRefresh) {
      return;
    }

    intervalRef.current = setInterval(() => {
      if (isVisible || config.backgroundRefresh) {
        refreshAll({ silent: true, background: true });
      }
    }, config.intervalMs);

    return () => {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
      }
    };
  }, [config, isVisible, refreshAll]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      debounceTimers.current.forEach((timer) => clearTimeout(timer));
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
      }
    };
  }, []);

  const contextValue = useMemo(
    () => ({
      config,
      state,
      refresh,
      refreshAll,
      triggerRefresh,
      subscribe,
      unsubscribe,
      updateConfig,
      isRefreshing,
      getLastRefresh,
      clearErrors,
    }),
    [
      config,
      state,
      refresh,
      refreshAll,
      triggerRefresh,
      subscribe,
      unsubscribe,
      updateConfig,
      isRefreshing,
      getLastRefresh,
      clearErrors,
    ],
  );

  return (
    <AutoRefreshContext.Provider value={contextValue}>
      {children}
    </AutoRefreshContext.Provider>
  );
};
