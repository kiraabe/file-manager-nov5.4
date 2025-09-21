import React from "react";
import {
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { EnhancedDialog } from "@/components/ui/enhanced-dialog";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import {
  FiFile,
  FiUser,
  FiCalendar,
  FiHardDrive,
  FiShare2,
} from "react-icons/fi";
import { SharedFileItem } from "@shared/api";

interface FileDetailsDialogProps {
  file: SharedFileItem | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  debugMode?: boolean;
  isReceived?: boolean;
}

export const FileDetailsDialog: React.FC<FileDetailsDialogProps> = ({
  file,
  open,
  onOpenChange,
  debugMode = false,
  isReceived = true,
}) => {
  if (!file) return null;

  const formatFileSize = (bytes?: number) => {
    if (!bytes) return "Unknown";
    const sizes = ["Bytes", "KB", "MB", "GB"];
    const i = Math.floor(Math.log(bytes) / Math.log(1024));
    return Math.round((bytes / Math.pow(1024, i)) * 100) / 100 + " " + sizes[i];
  };

  const formatDate = (date: Date | string | null | undefined) => {
    if (!date) return "Unknown";

    let parsedDate: Date;
    if (typeof date === "string") {
      parsedDate = new Date(date);
    } else {
      parsedDate = date;
    }

    // Check if the date is valid
    if (isNaN(parsedDate.getTime())) {
      return "Unknown";
    }

    return new Intl.DateTimeFormat("en-US", {
      year: "numeric",
      month: "long",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }).format(parsedDate);
  };

  return (
    <EnhancedDialog
      open={open}
      onOpenChange={onOpenChange}
      cleanupOnClose={true}
      debugName="FileDetailsDialog"
    >
      <DialogContent className="max-w-md max-h-[80vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center space-x-2">
            <FiFile className="h-5 w-5 text-primary" />
            <span className="truncate">File Details</span>
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-6 overflow-hidden">
          {/* File Icon and Name */}
          <div className="flex items-center space-x-3">
            <div className="p-3 rounded-lg bg-primary/10">
              <FiFile className="h-6 w-6 text-primary" />
            </div>
            <div className="flex-1 min-w-0">
              <h3 className="font-medium truncate">{file.name}</h3>
              <Badge variant="secondary" className="mt-1">
                {file.type}
              </Badge>
            </div>
          </div>

          {/* Shared By - Prominent Section */}
          {file.sharedBy && (
            <div className="p-4 rounded-lg bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800">
              <div className="flex items-center space-x-3 min-w-0">
                <div className="p-2 rounded-lg bg-blue-100 dark:bg-blue-900/30 flex-shrink-0">
                  <FiUser className="h-4 w-4 text-blue-600" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-blue-900 dark:text-blue-100">
                    Shared by
                  </p>
                  <p className="font-semibold text-blue-700 dark:text-blue-300 truncate">
                    {file.sharedBy}
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* Caption Message - only for received files (not for sent files) */}
          {isReceived && (
            <div className="p-5 rounded-xl bg-gradient-to-br from-blue-50 via-indigo-50 to-purple-50 dark:from-blue-900/40 dark:via-indigo-900/40 dark:to-purple-900/40 border-2 border-blue-200 dark:border-blue-700 shadow-md relative overflow-hidden">
              {/* Decorative elements */}
              <div className="absolute top-2 right-2 w-6 h-6 bg-blue-200 dark:bg-blue-700 rounded-full opacity-30"></div>
              <div className="absolute bottom-2 left-2 w-4 h-4 bg-indigo-200 dark:bg-indigo-700 rounded-full opacity-30"></div>

              <div className="relative z-10 space-y-4">
                <div className="flex items-center space-x-3">
                  <div className="p-2 rounded-lg bg-blue-500 shadow-sm">
                    <FiUser className="h-5 w-5 text-white" />
                  </div>
                  <div>
                    <p className="text-base font-bold text-blue-900 dark:text-blue-100 tracking-wide">
                      💬 Caption Message
                    </p>
                    <p className="text-sm text-blue-700 dark:text-blue-300 opacity-90">
                      {file.sharedBy ? `Message from ${file.sharedBy}` : 'Attached message'}
                    </p>
                  </div>
                </div>

                <div className="bg-white/80 dark:bg-black/20 rounded-lg p-4 border border-blue-200 dark:border-blue-600 shadow-sm">
                  <div className="relative">
                    <div className="absolute left-0 top-0 bottom-0 w-1 bg-blue-500 rounded-full"></div>
                    {(file.message || file.caption) ? (
                      <p className="text-base text-blue-900 dark:text-blue-100 leading-relaxed whitespace-pre-wrap pl-4 italic">
                        "{file.message || file.caption}"
                      </p>
                    ) : (
                      <p className="text-sm text-blue-600 dark:text-blue-400 pl-4 italic opacity-75">
                        No caption message provided with this file.
                      </p>
                    )}
                  </div>
                </div>

                {/* File context info */}
                <div className="flex items-center justify-between text-xs text-blue-600 dark:text-blue-400 bg-blue-100/60 dark:bg-blue-900/30 rounded-md px-3 py-2">
                  <span className="flex items-center gap-1">
                  <FiShare2 className="h-3 w-3" />
                  {isReceived ? 'Received file' : 'Sent file'}
                </span>
                  {file.sharedAt && (
                    <span>
                      {new Intl.DateTimeFormat("en-US", {
                        month: "short",
                        day: "numeric",
                        hour: "2-digit",
                        minute: "2-digit",
                      }).format(new Date(file.sharedAt))}
                    </span>
                  )}
                </div>
              </div>

              {/* Bottom accent line */}
              <div className="absolute bottom-0 left-0 right-0 h-1 bg-gradient-to-r from-blue-400 to-indigo-500"></div>
            </div>
          )}

          {/* Debug Information (only shown when debugMode is enabled) */}
          {debugMode && (
            <div className="p-4 bg-muted/30 border border-dashed border-muted-foreground/30 rounded-lg">
              <h4 className="text-sm font-semibold mb-2 text-muted-foreground">🐛 Debug Information</h4>
              <div className="space-y-1 text-xs text-muted-foreground font-mono">
                <div>file.message: {file.message ? `"${file.message}"` : 'null/undefined'}</div>
                <div>file.caption: {file.caption ? `"${file.caption}"` : 'null/undefined'}</div>
                <div>Display logic: {file.message || file.caption ? 'Should show caption section' : 'No caption to display'}</div>
                <div>Priority: {file.message ? 'Using message field' : file.caption ? 'Using caption field' : 'No content'}</div>
                <div>File ID: {file.id}</div>
                <div>Shared by: {file.sharedBy || 'Unknown'}</div>
                <div>Shared at: {file.sharedAt ? new Date(file.sharedAt).toISOString() : 'Unknown'}</div>
              </div>
            </div>
          )}

          <Separator />

          {/* File Details */}
          <div className="space-y-4">
            {/* Shared Date */}
            {file.sharedAt && (
              <div className="flex items-center space-x-3 min-w-0">
                <FiShare2 className="h-4 w-4 text-muted-foreground flex-shrink-0" />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium">Shared on</p>
                  <p className="text-sm text-muted-foreground truncate">
                    {formatDate(file.sharedAt)}
                  </p>
                </div>
              </div>
            )}

            {/* File Size */}
            <div className="flex items-center space-x-3 min-w-0">
              <FiHardDrive className="h-4 w-4 text-muted-foreground flex-shrink-0" />
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium">Size</p>
                <p className="text-sm text-muted-foreground truncate">
                  {formatFileSize(file.size)}
                </p>
              </div>
            </div>

            {/* Modified Date */}
            <div className="flex items-center space-x-3 min-w-0">
              <FiCalendar className="h-4 w-4 text-muted-foreground flex-shrink-0" />
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium">Last modified</p>
                <p className="text-sm text-muted-foreground truncate">
                  {formatDate(file.modifiedAt)}
                </p>
              </div>
            </div>
          </div>
        </div>
      </DialogContent>
    </EnhancedDialog>
  );
};
