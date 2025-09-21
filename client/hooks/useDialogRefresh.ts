import { useCallback, useRef, useEffect } from "react";
import {
  useAutoRefresh,
  useRefreshOnEvent,
  RefreshTrigger,
  DataDomain,
  RefreshOptions,
} from "@/context/AutoRefreshContext";

// Hook for dialog components that need to refresh data on close
export const useDialogRefresh = (
  domains: DataDomain[] = ["all"],
  options?: RefreshOptions,
) => {
  const triggerOnClose = useRefreshOnEvent("dialog_close", domains, options);
  const triggerOnUpdate = useRefreshOnEvent("record_update", domains, options);
  const triggerOnCreate = useRefreshOnEvent("record_create", domains, options);
  const triggerOnDelete = useRefreshOnEvent("record_delete", domains, options);

  return {
    onDialogClose: triggerOnClose,
    onRecordUpdate: triggerOnUpdate,
    onRecordCreate: triggerOnCreate,
    onRecordDelete: triggerOnDelete,
  };
};

// Hook for form components with automatic refresh on submit
export const useFormRefresh = (
  domains: DataDomain[],
  trigger: RefreshTrigger = "record_update",
) => {
  const { triggerRefresh } = useAutoRefresh();
  const isSubmittingRef = useRef(false);

  const onSubmitSuccess = useCallback(
    async (formData?: any) => {
      if (isSubmittingRef.current) return;

      isSubmittingRef.current = true;
      try {
        await triggerRefresh(trigger, domains, { formData });
      } finally {
        isSubmittingRef.current = false;
      }
    },
    [triggerRefresh, trigger, domains],
  );

  const onSubmitError = useCallback((error: any) => {
    isSubmittingRef.current = false;
    console.error("Form submission error:", error);
  }, []);

  return {
    onSubmitSuccess,
    onSubmitError,
    isSubmitting: isSubmittingRef.current,
  };
};

// Hook for table/list components with bulk operations
export const useBulkOperationRefresh = (domains: DataDomain[]) => {
  const { triggerRefresh } = useAutoRefresh();

  const onBulkUpdate = useCallback(
    async (selectedIds: string[], operation: string) => {
      await triggerRefresh("bulk_operation", domains, {
        selectedIds,
        operation,
        count: selectedIds.length,
      });
    },
    [triggerRefresh, domains],
  );

  const onBulkDelete = useCallback(
    async (selectedIds: string[]) => {
      await triggerRefresh("bulk_operation", domains, {
        selectedIds,
        operation: "delete",
        count: selectedIds.length,
      });
    },
    [triggerRefresh, domains],
  );

  const onStatusChange = useCallback(
    async (selectedIds: string[], newStatus: string) => {
      await triggerRefresh("status_change", domains, {
        selectedIds,
        newStatus,
        count: selectedIds.length,
      });
    },
    [triggerRefresh, domains],
  );

  return {
    onBulkUpdate,
    onBulkDelete,
    onStatusChange,
  };
};

// Hook for file upload components
export const useFileUploadRefresh = (domains: DataDomain[] = ["files"]) => {
  const { triggerRefresh } = useAutoRefresh();

  const onUploadSuccess = useCallback(
    async (files: any[]) => {
      await triggerRefresh("file_upload", domains, {
        files,
        count: files.length,
        totalSize: files.reduce((sum, file) => sum + (file.size || 0), 0),
      });
    },
    [triggerRefresh, domains],
  );

  const onUploadComplete = useCallback(
    async (results: any[]) => {
      const successCount = results.filter((r) => r.success).length;
      const errorCount = results.filter((r) => !r.success).length;

      await triggerRefresh("file_upload", domains, {
        results,
        successCount,
        errorCount,
      });
    },
    [triggerRefresh, domains],
  );

  return {
    onUploadSuccess,
    onUploadComplete,
  };
};

// Hook for real-time updates (WebSocket, polling, etc.)
export const useRealTimeRefresh = (
  domains: DataDomain[],
  enabledCondition: boolean = true,
) => {
  const { triggerRefresh } = useAutoRefresh();

  const onRealTimeUpdate = useCallback(
    async (data: any) => {
      if (!enabledCondition) return;

      await triggerRefresh("realtime_update", domains, {
        data,
        timestamp: Date.now(),
      });
    },
    [triggerRefresh, domains, enabledCondition],
  );

  return {
    onRealTimeUpdate,
  };
};

// Hook for admin dashboard specific refreshes
export const useAdminRefresh = () => {
  const dialogRefresh = useDialogRefresh([
    "users",
    "departments",
    "statistics",
  ]);
  const bulkRefresh = useBulkOperationRefresh(["users", "activity_logs"]);
  const fileRefresh = useFileUploadRefresh(["files", "statistics"]);

  const { triggerRefresh } = useAutoRefresh();

  const onUserAction = useCallback(
    async (action: string, userId?: string) => {
      await triggerRefresh("record_update", ["users", "statistics"], {
        action,
        userId,
      });
    },
    [triggerRefresh],
  );

  const onPermissionChange = useCallback(
    async (userId: string, permissions: any) => {
      await triggerRefresh("permission_change", ["users", "activity_logs"], {
        userId,
        permissions,
      });
    },
    [triggerRefresh],
  );

  const onSettingsChange = useCallback(
    async (settingKey: string, settingValue: any) => {
      await triggerRefresh("settings_change", ["settings", "statistics"], {
        settingKey,
        settingValue,
      });
    },
    [triggerRefresh],
  );

  return {
    ...dialogRefresh,
    ...bulkRefresh,
    ...fileRefresh,
    onUserAction,
    onPermissionChange,
    onSettingsChange,
  };
};

// Hook for optimistic updates
export const useOptimisticRefresh = <T>(
  domains: DataDomain[],
  initialData: T,
) => {
  const { triggerRefresh } = useAutoRefresh();
  const dataRef = useRef<T>(initialData);

  const updateOptimistically = useCallback(
    async (
      newData: T,
      rollbackData: T,
      submitFn: () => Promise<void>,
    ): Promise<boolean> => {
      // Apply optimistic update
      dataRef.current = newData;

      try {
        // Attempt actual update
        await submitFn();

        // Trigger refresh to confirm data
        await triggerRefresh("record_update", domains, {
          optimistic: true,
          success: true,
        });

        return true;
      } catch (error) {
        // Rollback on error
        dataRef.current = rollbackData;

        console.error("Optimistic update failed, rolling back:", error);
        return false;
      }
    },
    [triggerRefresh, domains],
  );

  return {
    data: dataRef.current,
    updateOptimistically,
  };
};

// Hook for smart caching and refresh
export const useSmartRefresh = (
  domains: DataDomain[],
  cacheKey: string,
  ttlMs: number = 30000, // 30 seconds default TTL
) => {
  const { refresh, getLastRefresh } = useAutoRefresh();
  const cacheRef = useRef<Map<string, { data: any; timestamp: number }>>(
    new Map(),
  );

  const getCachedData = useCallback(
    (key: string) => {
      const cached = cacheRef.current.get(key);
      if (!cached) return null;

      const isExpired = Date.now() - cached.timestamp > ttlMs;
      if (isExpired) {
        cacheRef.current.delete(key);
        return null;
      }

      return cached.data;
    },
    [ttlMs],
  );

  const setCachedData = useCallback((key: string, data: any) => {
    cacheRef.current.set(key, {
      data,
      timestamp: Date.now(),
    });
  }, []);

  const refreshIfStale = useCallback(async () => {
    const lastRefresh = getLastRefresh();
    const shouldRefresh =
      !lastRefresh || Date.now() - lastRefresh.getTime() > ttlMs;

    if (shouldRefresh) {
      await refresh(domains, { silent: true, background: true });
    }
  }, [refresh, domains, getLastRefresh, ttlMs]);

  return {
    getCachedData,
    setCachedData,
    refreshIfStale,
  };
};
