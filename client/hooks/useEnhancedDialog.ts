import { useState, useCallback, useEffect, useRef } from 'react';
import { cleanupStuckDialogs } from '@/utils/dialogCleanup';

interface UseEnhancedDialogOptions {
  onOpen?: () => void;
  onClose?: () => void;
  cleanupOnClose?: boolean;
  debugName?: string;
}

interface DialogState {
  isOpen: boolean;
  openDialog: () => void;
  closeDialog: () => void;
  toggleDialog: () => void;
  handleOpenChange: (open: boolean) => void;
}

/**
 * Enhanced dialog hook with automatic cleanup capabilities
 */
export function useEnhancedDialog(options: UseEnhancedDialogOptions = {}): DialogState {
  const {
    onOpen,
    onClose,
    cleanupOnClose = true,
    debugName = 'Dialog'
  } = options;
  
  const [isOpen, setIsOpen] = useState(false);
  const cleanupTimeoutRef = useRef<NodeJS.Timeout>();
  const isClosingRef = useRef(false);
  
  const openDialog = useCallback(() => {
    console.log(`${debugName}: Opening dialog`);
    setIsOpen(true);
    isClosingRef.current = false;
    
    // Clear any pending cleanup
    if (cleanupTimeoutRef.current) {
      clearTimeout(cleanupTimeoutRef.current);
      cleanupTimeoutRef.current = undefined;
    }
    
    onOpen?.();
  }, [onOpen, debugName]);
  
  const closeDialog = useCallback(() => {
    console.log(`${debugName}: Closing dialog`);
    isClosingRef.current = true;
    setIsOpen(false);
    
    // Schedule cleanup after a short delay to ensure React has finished updating
    if (cleanupOnClose) {
      cleanupTimeoutRef.current = setTimeout(() => {
        console.log(`${debugName}: Running post-close cleanup`);
        cleanupStuckDialogs({ verbose: false });
      }, 100);
    }
    
    onClose?.();
  }, [onClose, cleanupOnClose, debugName]);
  
  const toggleDialog = useCallback(() => {
    if (isOpen) {
      closeDialog();
    } else {
      openDialog();
    }
  }, [isOpen, openDialog, closeDialog]);
  
  const handleOpenChange = useCallback((open: boolean) => {
    if (open) {
      openDialog();
    } else {
      closeDialog();
    }
  }, [openDialog, closeDialog]);
  
  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (cleanupTimeoutRef.current) {
        clearTimeout(cleanupTimeoutRef.current);
      }
      
      // If dialog was open when component unmounts, run cleanup
      if (isOpen || isClosingRef.current) {
        console.log(`${debugName}: Component unmounting, running cleanup`);
        cleanupStuckDialogs({ verbose: false });
      }
    };
  }, [isOpen, debugName]);
  
  // Emergency cleanup if dialog state gets stuck
  useEffect(() => {
    if (!isOpen) return;
    
    const emergencyCleanup = setTimeout(() => {
      console.warn(`${debugName}: Dialog has been open for 30 seconds, checking for stuck state`);
      if (isOpen && !isClosingRef.current) {
        cleanupStuckDialogs({ verbose: true });
      }
    }, 30000); // 30 seconds
    
    return () => clearTimeout(emergencyCleanup);
  }, [isOpen, debugName]);
  
  return {
    isOpen,
    openDialog,
    closeDialog,
    toggleDialog,
    handleOpenChange,
  };
}

/**
 * Simple dialog hook for read-only dialogs that don't need full cleanup
 */
export function useSimpleDialog(debugName = 'SimpleDialog'): DialogState {
  return useEnhancedDialog({
    cleanupOnClose: false,
    debugName,
  });
}

/**
 * Critical dialog hook for important dialogs that need aggressive cleanup
 */
export function useCriticalDialog(debugName = 'CriticalDialog'): DialogState {
  return useEnhancedDialog({
    cleanupOnClose: true,
    debugName,
    onClose: () => {
      // Immediate cleanup for critical dialogs
      setTimeout(() => cleanupStuckDialogs({ verbose: true }), 50);
    }
  });
}
