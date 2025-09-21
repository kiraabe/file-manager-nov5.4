import React, { useState, useCallback } from "react";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuShortcut,
  ContextMenuTrigger,
} from "@/components/ui/context-menu";
import { useFileClipboard } from "@/context/FileClipboardContext";
import { FiClipboard, FiFolderPlus, FiUpload, FiRefreshCw } from "react-icons/fi";
import { cn } from "@/lib/utils";

interface EmptySpaceContextMenuProps {
  children: React.ReactNode;
  onPaste?: () => void;
  onCreateFolder?: () => void;
  onUpload?: () => void;
  onRefresh?: () => void;
  disabled?: boolean;
  className?: string;
}

export const EmptySpaceContextMenu: React.FC<EmptySpaceContextMenuProps> = ({
  children,
  onPaste,
  onCreateFolder,
  onUpload,
  onRefresh,
  disabled = false,
  className,
}) => {
  const { clipboard, getClipboardDescription } = useFileClipboard();
  const [contextMenuPosition, setContextMenuPosition] = useState<{
    x: number;
    y: number;
  } | null>(null);

  const canPaste = clipboard.length > 0;

  const handleContextMenu = useCallback((event: React.MouseEvent) => {
    // Only show context menu if right-clicking on empty space
    // Check if the target is the container itself or has the expected data attributes
    const target = event.target as HTMLElement;
    const isEmptySpace = 
      target.dataset.emptySpace === "true" ||
      target.closest('[data-empty-space="true"]') !== null ||
      target.classList.contains('empty-space-area');

    if (!isEmptySpace || disabled) {
      return;
    }

    event.preventDefault();
    event.stopPropagation();
    
    // Store cursor position for menu positioning
    setContextMenuPosition({
      x: event.clientX,
      y: event.clientY,
    });
  }, [disabled]);

  const handlePaste = useCallback(async () => {
    if (canPaste && onPaste) {
      try {
        await onPaste();
      } catch (error) {
        console.error("Paste operation failed:", error);
      }
    }
  }, [canPaste, onPaste]);

  const handleCreateFolder = useCallback(() => {
    if (onCreateFolder) {
      onCreateFolder();
    }
  }, [onCreateFolder]);

  const handleUpload = useCallback(() => {
    if (onUpload) {
      onUpload();
    }
  }, [onUpload]);

  const handleRefresh = useCallback(() => {
    if (onRefresh) {
      onRefresh();
    }
  }, [onRefresh]);

  return (
    <ContextMenu>
      <ContextMenuTrigger asChild>
        <div
          className={cn("min-h-full", className)}
          onContextMenu={handleContextMenu}
          data-empty-space="true"
        >
          {children}
        </div>
      </ContextMenuTrigger>
      
      <ContextMenuContent 
        className="w-56"
        // Position the menu at cursor location if available
        style={contextMenuPosition ? {
          position: 'fixed',
          left: contextMenuPosition.x,
          top: contextMenuPosition.y,
        } : undefined}
      >
        {/* Paste Operation */}
        {canPaste && (
          <>
            <ContextMenuItem 
              onClick={handlePaste}
              className="flex items-center"
            >
              <FiClipboard className="mr-2 h-4 w-4" />
              <span>Paste</span>
              <ContextMenuShortcut>Ctrl+V</ContextMenuShortcut>
            </ContextMenuItem>
            
            {/* Show clipboard info */}
            <ContextMenuItem disabled className="text-xs text-muted-foreground">
              {getClipboardDescription()}
            </ContextMenuItem>
            
            <ContextMenuSeparator />
          </>
        )}

        {/* File Operations */}
        {onCreateFolder && (
          <ContextMenuItem 
            onClick={handleCreateFolder}
            className="flex items-center"
          >
            <FiFolderPlus className="mr-2 h-4 w-4" />
            <span>New Folder</span>
          </ContextMenuItem>
        )}

        {onUpload && (
          <ContextMenuItem 
            onClick={handleUpload}
            className="flex items-center"
          >
            <FiUpload className="mr-2 h-4 w-4" />
            <span>Upload Files</span>
          </ContextMenuItem>
        )}

        {(onCreateFolder || onUpload) && onRefresh && (
          <ContextMenuSeparator />
        )}

        {/* Refresh */}
        {onRefresh && (
          <ContextMenuItem 
            onClick={handleRefresh}
            className="flex items-center"
          >
            <FiRefreshCw className="mr-2 h-4 w-4" />
            <span>Refresh</span>
            <ContextMenuShortcut>F5</ContextMenuShortcut>
          </ContextMenuItem>
        )}

        {/* Show help text when clipboard is empty */}
        {!canPaste && (
          <>
            <ContextMenuItem disabled className="text-xs text-muted-foreground">
              No items in clipboard
            </ContextMenuItem>
            <ContextMenuItem disabled className="text-xs text-muted-foreground">
              Right-click files to copy/cut
            </ContextMenuItem>
          </>
        )}
      </ContextMenuContent>
    </ContextMenu>
  );
};

export default EmptySpaceContextMenu;
