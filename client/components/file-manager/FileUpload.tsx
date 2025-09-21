import React, { useCallback, useState } from "react";
import { useDropzone } from "react-dropzone";
import { toast } from "sonner";
import { usePermissions } from "@/hooks/usePermissions";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { UnsupportedFileDialog } from "./UnsupportedFileDialog";
import { UploadNotAllowedDialog } from "./UploadNotAllowedDialog";
import { FiUpload, FiX } from "react-icons/fi";
import { SUPPORTED_FILE_TYPES, MAX_FILE_SIZE } from "@/config/fileTypes";

interface FileUploadProps {
  onUpload: (files: File[]) => void;
  isUploading?: boolean;
  uploadProgress?: number;
  folderId?: string;
}


export const FileUpload: React.FC<FileUploadProps> = ({
  onUpload,
  isUploading = false,
  uploadProgress = 0,
  folderId,
}) => {
  const { canUploadFiles, userRole } = usePermissions();
  const [showUnsupportedDialog, setShowUnsupportedDialog] = useState(false);
  const [showUploadNotAllowed, setShowUploadNotAllowed] = useState(false);
  const [uploadNotAllowedReason, setUploadNotAllowedReason] = useState<
    "permissions" | "storage" | "disabled" | "role_restricted"
  >("permissions");

  const onDrop = useCallback(
    (acceptedFiles: File[], rejectedFiles: any[]) => {
      // Check permissions first
      if (!canUploadFiles) {
        console.warn("Upload blocked in FileUpload: No upload permission");
        setUploadNotAllowedReason("permissions");
        setShowUploadNotAllowed(true);
        return;
      }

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
    [onUpload, canUploadFiles],
  );

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    // Remove accept prop to allow all files through for manual validation
    maxSize: MAX_FILE_SIZE,
    disabled: isUploading || !canUploadFiles,
  });

  return (
    <div className="space-y-4">
      <div
        {...getRootProps()}
        className={`
          border-2 border-dashed rounded-lg p-8 text-center transition-colors
          ${
            !canUploadFiles
              ? "border-muted-foreground/25 bg-muted/20 cursor-not-allowed opacity-60"
              : isDragActive
                ? "border-primary bg-primary/5 cursor-pointer"
                : "border-muted-foreground/25 hover:border-primary hover:bg-primary/5 cursor-pointer"
          }
          ${isUploading ? "opacity-50 cursor-not-allowed" : ""}
        `}
      >
        <input {...getInputProps()} />
        <div className="flex flex-col items-center space-y-4">
          <div className="p-4 rounded-full bg-primary/10">
            <FiUpload className="h-8 w-8 text-primary" />
          </div>
          <div>
            <h3 className="text-lg font-semibold">
              {!canUploadFiles
                ? "Upload Not Allowed"
                : isDragActive
                  ? "Drop files here"
                  : "Upload Files"}
            </h3>
            <p className="text-muted-foreground mt-2">
              {!canUploadFiles
                ? "You don't have permission to upload files"
                : "Drag and drop files here, or click to select files"}
            </p>
            {canUploadFiles && (
              <p className="text-sm text-muted-foreground mt-1">
                Accepted: PDF, Excel, Word, PowerPoint, AutoCAD (max 10MB)
              </p>
            )}
          </div>
          {!isDragActive && canUploadFiles && (
            <Button variant="outline" disabled={isUploading}>
              Choose Files
            </Button>
          )}
          {!canUploadFiles && (
            <Button
              variant="outline"
              disabled
              className="cursor-not-allowed"
              onClick={(e) => {
                e.stopPropagation();
                setUploadNotAllowedReason("permissions");
                setShowUploadNotAllowed(true);
              }}
            >
              Permission Required
            </Button>
          )}
        </div>
      </div>

      {isUploading && (
        <div className="space-y-2">
          <div className="flex items-center justify-between text-sm">
            <span>Uploading files...</span>
            <span>{Math.round(uploadProgress)}%</span>
          </div>
          <Progress value={uploadProgress} className="h-2" />
        </div>
      )}

      {/* Unsupported File Type Dialog */}
      <UnsupportedFileDialog
        isOpen={showUnsupportedDialog}
        onClose={() => setShowUnsupportedDialog(false)}
      />

      {/* Upload Not Allowed Dialog */}
      <UploadNotAllowedDialog
        isOpen={showUploadNotAllowed}
        onClose={() => setShowUploadNotAllowed(false)}
        reason={uploadNotAllowedReason}
        userRole={userRole}
      />
    </div>
  );
};
