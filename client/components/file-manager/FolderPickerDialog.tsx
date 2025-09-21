import React, { useState, useEffect, useCallback } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { FileItem } from "@/context/FileClipboardContext";
import {
  FiFolder,
  FiChevronRight,
  FiHome,
  FiArrowLeft,
  FiCheck,
} from "react-icons/fi";
import { motion, AnimatePresence } from "framer-motion";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

interface FolderNode {
  id: string | null;
  name: string;
  path: string;
  isExpanded?: boolean;
  children?: FolderNode[];
  isLoading?: boolean;
}

interface FolderPickerDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: (targetFolderId: string | null) => void;
  itemsToMove: FileItem[];
  currentFolderId: string | null;
  title?: string;
  description?: string;
}

export const FolderPickerDialog: React.FC<FolderPickerDialogProps> = ({
  open,
  onOpenChange,
  onConfirm,
  itemsToMove,
  currentFolderId,
  title = "Choose Destination",
  description = "Select where to move the selected items.",
}) => {
  const [selectedFolderId, setSelectedFolderId] = useState<string | null>(null);
  const [currentPath, setCurrentPath] = useState<FolderNode[]>([
    { id: null, name: "Home", path: "/" },
  ]);
  const [folders, setFolders] = useState<FolderNode[]>([]);
  const [isLoading, setIsLoading] = useState(false);

  // Get auth header
  const getAuthHeader = useCallback(() => {
    const token = localStorage.getItem("authToken");
    return token ? { Authorization: `Bearer ${token}` } : {};
  }, []);

  // Load folders for current directory
  const loadFolders = useCallback(
    async (parentId: string | null) => {
      setIsLoading(true);

      // Add timeout protection
      const timeoutId = setTimeout(() => {
        setIsLoading(false);
        toast.error("Loading folders timed out");
      }, 10000); // 10 second timeout

      try {
        const headers = getAuthHeader();
        const response = await fetch(
          `/api/folders?parent_id=${parentId || ""}`,
          {
            headers,
            signal: AbortSignal.timeout(8000), // 8 second fetch timeout
          },
        );

        clearTimeout(timeoutId);

        if (response.ok) {
          const data = await response.json();
          const folderNodes: FolderNode[] = data.folders
            .filter((folder: any) => {
              // Don't show folders that are being moved
              return !itemsToMove.some((item) => item.id === folder.id);
            })
            .map((folder: any) => ({
              id: folder.id,
              name: folder.name,
              path: folder.path || folder.name,
              isExpanded: false,
              children: [],
            }));

          setFolders(folderNodes);
        } else {
          throw new Error(`Failed to load folders: ${response.status}`);
        }
      } catch (error) {
        clearTimeout(timeoutId);
        console.error("Error loading folders:", error);

        if (error.name === "AbortError" || error.name === "TimeoutError") {
          toast.error("Loading folders timed out - please try again");
        } else {
          toast.error("Failed to load folders");
        }
      } finally {
        setIsLoading(false);
      }
    },
    [itemsToMove, getAuthHeader],
  );

  // Navigate to folder
  const navigateToFolder = useCallback(
    (folderId: string | null, folderName: string) => {
      if (folderId === currentFolderId) {
        toast.error("Cannot move items to their current location");
        return;
      }

      // Check if trying to move folder into itself or its descendants
      if (
        itemsToMove.some(
          (item) => item.type === "folder" && item.id === folderId,
        )
      ) {
        toast.error("Cannot move a folder into itself");
        return;
      }

      const newPathItem: FolderNode = {
        id: folderId,
        name: folderName,
        path: folderName,
      };

      setCurrentPath((prev) => [...prev, newPathItem]);
      setSelectedFolderId(folderId);
      loadFolders(folderId);
    },
    [currentFolderId, itemsToMove, loadFolders],
  );

  // Navigate up (breadcrumb)
  const navigateUp = useCallback(
    (targetIndex: number) => {
      const newPath = currentPath.slice(0, targetIndex + 1);
      const targetFolder = newPath[newPath.length - 1];

      setCurrentPath(newPath);
      setSelectedFolderId(targetFolder.id);
      loadFolders(targetFolder.id);
    },
    [currentPath, loadFolders],
  );

  // Handle confirm
  const handleConfirm = () => {
    try {
      onConfirm(selectedFolderId);
    } catch (error) {
      console.error("Error in confirm handler:", error);
      toast.error("Failed to process move operation");
    } finally {
      onOpenChange(false);
    }
  };

  // Handle cancel
  const handleCancel = () => {
    setIsLoading(false);
    onOpenChange(false);
  };

  // Reset state when dialog opens
  useEffect(() => {
    if (open) {
      setSelectedFolderId(null);
      setCurrentPath([{ id: null, name: "Home", path: "/" }]);
      setIsLoading(false); // Reset loading state

      // Load folders with error handling
      loadFolders(null).catch((error) => {
        console.error("Failed to load initial folders:", error);
        setIsLoading(false);
        toast.error("Failed to load folders");
      });
    } else {
      // Cleanup when dialog is closed
      setIsLoading(false);
      setFolders([]);
    }
  }, [open, loadFolders]);

  const currentFolder = currentPath[currentPath.length - 1];
  const canGoBack = currentPath.length > 1;
  const canSelectCurrent = selectedFolderId !== currentFolderId;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FiFolder className="h-5 w-5" />
            {title}
          </DialogTitle>
          <DialogDescription>
            {description} Moving {itemsToMove.length} item
            {itemsToMove.length === 1 ? "" : "s"}.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {/* Breadcrumb */}
          <div className="flex items-center gap-1 text-sm text-muted-foreground">
            {currentPath.map((pathItem, index) => (
              <React.Fragment key={pathItem.id || "root"}>
                <button
                  onClick={() => navigateUp(index)}
                  className={cn(
                    "flex items-center gap-1 px-2 py-1 rounded hover:bg-accent",
                    index === currentPath.length - 1 &&
                      "text-foreground font-medium",
                  )}
                >
                  {index === 0 ? (
                    <FiHome className="h-3 w-3" />
                  ) : (
                    <FiFolder className="h-3 w-3" />
                  )}
                  {pathItem.name}
                </button>
                {index < currentPath.length - 1 && (
                  <FiChevronRight className="h-3 w-3" />
                )}
              </React.Fragment>
            ))}
          </div>

          {/* Current selection */}
          <div className="flex items-center justify-between p-3 bg-accent/50 rounded-lg">
            <div className="flex items-center gap-2">
              <FiCheck className="h-4 w-4 text-green-600" />
              <span className="text-sm">
                Destination: <strong>{currentFolder.name}</strong>
              </span>
            </div>
            {!canSelectCurrent && (
              <span className="text-xs text-muted-foreground">
                Current location
              </span>
            )}
          </div>

          {/* Folder list */}
          <ScrollArea className="h-64 w-full">
            {isLoading ? (
              <div className="flex items-center justify-center p-8">
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <div className="h-4 w-4 animate-spin rounded-full border-2 border-primary border-r-transparent" />
                  Loading folders...
                </div>
              </div>
            ) : folders.length === 0 ? (
              <div className="flex flex-col items-center justify-center p-8 text-center">
                <FiFolder className="h-8 w-8 text-muted-foreground mb-2" />
                <p className="text-sm text-muted-foreground">
                  No subfolders available
                </p>
              </div>
            ) : (
              <div className="space-y-1">
                <AnimatePresence>
                  {folders.map((folder) => (
                    <motion.div
                      key={folder.id}
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -10 }}
                      transition={{ duration: 0.15 }}
                    >
                      <button
                        onClick={() => navigateToFolder(folder.id, folder.name)}
                        className="w-full flex items-center gap-3 p-3 rounded-lg hover:bg-accent transition-colors text-left"
                      >
                        <FiFolder className="h-4 w-4 text-blue-600" />
                        <span className="flex-1 text-sm">{folder.name}</span>
                        <FiChevronRight className="h-4 w-4 text-muted-foreground" />
                      </button>
                    </motion.div>
                  ))}
                </AnimatePresence>
              </div>
            )}
          </ScrollArea>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={handleCancel}>
            Cancel
          </Button>
          <Button onClick={handleConfirm} disabled={!canSelectCurrent}>
            Move Here
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
