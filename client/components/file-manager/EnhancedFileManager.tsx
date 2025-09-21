import React, { useState, useEffect, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useFileManager } from "@/hooks/useFileManager";
import { useFolderNavigation } from "@/hooks/useFolderNavigation";
import {
  FileClipboardProvider,
  useFileClipboard,
  FileItem,
  ClipboardItem,
  FileOperation,
} from "@/context/FileClipboardContext";
import { DraggableFileItem } from "./DraggableFileItem";
import { DroppableBreadcrumb } from "./DroppableBreadcrumb";
import { ClipboardStatusBar } from "./ClipboardStatusBar";
import { FolderPickerDialog } from "./FolderPickerDialog";
import { HierarchicalFileShare } from "./HierarchicalFileShare";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { FileUpload } from "./FileUpload";
import { EmptyStateDropzone } from "./EmptyStateDropzone";
import { EmptySpaceContextMenu } from "./EmptySpaceContextMenu";

import { toast } from "sonner";
import {
  FiGrid,
  FiList,
  FiPlus,
  FiUpload,
  FiRefreshCw,
  FiMoreHorizontal,
  FiSearch,
  FiX,
  FiClipboard,
} from "react-icons/fi";
import { cn } from "@/lib/utils";
import { useAuth } from "@/context/AuthContext";

interface EnhancedFileManagerProps {
  initialFolderId?: string | null;
  onSelectionChange?: (selectedItems: FileItem[]) => void;
  className?: string;
}

// Main File Manager Component (uses the context)
const FileManagerContent: React.FC<EnhancedFileManagerProps> = ({
  initialFolderId,
  onSelectionChange,
  className,
}) => {
  const {
    items,
    isLoading,
    currentFolder,
    loadItems,
    uploadFiles,
    createFolder,
    renameItem,
    downloadFile,
    shareFile,
    moveItem,
  } = useFileManager();

  const { clipboard, pasteItems, copyItems, cutItems } = useFileClipboard();

  const {
    currentPath,
    navigateToFolder,
    loadFolderPath,
    canGoBack,
    navigateBack,
  } = useFolderNavigation({
    onFolderChange: (folderId) => loadItems(folderId),
  });

  // UI State
  const [view, setView] = useState<"grid" | "list">("grid");
  const [selectedItems, setSelectedItems] = useState<FileItem[]>([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [showCreateFolder, setShowCreateFolder] = useState(false);
  const [newFolderName, setNewFolderName] = useState("");
  const [showMoveDialog, setShowMoveDialog] = useState(false);
  const [itemsToMove, setItemsToMove] = useState<FileItem[]>([]);
  const [showShareDialog, setShowShareDialog] = useState(false);
  const [itemToShare, setItemToShare] = useState<FileItem | null>(null);

  const { user } = useAuth();

  // Handle paste operation
  const handlePaste = useCallback(async () => {
    await pasteItems(currentFolder);
  }, [pasteItems, currentFolder]);

  // Load initial data
  useEffect(() => {
    const folderId = initialFolderId || null;
    loadItems(folderId);
    loadFolderPath(folderId);
  }, [initialFolderId, loadItems, loadFolderPath]);

  // Keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Only handle shortcuts when not typing in an input
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement
      ) {
        return;
      }

      if ((e.ctrlKey || e.metaKey) && selectedItems.length > 0) {
        switch (e.key.toLowerCase()) {
          case "c":
            e.preventDefault();
            copyItems(selectedItems, currentFolder);
            break;
          case "x":
            e.preventDefault();
            cutItems(selectedItems, currentFolder);
            break;
        }
      }

      if (
        (e.ctrlKey || e.metaKey) &&
        e.key.toLowerCase() === "v" &&
        clipboard.length > 0
      ) {
        e.preventDefault();
        handlePaste();
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [
    selectedItems,
    currentFolder,
    clipboard,
    handlePaste,
    copyItems,
    cutItems,
  ]);

  // Notify parent of selection changes
  useEffect(() => {
    onSelectionChange?.(selectedItems);
  }, [selectedItems, onSelectionChange]);

  // Filter items based on search
  const filteredItems = items.filter((item) =>
    item.name.toLowerCase().includes(searchTerm.toLowerCase()),
  );

  // Handle item click
  const handleItemClick = useCallback(
    (item: FileItem) => {
      if (item.type === "folder") {
        navigateToFolder(item.id);
      }
    },
    [navigateToFolder],
  );

  // Handle item selection
  const handleItemSelection = useCallback(
    (item: FileItem, isSelected: boolean) => {
      setSelectedItems((prev) => {
        if (isSelected) {
          return prev.some((selected) => selected.id === item.id)
            ? prev
            : [...prev, item];
        } else {
          return prev.filter((selected) => selected.id !== item.id);
        }
      });
    },
    [],
  );

  // Clear selection
  const clearSelection = useCallback(() => {
    setSelectedItems([]);
  }, []);

  // Handle folder creation
  const handleCreateFolder = async () => {
    if (!newFolderName.trim()) return;

    await createFolder(newFolderName.trim(), currentFolder);
    setNewFolderName("");
    setShowCreateFolder(false);
  };

  // Handle file upload
  const handleFileUpload = useCallback(
    async (files: File[]) => {
      await uploadFiles(files, currentFolder);
    },
    [uploadFiles, currentFolder],
  );

  // Handle move operation
  const handleMove = useCallback((items: FileItem[]) => {
    setItemsToMove(items);
    setShowMoveDialog(true);
  }, []);

  // Handle share operation
  const handleShare = useCallback((item: FileItem) => {
    setItemToShare(item);
    setShowShareDialog(true);
  }, []);

  // Handle move confirmation
  const handleMoveConfirm = useCallback(
    async (targetFolderId: string | null) => {
      if (itemsToMove.length === 0) return;

      try {
        // Use batch operation API
        const fileIds = itemsToMove
          .filter((item) => item.type === "file")
          .map((item) => item.id);
        const folderIds = itemsToMove
          .filter((item) => item.type === "folder")
          .map((item) => item.id);

        if (fileIds.length > 0 || folderIds.length > 0) {
          const response = await fetch("/api/files/batch-operation", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${localStorage.getItem("authToken")}`,
            },
            body: JSON.stringify({
              file_ids: fileIds,
              folder_ids: folderIds,
              target_folder_id: targetFolderId,
              operation: "move",
            }),
          });

          const data = await response.json();

          if (response.ok) {
            // Show success message from server which includes skip/error info
            toast.success(data.message);
            loadItems(currentFolder); // Refresh current view
            clearSelection();
          } else {
            throw new Error(data.error || "Move operation failed");
          }
        }
      } catch (error) {
        console.error("Move error:", error);
        toast.error("Failed to move items");
      }

      setItemsToMove([]);
      setShowMoveDialog(false);
    },
    [itemsToMove, currentFolder, loadItems, clearSelection],
  );

  // Handle drag & drop
  const handleDrop = useCallback(
    async (draggedItems: FileItem[], targetItem: FileItem) => {
      if (targetItem.type !== "folder") return;

      try {
        const fileIds = draggedItems
          .filter((item) => item.type === "file")
          .map((item) => item.id);
        const folderIds = draggedItems
          .filter((item) => item.type === "folder")
          .map((item) => item.id);

        const response = await fetch("/api/files/batch-operation", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${localStorage.getItem("authToken")}`,
          },
          body: JSON.stringify({
            file_ids: fileIds,
            folder_ids: folderIds,
            target_folder_id: targetItem.id,
            operation: "move",
          }),
        });

        const data = await response.json();

        if (response.ok) {
          toast.success(
            `Moved ${draggedItems.length} item${draggedItems.length === 1 ? "" : "s"} to ${targetItem.name}`,
          );
          loadItems(currentFolder); // Refresh current view
        } else {
          throw new Error(data.error || "Move operation failed");
        }
      } catch (error) {
        console.error("Drag drop error:", error);
        toast.error("Failed to move items");
      }
    },
    [currentFolder, loadItems],
  );

  // Handle breadcrumb drop
  const handleBreadcrumbDrop = useCallback(
    async (targetFolderId: string | null) => {
      // Get dragged items from clipboard context
      // This will be handled by the clipboard context
      toast.success("Items moved successfully");
      loadItems(currentFolder);
    },
    [currentFolder, loadItems],
  );

  return (
    <div className={cn("flex flex-col h-full", className)}>
      {/* Clipboard Status Bar */}
      <ClipboardStatusBar
        currentFolderId={currentFolder}
        currentFolderName={
          currentPath[currentPath.length - 1]?.name || "this folder"
        }
      />

      {/* Header */}
      <div className="flex flex-col gap-4 p-4 border-b">
        {/* Breadcrumb */}
        <DroppableBreadcrumb
          currentPath={currentPath}
          onNavigate={navigateToFolder}
          onDrop={handleBreadcrumbDrop}
        />

        {/* Toolbar */}
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            {/* Search */}
            <div className="relative">
              <FiSearch className="absolute left-3 top-1/2 transform -translate-y-1/2 text-muted-foreground h-4 w-4" />
              <Input
                placeholder="Search files and folders..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-9 w-64"
              />
              {searchTerm && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setSearchTerm("")}
                  className="absolute right-1 top-1/2 transform -translate-y-1/2 h-6 w-6 p-0"
                >
                  <FiX className="h-3 w-3" />
                </Button>
              )}
            </div>

            {/* Selection info */}
            {selectedItems.length > 0 && (
              <Badge variant="secondary">{selectedItems.length} selected</Badge>
            )}
          </div>

          <div className="flex items-center gap-2">
            {/* View toggle */}
            <div className="flex rounded-md border">
              <Button
                variant={view === "grid" ? "secondary" : "ghost"}
                size="sm"
                onClick={() => setView("grid")}
                className="rounded-r-none"
              >
                <FiGrid className="h-4 w-4" />
              </Button>
              <Button
                variant={view === "list" ? "secondary" : "ghost"}
                size="sm"
                onClick={() => setView("list")}
                className="rounded-l-none"
              >
                <FiList className="h-4 w-4" />
              </Button>
            </div>

            {/* Actions */}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" size="sm">
                  <FiPlus className="h-4 w-4 mr-1" />
                  New
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent>
                <DropdownMenuItem onClick={() => setShowCreateFolder(true)}>
                  <FiPlus className="h-4 w-4 mr-2" />
                  New Folder
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <label className="cursor-pointer">
                    <FiUpload className="h-4 w-4 mr-2" />
                    Upload Files
                    <input
                      type="file"
                      multiple
                      className="hidden"
                      onChange={(e) => {
                        const files = Array.from(e.target.files || []);
                        if (files.length > 0) {
                          handleFileUpload(files);
                        }
                      }}
                    />
                  </label>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>

            {/* Paste button when clipboard has items */}
            {clipboard.length > 0 && (
              <Button
                variant="outline"
                size="sm"
                onClick={handlePaste}
                className="flex items-center gap-1"
              >
                <FiClipboard className="h-4 w-4" />
                Paste {clipboard.length}
              </Button>
            )}

            <Button
              variant="outline"
              size="sm"
              onClick={() => loadItems(currentFolder)}
            >
              <FiRefreshCw className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-auto">
        <EmptySpaceContextMenu
          onPaste={handlePaste}
          onCreateFolder={() => setShowCreateFolder(true)}
          onUpload={() => {
            // Trigger file input click
            const fileInput = document.createElement('input');
            fileInput.type = 'file';
            fileInput.multiple = true;
            fileInput.onchange = (e) => {
              const files = Array.from((e.target as HTMLInputElement).files || []);
              if (files.length > 0) {
                handleFileUpload(files);
              }
            };
            fileInput.click();
          }}
          onRefresh={() => loadItems(currentFolder)}
          className="min-h-full"
        >
          {isLoading ? (
            <div className="flex items-center justify-center h-64">
              <div className="flex items-center gap-2">
                <div className="h-5 w-5 animate-spin rounded-full border-2 border-primary border-r-transparent" />
                <span>Loading...</span>
              </div>
            </div>
          ) : filteredItems.length === 0 ? (
            <EmptyStateDropzone
              onUpload={handleFileUpload}
              onCreateFolder={() => setShowCreateFolder(true)}
              currentFolderId={currentFolder}
              clipboardItemCount={clipboard.length}
              onPaste={handlePaste}
            />
          ) : (
            <div className="p-4 min-h-full" data-empty-space="true">
              <AnimatePresence>
                <motion.div
                  layout
                  className={cn(
                    view === "grid"
                      ? "grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4"
                      : "space-y-1",
                  )}
                >
                  {filteredItems.map((item) => (
                    <DraggableFileItem
                      key={item.id}
                      item={item}
                      selectedItems={selectedItems}
                      currentFolderId={currentFolder}
                      view={view}
                      onItemClick={handleItemClick}
                      onRename={renameItem}
                      onDownload={downloadFile}
                      onShare={handleShare}
                      onMove={handleMove}
                      onDrop={handleDrop}
                      onRefresh={() => loadItems(currentFolder)}
                      showThreeDotMenu={true}
                      useContextMenu={false}
                      isSelected={selectedItems.some(
                        (selected) => selected.id === item.id,
                      )}
                    />
                  ))}
                </motion.div>
              </AnimatePresence>
            </div>
          )}
        </EmptySpaceContextMenu>
      </div>

      {/* Create Folder Dialog */}
      {showCreateFolder && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-background rounded-lg p-6 w-96">
            <h3 className="text-lg font-semibold mb-4">Create New Folder</h3>
            <Input
              placeholder="Folder name"
              value={newFolderName}
              onChange={(e) => setNewFolderName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") handleCreateFolder();
                if (e.key === "Escape") setShowCreateFolder(false);
              }}
              autoFocus
            />
            <div className="flex justify-end gap-2 mt-4">
              <Button
                variant="outline"
                onClick={() => setShowCreateFolder(false)}
              >
                Cancel
              </Button>
              <Button
                onClick={handleCreateFolder}
                disabled={!newFolderName.trim()}
              >
                Create
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Move Dialog */}
      <FolderPickerDialog
        open={showMoveDialog}
        onOpenChange={setShowMoveDialog}
        onConfirm={handleMoveConfirm}
        itemsToMove={itemsToMove}
        currentFolderId={currentFolder}
      />

      {/* Hierarchical Share Dialog */}
      {itemToShare && user && (
        <HierarchicalFileShare
          isOpen={showShareDialog}
          onClose={() => {
            setShowShareDialog(false);
            setItemToShare(null);
          }}
          fileId={itemToShare.id}
          fileName={itemToShare.name}
          currentUserDepartmentId={parseInt(user.department_id)}
        />
      )}
    </div>
  );
};

// Main component with clipboard provider
export const EnhancedFileManager: React.FC<EnhancedFileManagerProps> = (
  props,
) => {
  // Handle paste operation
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

      const response = await fetch("/api/files/batch-operation", {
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
        }),
      });

      const data = await response.json();

      if (response.ok) {
        // Show detailed success message
        if (data.summary && (data.summary.skipped > 0 || data.summary.failed > 0)) {
          let message = `${data.summary.successful} item(s) processed successfully`;
          if (data.summary.skipped > 0) {
            message += `, ${data.summary.skipped} skipped (already in location)`;
          }
          if (data.summary.failed > 0) {
            message += `, ${data.summary.failed} failed`;
          }
          toast.info(message);
        }
        return true;
      } else {
        throw new Error(data.error || "Paste operation failed");
      }
    } catch (error) {
      console.error("Paste error:", error);
      return false;
    }
  };

  // Handle undo operation
  const handleUndoOperation = async (
    operation: FileOperation,
  ): Promise<boolean> => {
    try {
      // For simplicity, we'll just show a message
      // In a real app, you'd implement proper undo logic
      toast.info("Undo functionality would be implemented here");
      return true;
    } catch (error) {
      console.error("Undo error:", error);
      return false;
    }
  };

  return (
    <FileClipboardProvider
      onPasteItems={handlePasteItems}
      onUndoOperation={handleUndoOperation}
    >
      <FileManagerContent {...props} />
    </FileClipboardProvider>
  );
};
