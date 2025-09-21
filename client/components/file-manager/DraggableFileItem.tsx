import React, { useState, useRef, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { FileItem, useFileClipboard } from "@/context/FileClipboardContext";
import { FileContextMenu } from "./FileContextMenu";
import { FileIcon, getFileType } from "./FileIcon";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { useTouchHandler } from "@/utils/touchHandler";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";
import {
  FiCopy,
  FiScissors,
  FiMove,
  FiChevronRight,
  FiMoreHorizontal,
  FiClipboard,
  FiDownload,
  FiShare2,
  FiEdit2,
  FiTrash2,
  FiInfo,
} from "react-icons/fi";

interface DraggableFileItemProps {
  item: FileItem;
  selectedItems?: FileItem[];
  currentFolderId: string | null;
  view?: "grid" | "list";
  onItemClick: (item: FileItem) => void;
  onRename?: (item: FileItem) => void;
  onDownload?: (item: FileItem) => void;

  onShare?: (item: FileItem) => void;
  onDelete?: (item: FileItem) => void;
  onDetails?: (item: FileItem) => void;
  onMove?: (items: FileItem[]) => void;
  onRefresh?: () => void;

  onDrop?: (draggedItems: FileItem[], targetItem: FileItem) => void;
  isSelected?: boolean;
  showThreeDotMenu?: boolean;
  useContextMenu?: boolean;
  className?: string;
}

export const DraggableFileItem: React.FC<DraggableFileItemProps> = ({
  item,
  selectedItems = [],
  currentFolderId,
  view = "grid",
  onItemClick,
  onRename,
  onDownload,

  onShare,
  onDelete,
  onDetails,
  onMove,
  onRefresh,

  onDrop,
  isSelected = false,
  showThreeDotMenu = false,
  useContextMenu = true,
  className,
}) => {
  const {
    startDrag,
    endDrag,
    setDropZone,
    isDragMode,
    draggedItems,
    isItemInClipboard,
  } = useFileClipboard();

  const [isDragging, setIsDragging] = useState(false);
  const [isValidDropTarget, setIsValidDropTarget] = useState(false);
  const [showDropPreview, setShowDropPreview] = useState(false);
  const [isHovered, setIsHovered] = useState(false);
  const itemRef = useRef<HTMLDivElement>(null);

  // Touch handler for mobile gestures
  const { getTouchProps, cleanup } = useTouchHandler({
    onTap: (item) => onItemClick(item),
    onLongPress: (item) => {
      // Show context menu on long press for mobile
      if (onMove) onMove([item]);
    },
    onSwipeLeft: (item) => {
      // Quick action: Move
      if (onMove) onMove([item]);
    },
    onSwipeRight: (item) => {
      // Quick action: Share
      if (onShare) onShare(item);
    },
  });

  // Cleanup touch handler on unmount
  useEffect(() => {
    return cleanup;
  }, [cleanup]);

  const fileType = getFileType(item.name);
  const inClipboard = isItemInClipboard(item.id);
  const isBeingDragged = draggedItems.some(
    (dragItem) => dragItem.id === item.id,
  );

  // Determine drag items (selected items if this item is selected, otherwise just this item)
  const dragItems =
    isSelected && selectedItems.length > 1 ? selectedItems : [item];

  // Clipboard functionality
  const { copyItems, cutItems, pasteItems, clipboard } = useFileClipboard();

  const handleCopy = () => {
    copyItems(dragItems, currentFolderId);
  };

  const handleCut = () => {
    cutItems(dragItems, currentFolderId);
  };

  const handlePaste = async () => {
    // If the dropdown is on a folder, paste INTO that folder
    // Otherwise paste into current directory
    const targetFolderId = item.type === "folder" ? item.id : currentFolderId;
    await pasteItems(targetFolderId);
  };

  const handleMove = () => {
    onMove?.(dragItems);
  };

  const canPaste = clipboard.length > 0;
  const canPasteIntoThisFolder = item.type === "folder" && clipboard.length > 0;

  // Handle drag start
  const handleDragStart = (e: React.DragEvent) => {
    setIsDragging(true);
    startDrag(dragItems);

    // Set drag data
    e.dataTransfer.setData(
      "text/plain",
      JSON.stringify({
        items: dragItems.map((item) => ({
          id: item.id,
          name: item.name,
          type: item.type,
        })),
        operation: "move",
      }),
    );

    // Create custom drag image
    const dragImage = createDragImage(dragItems);
    e.dataTransfer.setDragImage(dragImage, 20, 20);

    // Clean up drag image after a short delay
    setTimeout(() => {
      document.body.removeChild(dragImage);
    }, 100);
  };

  // Handle drag end
  const handleDragEnd = () => {
    setIsDragging(false);
    endDrag();
  };

  // Handle drag over (for drop targets)
  const handleDragOver = (e: React.DragEvent) => {
    if (!isDragMode || isBeingDragged) return;

    e.preventDefault();
    e.stopPropagation();

    // Only folders can be drop targets
    if (item.type === "folder") {
      // Check if valid drop target (not dropping folder into itself or descendant)
      const isValidTarget = !draggedItems.some(
        (dragItem) =>
          dragItem.id === item.id ||
          (dragItem.type === "folder" &&
            couldBeDescendant(dragItem.id, item.id)),
      );

      setIsValidDropTarget(isValidTarget);
      setShowDropPreview(isValidTarget);

      if (isValidTarget) {
        setDropZone(item.id);
      }
    }
  };

  // Handle drag leave
  const handleDragLeave = (e: React.DragEvent) => {
    if (!isDragMode) return;

    // Only hide preview if leaving the actual element (not a child)
    if (!itemRef.current?.contains(e.relatedTarget as Node)) {
      setShowDropPreview(false);
      setIsValidDropTarget(false);
      setDropZone(null);
    }
  };

  // Handle drop
  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();

    if (!isDragMode || !isValidDropTarget || item.type !== "folder") return;

    setShowDropPreview(false);
    setIsValidDropTarget(false);
    setDropZone(null);

    // Handle the drop
    onDrop?.(draggedItems, item);
  };

  // Create custom drag image
  const createDragImage = (items: FileItem[]) => {
    const dragImage = document.createElement("div");
    dragImage.style.cssText = `
      position: absolute;
      top: -1000px;
      left: -1000px;
      background: rgb(255, 255, 255);
      border: 1px solid rgb(229, 231, 235);
      border-radius: 8px;
      padding: 12px;
      box-shadow: 0 10px 15px -3px rgba(0, 0, 0, 0.1);
      display: flex;
      align-items: center;
      gap: 8px;
      max-width: 200px;
      z-index: 1000;
    `;

    if (items.length === 1) {
      dragImage.innerHTML = `
        <div style="width: 16px; height: 16px; flex-shrink: 0;">
          ${items[0].type === "folder" ? "📁" : "📄"}
        </div>
        <span style="font-size: 14px; color: rgb(31, 41, 55); white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">
          ${items[0].name}
        </span>
      `;
    } else {
      dragImage.innerHTML = `
        <div style="width: 16px; height: 16px; flex-shrink: 0;">📦</div>
        <span style="font-size: 14px; color: rgb(31, 41, 55);">
          ${items.length} items
        </span>
      `;
    }

    document.body.appendChild(dragImage);
    return dragImage;
  };

  // Helper function to check if folder could be descendant
  const couldBeDescendant = (
    ancestorId: string,
    descendantId: string,
  ): boolean => {
    // This is a simplified check - in a real app you'd need to check the full hierarchy
    return false; // For now, we'll allow it and let the server validate
  };

  // Format file size
  const formatFileSize = (bytes?: number) => {
    if (!bytes) return "";
    const sizes = ["B", "KB", "MB", "GB"];
    const i = Math.floor(Math.log(bytes) / Math.log(1024));
    return `${(bytes / Math.pow(1024, i)).toFixed(1)} ${sizes[i]}`;
  };

  // Format date
  const formatDate = (date: Date) => {
    return new Intl.DateTimeFormat("en-US", {
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }).format(date);
  };

  const itemContent = (
    <motion.div
      ref={itemRef}
      layout
      initial={{ opacity: 0, scale: 0.9 }}
      animate={{
        opacity: isBeingDragged ? 0.5 : 1,
        scale: isDragging ? 0.95 : 1,
      }}
      transition={{ duration: 0.15 }}
      draggable
      onDragStart={handleDragStart}
      onDragEnd={handleDragEnd}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      onClick={() => onItemClick(item)}
      {...getTouchProps(item)}
      className={cn(
        "group relative cursor-pointer select-none",
        view === "grid"
          ? "flex flex-col items-center p-4 rounded-lg border-2 border-transparent hover:border-primary/20 hover:bg-accent/50 transition-all duration-200"
          : "flex items-center gap-3 p-3 rounded-lg hover:bg-accent/50 transition-colors",
        isSelected && "bg-primary/10 border-primary/30",
        inClipboard && "opacity-60",
        showDropPreview && "border-green-400 bg-green-50 dark:bg-green-950/20",
        canPasteIntoThisFolder &&
          isHovered &&
          "border-blue-300 bg-blue-50/30 dark:bg-blue-950/10",
        className,
      )}
    >
      {/* Drop preview overlay */}
      <AnimatePresence>
        {showDropPreview && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 rounded-lg border-2 border-dashed border-green-400 bg-green-50/50 dark:bg-green-950/10 flex items-center justify-center z-10"
          >
            <div className="flex items-center gap-2 text-green-600 dark:text-green-400 font-medium">
              <FiMove className="h-4 w-4" />
              Drop here
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Clipboard indicator */}
      {inClipboard && (
        <div className="absolute top-1 right-1 z-20">
          <Badge variant="secondary" className="text-xs px-1 py-0">
            <FiCopy className="h-3 w-3" />
          </Badge>
        </div>
      )}

      {/* Paste target indicator */}
      {canPasteIntoThisFolder && isHovered && (
        <div className="absolute top-1 left-1 z-20">
          <Badge
            variant="outline"
            className="text-xs px-1 py-0 bg-blue-50 border-blue-300 text-blue-600 dark:bg-blue-950/20 dark:border-blue-800 dark:text-blue-400"
          >
            <FiClipboard className="h-3 w-3" />
          </Badge>
        </div>
      )}

      {/* Selection indicator */}
      {isSelected && (
        <div className="absolute top-2 left-2 z-20">
          <div className="w-3 h-3 bg-primary rounded-full border border-white" />
        </div>
      )}

      {/* Three-dot menu */}
      {showThreeDotMenu && (
        <div
          className={cn(
            "absolute top-2 right-2 z-20 transition-opacity duration-200",
            isHovered ? "opacity-100" : "opacity-0",
          )}
        >
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="sm"
                className="h-7 w-7 p-0 bg-background/90 hover:bg-background border border-border/50 shadow-sm"
                onClick={(e) => e.stopPropagation()}
                title="More options"
              >
                <FiMoreHorizontal className="h-4 w-4 text-muted-foreground hover:text-foreground" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent
              align="end"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Copy/Paste Operations */}
              <DropdownMenuItem onClick={handleCopy}>
                <FiCopy className="mr-2 h-4 w-4" />
                Copy
              </DropdownMenuItem>
              <DropdownMenuItem onClick={handleCut}>
                <FiScissors className="mr-2 h-4 w-4" />
                Cut
              </DropdownMenuItem>
              {canPaste && (
                <DropdownMenuItem onClick={handlePaste}>
                  <FiClipboard className="mr-2 h-4 w-4" />
                  Paste {item.type === "folder" ? `into ${item.name}` : "Here"}
                </DropdownMenuItem>
              )}
              <DropdownMenuItem onClick={handleMove}>
                <FiMove className="mr-2 h-4 w-4" />
                Move
              </DropdownMenuItem>

              <DropdownMenuSeparator />

              {/* File/Folder specific operations */}
              {item.type === "file" && (
                <DropdownMenuItem onClick={() => onDownload?.(item)}>
                  <FiDownload className="mr-2 h-4 w-4" />
                  Download
                </DropdownMenuItem>
              )}
              <DropdownMenuItem onClick={() => onShare?.(item)}>
                <FiShare2 className="mr-2 h-4 w-4" />
                Share
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={() => onRename?.(item)}>
                <FiEdit2 className="mr-2 h-4 w-4" />
                Rename
              </DropdownMenuItem>
              {onDetails && (
                <DropdownMenuItem onClick={() => onDetails(item)}>
                  <FiInfo className="mr-2 h-4 w-4" />
                  Details
                </DropdownMenuItem>
              )}
              <DropdownMenuSeparator />
              <DropdownMenuItem
                onClick={() => onDelete?.(item)}
                className="text-destructive focus:text-destructive"
              >
                <FiTrash2 className="mr-2 h-4 w-4" />
                Delete
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      )}

      {view === "grid" ? (
        // Grid view
        <>
          <div className="flex flex-col items-center space-y-2">
            <FileIcon type={fileType} className="h-12 w-12" />
            <div className="text-center space-y-1">
              <p className="text-sm font-medium line-clamp-2 max-w-[120px]">
                {item.name}
              </p>
              <div className="flex flex-col gap-1 text-xs text-muted-foreground">
                {item.type === "file" && item.size && (
                  <span>{formatFileSize(item.size)}</span>
                )}
                {item.type === "folder" && (
                  <span>
                    {item.fileCount || 0} files, {item.subfolderCount || 0}{" "}
                    folders
                  </span>
                )}
                <span>{formatDate(item.modifiedAt)}</span>
              </div>
            </div>
          </div>
          {item.sharedWith && item.sharedWith > 0 && (
            <Badge variant="outline" className="mt-2 text-xs">
              Shared with {item.sharedWith}
            </Badge>
          )}
        </>
      ) : (
        // List view
        <>
          <FileIcon type={fileType} className="h-8 w-8 flex-shrink-0" />
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2">
              <p className="text-sm font-medium truncate">{item.name}</p>
              {item.sharedWith && item.sharedWith > 0 && (
                <Badge variant="outline" className="text-xs">
                  Shared
                </Badge>
              )}
            </div>
            <div className="flex items-center gap-4 text-xs text-muted-foreground">
              {item.type === "file" && item.size && (
                <span>{formatFileSize(item.size)}</span>
              )}
              {item.type === "folder" && (
                <span>
                  {item.fileCount || 0} files, {item.subfolderCount || 0}{" "}
                  folders
                </span>
              )}
              <span>{formatDate(item.modifiedAt)}</span>
            </div>
          </div>
          {item.type === "folder" && (
            <FiChevronRight className="h-4 w-4 text-muted-foreground group-hover:text-foreground transition-colors" />
          )}
        </>
      )}
    </motion.div>
  );

  return useContextMenu ? (
    <FileContextMenu
      item={item}
      selectedItems={selectedItems}
      currentFolderId={currentFolderId}
      onRename={onRename}
      onDownload={onDownload}
      onShare={onShare}
      onDelete={onDelete}
      onDetails={onDetails}
      onMove={onMove}
      onRefresh={onRefresh}
    >
      {itemContent}
    </FileContextMenu>
  ) : (
    itemContent
  );
};
