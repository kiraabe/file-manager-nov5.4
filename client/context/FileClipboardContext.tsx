import React, { createContext, useContext, useState, useCallback } from "react";
import { toast } from "sonner";

export interface FileItem {
  id: string;
  name: string;
  type: "file" | "folder";
  size?: number;
  modifiedAt: Date;
  createdAt?: Date;
  sharedWith?: number;
  sharedBy?: string;
  sharedAt?: Date;
  sharedWithUsers?: string[];
  fileCount?: number;
  subfolderCount?: number;
  mimeType?: string;
  extension?: string;
}

export interface ClipboardItem {
  item: FileItem;
  operation: "copy" | "cut";
  sourceFolderId: string | null;
}

export interface FileOperation {
  type: "copy" | "move" | "create" | "delete" | "rename";
  items: FileItem[];
  sourceFolderId: string | null;
  targetFolderId: string | null;
  timestamp: Date;
  description: string;
}

interface FileClipboardContextType {
  clipboard: ClipboardItem[];
  operationHistory: FileOperation[];
  isDragMode: boolean;
  draggedItems: FileItem[];
  dropZoneId: string | null;

  // Clipboard operations
  copyItems: (items: FileItem[], sourceFolderId: string | null) => void;
  cutItems: (items: FileItem[], sourceFolderId: string | null) => void;
  pasteItems: (targetFolderId: string | null) => Promise<boolean>;
  clearClipboard: () => void;

  // Drag & Drop operations
  startDrag: (items: FileItem[]) => void;
  endDrag: () => void;
  setDropZone: (zoneId: string | null) => void;

  // Undo operations
  canUndo: boolean;
  undo: () => Promise<boolean>;
  addOperation: (operation: FileOperation) => void;

  // Utility functions
  isItemInClipboard: (itemId: string) => boolean;
  getClipboardDescription: () => string;
}

const FileClipboardContext = createContext<
  FileClipboardContextType | undefined
>(undefined);

export const useFileClipboard = () => {
  const context = useContext(FileClipboardContext);
  if (!context) {
    throw new Error(
      "useFileClipboard must be used within a FileClipboardProvider",
    );
  }
  return context;
};

interface FileClipboardProviderProps {
  children: React.ReactNode;
  onPasteItems?: (
    items: ClipboardItem[],
    targetFolderId: string | null,
  ) => Promise<boolean>;
  onUndoOperation?: (operation: FileOperation) => Promise<boolean>;
}

export const FileClipboardProvider: React.FC<FileClipboardProviderProps> = ({
  children,
  onPasteItems,
  onUndoOperation,
}) => {
  const [clipboard, setClipboard] = useState<ClipboardItem[]>([]);
  const [operationHistory, setOperationHistory] = useState<FileOperation[]>([]);
  const [isDragMode, setIsDragMode] = useState(false);
  const [draggedItems, setDraggedItems] = useState<FileItem[]>([]);
  const [dropZoneId, setDropZoneId] = useState<string | null>(null);

  // Copy items to clipboard
  const copyItems = useCallback(
    (items: FileItem[], sourceFolderId: string | null) => {
      const clipboardItems: ClipboardItem[] = items.map((item) => ({
        item,
        operation: "copy",
        sourceFolderId,
      }));

      setClipboard(clipboardItems);
      toast.success(
        `${items.length} item${items.length === 1 ? "" : "s"} copied to clipboard`,
        { duration: 2000 },
      );
    },
    [],
  );

  // Cut items to clipboard
  const cutItems = useCallback(
    (items: FileItem[], sourceFolderId: string | null) => {
      const clipboardItems: ClipboardItem[] = items.map((item) => ({
        item,
        operation: "cut",
        sourceFolderId,
      }));

      setClipboard(clipboardItems);
      toast.success(
        `${items.length} item${items.length === 1 ? "" : "s"} cut to clipboard`,
        { duration: 2000 },
      );
    },
    [],
  );

  // Paste items from clipboard
  const pasteItems = useCallback(
    async (targetFolderId: string | null) => {
      if (clipboard.length === 0) {
        toast.error("Nothing in clipboard to paste");
        return false;
      }

      // Validation: Check if trying to move items into the same folder
      const isMovingSameFolder =
        clipboard[0].operation === "cut" &&
        clipboard[0].sourceFolderId === targetFolderId;

      if (isMovingSameFolder) {
        toast.info("Items are already in this location");
        return false;
      }

      // Validation: Check if trying to move folder into itself
      const movingFolderIntoItself = clipboard.some(
        (item) =>
          item.operation === "cut" &&
          item.item.type === "folder" &&
          item.item.id === targetFolderId,
      );

      if (movingFolderIntoItself) {
        toast.error("Cannot move folder into itself");
        return false;
      }

      try {
        const success = await onPasteItems?.(clipboard, targetFolderId);

        if (success) {
          // Add operation to history
          const operation: FileOperation = {
            type: clipboard[0].operation === "copy" ? "copy" : "move",
            items: clipboard.map((ci) => ci.item),
            sourceFolderId: clipboard[0].sourceFolderId,
            targetFolderId,
            timestamp: new Date(),
            description: `${clipboard[0].operation === "copy" ? "Copied" : "Moved"} ${clipboard.length} item${clipboard.length === 1 ? "" : "s"}`,
          };
          addOperation(operation);

          // Clear clipboard for cut operations
          if (clipboard[0].operation === "cut") {
            setClipboard([]);
          }

          // Note: Success message is now handled by the onPasteItems handler
          // which shows more detailed information about skipped/failed items
          return true;
        }
        return false;
      } catch (error) {
        console.error("Paste operation failed:", error);
        toast.error("Failed to paste items");
        return false;
      }
    },
    [clipboard, onPasteItems],
  );

  // Clear clipboard
  const clearClipboard = useCallback(() => {
    setClipboard([]);
    toast.info("Clipboard cleared");
  }, []);

  // Start drag operation
  const startDrag = useCallback((items: FileItem[]) => {
    setIsDragMode(true);
    setDraggedItems(items);
  }, []);

  // End drag operation
  const endDrag = useCallback(() => {
    setIsDragMode(false);
    setDraggedItems([]);
    setDropZoneId(null);
  }, []);

  // Set drop zone
  const setDropZone = useCallback((zoneId: string | null) => {
    setDropZoneId(zoneId);
  }, []);

  // Add operation to history
  const addOperation = useCallback((operation: FileOperation) => {
    setOperationHistory((prev) => {
      // Keep only last 10 operations
      const newHistory = [operation, ...prev].slice(0, 10);
      return newHistory;
    });
  }, []);

  // Undo last operation
  const undo = useCallback(async () => {
    const lastOperation = operationHistory[0];
    if (!lastOperation) {
      toast.error("Nothing to undo");
      return false;
    }

    try {
      const success = await onUndoOperation?.(lastOperation);

      if (success) {
        setOperationHistory((prev) => prev.slice(1));
        toast.success(`Undid: ${lastOperation.description}`);
        return true;
      }
      return false;
    } catch (error) {
      console.error("Undo operation failed:", error);
      toast.error("Failed to undo operation");
      return false;
    }
  }, [operationHistory, onUndoOperation]);

  // Check if item is in clipboard
  const isItemInClipboard = useCallback(
    (itemId: string) => {
      return clipboard.some((ci) => ci.item.id === itemId);
    },
    [clipboard],
  );

  // Get clipboard description
  const getClipboardDescription = useCallback(() => {
    if (clipboard.length === 0) return "Clipboard empty";

    const operation = clipboard[0].operation;
    const count = clipboard.length;
    return `${count} item${count === 1 ? "" : "s"} ${operation === "copy" ? "copied" : "cut"}`;
  }, [clipboard]);

  const canUndo = operationHistory.length > 0;

  const contextValue: FileClipboardContextType = {
    clipboard,
    operationHistory,
    isDragMode,
    draggedItems,
    dropZoneId,
    copyItems,
    cutItems,
    pasteItems,
    clearClipboard,
    startDrag,
    endDrag,
    setDropZone,
    canUndo,
    undo,
    addOperation,
    isItemInClipboard,
    getClipboardDescription,
  };

  return (
    <FileClipboardContext.Provider value={contextValue}>
      {children}
    </FileClipboardContext.Provider>
  );
};
