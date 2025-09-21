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
  FiInfo,
  FiCopy,
  FiScissors,
  FiClipboard,
  FiLoader,
} from "react-icons/fi";
import { Progress } from "@/components/ui/progress";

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
  fileCount?: number;
  subfolderCount?: number;
  mimeType?: string;
  extension?: string;
}

interface CustomAction {
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  onClick: (item: FileItem) => void;
  variant?: "default" | "destructive" | "outline" | "secondary" | "ghost" | "link";
}

interface FileGridProps {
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
  downloadButtonText?: string;
  downloadButtonIcon?: React.ComponentType<{ className?: string }>;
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
  customActions?: CustomAction[];
  downloadingFiles?: Set<string>;
  downloadProgress?: {[key: string]: number};
}

export const FileGrid: React.FC<FileGridProps> = ({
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
  downloadButtonText = "Download",
  downloadButtonIcon: DownloadIcon = FiDownload,
  enablePagination = true,
  itemsPerPage = 18,
  onItemsPerPageChange,
  onPaginationChange,
  customActions = [],
  downloadingFiles = new Set(),
  downloadProgress = {},
}) => {
  const [hoveredItem, setHoveredItem] = useState<string | null>(null);
  const [draggedOver, setDraggedOver] = useState<string | null>(null);
  const [draggedItem, setDraggedItem] = useState<string | null>(null);

  // Enhanced pagination hook
  const pagination = useEnhancedPagination({
    items,
    initialItemsPerPage: itemsPerPage,
    viewMode: "grid",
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
    if (bytes === 0) return "0 Bytes";
    const k = 1024;
    const sizes = ["Bytes", "KB", "MB", "GB"];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + " " + sizes[i];
  };

  if (isLoading) {
    return (
      <>
        <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-4">
          {Array.from({ length: itemsPerPage }).map((_, index) => (
            <div
              key={index}
              className="p-4 border rounded-lg bg-card animate-pulse"
            >
              <div className="h-12 bg-muted rounded mb-3"></div>
              <div className="h-4 bg-muted rounded mb-2"></div>
              <div className="h-3 bg-muted rounded w-2/3"></div>
            </div>
          ))}
        </div>
        {enablePagination && (
          <div className="mt-6">
            <div className="h-10 bg-muted rounded animate-pulse"></div>
          </div>
        )}
      </>
    );
  }

  return (
    <div className="space-y-6">
      <div
        className={`grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-3 transition-opacity duration-150 ${
          enablePagination && pagination.isTransitioning
            ? "opacity-50"
            : "opacity-100"
        }`}
      >
        <AnimatePresence mode="wait">
          {displayItems.map((item) => (
            <motion.div
              key={item.id}
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.9 }}
              transition={{ duration: 0.2 }}
              className={`group relative ${
                draggedItem === item.id ? "opacity-50 scale-95" : ""
              }`}
            >
              <div
                className={`p-4 border rounded-lg bg-card hover:bg-accent cursor-pointer transition-all duration-200 ${
                  draggedOver === item.id && item.type === "folder"
                    ? "border-primary bg-primary/10 scale-105 shadow-lg ring-2 ring-primary/20"
                    : ""
                } ${draggedItem === item.id ? "cursor-grabbing opacity-60 transform rotate-3" : "cursor-grab"} ${
                  item.type === "folder" && draggedItem && draggedItem !== item.id
                    ? "hover:border-primary/50 hover:bg-primary/5"
                    : ""
                }`}
                draggable={true}
                onMouseEnter={() => setHoveredItem(item.id)}
                onMouseLeave={() => setHoveredItem(null)}
                onDoubleClick={() => onItemClick(item)}
                onDragStart={(e) => {
                  e.dataTransfer.setData("text/plain", item.id);
                  e.dataTransfer.setData("application/json", JSON.stringify(item));
                  e.dataTransfer.effectAllowed = "move";
                  e.dataTransfer.setDragImage(e.currentTarget, 25, 25);
                  setDraggedItem(item.id);
                  onItemDragStart?.(item);
                  console.log(`Started dragging: ${item.name} (${item.type})`);
                }}
                onDragEnd={(e) => {
                  setDraggedItem(null);
                  onItemDragEnd?.();
                  setDraggedOver(null);
                  console.log(`Ended dragging: ${item.name}`);
                }}
                onDragOver={(e) => {
                  if (item.type === "folder" && draggedItem !== item.id) {
                    e.preventDefault();
                    e.dataTransfer.dropEffect = "move";
                    setDraggedOver(item.id);
                  }
                }}
                onDragEnter={(e) => {
                  if (item.type === "folder" && draggedItem !== item.id) {
                    e.preventDefault();
                    setDraggedOver(item.id);
                  }
                }}
                onDragLeave={(e) => {
                  // Only clear drag over if we're leaving the element, not entering a child
                  const rect = e.currentTarget.getBoundingClientRect();
                  const x = e.clientX;
                  const y = e.clientY;

                  if (x < rect.left || x >= rect.right || y < rect.top || y >= rect.bottom) {
                    setDraggedOver(null);
                  }
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  setDraggedOver(null);

                  const draggedItemId = e.dataTransfer.getData("text/plain");
                  const draggedItemData = e.dataTransfer.getData("application/json");

                  let draggedItem: FileItem | undefined;

                  try {
                    draggedItem = JSON.parse(draggedItemData);
                  } catch {
                    draggedItem = items.find((i) => i.id === draggedItemId);
                  }

                  if (
                    draggedItem &&
                    draggedItem.id !== item.id &&
                    item.type === "folder"
                  ) {
                    console.log(`Dropping ${draggedItem.name} into ${item.name}`);
                    onItemDrop?.(item, draggedItem);
                  }
                }}
              >
                {/* Drop indicator overlay for folders */}
                {draggedOver === item.id && item.type === "folder" && draggedItem !== item.id && (
                  <div className="absolute inset-0 bg-primary/20 border-2 border-primary border-dashed rounded-lg flex items-center justify-center z-10 animate-pulse">
                    <div className="bg-primary text-primary-foreground px-4 py-2 rounded-lg text-sm font-medium shadow-lg flex items-center gap-2">
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 14l-7 7m0 0l-7-7m7 7V3" />
                      </svg>
                      Drop into {item.name}
                    </div>
                  </div>
                )}

                {/* File/Folder Icon */}
                <div className="flex items-center justify-center mb-3">
                  {item.type === "folder" ? (
                    <FileIcon type="folder" className="h-12 w-12" />
                  ) : (
                    <FileIcon
                      type={getFileType(item.name)}
                      className="h-12 w-12"
                    />
                  )}
                </div>

                {/* File Name */}
                <h3
                  className="text-sm font-medium truncate mb-1"
                  title={item.name}
                >
                  {item.name}
                </h3>

                {/* File Details */}
                <div className="text-xs text-muted-foreground space-y-1">
                  {item.type === "file" ? (
                    <>
                      {item.size && <p>{formatFileSize(item.size)}</p>}
                      <p className="truncate">
                        {item.extension?.toUpperCase() || "FILE"}
                      </p>
                    </>
                  ) : (
                    <p>
                      {item.fileCount || 0} files, {item.subfolderCount || 0}{" "}
                      folders
                    </p>
                  )}
                  {item.sharedWith && item.sharedWith > 0 && (
                    <Badge variant="secondary" className="text-xs">
                      Shared with {item.sharedWith}
                    </Badge>
                  )}
                </div>

                {/* Download Progress */}
                {downloadingFiles.has(item.id) && (
                  <div className="absolute inset-0 bg-background/95 rounded-lg flex flex-col items-center justify-center z-10">
                    <div className="text-center space-y-2">
                      <FiLoader className="h-6 w-6 animate-spin text-primary mx-auto" />
                      <p className="text-xs font-medium">Downloading...</p>
                      {downloadProgress[item.id] !== undefined && (
                        <div className="w-24">
                          <Progress
                            value={downloadProgress[item.id]}
                            className="h-1"
                          />
                          <p className="text-xs text-muted-foreground mt-1">
                            {downloadProgress[item.id]}%
                          </p>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* Actions Menu */}
                <div
                  className={`absolute top-2 right-2 transition-opacity ${
                    hoveredItem === item.id ? "opacity-100" : "opacity-0"
                  }`}
                >
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-7 w-7 p-0 bg-background/90 hover:bg-background border border-border/50 shadow-sm"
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
                          <DropdownMenuItem
                            onClick={() => onDownload(item)}
                            disabled={downloadingFiles.has(item.id)}
                          >
                            {downloadingFiles.has(item.id) ? (
                              <FiLoader className="mr-2 h-4 w-4 animate-spin" />
                            ) : (
                              <DownloadIcon className="mr-2 h-4 w-4" />
                            )}
                            {downloadingFiles.has(item.id) ? 'Downloading...' : downloadButtonText}
                          </DropdownMenuItem>
                        </>
                      )}

                      {/* Custom Actions */}
                      {customActions.map((action, index) => (
                        <DropdownMenuItem
                          key={index}
                          onClick={() => action.onClick(item)}
                        >
                          <action.icon className="mr-2 h-4 w-4" />
                          {action.label}
                        </DropdownMenuItem>
                      ))}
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
          viewMode="grid"
          showItemsPerPageSelector={!!onItemsPerPageChange}
          alwaysVisible={true}
          className="mt-6"
        />
      )}
    </div>
  );
};
