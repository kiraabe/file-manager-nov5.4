import React, { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Button } from "@/components/ui/button";
import { useFileClipboard } from "@/context/FileClipboardContext";
import {
  FiHome,
  FiFolder,
  FiChevronRight,
  FiArrowLeft,
  FiMove,
} from "react-icons/fi";
import { cn } from "@/lib/utils";

interface FolderPath {
  id: string | null;
  name: string;
}

interface DroppableBreadcrumbProps {
  currentPath: FolderPath[];
  onNavigate: (folderId: string | null) => void;
  onDrop?: (targetFolderId: string | null) => void;
  className?: string;
}

export const DroppableBreadcrumb: React.FC<DroppableBreadcrumbProps> = ({
  currentPath,
  onNavigate,
  onDrop,
  className,
}) => {
  const { isDragMode, draggedItems, setDropZone } = useFileClipboard();
  const [activeDropZone, setActiveDropZone] = useState<string | null>(null);

  const canGoBack = currentPath.length > 1;

  const handleDragOver = (e: React.DragEvent, pathItem: FolderPath) => {
    if (!isDragMode) return;

    e.preventDefault();
    e.stopPropagation();

    // Check if this is a valid drop target
    const isValidTarget = !draggedItems.some(
      (item) => item.id === pathItem.id || item.type === "folder",
    );

    if (isValidTarget) {
      setActiveDropZone(pathItem.id);
      setDropZone(pathItem.id);
    }
  };

  const handleDragLeave = (e: React.DragEvent) => {
    if (!isDragMode) return;

    // Only clear if truly leaving the breadcrumb area
    if (!(e.currentTarget as HTMLElement).contains(e.relatedTarget as Node)) {
      setActiveDropZone(null);
      setDropZone(null);
    }
  };

  const handleDrop = (e: React.DragEvent, pathItem: FolderPath) => {
    e.preventDefault();
    e.stopPropagation();

    if (!isDragMode || activeDropZone !== pathItem.id) return;

    setActiveDropZone(null);
    setDropZone(null);

    onDrop?.(pathItem.id);
  };

  const handleBack = () => {
    if (canGoBack) {
      const parentIndex = currentPath.length - 2;
      const parentFolder = currentPath[parentIndex];
      onNavigate(parentFolder.id);
    }
  };

  return (
    <div className={cn("flex items-center gap-2", className)}>
      {/* Back button */}
      <Button
        variant="ghost"
        size="sm"
        onClick={handleBack}
        disabled={!canGoBack}
        className="flex items-center gap-1 px-2 py-1"
      >
        <FiArrowLeft className="h-4 w-4" />
        <span className="hidden sm:inline">Back</span>
      </Button>

      {/* Breadcrumb trail */}
      <nav className="flex items-center gap-1 flex-1 min-w-0">
        <div className="flex items-center gap-1 overflow-x-auto scrollbar-hide">
          {currentPath.map((pathItem, index) => {
            const isLast = index === currentPath.length - 1;
            const isActive = activeDropZone === pathItem.id;

            return (
              <React.Fragment key={pathItem.id || "root"}>
                <motion.div
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                  className="relative"
                >
                  <Button
                    variant={isLast ? "secondary" : "ghost"}
                    size="sm"
                    onClick={() => onNavigate(pathItem.id)}
                    onDragOver={(e) => handleDragOver(e, pathItem)}
                    onDragLeave={handleDragLeave}
                    onDrop={(e) => handleDrop(e, pathItem)}
                    className={cn(
                      "flex items-center gap-1 px-3 py-1 transition-all duration-200 min-w-0",
                      isActive &&
                        "border-2 border-dashed border-green-400 bg-green-50 dark:bg-green-950/20",
                      !isLast && "hover:bg-accent",
                    )}
                  >
                    {index === 0 ? (
                      <FiHome className="h-4 w-4 flex-shrink-0" />
                    ) : (
                      <FiFolder className="h-4 w-4 flex-shrink-0" />
                    )}
                    <span className="truncate max-w-[100px] sm:max-w-[150px]">
                      {pathItem.name}
                    </span>

                    {/* Drop preview overlay */}
                    <AnimatePresence>
                      {isActive && (
                        <motion.div
                          initial={{ opacity: 0, scale: 0.9 }}
                          animate={{ opacity: 1, scale: 1 }}
                          exit={{ opacity: 0, scale: 0.9 }}
                          className="absolute inset-0 rounded-md border-2 border-dashed border-green-400 bg-green-50/50 dark:bg-green-950/10 flex items-center justify-center z-10"
                        >
                          <FiMove className="h-3 w-3 text-green-600 dark:text-green-400" />
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </Button>
                </motion.div>

                {/* Separator */}
                {!isLast && (
                  <FiChevronRight className="h-4 w-4 text-muted-foreground flex-shrink-0" />
                )}
              </React.Fragment>
            );
          })}
        </div>
      </nav>

      {/* Drag indicator */}
      <AnimatePresence>
        {isDragMode && draggedItems.length > 0 && (
          <motion.div
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 20 }}
            className="flex items-center gap-2 px-3 py-1 bg-primary/10 rounded-md border border-primary/20"
          >
            <FiMove className="h-4 w-4 text-primary" />
            <span className="text-sm text-primary font-medium">
              Moving {draggedItems.length} item
              {draggedItems.length === 1 ? "" : "s"}
            </span>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
