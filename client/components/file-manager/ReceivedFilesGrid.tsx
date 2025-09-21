import React, { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { PaginationControls } from "@/components/ui/pagination-controls";
import { usePagination } from "@/hooks/usePagination";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { FileIcon, getFileType } from "./FileIcon";
import { SecureDownloadButton } from "./SecureDownloadButton";
import {
  FiMoreHorizontal,
  FiDownload,
  FiInfo,
  FiShare2,
  FiUser,
  FiCalendar,
  FiClock,
  FiShield,
  FiLoader,
} from "react-icons/fi";
import { SharedFileItem } from "@shared/api";

interface ReceivedFilesGridProps {
  items: SharedFileItem[];
  downloadingFiles: Set<string>;
  downloadProgress: {[key: string]: number};
  onDownload: (item: SharedFileItem) => void;
  onDetails: (item: SharedFileItem) => void;
  onShare?: (item: SharedFileItem) => void;
  isLoading?: boolean;
  enablePagination?: boolean;
  itemsPerPage?: number;
  checkingFiles?: Set<string>;
}

export const ReceivedFilesGrid: React.FC<ReceivedFilesGridProps> = ({
  items,
  downloadingFiles,
  downloadProgress,
  onDownload,
  onDetails,
  onShare,
  isLoading = false,
  enablePagination = true,
  itemsPerPage = 10,
  checkingFiles = new Set(),
}) => {
  const [hoveredItem, setHoveredItem] = useState<string | null>(null);

  // Pagination hook
  const pagination = usePagination({
    items,
    itemsPerPage,
  });

  // Use paginated items if pagination is enabled, otherwise use all items
  const displayItems = enablePagination ? pagination.paginatedItems : items;

  const formatFileSize = (bytes?: number): string => {
    if (!bytes) return 'Unknown size';
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  const formatDate = (date: Date | string | undefined): string => {
    if (!date) return 'Unknown';
    const d = typeof date === 'string' ? new Date(date) : date;
    return d.toLocaleDateString() + ' ' + d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  };

  if (isLoading) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {Array.from({ length: itemsPerPage }).map((_, i) => (
            <Card key={i} className="p-4 animate-pulse">
              <div className="space-y-3">
                <div className="w-12 h-12 bg-muted rounded mx-auto" />
                <div className="h-4 bg-muted rounded" />
                <div className="h-3 bg-muted rounded w-3/4 mx-auto" />
              </div>
            </Card>
          ))}
        </div>
        {enablePagination && (
          <div className="mt-6">
            <div className="h-10 bg-muted rounded animate-pulse"></div>
          </div>
        )}
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <Card className="p-8 text-center">
        <div className="space-y-4">
          <FiShare2 className="w-12 h-12 mx-auto text-muted-foreground opacity-50" />
          <div>
            <h3 className="text-lg font-medium">No files received</h3>
            <p className="text-sm text-muted-foreground">
              Files shared with you will appear here. When colleagues share files with you, they'll be displayed in this grid.
            </p>
          </div>
        </div>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <div className={`grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 transition-opacity duration-150 ${
        enablePagination && pagination.isTransitioning
          ? "opacity-50"
          : "opacity-100"
      }`}>
        <AnimatePresence mode="wait">
          {displayItems.map((item, index) => (
          <motion.div
            key={`${item.id}-${index}-${item.name || 'unknown'}`}
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.95 }}
            transition={{ duration: 0.2 }}
          >
            <Card
              className={`relative p-4 transition-all duration-200 cursor-pointer hover:shadow-md group ${
                downloadingFiles.has(item.id) ? 'opacity-75' : ''
              }`}
              onMouseEnter={() => setHoveredItem(item.id)}
              onMouseLeave={() => setHoveredItem(null)}
            >
              {/* Download Progress Overlay */}
              {downloadingFiles.has(item.id) && (
                <div className="absolute inset-0 bg-background/95 rounded-lg flex flex-col items-center justify-center z-10">
                  <div className="text-center space-y-3">
                    <FiLoader className="h-8 w-8 animate-spin text-primary mx-auto" />
                    <div>
                      <p className="text-sm font-medium">Downloading...</p>
                      {downloadProgress[item.id] !== undefined && (
                        <div className="mt-2 w-32">
                          <Progress 
                            value={downloadProgress[item.id]} 
                            className="h-2"
                          />
                          <p className="text-xs text-muted-foreground mt-1">
                            {downloadProgress[item.id]}%
                          </p>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}

              <CardContent className="p-0 space-y-4">
                {/* File Icon */}
                <div className="flex items-center justify-center">
                  <FileIcon
                    type={item.type === "folder" ? "folder" : getFileType(item.name)}
                    className="h-12 w-12"
                  />
                </div>

                {/* File Info */}
                <div className="space-y-2">
                  <h3 className="font-medium text-sm truncate" title={item.name}>
                    {item.name}
                  </h3>


                  <div className="text-xs text-muted-foreground space-y-1">
                    {item.size && (
                      <div className="flex items-center gap-1">
                        <FiInfo className="h-3 w-3" />
                        <span>{formatFileSize(item.size)}</span>
                      </div>
                    )}

                    {item.sharedBy && (
                      <div className="flex items-center gap-1">
                        <FiUser className="h-3 w-3" />
                        <span className="truncate">Shared by {item.sharedBy}</span>
                      </div>
                    )}

                    {item.sharedAt && (
                      <div className="flex items-center gap-1">
                        <FiClock className="h-3 w-3" />
                        <span>{formatDate(item.sharedAt)}</span>
                      </div>
                    )}

                  </div>

                  {/* Security and Caption Badges */}
                  <div className="flex flex-wrap gap-2">
                    <Badge variant="outline" className="text-xs flex items-center gap-1 w-fit">
                      <FiDownload className="h-3 w-3" />
                      Received File
                    </Badge>
                  </div>
                </div>

                {/* Primary Download Button */}
                <div className="space-y-2">
                  {checkingFiles.has(item.id) ? (
                    <Button
                      disabled
                      variant="default"
                      size="sm"
                      className="w-full"
                    >
                      <FiLoader className="mr-2 h-4 w-4 animate-spin" />
                      Checking availability...
                    </Button>
                  ) : (
                    <SecureDownloadButton
                      fileId={item.id}
                      fileName={item.name}
                      isDownloading={downloadingFiles.has(item.id)}
                      downloadProgress={downloadProgress[item.id]}
                      onDownload={() => onDownload(item)}
                      variant="default"
                      size="sm"
                      className="w-full"
                      showProgress={false} // We handle progress in overlay
                    />
                  )}
                </div>
              </CardContent>

              {/* Action Menu */}
              <div
                className={`absolute top-3 right-3 transition-opacity ${
                  hoveredItem === item.id || downloadingFiles.has(item.id) ? "opacity-100" : "opacity-0"
                }`}
              >
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-8 w-8 p-0 bg-background/90 hover:bg-background border border-border/50 shadow-sm"
                      disabled={downloadingFiles.has(item.id)}
                      title="More options"
                    >
                      <FiMoreHorizontal className="h-4 w-4" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem
                      onClick={() => onDownload(item)}
                      disabled={downloadingFiles.has(item.id) || checkingFiles.has(item.id)}
                    >
                      {downloadingFiles.has(item.id) ? (
                        <FiLoader className="mr-2 h-4 w-4 animate-spin" />
                      ) : checkingFiles.has(item.id) ? (
                        <FiLoader className="mr-2 h-4 w-4 animate-spin" />
                      ) : (
                        <FiDownload className="mr-2 h-4 w-4" />
                      )}
                      {downloadingFiles.has(item.id) ? 'Downloading...' :
                       checkingFiles.has(item.id) ? 'Checking...' : 'Download'}
                    </DropdownMenuItem>
                    
                    <DropdownMenuItem onClick={() => onDetails(item)}>
                      <FiInfo className="mr-2 h-4 w-4" />
                      View Details
                    </DropdownMenuItem>
                    
                    {onShare && (
                      <>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem onClick={() => onShare(item)}>
                          <FiShare2 className="mr-2 h-4 w-4" />
                          Share
                        </DropdownMenuItem>
                      </>
                    )}
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            </Card>
          </motion.div>
          ))}
        </AnimatePresence>
      </div>

      {/* Pagination Controls */}
      {enablePagination && (
        <div className="mt-6">
          {/* Always show pagination info when there are items */}
          {pagination.totalItems > 0 && (
            <div className="text-center text-sm text-muted-foreground mb-4">
              Showing {pagination.startIndex}-{pagination.endIndex} of {pagination.totalItems} files
            </div>
          )}

          {/* Show pagination controls when needed */}
          {pagination.totalPages > 1 && (
            <PaginationControls
              currentPage={pagination.currentPage}
              totalPages={pagination.totalPages}
              onPageChange={pagination.goToPage}
              canGoPrevious={pagination.canGoPrevious}
              canGoNext={pagination.canGoNext}
              startIndex={pagination.startIndex}
              endIndex={pagination.endIndex}
              totalItems={pagination.totalItems}
            />
          )}
        </div>
      )}
    </div>
  );
};
