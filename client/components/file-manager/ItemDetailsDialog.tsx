import React from "react";
import {
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { EnhancedDialog } from "@/components/ui/enhanced-dialog";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  FiFile,
  FiFolder,
  FiCalendar,
  FiHardDrive,
  FiUsers,
  FiUser,
  FiClock,
} from "react-icons/fi";

interface FileItem {
  id: string;
  name: string;
  type: "file" | "folder";
  size?: number;
  modifiedAt: Date;
  createdAt?: Date;
  sharedWith?: number;
  sharedBy?: string;
  sharedAt?: Date;
  sharedWithUsers?: string[];
  fileCount?: number;
  subfolderCount?: number;
  mimeType?: string;
  extension?: string;
  caption?: string;
  message?: string;
}

interface ItemDetailsDialogProps {
  item: FileItem | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export const ItemDetailsDialog: React.FC<ItemDetailsDialogProps> = ({
  item,
  open,
  onOpenChange,
}) => {
  if (!item) return null;

  const formatFileSize = (bytes?: number) => {
    if (!bytes) return "Unknown";
    const sizes = ["Bytes", "KB", "MB", "GB"];
    const i = Math.floor(Math.log(bytes) / Math.log(1024));
    return Math.round((bytes / Math.pow(1024, i)) * 100) / 100 + " " + sizes[i];
  };

  const formatDate = (date: Date | undefined) => {
    if (!date || !(date instanceof Date) || isNaN(date.getTime())) {
      return "Unknown";
    }

    return new Intl.DateTimeFormat("en-US", {
      year: "numeric",
      month: "long",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }).format(date);
  };

  const getItemIcon = () => {
    if (item.type === "folder") {
      return <FiFolder className="h-6 w-6 text-primary" />;
    }
    return <FiFile className="h-6 w-6 text-primary" />;
  };

  return (
    <EnhancedDialog
      open={open}
      onOpenChange={onOpenChange}
      cleanupOnClose={true}
      debugName="ItemDetailsDialog"
    >
      <DialogContent className="max-w-md max-h-[80vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center space-x-2">
            {getItemIcon()}
            <span className="truncate">
              {item.type === "folder" ? "Folder" : "File"} Details
            </span>
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-6 overflow-hidden">
          {/* Item Icon and Name */}
          <div className="flex items-center space-x-3">
            <div className="p-3 rounded-lg bg-primary/10">{getItemIcon()}</div>
            <div className="flex-1 min-w-0">
              <h3 className="font-medium truncate">{item.name}</h3>
              <div className="flex items-center space-x-2 mt-1">
                <Badge variant="secondary">
                  {item.type === "folder"
                    ? "Folder"
                    : item.extension?.toUpperCase() || "FILE"}
                </Badge>
                {item.mimeType && item.type === "file" && (
                  <Badge variant="outline" className="text-xs">
                    {item.mimeType}
                  </Badge>
                )}
              </div>
            </div>
          </div>

          <Separator />

          {/* Item Details */}
          <div className="space-y-4">
            {/* Size */}
            <div className="flex items-center space-x-3 min-w-0">
              <FiHardDrive className="h-4 w-4 text-muted-foreground flex-shrink-0" />
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium">Size</p>
                <p className="text-sm text-muted-foreground truncate">
                  {item.type === "file"
                    ? item.size
                      ? formatFileSize(item.size)
                      : "Unknown"
                    : `${(item.fileCount || 0) + (item.subfolderCount || 0)} items (${item.fileCount || 0} files, ${item.subfolderCount || 0} folders)`}
                </p>
              </div>
            </div>

            {/* Modified Date */}
            <div className="flex items-center space-x-3 min-w-0">
              <FiCalendar className="h-4 w-4 text-muted-foreground flex-shrink-0" />
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium">Last modified</p>
                <p className="text-sm text-muted-foreground truncate">
                  {formatDate(item.modifiedAt)}
                </p>
              </div>
            </div>

            {/* Created Date */}
            {item.createdAt && (
              <div className="flex items-center space-x-3 min-w-0">
                <FiClock className="h-4 w-4 text-muted-foreground flex-shrink-0" />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium">Created</p>
                  <p className="text-sm text-muted-foreground truncate">
                    {formatDate(item.createdAt)}
                  </p>
                </div>
              </div>
            )}

            {/* Shared Information */}
            {(item.sharedWithUsers && item.sharedWithUsers.length > 0) ||
            item.sharedBy ? (
              <>
                <Separator />

                {/* Shared By */}
                {item.sharedBy && (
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
                          {item.sharedBy}
                        </p>
                        {item.sharedAt && (
                          <p className="text-xs text-blue-600 dark:text-blue-400">
                            on {formatDate(item.sharedAt)}
                          </p>
                        )}
                      </div>
                    </div>
                  </div>
                )}

                {/* Share Message */}
                {(item.message || item.caption) && (
                  <div className="p-4 rounded-lg bg-gradient-to-br from-amber-50 via-orange-50 to-yellow-50 dark:from-amber-950/30 dark:via-orange-950/30 dark:to-yellow-950/30 border-2 border-amber-200 dark:border-amber-700 shadow-sm">
                    <div className="space-y-3">
                      <div className="flex items-center space-x-2">
                        <div className="p-1.5 rounded-full bg-amber-100 dark:bg-amber-800/50">
                          <FiUser className="h-4 w-4 text-amber-700 dark:text-amber-300" />
                        </div>
                        <p className="text-sm font-semibold text-amber-900 dark:text-amber-100">
                          💬 Message from sender
                        </p>
                      </div>
                      <div className="pl-8 pr-2">
                        <div className="relative">
                          <div className="absolute left-0 top-0 bottom-0 w-1 bg-amber-300 dark:bg-amber-600 rounded-full opacity-60"></div>
                          <p className="text-sm text-amber-800 dark:text-amber-200 leading-relaxed whitespace-pre-wrap pl-4 font-medium italic">
                            "{item.message || item.caption}"
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* Shared With */}
                {item.sharedWithUsers && item.sharedWithUsers.length > 0 && (
                  <div className="flex items-start space-x-3 min-w-0">
                    <FiUsers className="h-4 w-4 text-muted-foreground flex-shrink-0 mt-1" />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium mb-2">
                        Shared with ({item.sharedWithUsers.length})
                      </p>
                      <div className="space-y-2 max-h-32 overflow-y-auto">
                        {item.sharedWithUsers.map((user, index) => (
                          <div
                            key={index}
                            className="flex items-center space-x-2"
                          >
                            <Avatar className="h-6 w-6">
                              <AvatarFallback className="text-xs bg-primary/10 text-primary">
                                {user.charAt(0).toUpperCase()}
                              </AvatarFallback>
                            </Avatar>
                            <span className="text-sm text-muted-foreground truncate">
                              {user}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                )}
              </>
            ) : null}
          </div>
        </div>
      </DialogContent>
    </EnhancedDialog>
  );
};
