import React, { useState, useCallback } from "react";
import { useDropzone } from "react-dropzone";
import { Button } from "@/components/ui/button";
import { FiUpload, FiFolder, FiPlus, FiClipboard } from "react-icons/fi";
import { SUPPORTED_FILE_TYPES, MAX_FILE_SIZE } from "@/config/fileTypes";
import { UnsupportedFileDialog } from "./UnsupportedFileDialog";

interface EmptyStateDropzoneProps {
  onUpload: (files: File[]) => void;
  onCreateFolder: () => void;
  currentFolderId?: string | null;
  isUploading?: boolean;
  // Optional clipboard functionality
  clipboardItemCount?: number;
  onPaste?: () => void;
}

export const EmptyStateDropzone: React.FC<EmptyStateDropzoneProps> = ({
  onUpload,
  onCreateFolder,
  currentFolderId = null,
  isUploading = false,
  clipboardItemCount = 0,
  onPaste,
}) => {
  const [showUnsupportedDialog, setShowUnsupportedDialog] = useState(false);

  const onDrop = useCallback(
    (acceptedFiles: File[], rejectedFiles: any[]) => {
      // Manual file type validation to ensure dialog shows
      const supportedExtensions = [
        'pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', // Documents
        'txt', 'csv', 'json', 'xml', // Text & Data
        'dwg', 'dxf' // CAD
      ];

      const validFiles: File[] = [];
      const invalidFiles: File[] = [];

      [...acceptedFiles, ...rejectedFiles.map(r => r.file)].forEach((file: File) => {
        const extension = file.name.split('.').pop()?.toLowerCase();
        if (extension && supportedExtensions.includes(extension)) {
          validFiles.push(file);
        } else {
          invalidFiles.push(file);
        }
      });

      // Show dialog for unsupported files and stop processing
      if (invalidFiles.length > 0) {
        setShowUnsupportedDialog(true);
        return; // Important: Don't upload ANY files if some are invalid
      }

      // Process valid files only if ALL files are valid
      if (validFiles.length > 0) {
        onUpload(validFiles);
      }
    },
    [onUpload],
  );

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    // Remove accept prop to allow all files through for manual validation
    maxSize: MAX_FILE_SIZE,
    disabled: isUploading,
  });

  return (
    <div className="flex-1 flex items-center justify-center">
      <div
        {...getRootProps()}
        className={`
          w-full max-w-2xl mx-auto p-12 text-center
          border-2 border-dashed rounded-xl cursor-pointer transition-all duration-200
          ${
            isDragActive
              ? "border-primary bg-primary/5 scale-105"
              : "border-muted-foreground/25 hover:border-primary hover:bg-primary/2"
          }
          ${isUploading ? "opacity-50 cursor-not-allowed" : ""}
        `}
      >
        <input {...getInputProps()} />

        <div className="space-y-6">
          {/* Icon */}
          <div className="flex justify-center">
            <div
              className={`p-6 rounded-full transition-colors ${
                isDragActive ? "bg-primary/20" : "bg-muted/50"
              }`}
            >
              <FiUpload
                className={`h-16 w-16 transition-colors ${
                  isDragActive ? "text-primary" : "text-muted-foreground"
                }`}
              />
            </div>
          </div>

          {/* Content */}
          <div className="space-y-3">
            <h3 className="text-2xl font-semibold">
              {isDragActive ? "Drop your files here!" : "No files yet"}
            </h3>
            <p className="text-muted-foreground text-lg">
              {isDragActive
                ? "Release to upload your files"
                : "Click to upload files"}
            </p>
            <p className="text-sm text-muted-foreground">
              Supports: Documents (PDF, Office), Text files, CAD files (max {Math.round(MAX_FILE_SIZE / (1024 * 1024))}MB each)
            </p>
          </div>

          {/* Actions */}
          {!isDragActive && (
            <div className="flex items-center justify-center gap-3 pt-4">
              <Button
                variant="outline"
                size="lg"
                onClick={(e) => {
                  e.stopPropagation();
                  onCreateFolder();
                }}
                disabled={isUploading}
              >
                <FiFolder className="h-5 w-5 mr-2" />
                Create Folder
              </Button>
              {clipboardItemCount > 0 && onPaste && (
                <Button
                  variant="outline"
                  size="lg"
                  onClick={(e) => {
                    e.stopPropagation();
                    onPaste();
                  }}
                  disabled={isUploading}
                >
                  <FiClipboard className="h-5 w-5 mr-2" />
                  Paste {clipboardItemCount} item
                  {clipboardItemCount === 1 ? "" : "s"}
                </Button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Unsupported File Type Dialog */}
      <UnsupportedFileDialog
        isOpen={showUnsupportedDialog}
        onClose={() => setShowUnsupportedDialog(false)}
      />
    </div>
  );
};
