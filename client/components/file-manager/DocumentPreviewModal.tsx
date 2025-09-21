import React, { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Document, Page, pdfjs } from "react-pdf";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { toast } from "sonner";
import {
  FiDownload,
  FiX,
  FiZoomIn,
  FiZoomOut,
  FiRotateCw,
  FiChevronLeft,
  FiChevronRight,
  FiMaximize2,
  FiMinimize2,
  FiLoader,
  FiEye,
  FiAlertCircle,
} from "react-icons/fi";
import { cn } from "@/lib/utils";
import { FileItem } from "@/context/FileClipboardContext";

// Configure PDF.js worker
pdfjs.GlobalWorkerOptions.workerSrc = `//cdnjs.cloudflare.com/ajax/libs/pdf.js/${pdfjs.version}/pdf.worker.min.js`;

interface DocumentPreviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  file: FileItem | null;
  onDownload?: (file: FileItem) => void;
}

type PreviewMode = "pdf" | "office" | "unsupported";

const getSupportedFileTypes = (fileName: string): PreviewMode => {
  const extension = fileName.split(".").pop()?.toLowerCase();

  switch (extension) {
    case "pdf":
      return "pdf";
    case "doc":
    case "docx":
    case "xls":
    case "xlsx":
    case "ppt":
    case "pptx":
    case "odt":
    case "ods":
    case "odp":
      return "office";
    default:
      return "unsupported";
  }
};

const isImageFile = (fileName: string): boolean => {
  const extension = fileName.split(".").pop()?.toLowerCase();
  return ["jpg", "jpeg", "png", "gif", "svg", "bmp", "webp"].includes(
    extension || "",
  );
};

const isTextFile = (fileName: string): boolean => {
  const extension = fileName.split(".").pop()?.toLowerCase();
  return [
    "txt",
    "csv",
    "json",
    "xml",
    "html",
    "css",
    "js",
    "ts",
    "md",
  ].includes(extension || "");
};

const getFileViewUrl = (fileId: string, token?: string): string => {
  if (token) {
    const url = `/api/files/${fileId}/view?token=${token}`;
    return url;
  } else {
    // Use auth header instead of query token
    const url = `/api/files/${fileId}/view`;
    return url;
  }
};

const generateFileToken = async (fileId: string): Promise<string> => {
  try {
    const response = await fetch(`/api/files/${fileId}/token`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${localStorage.getItem("authToken")}`,
      },
    });

    if (!response.ok) {
      throw new Error("Failed to generate token");
    }

    const data = await response.json();
    return data.token;
  } catch (error) {
    console.error("Token generation error:", error);
    throw error;
  }
};

const getPublicFileUrl = (fileId: string, token: string): string => {
  return `/api/files/${fileId}/public?token=${token}`;
};

const getOfficeViewerUrl = (fileId: string, token: string): string => {
  const publicUrl = getPublicFileUrl(fileId, token);
  const fullUrl = window.location.origin + publicUrl;
  const encodedUrl = encodeURIComponent(fullUrl);

  // Use Microsoft Office Online Viewer
  return `https://view.officeapps.live.com/op/embed.aspx?src=${encodedUrl}`;
};

const getGoogleDocsViewerUrl = (fileId: string, token: string): string => {
  const publicUrl = getPublicFileUrl(fileId, token);
  const fullUrl = window.location.origin + publicUrl;
  const encodedUrl = encodeURIComponent(fullUrl);

  // Google Docs Viewer as fallback
  return `https://docs.google.com/gview?url=${encodedUrl}&embedded=true`;
};

export const DocumentPreviewModal: React.FC<DocumentPreviewModalProps> = ({
  isOpen,
  onClose,
  file,
  onDownload,
}) => {
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [numPages, setNumPages] = useState<number>(0);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [scale, setScale] = useState<number>(1.0);
  const [rotation, setRotation] = useState<number>(0);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [useGoogleViewer, setUseGoogleViewer] = useState(false);
  const [fileToken, setFileToken] = useState<string | null>(null);

  const previewMode = file ? getSupportedFileTypes(file.name) : "unsupported";
  const fileViewUrl =
    file && fileToken ? getFileViewUrl(file.id, fileToken) : "";
  const officeViewerUrl =
    file && fileToken
      ? useGoogleViewer
        ? getGoogleDocsViewerUrl(file.id, fileToken)
        : getOfficeViewerUrl(file.id, fileToken)
      : "";

  // Reset state when file changes and generate token
  useEffect(() => {
    const initializePreview = async () => {
      if (file) {
        setIsLoading(true);
        setLoadError(null);
        setCurrentPage(1);
        setScale(1.0);
        setRotation(0);
        setIsFullscreen(false);
        setUseGoogleViewer(false);
        setFileToken(null);

        // Generate token for all file types that need preview
        if (
          previewMode === "pdf" ||
          previewMode === "office" ||
          isImageFile(file.name) ||
          isTextFile(file.name)
        ) {
          try {
            const token = await generateFileToken(file.id);
            setFileToken(token);
          } catch (error) {
            setLoadError("Failed to generate preview token");
            setIsLoading(false);
          }
        }
      }
    };

    initializePreview();
  }, [file, previewMode]);

  // Keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!isOpen) return;

      switch (e.key) {
        case "Escape":
          e.preventDefault();
          onClose();
          break;
        case "ArrowLeft":
          if (previewMode === "pdf" && currentPage > 1) {
            e.preventDefault();
            goToPrevPage();
          }
          break;
        case "ArrowRight":
          if (previewMode === "pdf" && currentPage < numPages) {
            e.preventDefault();
            goToNextPage();
          }
          break;
        case "+":
        case "=":
          if (previewMode === "pdf") {
            e.preventDefault();
            zoomIn();
          }
          break;
        case "-":
          if (previewMode === "pdf") {
            e.preventDefault();
            zoomOut();
          }
          break;
      }
    };

    if (isOpen) {
      document.addEventListener("keydown", handleKeyDown);
    }

    return () => {
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen, previewMode, currentPage, numPages, onClose]);

  const handleDownload = () => {
    if (file && onDownload) {
      onDownload(file);
    }
  };

  const handlePdfLoadSuccess = ({ numPages }: { numPages: number }) => {
    setNumPages(numPages);
    setIsLoading(false);
    setLoadError(null);
  };

  const handlePdfLoadError = (error: Error) => {
    console.error("PDF load error:", error);
    setLoadError("Failed to load PDF document");
    setIsLoading(false);
  };

  const handleOfficeLoadSuccess = () => {
    setIsLoading(false);
    setLoadError(null);
  };

  const handleOfficeLoadError = () => {
    if (!useGoogleViewer) {
      // Try Google Docs Viewer as fallback
      setUseGoogleViewer(true);
      setIsLoading(true);
      setTimeout(() => {
        if (isLoading) {
          setLoadError(
            "Document preview failed. Both Microsoft Office and Google viewers are unavailable. Please try downloading the file.",
          );
          setIsLoading(false);
        }
      }, 10000); // 10 second timeout for Google viewer
    } else {
      setLoadError(
        "Document preview failed. Both Microsoft Office and Google viewers are unavailable. Please try downloading the file.",
      );
      setIsLoading(false);
    }
  };

  const zoomIn = () => setScale((prev) => Math.min(prev + 0.25, 3.0));
  const zoomOut = () => setScale((prev) => Math.max(prev - 0.25, 0.5));
  const rotate = () => setRotation((prev) => (prev + 90) % 360);
  const toggleFullscreen = () => setIsFullscreen((prev) => !prev);

  const goToPrevPage = () => {
    setCurrentPage((prev) => Math.max(prev - 1, 1));
  };

  const goToNextPage = () => {
    setCurrentPage((prev) => Math.min(prev + 1, numPages));
  };

  const formatFileSize = (bytes?: number) => {
    if (!bytes) return "Unknown size";
    const sizes = ["B", "KB", "MB", "GB"];
    const i = Math.floor(Math.log(bytes) / Math.log(1024));
    return `${(bytes / Math.pow(1024, i)).toFixed(1)} ${sizes[i]}`;
  };

  const renderPreviewContent = () => {
    if (!file) return null;

    if (loadError) {
      return (
        <div className="flex-1 flex items-center justify-center p-8">
          <div className="text-center space-y-4">
            <FiAlertCircle className="h-16 w-16 text-destructive mx-auto" />
            <div className="space-y-2">
              <h3 className="text-lg font-semibold">Preview Error</h3>
              <p className="text-muted-foreground max-w-md">{loadError}</p>
            </div>
            <Button onClick={handleDownload} variant="outline">
              <FiDownload className="mr-2 h-4 w-4" />
              Download File Instead
            </Button>
          </div>
        </div>
      );
    }

    if (previewMode === "unsupported") {
      // Try direct view for images and text files
      if (file && (isImageFile(file.name) || isTextFile(file.name))) {
        return (
          <div className="flex-1 flex flex-col">
            {isLoading && (
              <div className="flex items-center justify-center p-4">
                <FiLoader className="h-6 w-6 animate-spin mr-2" />
                <span>
                  Loading {isImageFile(file.name) ? "image" : "text file"}...
                </span>
              </div>
            )}

            {isImageFile(file.name) ? (
              <div className="flex-1 flex items-center justify-center p-4 bg-gray-100 dark:bg-gray-900">
                <img
                  src={fileViewUrl}
                  alt={file.name}
                  className="max-w-full max-h-full object-contain"
                  onLoad={handleOfficeLoadSuccess}
                  onError={handleOfficeLoadError}
                />
              </div>
            ) : (
              <div className="flex-1 overflow-auto p-4">
                <iframe
                  src={fileViewUrl}
                  className="w-full h-full border-0"
                  onLoad={handleOfficeLoadSuccess}
                  onError={handleOfficeLoadError}
                  title={`Preview of ${file.name}`}
                />
              </div>
            )}
          </div>
        );
      }

      return (
        <div className="flex-1 flex items-center justify-center p-8">
          <div className="text-center space-y-4">
            <FiEye className="h-16 w-16 text-muted-foreground mx-auto" />
            <div className="space-y-2">
              <h3 className="text-lg font-semibold">Preview Not Available</h3>
              <p className="text-muted-foreground max-w-md">
                This file type is not supported for preview. You can download
                the file to view it.
              </p>
            </div>
            <Button onClick={handleDownload} variant="outline">
              <FiDownload className="mr-2 h-4 w-4" />
              Download File
            </Button>
          </div>
        </div>
      );
    }

    if (previewMode === "pdf") {
      return (
        <div className="flex-1 flex flex-col">
          {/* PDF Controls */}
          <div className="flex items-center justify-between p-2 border-b bg-muted/30">
            <div className="flex items-center gap-2">
              <Button
                variant="ghost"
                size="sm"
                onClick={goToPrevPage}
                disabled={currentPage <= 1}
                title="Previous page (←)"
              >
                <FiChevronLeft className="h-4 w-4" />
              </Button>
              <span className="text-sm">
                Page {currentPage} of {numPages}
              </span>
              <Button
                variant="ghost"
                size="sm"
                onClick={goToNextPage}
                disabled={currentPage >= numPages}
                title="Next page (→)"
              >
                <FiChevronRight className="h-4 w-4" />
              </Button>
            </div>

            <div className="flex items-center gap-1">
              <Button
                variant="ghost"
                size="sm"
                onClick={zoomOut}
                title="Zoom out (-)"
              >
                <FiZoomOut className="h-4 w-4" />
              </Button>
              <span className="text-sm min-w-16 text-center">
                {Math.round(scale * 100)}%
              </span>
              <Button
                variant="ghost"
                size="sm"
                onClick={zoomIn}
                title="Zoom in (+)"
              >
                <FiZoomIn className="h-4 w-4" />
              </Button>
              <Separator orientation="vertical" className="h-6 mx-1" />
              <Button variant="ghost" size="sm" onClick={rotate} title="Rotate">
                <FiRotateCw className="h-4 w-4" />
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={toggleFullscreen}
                title="Toggle fullscreen"
              >
                {isFullscreen ? (
                  <FiMinimize2 className="h-4 w-4" />
                ) : (
                  <FiMaximize2 className="h-4 w-4" />
                )}
              </Button>
            </div>
          </div>

          {/* PDF Viewer */}
          <div className="flex-1 overflow-auto bg-gray-100 dark:bg-gray-900 flex items-center justify-center p-4">
            <div
              className="bg-white dark:bg-gray-800 shadow-lg"
              style={{ transform: `rotate(${rotation}deg)` }}
            >
              <Document
                file={fileViewUrl}
                onLoadSuccess={handlePdfLoadSuccess}
                onLoadError={handlePdfLoadError}
                loading={
                  <div className="flex items-center justify-center p-8">
                    <FiLoader className="h-8 w-8 animate-spin" />
                  </div>
                }
              >
                <Page
                  pageNumber={currentPage}
                  scale={scale}
                  loading={
                    <div className="flex items-center justify-center p-8">
                      <FiLoader className="h-6 w-6 animate-spin" />
                    </div>
                  }
                />
              </Document>
            </div>
          </div>
        </div>
      );
    }

    if (previewMode === "office") {
      if (!fileToken) {
        return (
          <div className="flex-1 flex items-center justify-center">
            <div className="flex items-center gap-2">
              <FiLoader className="h-6 w-6 animate-spin" />
              <span>Preparing document preview...</span>
            </div>
          </div>
        );
      }

      return (
        <div className="flex-1 flex flex-col">
          {isLoading && (
            <div className="absolute inset-0 flex items-center justify-center bg-background/80 z-10">
              <div className="flex items-center gap-2">
                <FiLoader className="h-6 w-6 animate-spin" />
                <span>
                  {useGoogleViewer
                    ? "Trying alternative viewer..."
                    : "Loading document..."}
                </span>
              </div>
            </div>
          )}

          <iframe
            src={officeViewerUrl}
            className="flex-1 w-full border-0"
            onLoad={handleOfficeLoadSuccess}
            onError={handleOfficeLoadError}
            title={`Preview of ${file.name}`}
            sandbox="allow-scripts allow-same-origin allow-forms"
          />
        </div>
      );
    }

    return null;
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent
        className={cn(
          "p-0 gap-0 max-w-6xl",
          isFullscreen && "max-w-[98vw] h-[98vh]",
        )}
      >
        <DialogHeader className="p-4 pb-2">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <DialogTitle className="truncate max-w-md">
                {file?.name || "Document Preview"}
              </DialogTitle>
              {file && (
                <div className="flex items-center gap-2">
                  <Badge variant="secondary" className="text-xs">
                    {file.name.split(".").pop()?.toUpperCase()}
                  </Badge>
                  <Badge variant="outline" className="text-xs">
                    {formatFileSize(file.size)}
                  </Badge>
                </div>
              )}
            </div>

            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={handleDownload}
                disabled={!file}
              >
                <FiDownload className="mr-2 h-4 w-4" />
                Download
              </Button>
              <Button variant="ghost" size="sm" onClick={onClose}>
                <FiX className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </DialogHeader>

        <Separator />

        <div className={cn("relative", isFullscreen ? "h-[85vh]" : "h-[70vh]")}>
          {renderPreviewContent()}
        </div>
      </DialogContent>
    </Dialog>
  );
};
