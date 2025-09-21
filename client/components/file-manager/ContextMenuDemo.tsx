import React from "react";
import { EmptySpaceContextMenu } from "./EmptySpaceContextMenu";
import { FileClipboardProvider } from "@/context/FileClipboardContext";
import { toast } from "sonner";

/**
 * Demo component to showcase the EmptySpaceContextMenu functionality
 * This component demonstrates:
 * 1. Right-click context menu on empty space
 * 2. Paste functionality when items are in clipboard
 * 3. Create folder and upload file options
 * 4. Keyboard shortcuts (Ctrl+V)
 */
export const ContextMenuDemo: React.FC = () => {
  const handlePaste = async () => {
    toast.success("Paste operation completed!");
    return true;
  };

  const handleCreateFolder = () => {
    toast.info("Create folder dialog would open here");
  };

  const handleUpload = () => {
    toast.info("File upload dialog would open here");
  };

  const handleRefresh = () => {
    toast.info("Refreshing file list...");
  };

  return (
    <FileClipboardProvider
      onPasteItems={async (items, targetFolderId) => {
        console.log("Pasting items:", items, "to folder:", targetFolderId);
        return true;
      }}
    >
      <div className="h-screen p-8">
        <h1 className="text-2xl font-bold mb-4">File Manager Context Menu Demo</h1>
        
        <div className="bg-gray-50 dark:bg-gray-900 border-2 border-dashed border-gray-300 dark:border-gray-700 rounded-lg p-8">
          <EmptySpaceContextMenu
            onPaste={handlePaste}
            onCreateFolder={handleCreateFolder}
            onUpload={handleUpload}
            onRefresh={handleRefresh}
            className="min-h-96"
          >
            <div className="text-center text-gray-500 space-y-4">
              <h2 className="text-lg font-semibold">Right-click Context Menu Area</h2>
              <p>Right-click anywhere in this area to see the context menu.</p>
              
              <div className="space-y-2 text-sm">
                <p><strong>Available options:</strong></p>
                <ul className="list-disc list-inside space-y-1">
                  <li>Paste items (if clipboard has content)</li>
                  <li>Create new folder</li>
                  <li>Upload files</li>
                  <li>Refresh view</li>
                </ul>
              </div>
              
              <div className="mt-6 p-4 bg-blue-50 dark:bg-blue-950/30 rounded-lg">
                <p className="text-sm font-medium">💡 Tip:</p>
                <p className="text-sm">Use <kbd className="px-1 py-0.5 bg-gray-200 dark:bg-gray-700 rounded">Ctrl+V</kbd> for quick paste</p>
              </div>
            </div>
          </EmptySpaceContextMenu>
        </div>
        
        <div className="mt-6 p-4 bg-yellow-50 dark:bg-yellow-950/30 rounded-lg">
          <h3 className="font-semibold mb-2">Features Implemented:</h3>
          <ul className="text-sm space-y-1">
            <li>✅ Right-click context menu on empty space</li>
            <li>✅ Paste functionality with clipboard detection</li>
            <li>✅ Keyboard shortcuts (Ctrl+V)</li>
            <li>✅ Proper error handling for duplicate locations</li>
            <li>✅ Enhanced server validation</li>
            <li>✅ Detailed success/error messages</li>
          </ul>
        </div>
      </div>
    </FileClipboardProvider>
  );
};

export default ContextMenuDemo;
