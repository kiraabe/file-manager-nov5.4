import React, { useEffect, useCallback } from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { Dialog } from "@/components/ui/dialog";
import { cleanupStuckDialogs } from "@/utils/dialogCleanup";

interface EnhancedDialogProps extends React.ComponentPropsWithoutRef<typeof DialogPrimitive.Root> {
  children: React.ReactNode;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  cleanupOnClose?: boolean;
  debugName?: string;
}

/**
 * Enhanced Dialog component with automatic cleanup capabilities
 * Use this instead of the regular Dialog for better reliability
 */
export function EnhancedDialog({
  children,
  open,
  onOpenChange,
  cleanupOnClose = true,
  debugName = "EnhancedDialog",
  ...props
}: EnhancedDialogProps) {
  
  const handleOpenChange = useCallback((newOpen: boolean) => {
    console.log(`${debugName}: Open state changing to:`, newOpen);
    
    // Call the original onOpenChange
    onOpenChange?.(newOpen);
    
    // If dialog is closing, schedule cleanup
    if (!newOpen && cleanupOnClose) {
      setTimeout(() => {
        console.log(`${debugName}: Running post-close cleanup`);
        cleanupStuckDialogs({ verbose: false });
      }, 100);
    }
  }, [onOpenChange, cleanupOnClose, debugName]);
  
  // Emergency cleanup if dialog gets stuck open
  useEffect(() => {
    if (!open) return;
    
    const emergencyTimer = setTimeout(() => {
      console.warn(`${debugName}: Dialog open for 30s, checking for stuck state`);
      cleanupStuckDialogs({ verbose: true });
    }, 30000);
    
    return () => clearTimeout(emergencyTimer);
  }, [open, debugName]);
  
  // Cleanup on unmount if dialog was open
  useEffect(() => {
    return () => {
      if (open) {
        console.log(`${debugName}: Unmounting while open, cleaning up`);
        setTimeout(() => cleanupStuckDialogs({ verbose: false }), 50);
      }
    };
  }, [open, debugName]);
  
  return (
    <Dialog
      open={open}
      onOpenChange={handleOpenChange}
      {...props}
    >
      {children}
    </Dialog>
  );
}

/**
 * Hook to create a manual emergency fix function for specific dialogs
 */
export function useDialogEmergencyFix(dialogName: string) {
  return useCallback(() => {
    console.warn(`Emergency fix for ${dialogName} triggered`);
    cleanupStuckDialogs({ forceCleanup: true, verbose: true });
  }, [dialogName]);
}
