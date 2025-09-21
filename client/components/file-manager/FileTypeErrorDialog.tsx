import React from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  FiAlertTriangle,
  FiFile,
  FiFileText,
  FiX,
  FiImage,
  FiArchive,
  FiMusic,
  FiVideo,
  FiCode,
  FiTool
} from "react-icons/fi";
import { getFileTypeCategories, MAX_FILE_SIZE } from "@/config/fileTypes";

interface FileTypeErrorDialogProps {
  isOpen: boolean;
  onClose: () => void;
  rejectedFiles: string[];
}

export const FileTypeErrorDialog: React.FC<FileTypeErrorDialogProps> = ({
  isOpen,
  onClose,
  rejectedFiles,
}) => {
  // Helper to get category suggestion for rejected file
  const getSuggestionForFile = (fileName: string): string => {
    const extension = fileName.split('.').pop()?.toLowerCase() || '';
    if (['exe', 'bat', 'sh', 'dmg', 'pkg'].includes(extension)) {
      return 'Executable files are not allowed for security reasons.';
    }
    if (['jpg', 'jpeg', 'png', 'gif', 'webp', 'svg', 'bmp'].includes(extension)) {
      return 'Image files are not supported. Convert to document format if needed.';
    }
    if (['mp4', 'avi', 'mov', 'wmv', 'mkv', 'flv', 'webm'].includes(extension)) {
      return 'Video files are not supported.';
    }
    if (['mp3', 'wav', 'ogg', 'flac', 'aac', 'wma'].includes(extension)) {
      return 'Audio files are not supported.';
    }
    if (['zip', 'rar', '7z', 'tar', 'gz'].includes(extension)) {
      return 'Archive files are not supported. Extract and upload individual documents.';
    }
    if (['psd', 'ai', 'sketch', 'fig'].includes(extension)) {
      return 'Design files are not supported. Export as document format instead.';
    }
    return 'Only document, text, and CAD files are supported.';
  };
  const fileCategories = getFileTypeCategories();

  const allowedTypes = fileCategories.map(category => ({
    ...category,
    icon: getIconForCategory(category.category),
    color: getColorForCategory(category.category)
  }));

  function getIconForCategory(category: string) {
    switch (category) {
      case "Documents":
        return <FiFileText className="h-4 w-4 text-blue-500" />;
      case "Text & Data":
        return <FiCode className="h-4 w-4 text-purple-500" />;
      case "CAD Files":
        return <FiTool className="h-4 w-4 text-gray-500" />;
      default:
        return <FiFile className="h-4 w-4 text-gray-500" />;
    }
  }

  function getColorForCategory(category: string): string {
    switch (category) {
      case "Documents":
        return "bg-blue-50 border-blue-200";
      case "Text & Data":
        return "bg-purple-50 border-purple-200";
      case "CAD Files":
        return "bg-gray-50 border-gray-200";
      default:
        return "bg-gray-50 border-gray-200";
    }
  }

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-4xl max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center space-x-2 text-destructive">
            <FiAlertTriangle className="h-5 w-5" />
            <span>Unsupported File Type{rejectedFiles.length > 1 ? 's' : ''}</span>
          </DialogTitle>
          <DialogDescription>
            {rejectedFiles.length === 1
              ? "The selected file type is not supported for upload."
              : `${rejectedFiles.length} files were rejected because they are not supported file types.`
            }
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-6">
          {/* Upload Error Summary */}
          <div className="bg-red-50 border border-red-200 rounded-lg p-4">
            <div className="flex items-start space-x-3">
              <FiAlertTriangle className="h-5 w-5 text-red-600 mt-0.5 flex-shrink-0" />
              <div className="flex-1">
                <h3 className="font-semibold text-red-800 text-sm">Upload Failed</h3>
                <p className="text-red-700 text-sm mt-1">
                  {rejectedFiles.length === 1
                    ? "1 file was rejected because its file type is not supported."
                    : `${rejectedFiles.length} files were rejected because their file types are not supported.`
                  }
                </p>
                <div className="mt-2 text-xs text-red-600">
                  Only <strong>Documents</strong>, <strong>Text & Data</strong>, and <strong>CAD files</strong> are allowed for security reasons.
                </div>
              </div>
            </div>
          </div>

          {/* Two Column Layout: Unsupported vs Supported */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">

            {/* Left Column: Rejected Files */}
            <Card className="border-red-200">
              <CardHeader className="pb-3">
                <CardTitle className="text-sm flex items-center space-x-2 text-red-700">
                  <FiX className="h-4 w-4" />
                  <span>Unsupported Files</span>
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="max-h-48 overflow-y-auto space-y-3">
                  {rejectedFiles.map((fileName, index) => {
                    const extension = fileName.split('.').pop()?.toUpperCase() || 'Unknown';
                    const suggestion = getSuggestionForFile(fileName);
                    return (
                      <div key={index} className="bg-red-50 border border-red-200 rounded-md p-3 relative">
                        <div className="absolute top-2 right-2">
                          <FiX className="h-3 w-3 text-red-500" />
                        </div>
                        <div className="flex items-center justify-between mb-2 pr-6">
                          <div className="flex items-center space-x-2 min-w-0 flex-1">
                            <FiFile className="h-4 w-4 text-red-600 flex-shrink-0" />
                            <span className="text-sm font-medium text-red-800 break-all">
                              {fileName}
                            </span>
                          </div>
                          <Badge variant="destructive" className="text-xs">
                            {extension} ❌
                          </Badge>
                        </div>
                        {suggestion && (
                          <div className="flex items-start space-x-2 mt-2 pt-2 border-t border-red-200">
                            <span className="text-sm">💡</span>
                            <p className="text-xs text-red-700 font-medium">
                              {suggestion}
                            </p>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </CardContent>
            </Card>

            {/* Right Column: Supported File Types */}
            <Card className="border-green-200">
              <CardHeader className="pb-3">
                <CardTitle className="text-sm flex items-center space-x-2 text-green-700">
                  <FiFileText className="h-4 w-4" />
                  <span>Supported File Types</span>
                </CardTitle>
                <p className="text-xs text-green-600 mt-1">
                  Upload these file types instead (max {Math.round(MAX_FILE_SIZE / (1024 * 1024))}MB each):
                </p>
              </CardHeader>
              <CardContent>
                <div className="space-y-3">
                  {allowedTypes.map((group, index) => (
                    <div key={index} className={`rounded-lg border p-3 ${group.color.replace('blue', 'green').replace('purple', 'green').replace('gray', 'green')}`}>
                      <div className="flex items-center space-x-2 mb-2">
                        {React.cloneElement(group.icon, { className: group.icon.props.className.replace('blue-500', 'green-600').replace('purple-500', 'green-600').replace('gray-500', 'green-600') })}
                        <span className="text-sm font-medium text-green-800">
                          {group.category}
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-1">
                        {group.types.map((type) => (
                          <Badge key={type} variant="outline" className="text-xs text-green-700 border-green-300 bg-green-50">
                            ✅ .{type.toLowerCase()}
                          </Badge>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Help Section */}
          <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
            <div className="flex items-start space-x-3">
              <FiFileText className="h-4 w-4 text-blue-600 mt-0.5 flex-shrink-0" />
              <div className="text-sm text-blue-800">
                <p className="font-medium mb-1">Need help with file conversion?</p>
                <ul className="text-xs space-y-1 mt-2">
                  <li>• Convert images to PDF using online tools or print-to-PDF</li>
                  <li>• Save documents from applications like Word, Excel, or PowerPoint</li>
                  <li>• Extract files from archives before uploading individually</li>
                  <li>• Contact your administrator for additional file format support</li>
                </ul>
              </div>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex justify-center gap-3 pt-2">
            <Button variant="outline" onClick={onClose} className="min-w-24">
              Cancel
            </Button>
            <Button onClick={onClose} className="min-w-32">
              Try Again
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};
