import { useState, useCallback, useEffect } from "react";

export function useDialogState(initialOpen = false) {
  const [isOpen, setIsOpen] = useState(initialOpen);
  const [isLoading, setIsLoading] = useState(false);

  // Simple close handler without problematic interactions
  const closeDialog = useCallback(() => {
    setIsLoading(false);
    setIsOpen(false);
  }, []);

  // Simple open handler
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
