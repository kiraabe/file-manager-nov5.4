import React, { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import {
  FiHome,
  FiFolder,
  FiChevronRight,
  FiChevronDown,
  FiArrowLeft,
  FiMoreHorizontal,
} from "react-icons/fi";

interface FolderPath {
  id: string | null;
  name: string;
}

interface SubFolder {
  id: string;
  name: string;
  fileCount?: number;
  subfolderCount?: number;
}

interface HorizontalFolderDirectoryProps {
  currentPath: FolderPath[];
  subfolders?: SubFolder[];
  onNavigate: (folderId: string | null) => void;
  onBack?: () => void;
  showBackButton?: boolean;
  className?: string;
  isLoading?: boolean;
}

export const HorizontalFolderDirectory: React.FC<
  HorizontalFolderDirectoryProps
> = ({
  currentPath,
  subfolders = [],
  onNavigate,
  onBack,
  showBackButton = true,
  className = "",
  isLoading = false,
}) => {
  const [expandedFolders, setExpandedFolders] = useState<Set<string>>(
    new Set(),
  );
  const [hoveredFolder, setHoveredFolder] = useState<string | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);

  // Auto-scroll to the end when path changes
  useEffect(() => {
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTo({
        left: scrollContainerRef.current.scrollWidth,
        behavior: "smooth",
      });
    }
  }, [currentPath]);

  const toggleFolderExpansion = (folderId: string) => {
    setExpandedFolders((prev) => {
      const newSet = new Set(prev);
      if (newSet.has(folderId)) {
        newSet.delete(folderId);
      } else {
        newSet.add(folderId);
      }
      return newSet;
    });
  };

  const handleNavigate = (folderId: string | null) => {
    onNavigate(folderId);
    // Clear expansions when navigating
    setExpandedFolders(new Set());
  };

  const handleBack = () => {
    if (onBack) {
      onBack();
    } else if (currentPath.length > 1) {
      const parentIndex = currentPath.length - 2;
      const parentFolder = currentPath[parentIndex];
      handleNavigate(parentFolder.id);
    }
  };

  const canGoBack = currentPath.length > 1;
  const currentFolder = currentPath[currentPath.length - 1];
  const hasSubfolders = subfolders.length > 0;

  // Split path for responsive display
  const visiblePath =
    currentPath.length > 3 ? currentPath.slice(-3) : currentPath;
  const hiddenPathCount = currentPath.length - visiblePath.length;

  return (
    <div
      className={cn(
        "relative bg-gradient-to-r from-background to-muted/20 rounded-xl border shadow-sm overflow-hidden",
        className,
      )}
    >
      {/* Loading overlay */}
      {isLoading && (
        <div className="absolute inset-0 bg-background/50 backdrop-blur-sm z-10 flex items-center justify-center">
          <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-primary"></div>
        </div>
      )}

      {/* Main Navigation Bar */}
      <div className="flex items-center min-h-14 px-4 py-2">
        {/* Back Button */}
        {showBackButton && canGoBack && (
          <motion.div
            initial={{ opacity: 0, x: -10 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -10 }}
          >
            <Button
              variant="ghost"
              size="sm"
              onClick={handleBack}
              className="mr-3 h-8 w-8 p-0 rounded-full hover:bg-primary/10 transition-all duration-200"
              title="Go back to parent folder"
            >
              <FiArrowLeft className="h-4 w-4" />
            </Button>
          </motion.div>
        )}

        {/* Path Navigation Container */}
        <div className="flex-1 flex items-center min-w-0">
          <div
            ref={scrollContainerRef}
            className="flex items-center space-x-1 overflow-x-auto scrollbar-hide scroll-smooth"
            style={{ scrollbarWidth: "none", msOverflowStyle: "none" }}
          >
            {/* Hidden path indicator */}
            {hiddenPathCount > 0 && (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-8 px-2 text-muted-foreground hover:text-foreground rounded-lg"
                  >
                    <FiMoreHorizontal className="h-4 w-4" />
                    <span className="ml-1 text-xs">+{hiddenPathCount}</span>
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start" className="w-48">
                  {currentPath
                    .slice(0, hiddenPathCount)
                    .map((pathItem, index) => (
                      <DropdownMenuItem
                        key={pathItem.id || "home"}
                        onClick={() => handleNavigate(pathItem.id)}
                        className="flex items-center space-x-2"
                      >
                        {pathItem.id === null ? (
                          <FiHome className="h-4 w-4" />
                        ) : (
                          <FiFolder className="h-4 w-4" />
                        )}
                        <span className="truncate">{pathItem.name}</span>
                      </DropdownMenuItem>
                    ))}
                </DropdownMenuContent>
              </DropdownMenu>
            )}

            {/* Visible Path Items */}
            {visiblePath.map((pathItem, index) => {
              const isLast = index === visiblePath.length - 1;
              const isHome = pathItem.id === null;
              const fullIndex = hiddenPathCount + index;

              return (
                <React.Fragment key={pathItem.id || "home"}>
                  <motion.div
                    initial={{ opacity: 0, scale: 0.9 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={{ delay: index * 0.05 }}
                    className="flex items-center"
                  >
                    {/* Path Item */}
                    <Button
                      variant={isLast ? "secondary" : "ghost"}
                      size="sm"
                      onClick={() => !isLast && handleNavigate(pathItem.id)}
                      disabled={isLast}
                      className={cn(
                        "h-8 px-3 rounded-lg transition-all duration-200 flex items-center space-x-2 whitespace-nowrap",
                        isLast
                          ? "bg-primary/10 text-primary cursor-default"
                          : "hover:bg-accent text-muted-foreground hover:text-foreground",
                      )}
                      title={
                        isLast
                          ? `Current: ${pathItem.name}`
                          : `Navigate to ${pathItem.name}`
                      }
                    >
                      {isHome ? (
                        <FiHome className="h-4 w-4" />
                      ) : (
                        <FiFolder className="h-4 w-4" />
                      )}
                      <span className="max-w-32 truncate">{pathItem.name}</span>
                    </Button>
                  </motion.div>

                  {/* Separator */}
                  {!isLast && (
                    <FiChevronRight className="h-3 w-3 text-muted-foreground/60 mx-1 flex-shrink-0" />
                  )}
                </React.Fragment>
              );
            })}
          </div>
        </div>

        {/* Subfolder Toggle */}
        {hasSubfolders && (
          <motion.div
            initial={{ opacity: 0, x: 10 }}
            animate={{ opacity: 1, x: 0 }}
            className="ml-3"
          >
            <Button
              variant="outline"
              size="sm"
              onClick={() => toggleFolderExpansion(currentFolder?.id || "root")}
              className="h-8 px-3 rounded-lg transition-all duration-200 hover:bg-accent"
              title={`${expandedFolders.has(currentFolder?.id || "root") ? "Hide" : "Show"} subfolders`}
            >
              <span className="text-xs font-medium mr-2">
                {subfolders.length} folder{subfolders.length !== 1 ? "s" : ""}
              </span>
              {expandedFolders.has(currentFolder?.id || "root") ? (
                <FiChevronDown className="h-3 w-3" />
              ) : (
                <FiChevronRight className="h-3 w-3" />
              )}
            </Button>
          </motion.div>
        )}
      </div>

      {/* Subfolders Panel */}
      <AnimatePresence>
        {hasSubfolders && expandedFolders.has(currentFolder?.id || "root") && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.3, ease: "easeInOut" }}
            className="border-t bg-muted/30 overflow-hidden"
          >
            <div className="p-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2">
                {subfolders.map((subfolder) => (
                  <motion.div
                    key={subfolder.id}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.2 }}
                    onMouseEnter={() => setHoveredFolder(subfolder.id)}
                    onMouseLeave={() => setHoveredFolder(null)}
                  >
                    <Button
                      variant="ghost"
                      onClick={() => handleNavigate(subfolder.id)}
                      className={cn(
                        "w-full h-auto p-3 rounded-lg border transition-all duration-200 flex flex-col items-start bg-background/50",
                        hoveredFolder === subfolder.id
                          ? "border-primary/40 bg-primary/5 shadow-sm"
                          : "border-border/40 hover:border-border",
                      )}
                    >
                      <div className="flex items-center space-x-2 w-full mb-1">
                        <FiFolder className="h-4 w-4 text-primary" />
                        <span className="font-medium text-sm truncate flex-1 text-left">
                          {subfolder.name}
                        </span>
                      </div>
                      {(subfolder.fileCount !== undefined ||
                        subfolder.subfolderCount !== undefined) && (
                        <div className="text-xs text-muted-foreground">
                          {subfolder.fileCount || 0} files
                          {subfolder.subfolderCount
                            ? `, ${subfolder.subfolderCount} folders`
                            : ""}
                        </div>
                      )}
                    </Button>
                  </motion.div>
                ))}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
