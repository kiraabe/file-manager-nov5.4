import React from "react";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuSub,
  ContextMenuSubContent,
  ContextMenuSubTrigger,
  ContextMenuTrigger,
} from "@/components/ui/context-menu";
import { FileItem, useFileClipboard } from "@/context/FileClipboardContext";
import {
  FiCopy,
  FiScissors,
  FiClipboard,
  FiMove,
  FiDownload,
  FiShare2,
  FiEdit2,
  FiTrash2,
  FiInfo,
  FiFolder,
  FiRefreshCw,
} from "react-icons/fi";
import { cn } from "@/lib/utils";

interface FileContextMenuProps {
  children: React.ReactNode;
  item: FileItem;
  selectedItems?: FileItem[];
  currentFolderId: string | null;
  onRename?: (item: FileItem) => void;
  onDownload?: (item: FileItem) => void;

  onShare?: (item: FileItem) => void;
  onDelete?: (item: FileItem) => void;
  onDetails?: (item: FileItem) => void;
  onMove?: (items: FileItem[]) => void;
  onRefresh?: () => void;

  disabled?: boolean;
}

export const FileContextMenu: React.FC<FileContextMenuProps> = ({
  children,
  item,
  selectedItems = [],
  currentFolderId,
  onRename,
  onDownload,

  onShare,
  onDelete,
  onDetails,
  onMove,
  onRefresh,

  disabled = false,
}) => {
  const {
    copyItems,
    cutItems,
    pasteItems,
    clearClipboard,
    clipboard,
    isItemInClipboard,
    canUndo,
    undo,
  } = useFileClipboard();

  if (disabled) {
    return <>{children}</>;
  }

  // Determine which items to operate on
  const isItemSelected = selectedItems.some(
    (selected) => selected.id === item.id,
  );
  const operationItems =
    isItemSelected && selectedItems.length > 1 ? selectedItems : [item];

  const itemCount = operationItems.length;
  const isMultiple = itemCount > 1;
  const canPaste = clipboard.length > 0;
  const isInClipboard = isItemInClipboard(item.id);

  const handleCopy = () => {
    copyItems(operationItems, currentFolderId);
  };

  const handleCut = () => {
    cutItems(operationItems, currentFolderId);
  };

  const handlePaste = async () => {
    // If right-clicking on a folder, paste INTO that folder
    // Otherwise paste into current directory
    const targetFolderId = item.type === "folder" ? item.id : currentFolderId;
    await pasteItems(targetFolderId);
  };

  const handleMove = () => {
    onMove?.(operationItems);
  };

  const handleUndo = async () => {
    await undo();
  };

  return (
    <ContextMenu>
      <ContextMenuTrigger asChild>{children}</ContextMenuTrigger>
      <ContextMenuContent className="w-56">
        {/* Copy/Cut Operations */}
        <ContextMenuItem
          onClick={handleCopy}
          className="flex items-center gap-2"
        >
          <FiCopy className="h-4 w-4" />
          Copy {isMultiple ? `${itemCount} items` : item.name}
        </ContextMenuItem>

        <ContextMenuItem
          onClick={handleCut}
          className={cn(
            "flex items-center gap-2",
            isInClipboard && "opacity-60",
          )}
        >
          <FiScissors className="h-4 w-4" />
          Cut {isMultiple ? `${itemCount} items` : item.name}
        </ContextMenuItem>

        {/* Paste Operation */}
        {canPaste && (
          <ContextMenuItem
            onClick={handlePaste}
            className="flex items-center gap-2"
          >
            <FiClipboard className="h-4 w-4" />
            Paste {clipboard.length} item{clipboard.length === 1 ? "" : "s"}
            {item.type === "folder" && (
              <span className="text-xs text-muted-foreground ml-auto">
                into {item.name}
              </span>
            )}
          </ContextMenuItem>
        )}

        <ContextMenuSeparator />

        {/* Move Operation */}
        <ContextMenuItem
          onClick={handleMove}
          className="flex items-center gap-2"
        >
          <FiMove className="h-4 w-4" />
          Move {isMultiple ? `${itemCount} items` : item.name}
        </ContextMenuItem>

        <ContextMenuSeparator />

        {/* File-specific operations */}
        {item.type === "file" && (
          <ContextMenuItem
            onClick={() => onDownload?.(item)}
            className="flex items-center gap-2"
          >
            <FiDownload className="h-4 w-4" />
            Download
          </ContextMenuItem>
        )}

        <ContextMenuSeparator />

        {/* Common operations */}
        <ContextMenuItem
          onClick={() => onRename?.(item)}
          className="flex items-center gap-2"
          disabled={isMultiple}
        >
          <FiEdit2 className="h-4 w-4" />
          Rename
        </ContextMenuItem>

        <ContextMenuItem
          onClick={() => onShare?.(item)}
          className="flex items-center gap-2"
          disabled={isMultiple}
        >
          <FiShare2 className="h-4 w-4" />
          Share
        </ContextMenuItem>

        <ContextMenuItem
          onClick={() => onDetails?.(item)}
          className="flex items-center gap-2"
          disabled={isMultiple}
        >
          <FiInfo className="h-4 w-4" />
          Properties
        </ContextMenuItem>

        <ContextMenuSeparator />

        {/* Clipboard management */}
        {clipboard.length > 0 && (
          <ContextMenuSub>
            <ContextMenuSubTrigger className="flex items-center gap-2">
              <FiClipboard className="h-4 w-4" />
              Clipboard
            </ContextMenuSubTrigger>
            <ContextMenuSubContent className="w-48">
              <ContextMenuItem
                onClick={handlePaste}
                className="flex items-center gap-2"
              >
                <FiClipboard className="h-4 w-4" />
                Paste {item.type === "folder" ? `into ${item.name}` : "Here"}
              </ContextMenuItem>
              <ContextMenuItem
                onClick={clearClipboard}
                className="flex items-center gap-2"
              >
                <FiTrash2 className="h-4 w-4" />
                Clear Clipboard
              </ContextMenuItem>
            </ContextMenuSubContent>
          </ContextMenuSub>
        )}

        {/* Undo operation */}
        {canUndo && (
          <>
            <ContextMenuSeparator />
            <ContextMenuItem
              onClick={handleUndo}
              className="flex items-center gap-2"
            >
              <FiRefreshCw className="h-4 w-4" />
              Undo Last Action
            </ContextMenuItem>
          </>
        )}

        {/* Refresh */}
        <ContextMenuSeparator />
        <ContextMenuItem
          onClick={onRefresh}
          className="flex items-center gap-2"
        >
          <FiRefreshCw className="h-4 w-4" />
          Refresh
        </ContextMenuItem>

        {/* Delete */}
        <ContextMenuSeparator />
        <ContextMenuItem
          onClick={() => onDelete?.(item)}
          className="flex items-center gap-2 text-destructive focus:text-destructive"
        >
          <FiTrash2 className="h-4 w-4" />
          Delete {isMultiple ? `${itemCount} items` : item.name}
        </ContextMenuItem>
      </ContextMenuContent>
    </ContextMenu>
  );
};
