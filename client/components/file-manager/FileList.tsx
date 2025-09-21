import React, { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Badge } from "@/components/ui/badge";
import { EnhancedPaginationControls } from "@/components/ui/enhanced-pagination-controls";
import { useEnhancedPagination } from "@/hooks/useEnhancedPagination";
import { FileIcon, getFileType } from "./FileIcon";
import {
  FiMoreHorizontal,
  FiDownload,
  FiShare2,
  FiEdit2,
  FiTrash2,
  FiFolder,
  FiHardDrive,
  FiUsers,
  FiInfo,
  FiCopy,
  FiScissors,
  FiClipboard,
} from "react-icons/fi";

interface FileItem {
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

interface FileListProps {
  items: FileItem[];
  onItemClick: (item: FileItem) => void;
  onRename: (item: FileItem) => void;
  onDownload: (item: FileItem) => void;
  onShare: (item: FileItem) => void;
  onDetails?: (item: FileItem) => void;
  onCopy?: (item: FileItem) => void;
  onCut?: (item: FileItem) => void;
  onPaste?: () => void;
  canPaste?: boolean;
  isLoading?: boolean;
  onItemDragStart?: (item: FileItem) => void;
  onItemDragEnd?: () => void;
  onItemDrop?: (targetItem: FileItem, draggedItem: FileItem) => void;
  enablePagination?: boolean;
  itemsPerPage?: number;
  onItemsPerPageChange?: (itemsPerPage: number) => void;
  onPaginationChange?: (paginationInfo: {
    currentPage: number;
    totalPages: number;
    startIndex: number;
    endIndex: number;
    totalItems: number;
  }) => void;
}

export const FileList: React.FC<FileListProps> = ({
  items,
  onItemClick,
  onRename,
  onDownload,
  onShare,
  onDetails,
  onCopy,
  onCut,
  onPaste,
  canPaste = false,
  isLoading = false,
  onItemDragStart,
  onItemDragEnd,
  onItemDrop,
  enablePagination = true,
  itemsPerPage = 10,
  onItemsPerPageChange,
  onPaginationChange,
}) => {
  const [hoveredItem, setHoveredItem] = useState<string | null>(null);
  const [draggedOver, setDraggedOver] = useState<string | null>(null);
  const [draggedItem, setDraggedItem] = useState<string | null>(null);

  // Enhanced pagination hook
  const pagination = useEnhancedPagination({
    items,
    initialItemsPerPage: itemsPerPage,
    viewMode: "list",
  });

  // Notify parent of pagination changes
  React.useEffect(() => {
    if (onPaginationChange) {
      onPaginationChange({
        currentPage: pagination.currentPage,
        totalPages: pagination.totalPages,
        startIndex: pagination.startIndex,
        endIndex: pagination.endIndex,
        totalItems: pagination.totalItems,
      });
    }
  }, [pagination.currentPage, pagination.totalPages, pagination.startIndex, pagination.endIndex, pagination.totalItems, onPaginationChange]);

  // Use paginated items if pagination is enabled, otherwise use all items
  const displayItems = enablePagination ? pagination.paginatedItems : items;

  const formatFileSize = (bytes: number): string => {
    if (!bytes || bytes === 0) return "0 Bytes";
    if (bytes < 0) return "Unknown";
    const k = 1024;
    const sizes = ["Bytes", "KB", "MB", "GB"];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + " " + sizes[i];
  };

  if (isLoading) {
    return (
      <div className="space-y-2">
        {Array.from({ length: itemsPerPage }).map((_, index) => (
          <div
            key={index}
            className="grid grid-cols-12 gap-2 p-3 rounded-lg border bg-card animate-pulse"
          >
            <div className="col-span-4 flex items-center">
              <div className="h-8 w-8 bg-muted rounded mr-3"></div>
              <div className="flex-1 space-y-1">
                <div className="h-4 bg-muted rounded w-3/4"></div>
                <div className="h-3 bg-muted rounded w-1/2"></div>
              </div>
            </div>
            <div className="col-span-2 flex items-center">
              <div className="h-4 bg-muted rounded w-16"></div>
            </div>
            <div className="col-span-2 flex items-center">
              <div className="h-4 bg-muted rounded w-20"></div>
            </div>
            <div className="col-span-3 flex items-center">
              <div className="h-4 bg-muted rounded w-24"></div>
            </div>
            <div className="col-span-1 flex items-center justify-end">
              <div className="h-8 w-8 bg-muted rounded"></div>
            </div>
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div
        className={`space-y-1 transition-opacity duration-150 ${
          enablePagination && pagination.isTransitioning
            ? "opacity-50"
            : "opacity-100"
        }`}
      >
        {/* Header Row */}
        <div className="grid grid-cols-12 gap-4 px-3 py-2 text-xs font-medium text-muted-foreground border-b">
          <div className="col-span-4 flex items-center">
            <span>Name</span>
          </div>
          <div className="col-span-2 flex items-center">
            <FiFolder className="h-3 w-3 mr-1" />
            <span>Type</span>
          </div>
          <div className="col-span-2 flex items-center">
            <FiHardDrive className="h-3 w-3 mr-1" />
            <span>Size</span>
          </div>
          <div className="col-span-3 flex items-center">
            <FiUsers className="h-3 w-3 mr-1" />
            <span>Date Modified</span>
          </div>
          <div className="col-span-1"></div>
        </div>

        {/* File Rows */}
        <AnimatePresence mode="wait">
          {displayItems.map((item) => (
            <motion.div
              key={item.id}
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.2 }}
              className={`group relative ${
                draggedItem === item.id ? "opacity-50" : ""
              }`}
            >
              <div
                className={`grid grid-cols-12 gap-2 p-3 rounded-lg hover:bg-accent cursor-pointer transition-all duration-200 ${
                  draggedOver === item.id && item.type === "folder"
                    ? "bg-primary/10 border-primary"
                    : "border border-transparent"
                } ${draggedItem === item.id ? "cursor-grabbing" : "cursor-grab"}`}
                draggable={true}
                onMouseEnter={() => setHoveredItem(item.id)}
                onMouseLeave={() => setHoveredItem(null)}
                onDoubleClick={() => onItemClick(item)}
                onDragStart={(e) => {
                  e.dataTransfer.setData("text/plain", item.id);
                  e.dataTransfer.effectAllowed = "move";
                  setDraggedItem(item.id);
                  onItemDragStart?.(item);
                }}
                onDragEnd={() => {
                  setDraggedItem(null);
                  onItemDragEnd?.();
                  setDraggedOver(null);
                }}
                onDragOver={(e) => {
                  if (item.type === "folder") {
                    e.preventDefault();
                    setDraggedOver(item.id);
                  }
                }}
                onDragLeave={() => {
                  setDraggedOver(null);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  const draggedItemId = e.dataTransfer.getData("text/plain");
                  const draggedItem = items.find((i) => i.id === draggedItemId);
                  if (
                    draggedItem &&
                    draggedItem.id !== item.id &&
                    item.type === "folder"
                  ) {
                    onItemDrop?.(item, draggedItem);
                  }
                  setDraggedOver(null);
                }}
              >
                {/* Drop indicator overlay for folders */}
                {draggedOver === item.id && item.type === "folder" && (
                  <div className="absolute inset-0 bg-primary/20 border-2 border-primary border-dashed rounded-lg flex items-center justify-center z-10">
                    <div className="bg-primary text-primary-foreground px-2 py-1 rounded text-xs font-medium">
                      Drop here
                    </div>
                  </div>
                )}

                {/* Name Column */}
                <div className="col-span-4 flex items-center min-w-0">
                  <div className="mr-3 flex-shrink-0">
                    {item.type === "folder" ? (
                      <FileIcon type="folder" className="h-6 w-6" />
                    ) : (
                      <FileIcon
                        type={getFileType(item.name)}
                        className="h-6 w-6"
                      />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p
                      className="text-sm font-medium truncate"
                      title={item.name}
                    >
                      {item.name}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {item.type === "folder"
                        ? `${item.fileCount || 0} items`
                        : `${item.extension?.toUpperCase() || "FILE"}`}
                    </p>
                  </div>
                </div>

                {/* Type Column */}
                <div className="col-span-2 flex items-center">
                  <p className="text-sm capitalize">
                    {item.type === "folder" ? "Folder" : "File"}
                  </p>
                </div>

                {/* Size Column */}
                <div className="col-span-2 flex items-center">
                  {item.type === "file" ? (
                    item.size ? (
                      <p className="text-sm">{formatFileSize(item.size)}</p>
                    ) : (
                      <p className="text-sm text-muted-foreground">—</p>
                    )
                  ) : (
                    <p className="text-sm text-muted-foreground">—</p>
                  )}
                </div>

                {/* Date Modified Column */}
                <div className="col-span-3 flex items-center">
                  <p className="text-sm text-muted-foreground">
                    {item.modifiedAt
                      ? new Intl.DateTimeFormat("en-US", {
                          month: "short",
                          day: "numeric",
                          year: "numeric",
                          hour: "2-digit",
                          minute: "2-digit",
                        }).format(new Date(item.modifiedAt))
                      : "—"}
                  </p>
                </div>

                {/* Actions Column */}
                <div className="col-span-1 flex items-center justify-end">
                  <div
                    className={`transition-opacity ${
                      hoveredItem === item.id ? "opacity-100" : "opacity-0"
                    }`}
                  >
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-8 w-8 p-0 hover:bg-accent border border-transparent hover:border-border/50"
                          title="More options"
                        >
                          <FiMoreHorizontal className="h-4 w-4 text-muted-foreground hover:text-foreground" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        {/* Copy/Paste Operations */}
                        {onCopy && (
                          <DropdownMenuItem onClick={() => onCopy(item)}>
                            <FiCopy className="mr-2 h-4 w-4" />
                            Copy
                          </DropdownMenuItem>
                        )}
                        {onCut && (
                          <DropdownMenuItem onClick={() => onCut(item)}>
                            <FiScissors className="mr-2 h-4 w-4" />
                            Cut
                          </DropdownMenuItem>
                        )}
                        {onPaste && canPaste && (
                          <DropdownMenuItem onClick={onPaste}>
                            <FiClipboard className="mr-2 h-4 w-4" />
                            Paste
                          </DropdownMenuItem>
                        )}

                        {(onCopy || onCut || onPaste) && (
                          <DropdownMenuSeparator />
                        )}

                        {onDetails && (
                          <DropdownMenuItem onClick={() => onDetails(item)}>
                            <FiInfo className="mr-2 h-4 w-4" />
                            Details
                          </DropdownMenuItem>
                        )}
                        {item.type === "file" && (
                          <>
                            <DropdownMenuItem onClick={() => onDownload(item)}>
                              <FiDownload className="mr-2 h-4 w-4" />
                              Download
                            </DropdownMenuItem>
                          </>
                        )}
                        <DropdownMenuItem onClick={() => onShare(item)}>
                          <FiShare2 className="mr-2 h-4 w-4" />
                          Share
                        </DropdownMenuItem>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem onClick={() => onRename(item)}>
                          <FiEdit2 className="mr-2 h-4 w-4" />
                          Rename
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                </div>
              </div>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>

      {/* Enhanced Pagination Controls */}
      {enablePagination && (
        <EnhancedPaginationControls
          currentPage={pagination.currentPage}
          totalPages={pagination.totalPages}
          onPageChange={pagination.goToPage}
          canGoPrevious={pagination.canGoPrevious}
          canGoNext={pagination.canGoNext}
          startIndex={pagination.startIndex}
          endIndex={pagination.endIndex}
          totalItems={pagination.totalItems}
          itemsPerPage={pagination.itemsPerPage}
          onItemsPerPageChange={(newItemsPerPage) => {
            pagination.setItemsPerPage(newItemsPerPage);
            onItemsPerPageChange?.(newItemsPerPage);
          }}
          viewMode="list"
          showItemsPerPageSelector={!!onItemsPerPageChange}
          alwaysVisible={true}
          className="mt-6"
        />
      )}
    </div>
  );
};
