import React from "react";
import { FileIcon, getFileType } from "./FileIcon";

interface DragPreviewProps {
  item: {
    id: string;
    name: string;
    type: "file" | "folder";
  };
  isDragging: boolean;
}

export const DragPreview: React.FC<DragPreviewProps> = ({
  item,
  isDragging,
}) => {
  if (!isDragging) return null;

  return (
    <div className="fixed pointer-events-none z-50 opacity-80">
      <div className="bg-background border rounded-lg p-3 shadow-lg flex items-center space-x-3">
        {item.type === "folder" ? (
          <FileIcon type="folder" className="h-8 w-8" />
        ) : (
          <FileIcon type={getFileType(item.name)} className="h-8 w-8" />
        )}
        <span className="text-sm font-medium truncate max-w-32">
          {item.name}
        </span>
      </div>
    </div>
  );
};
