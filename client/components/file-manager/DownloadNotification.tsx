import React, { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import {
  FiDownload,
  FiLoader,
  FiCheck,
  FiX,
  FiAlertCircle,
  FiFileText,
} from "react-icons/fi";

interface DownloadNotificationProps {
  downloads: Array<{
    id: string;
    fileName: string;
    progress: number;
    status: 'pending' | 'downloading' | 'completed' | 'failed' | 'cancelled';
    error?: string;
  }>;
  onDismiss: (id: string) => void;
  onCancel: (id: string) => void;
  position?: 'top-right' | 'bottom-right' | 'top-left' | 'bottom-left';
}

export const DownloadNotification: React.FC<DownloadNotificationProps> = ({
  downloads,
  onDismiss,
  onCancel,
  position = 'bottom-right',
}) => {
  const [visibleDownloads, setVisibleDownloads] = useState<string[]>([]);

  // Auto-dismiss completed or failed downloads after 5 seconds
  useEffect(() => {
    downloads.forEach((download) => {
      if (download.status === 'completed' || download.status === 'failed') {
        const timer = setTimeout(() => {
          onDismiss(download.id);
        }, 5000);

        return () => clearTimeout(timer);
      }
    });
  }, [downloads, onDismiss]);

  // Track which downloads should be visible
  useEffect(() => {
    const activeIds = downloads.map(d => d.id);
    setVisibleDownloads(activeIds);
  }, [downloads]);

  const getPositionClasses = () => {
    switch (position) {
      case 'top-right':
        return 'top-4 right-4';
      case 'top-left':
        return 'top-4 left-4';
      case 'bottom-left':
        return 'bottom-4 left-4';
      case 'bottom-right':
      default:
        return 'bottom-4 right-4';
    }
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'pending':
        return <FiDownload className="h-4 w-4 text-blue-500" />;
      case 'downloading':
        return <FiLoader className="h-4 w-4 text-blue-500 animate-spin" />;
      case 'completed':
        return <FiCheck className="h-4 w-4 text-green-500" />;
      case 'failed':
        return <FiAlertCircle className="h-4 w-4 text-red-500" />;
      case 'cancelled':
        return <FiX className="h-4 w-4 text-gray-500" />;
      default:
        return <FiFileText className="h-4 w-4" />;
    }
  };

  const getStatusText = (status: string) => {
    switch (status) {
      case 'pending':
        return 'Preparing download...';
      case 'downloading':
        return 'Downloading...';
      case 'completed':
        return 'Download complete';
      case 'failed':
        return 'Download failed';
      case 'cancelled':
        return 'Download cancelled';
      default:
        return status;
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'pending':
      case 'downloading':
        return 'border-blue-200 bg-blue-50';
      case 'completed':
        return 'border-green-200 bg-green-50';
      case 'failed':
        return 'border-red-200 bg-red-50';
      case 'cancelled':
        return 'border-gray-200 bg-gray-50';
      default:
        return 'border-gray-200 bg-white';
    }
  };

  if (downloads.length === 0) {
    return null;
  }

  return (
    <div className={`fixed ${getPositionClasses()} z-50 w-80`}>
      <div className="max-h-[70vh] overflow-y-auto scrollbar-thin scrollbar-thumb-muted-foreground/20 scrollbar-track-transparent hover:scrollbar-thumb-muted-foreground/40 space-y-2">
        <AnimatePresence>
          {downloads.map((download) => ( // Show all notifications with scrolling
          <motion.div
            key={download.id}
            initial={{ opacity: 0, x: position.includes('right') ? 100 : -100, scale: 0.95 }}
            animate={{ opacity: 1, x: 0, scale: 1 }}
            exit={{ opacity: 0, x: position.includes('right') ? 100 : -100, scale: 0.95 }}
            transition={{ duration: 0.3, ease: "easeOut" }}
          >
            <Card className={`shadow-lg border-l-4 ${getStatusColor(download.status)}`}>
              <CardContent className="p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3 flex-1 min-w-0">
                    <div className="flex-shrink-0 mt-0.5">
                      {getStatusIcon(download.status)}
                    </div>
                    
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between">
                        <p className="text-sm font-medium truncate" title={download.fileName}>
                          {download.fileName}
                        </p>
                        
                        <div className="flex items-center gap-1">
                          {download.status === 'downloading' && (
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => onCancel(download.id)}
                              className="h-6 w-6 p-0 hover:bg-red-100"
                              title="Cancel download"
                            >
                              <FiX className="h-3 w-3" />
                            </Button>
                          )}
                          
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => onDismiss(download.id)}
                            className="h-6 w-6 p-0 hover:bg-gray-100"
                            title="Dismiss"
                          >
                            <FiX className="h-3 w-3" />
                          </Button>
                        </div>
                      </div>
                      
                      <p className="text-xs text-muted-foreground mt-1">
                        {getStatusText(download.status)}
                        {download.error && ` - ${download.error}`}
                      </p>
                      
                      {download.status === 'downloading' && (
                        <div className="mt-2">
                          <div className="flex items-center justify-between text-xs text-muted-foreground mb-1">
                            <span>{download.progress}% complete</span>
                          </div>
                          <Progress value={download.progress} className="h-1.5" />
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>
          </motion.div>
          ))}
        </AnimatePresence>

        {/* Scroll indicator when there are many downloads */}
        {downloads.length > 5 && (
          <div className="p-2 text-center border-t border-muted/30 bg-background/80 backdrop-blur-sm">
            <p className="text-xs text-muted-foreground">
              {downloads.length} downloads • Scroll to see more
            </p>
          </div>
        )}
      </div>
    </div>
  );
};
