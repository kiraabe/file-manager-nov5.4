import React, { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { FileDetailsDialog } from "./FileDetailsDialog";
import { SharedFileItem } from "@shared/api";
import { FiTestTube, FiEye, FiMessageSquare } from "react-icons/fi";

/**
 * Test utility component to verify caption display functionality
 * Useful for testing different caption scenarios
 */
export const CaptionDisplayTest: React.FC = () => {
  const [selectedFile, setSelectedFile] = useState<SharedFileItem | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);

  // Test files with different caption scenarios
  const testFiles: SharedFileItem[] = [
    {
      id: "test-1",
      name: "121212.xlsx",
      type: "file",
      size: 26296, // 25.68 KB
      modifiedAt: new Date("2025-08-22T10:07:00Z"),
      sharedAt: new Date("2025-08-28T11:50:00Z"),
      sharedBy: "Kirubel Abebe",
      message: "This is an important Excel file containing the latest financial data. Please review the quarterly reports in sheet 2 and let me know if you have any questions.",
      caption: "Financial data for Q3 review",
    },
    {
      id: "test-2", 
      name: "sample-with-message.pdf",
      type: "file",
      size: 1024000,
      modifiedAt: new Date("2025-08-20T15:30:00Z"),
      sharedAt: new Date("2025-08-28T09:15:00Z"),
      sharedBy: "John Doe",
      message: "Quick message from sender",
    },
    {
      id: "test-3",
      name: "sample-with-caption.docx", 
      type: "file",
      size: 512000,
      modifiedAt: new Date("2025-08-19T12:00:00Z"),
      sharedAt: new Date("2025-08-28T14:20:00Z"),
      sharedBy: "Jane Smith",
      caption: "Document caption only",
    },
    {
      id: "test-4",
      name: "no-caption-file.txt",
      type: "file", 
      size: 2048,
      modifiedAt: new Date("2025-08-21T08:45:00Z"),
      sharedAt: new Date("2025-08-28T16:30:00Z"),
      sharedBy: "Bob Wilson",
      // No message or caption
    },
    {
      id: "test-5",
      name: "both-fields.png",
      type: "file",
      size: 3072000,
      modifiedAt: new Date("2025-08-23T11:20:00Z"),
      sharedAt: new Date("2025-08-28T13:10:00Z"),
      sharedBy: "Alice Johnson",
      message: "Message field content",
      caption: "Caption field content - message should take priority",
    }
  ];

  const openFileDetails = (file: SharedFileItem) => {
    setSelectedFile(file);
    setDialogOpen(true);
  };

  const closeDialog = () => {
    setDialogOpen(false);
    setSelectedFile(null);
  };

  const formatFileSize = (bytes: number): string => {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  const formatDate = (date: Date): string => {
    return new Intl.DateTimeFormat("en-US", {
      month: "long",
      day: "numeric", 
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }).format(date);
  };

  return (
    <div className="p-6 space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <FiTestTube className="h-5 w-5" />
            Caption Display Test Utility
          </CardTitle>
          <p className="text-sm text-muted-foreground">
            Test different caption scenarios to verify functionality
          </p>
        </CardHeader>
      </Card>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {testFiles.map((file) => (
          <Card key={file.id} className="hover:shadow-md transition-shadow">
            <CardContent className="p-4 space-y-3">
              {/* File info */}
              <div>
                <h3 className="font-medium truncate">{file.name}</h3>
                <p className="text-xs text-muted-foreground">
                  {formatFileSize(file.size!)} • Shared by {file.sharedBy}
                </p>
                <p className="text-xs text-muted-foreground">
                  {formatDate(file.sharedAt!)}
                </p>
              </div>

              {/* Caption status */}
              <div className="flex flex-wrap gap-1">
                {file.message && (
                  <Badge variant="secondary" className="text-xs">
                    <FiMessageSquare className="h-3 w-3 mr-1" />
                    Has Message
                  </Badge>
                )}
                {file.caption && (
                  <Badge variant="outline" className="text-xs">
                    Has Caption
                  </Badge>
                )}
                {!file.message && !file.caption && (
                  <Badge variant="destructive" className="text-xs">
                    No Caption/Message
                  </Badge>
                )}
              </div>

              {/* Preview caption content */}
              {(file.message || file.caption) && (
                <div className="p-2 bg-muted rounded text-xs">
                  <p className="truncate">
                    "{file.message || file.caption}"
                  </p>
                </div>
              )}

              {/* Test button */}
              <Button
                onClick={() => openFileDetails(file)}
                variant="outline"
                size="sm"
                className="w-full"
              >
                <FiEye className="h-4 w-4 mr-2" />
                View Details
              </Button>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Debug info */}
      <Card className="bg-muted/50">
        <CardContent className="p-4">
          <h4 className="font-medium mb-2">Debug Information:</h4>
          <ul className="text-sm space-y-1">
            <li>• Files with message field: {testFiles.filter(f => f.message).length}</li>
            <li>• Files with caption field: {testFiles.filter(f => f.caption).length}</li>
            <li>• Files with both: {testFiles.filter(f => f.message && f.caption).length}</li>
            <li>• Files with neither: {testFiles.filter(f => !f.message && !f.caption).length}</li>
            <li>• Expected behavior: Message takes priority over caption</li>
            <li>• Target file "121212.xlsx" is included with realistic data</li>
          </ul>
        </CardContent>
      </Card>

      {/* File Details Dialog */}
      <FileDetailsDialog
        file={selectedFile}
        open={dialogOpen}
        onOpenChange={(open) => {
          if (!open) closeDialog();
        }}
      />
    </div>
  );
};

export default CaptionDisplayTest;
