import React, { useState } from "react";
import Dashboard from "./Dashboard";
import {
  FileClipboardProvider,
  ClipboardItem,
  FileOperation,
} from "@/context/FileClipboardContext";
import { ConflictResolutionDialog, ConflictItem, ConflictResolution } from "@/components/file-manager/ConflictResolutionDialog";
import { toast } from "sonner";

interface ConflictInfo {
  item_id: string;
  item_name: string;
  item_type: 'file' | 'folder';
  conflict_name: string;
  operation: 'copy' | 'move';
}

// Main wrapper component with clipboard provider
export const DashboardWithClipboard: React.FC = () => {
  const [conflictDialogOpen, setConflictDialogOpen] = useState(false);
  const [currentConflicts, setCurrentConflicts] = useState<ConflictItem[]>([]);
  const [pendingPasteData, setPendingPasteData] = useState<{
    items: ClipboardItem[];
    targetFolderId: string | null;
  } | null>(null);

  // Handle paste operation with conflict detection
  const handlePasteItems = async (
    items: ClipboardItem[],
    targetFolderId: string | null,
  ): Promise<boolean> => {
    try {
      const fileIds = items
        .filter((ci) => ci.item.type === "file")
        .map((ci) => ci.item.id);
      const folderIds = items
        .filter((ci) => ci.item.type === "folder")
        .map((ci) => ci.item.id);

      const operation = items[0]?.operation === "copy" ? "copy" : "move";

      console.log("=== ENHANCED PASTE OPERATION ===");
      console.log("File IDs:", fileIds);
      console.log("Folder IDs:", folderIds);
      console.log("Target folder:", targetFolderId);
      console.log("Operation:", operation);

      // Step 1: Check for conflicts first
      const conflictCheckResponse = await fetch("/api/files/batch-operation-enhanced", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${localStorage.getItem("authToken")}`,
        },
        body: JSON.stringify({
          file_ids: fileIds,
          folder_ids: folderIds,
          target_folder_id: targetFolderId,
          operation,
          check_conflicts_only: true,
        }),
      });

      if (!conflictCheckResponse.ok) {
        throw new Error(`Failed to check conflicts: ${conflictCheckResponse.status}`);
      }

      const conflictData = await conflictCheckResponse.json();

      // Step 2: If conflicts exist, show resolution dialog
      if (conflictData.has_conflicts && conflictData.conflicts.length > 0) {
        console.log("Conflicts detected:", conflictData.conflicts);
        
        // Convert conflicts to ConflictItem format
        const conflictItems: ConflictItem[] = conflictData.conflicts.map((conflict: ConflictInfo) => {
          const originalItem = items.find(ci => ci.item.id === conflict.item_id);
          return {
            item: originalItem!.item,
            conflictName: conflict.conflict_name,
            operation: conflict.operation as "copy" | "move",
          };
        });

        // Store pending paste data and show conflict dialog
        setPendingPasteData({ items, targetFolderId });
        setCurrentConflicts(conflictItems);
        setConflictDialogOpen(true);
        
        // Return true for now - actual operation will happen after conflict resolution
        return true;
      }

      // Step 3: No conflicts, proceed with normal operation
      return await performPasteOperation(items, targetFolderId, {});

    } catch (error) {
      console.error("Paste error:", error);
      const errorMessage = error instanceof Error ? error.message : "Paste operation failed";
      toast.error(`Failed to paste items: ${errorMessage}`);
      return false;
    }
  };

  // Perform the actual paste operation with conflict resolutions
  const performPasteOperation = async (
    items: ClipboardItem[],
    targetFolderId: string | null,
    conflictResolutions: Record<string, ConflictResolution>
  ): Promise<boolean> => {
    try {
      const fileIds = items
        .filter((ci) => ci.item.type === "file")
        .map((ci) => ci.item.id);
      const folderIds = items
        .filter((ci) => ci.item.type === "folder")
        .map((ci) => ci.item.id);

      const operation = items[0]?.operation === "copy" ? "copy" : "move";

      console.log("=== PERFORMING PASTE WITH RESOLUTIONS ===");
      console.log("Conflict resolutions:", conflictResolutions);

      const response = await fetch("/api/files/batch-operation-enhanced", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${localStorage.getItem("authToken")}`,
        },
        body: JSON.stringify({
          file_ids: fileIds,
          folder_ids: folderIds,
          target_folder_id: targetFolderId,
          operation,
          conflict_resolutions: conflictResolutions,
        }),
      });

      if (response.ok) {
        let data;
        try {
          data = await response.json();
          
          // Enhanced success message with detailed results
          if (data.summary) {
            const { successful, failed, skipped, total } = data.summary;
            let message = `Operation completed: ${successful}/${total} successful`;
            if (failed > 0) message += `, ${failed} failed`;
            if (skipped > 0) message += `, ${skipped} skipped`;
            toast.success(message);
          } else {
            toast.success(data.message || "Operation completed successfully");
          }
        } catch (jsonError) {
          console.error("Failed to parse successful response:", jsonError);
          toast.success("Operation completed successfully");
        }
        
        return true;
      } else {
        // Handle error responses
        let errorMessage = `Server error (${response.status})`;

        try {
          const contentType = response.headers.get('content-type');
          if (contentType && contentType.includes('application/json')) {
            const data = await response.json();
            errorMessage = data?.error || data?.message || errorMessage;
          } else {
            const text = await response.text();
            if (text) {
              errorMessage = text;
            }
          }
        } catch (parseError) {
          console.warn("Failed to parse error response:", parseError);
        }

        throw new Error(errorMessage);
      }
    } catch (error) {
      console.error("Paste operation error:", error);
      throw error;
    }
  };

  // Handle conflict resolution
  const handleConflictResolution = async (resolutions: Map<string, ConflictResolution>) => {
    setConflictDialogOpen(false);
    
    if (!pendingPasteData) {
      console.error("No pending paste data found");
      return;
    }

    try {
      // Convert Map to regular object for JSON serialization
      const resolutionObject: Record<string, ConflictResolution> = {};
      resolutions.forEach((resolution, itemId) => {
        resolutionObject[itemId] = resolution;
      });

      const success = await performPasteOperation(
        pendingPasteData.items,
        pendingPasteData.targetFolderId,
        resolutionObject
      );

      if (success) {
        console.log("Paste operation completed successfully with conflict resolution");
      }
    } catch (error) {
      console.error("Failed to complete paste operation:", error);
      toast.error("Failed to complete paste operation");
    } finally {
      // Clean up
      setPendingPasteData(null);
      setCurrentConflicts([]);
    }
  };

  // Handle conflict dialog cancellation
  const handleConflictCancel = () => {
    setConflictDialogOpen(false);
    setPendingPasteData(null);
    setCurrentConflicts([]);
    toast.info("Paste operation cancelled");
  };

  // Handle undo operation
  const handleUndoOperation = async (
    operation: FileOperation,
  ): Promise<boolean> => {
    try {
      // For now, just show info - undo can be implemented later
      toast.info(`Undo functionality for ${operation.type} operation would be implemented here`);
      return true;
    } catch (error) {
      console.error("Undo error:", error);
      toast.error("Failed to undo operation");
      return false;
    }
  };

  return (
    <>
      <FileClipboardProvider
        onPasteItems={handlePasteItems}
        onUndoOperation={handleUndoOperation}
      >
        <Dashboard />
      </FileClipboardProvider>

      {/* Conflict Resolution Dialog */}
      <ConflictResolutionDialog
        open={conflictDialogOpen}
        onOpenChange={setConflictDialogOpen}
        conflicts={currentConflicts}
        onResolve={handleConflictResolution}
        onCancel={handleConflictCancel}
      />
    </>
  );
};

export default DashboardWithClipboard;
