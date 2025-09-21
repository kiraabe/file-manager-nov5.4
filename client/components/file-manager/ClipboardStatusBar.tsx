import React from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useFileClipboard } from "@/context/FileClipboardContext";
import {
  FiClipboard,
  FiCopy,
  FiScissors,
  FiX,
  FiRotateCcw,
  FiMove,
} from "react-icons/fi";
import { cn } from "@/lib/utils";

interface ClipboardStatusBarProps {
  currentFolderId: string | null;
  currentFolderName?: string;
  className?: string;
}

export const ClipboardStatusBar: React.FC<ClipboardStatusBarProps> = ({
  currentFolderId,
  currentFolderName = "this folder",
  className,
}) => {
  const {
    clipboard,
    isDragMode,
    draggedItems,
    canUndo,
    operationHistory,
    pasteItems,
    clearClipboard,
    undo,
  } = useFileClipboard();

  const hasClipboard = clipboard.length > 0;
  const isDragging = isDragMode && draggedItems.length > 0;
  const showBar = hasClipboard || isDragging || canUndo;

  if (!showBar) return null;

  const handlePaste = async () => {
    await pasteItems(currentFolderId);
  };

  const handleUndo = async () => {
    await undo();
  };

  return (
    <AnimatePresence>
      {showBar && (
        <motion.div
          initial={{ opacity: 0, y: -20, height: 0 }}
          animate={{ opacity: 1, y: 0, height: "auto" }}
          exit={{ opacity: 0, y: -20, height: 0 }}
          transition={{ duration: 0.2, ease: "easeInOut" }}
          className={cn(
            "bg-accent/50 border-b border-border overflow-hidden",
            className,
          )}
        >
          <div className="px-4 py-3">
            <div className="flex items-center justify-between gap-4">
              {/* Clipboard Section */}
              {hasClipboard && (
                <div className="flex items-center gap-3">
                  <div className="flex items-center gap-2">
                    {clipboard[0]?.operation === "copy" ? (
                      <FiCopy className="h-4 w-4 text-blue-600" />
                    ) : (
                      <FiScissors className="h-4 w-4 text-orange-600" />
                    )}
                    <span className="text-sm font-medium">
                      {clipboard.length} item{clipboard.length === 1 ? "" : "s"}{" "}
                      {clipboard[0]?.operation === "copy" ? "copied" : "cut"}
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <Button
                      size="sm"
                      onClick={handlePaste}
                      className="flex items-center gap-1 h-7"
                    >
                      <FiClipboard className="h-3 w-3" />
                      Paste into {currentFolderName}
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={clearClipboard}
                      className="flex items-center gap-1 h-7 text-muted-foreground hover:text-foreground"
                    >
                      <FiX className="h-3 w-3" />
                      Clear
                    </Button>
                  </div>
                </div>
              )}

              {/* Drag Section */}
              {isDragging && (
                <div className="flex items-center gap-3">
                  <div className="flex items-center gap-2">
                    <FiMove className="h-4 w-4 text-green-600" />
                    <span className="text-sm font-medium">
                      Moving {draggedItems.length} item
                      {draggedItems.length === 1 ? "" : "s"}
                    </span>
                  </div>
                  <Badge variant="secondary" className="text-xs">
                    Drop to move
                  </Badge>
                </div>
              )}

              {/* Undo Section */}
              {canUndo && !hasClipboard && !isDragging && (
                <div className="flex items-center gap-3">
                  <div className="flex items-center gap-2">
                    <FiRotateCcw className="h-4 w-4 text-muted-foreground" />
                    <span className="text-sm text-muted-foreground">
                      Last: {operationHistory[0]?.description}
                    </span>
                  </div>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={handleUndo}
                    className="flex items-center gap-1 h-7"
                  >
                    <FiRotateCcw className="h-3 w-3" />
                    Undo
                  </Button>
                </div>
              )}

              {/* Multiple sections */}
              {(hasClipboard || isDragging) && canUndo && (
                <div className="border-l border-border pl-3">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={handleUndo}
                    className="flex items-center gap-1 h-7 text-muted-foreground hover:text-foreground"
                  >
                    <FiRotateCcw className="h-3 w-3" />
                    Undo
                  </Button>
                </div>
              )}
            </div>

            {/* Clipboard Items Preview */}
            {hasClipboard && clipboard.length <= 3 && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                transition={{ delay: 0.1 }}
                className="mt-2 pt-2 border-t border-border/50"
              >
                <div className="flex flex-wrap gap-2">
                  {clipboard.map((clipItem, index) => (
                    <Badge
                      key={`${clipItem.item.id}-${index}`}
                      variant="outline"
                      className={cn(
                        "text-xs flex items-center gap-1",
                        clipItem.operation === "copy"
                          ? "border-blue-200 text-blue-700 bg-blue-50 dark:border-blue-800 dark:text-blue-300 dark:bg-blue-950/20"
                          : "border-orange-200 text-orange-700 bg-orange-50 dark:border-orange-800 dark:text-orange-300 dark:bg-orange-950/20",
                      )}
                    >
                      {clipItem.item.type === "folder" ? "📁" : "📄"}
                      <span className="max-w-[100px] truncate">
                        {clipItem.item.name}
                      </span>
                    </Badge>
                  ))}
                </div>
              </motion.div>
            )}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
