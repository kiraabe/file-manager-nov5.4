import React from "react";
import { Badge } from "@/components/ui/badge";
import { FileIcon, getFileType } from "./FileIcon";
import { FiFolder, FiMapPin } from "react-icons/fi";

interface SearchResultItemProps {
  item: {
    id: string;
    name: string;
    type: "file" | "folder";
    size?: number;
    modifiedAt: Date;
    fileCount?: number;
    subfolderCount?: number;
    mimeType?: string;
    extension?: string;
    path: string;
    parentFolder?: {
      id: string;
      name: string;
    };
  };
  onClick: () => void;
}

export const SearchResultItem: React.FC<SearchResultItemProps> = ({
  item,
  onClick,
}) => {
  const formatFileSize = (bytes: number): string => {
    if (bytes === 0) return "0 Bytes";
    const k = 1024;
    const sizes = ["Bytes", "KB", "MB", "GB"];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + " " + sizes[i];
  };

  return (
    <div
      className="p-3 rounded-lg border bg-card hover:bg-accent cursor-pointer transition-colors"
      onClick={onClick}
    >
      <div className="flex items-start space-x-3">
        {/* Icon */}
        <div className="flex-shrink-0 mt-1">
          {item.type === "folder" ? (
            <FileIcon type="folder" className="h-6 w-6" />
          ) : (
            <FileIcon type={getFileType(item.name)} className="h-6 w-6" />
          )}
        </div>

        {/* Content */}
        <div className="flex-1 min-w-0">
          <div className="flex items-center space-x-2">
            <h3 className="font-medium truncate">{item.name}</h3>
            <Badge variant="secondary" className="text-xs">
              {item.type === "folder"
                ? "Folder"
                : item.extension?.toUpperCase() || "FILE"}
            </Badge>
          </div>

          {/* Path */}
          <div className="flex items-center space-x-1 mt-1 text-xs text-muted-foreground">
            <FiMapPin className="h-3 w-3" />
            <span className="truncate">{item.path || "Root"}</span>
          </div>

          {/* Details */}
          <div className="flex items-center space-x-4 mt-2 text-xs text-muted-foreground">
            {item.type === "file" ? (
              <>{item.size && <span>{formatFileSize(item.size)}</span>}</>
            ) : (
              <>
                <span>
                  {(item.fileCount || 0) + (item.subfolderCount || 0)} items
                </span>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
