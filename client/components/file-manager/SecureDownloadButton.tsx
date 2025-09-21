import React from "react";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { FiDownload, FiLoader, FiCheck, FiAlertCircle } from "react-icons/fi";
import { cn } from "@/lib/utils";

interface SecureDownloadButtonProps {
  fileId: string;
  fileName: string;
  isDownloading: boolean;
  downloadProgress?: number;
  onDownload: () => void;
  variant?: "default" | "outline" | "ghost" | "secondary";
  size?: "default" | "sm" | "lg" | "icon";
  className?: string;
  disabled?: boolean;
  showProgress?: boolean;
}

export const SecureDownloadButton: React.FC<SecureDownloadButtonProps> = ({
  fileId,
  fileName,
  isDownloading,
  downloadProgress = 0,
  onDownload,
  variant = "default",
  size = "default",
  className,
  disabled,
  showProgress = true,
}) => {
  const isComplete = downloadProgress === 100;
  const hasError = downloadProgress < 0;

  const getButtonContent = () => {
    if (hasError) {
      return (
        <>
          <FiAlertCircle className="mr-2 h-4 w-4" />
          Failed
        </>
      );
    }

    if (isComplete && !isDownloading) {
      return (
        <>
          <FiCheck className="mr-2 h-4 w-4" />
          Downloaded
        </>
      );
    }

    if (isDownloading) {
      return (
        <>
          <FiLoader className="mr-2 h-4 w-4 animate-spin" />
          {downloadProgress > 0 ? `${downloadProgress}%` : "Starting..."}
        </>
      );
    }

    return (
      <>
        <FiDownload className="mr-2 h-4 w-4" />
        Download
      </>
    );
  };

  const getButtonVariant = () => {
    if (hasError) return "destructive";
    if (isComplete && !isDownloading) return "secondary";
    return variant;
  };

  return (
    <div className={cn("relative", className)}>
      <Button
        variant={getButtonVariant() as any}
        size={size}
        onClick={onDownload}
        disabled={disabled || isDownloading || isComplete}
        className={cn(
          "transition-all duration-200",
          isDownloading && "opacity-90",
          isComplete && "bg-green-500 hover:bg-green-600"
        )}
        title={
          isDownloading
            ? `Downloading ${fileName}... ${downloadProgress}%`
            : isComplete
            ? `Successfully downloaded ${fileName}`
            : hasError
            ? `Failed to download ${fileName}`
            : `Download ${fileName}`
        }
      >
        {getButtonContent()}
      </Button>

      {/* Progress bar overlay */}
      {isDownloading && showProgress && downloadProgress > 0 && (
        <div className="absolute bottom-0 left-0 right-0 h-1 bg-background/20 rounded-b">
          <Progress 
            value={downloadProgress} 
            className="h-full rounded-b"
          />
        </div>
      )}
    </div>
  );
};
