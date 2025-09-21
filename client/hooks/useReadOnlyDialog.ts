import { useState, useCallback, useEffect } from "react";

/**
 * Specialized dialog hook for read-only dialogs (like file details)
 * that don't trigger refresh events to prevent UI freezing
 */
export function useReadOnlyDialog(initialOpen = false) {
  const [isOpen, setIsOpen] = useState(initialOpen);
  const [isLoading, setIsLoading] = useState(false);

  // Simple close handler without events
  const closeDialog = useCallback(() => {
    setIsLoading(false);
    setIsOpen(false);
  }, []);

  // Simple open handler without events
  const openDialog = useCallback(() => {
    setIsOpen(true);
  }, []);

  // Safe loading state handler
  const setLoadingState = useCallback((loading: boolean) => {
    setIsLoading(loading);
  }, []);

  // Emergency reset for stuck dialogs
  const forceReset = useCallback(() => {
    setIsLoading(false);
    setIsOpen(false);
  }, []);

  // Auto-cleanup on unmount
  useEffect(() => {
    return () => {
      setIsLoading(false);
      setIsOpen(false);
    };
  }, []);

  return {
    isOpen,
    isLoading,
    openDialog,
    closeDialog,
    setLoadingState,
    forceReset,
    setIsOpen,
  };
}
