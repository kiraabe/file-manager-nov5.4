import React from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { 
  FiDownload, 
  FiLoader, 
  FiCheck, 
  FiAlertCircle, 
  FiPause,
  FiZap,
  FiHardDrive,
  FiX
} from "react-icons/fi";
import { cn } from "@/lib/utils";

interface DownloadItem {
  id: string;
  fileName: string;
  fileSize?: number;
  progress: number;
  status: 'pending' | 'downloading' | 'completed' | 'failed' | 'cancelled' | 'paused';
  downloadSpeed?: number;
  estimatedTimeRemaining?: number;
}

interface DownloadStatusBarProps {
  downloads: DownloadItem[];
  onShowManager: () => void;
  onPauseAll?: () => void;
  onCancelAll?: () => void;
  className?: string;
  compact?: boolean;
}

export const DownloadStatusBar: React.FC<DownloadStatusBarProps> = ({
  downloads,
  onShowManager,
  onPauseAll,
  onCancelAll,
  className,
  compact = false,
}) => {
  const activeDownloads = downloads.filter(d => 
    d.status === 'downloading' || d.status === 'pending'
  );
  const pausedDownloads = downloads.filter(d => d.status === 'paused');
  const failedDownloads = downloads.filter(d => d.status === 'failed');
  
  const totalActiveSize = activeDownloads.reduce((sum, d) => sum + (d.fileSize || 0), 0);
  const totalSpeed = activeDownloads.reduce((sum, d) => sum + (d.downloadSpeed || 0), 0);
  const overallProgress = activeDownloads.length > 0 
    ? activeDownloads.reduce((sum, d) => sum + d.progress, 0) / activeDownloads.length 
    : 0;

  const formatFileSize = (bytes: number): string => {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
  };

  const formatSpeed = (bytesPerSecond: number): string => {
    return formatFileSize(bytesPerSecond) + '/s';
  };

  const formatTimeRemaining = (seconds: number): string => {
    if (seconds < 60) return `${Math.floor(seconds)}s`;
    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) return `${minutes}m`;
    const hours = Math.floor(minutes / 60);
    return `${hours}h ${minutes % 60}m`;
  };

  // Don't show if no active, paused, or failed downloads
  if (activeDownloads.length === 0 && pausedDownloads.length === 0 && failedDownloads.length === 0) {
    return null;
  }

  if (compact) {
    return (
      <Button
        variant="outline"
        size="sm"
        onClick={onShowManager}
        className={cn("relative", className)}
      >
        <FiDownload className="h-4 w-4 mr-2" />
        Downloads
        {(activeDownloads.length > 0 || failedDownloads.length > 0) && (
          <Badge variant="secondary" className="ml-2 text-xs">
            {activeDownloads.length + failedDownloads.length}
          </Badge>
        )}
        {activeDownloads.length > 0 && (
          <div className="absolute -top-1 -right-1 w-3 h-3 bg-blue-500 rounded-full animate-pulse" />
        )}
      </Button>
    );
  }

  return (
    <div className={cn(
      "bg-card border rounded-lg p-4 space-y-3 shadow-sm",
      className
    )}>
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <FiDownload className="h-5 w-5 text-blue-600" />
          <span className="font-medium">Active Downloads</span>
          <Badge variant="outline" className="text-xs">
            {activeDownloads.length} active
          </Badge>
          {pausedDownloads.length > 0 && (
            <Badge variant="secondary" className="text-xs">
              {pausedDownloads.length} paused
            </Badge>
          )}
          {failedDownloads.length > 0 && (
            <Badge variant="destructive" className="text-xs">
              {failedDownloads.length} failed
            </Badge>
          )}
        </div>
        
        <div className="flex items-center gap-2">
          {activeDownloads.length > 0 && onPauseAll && (
            <Button variant="ghost" size="sm" onClick={onPauseAll}>
              <FiPause className="h-4 w-4" />
            </Button>
          )}
          {activeDownloads.length > 0 && onCancelAll && (
            <Button variant="ghost" size="sm" onClick={onCancelAll}>
              <FiX className="h-4 w-4" />
            </Button>
          )}
          <Button variant="outline" size="sm" onClick={onShowManager}>
            Manage
          </Button>
        </div>
      </div>

      {/* Overall Progress */}
      {activeDownloads.length > 0 && (
        <div className="space-y-2">
          <div className="flex items-center justify-between text-sm">
            <span className="text-muted-foreground">Overall Progress</span>
            <span className="font-medium">{Math.round(overallProgress)}%</span>
          </div>
          <Progress value={overallProgress} className="h-2" />
        </div>
      )}

      {/* Statistics */}
      <div className="grid grid-cols-3 gap-4 text-sm">
        <div className="flex items-center gap-2">
          <FiZap className="h-4 w-4 text-green-600" />
          <span className="text-muted-foreground">Speed:</span>
          <span className="font-medium">{formatSpeed(totalSpeed)}</span>
        </div>
        
        <div className="flex items-center gap-2">
          <FiHardDrive className="h-4 w-4 text-orange-600" />
          <span className="text-muted-foreground">Size:</span>
          <span className="font-medium">{formatFileSize(totalActiveSize)}</span>
        </div>
        
        <div className="flex items-center gap-2">
          <FiLoader className="h-4 w-4 text-blue-600" />
          <span className="text-muted-foreground">Queue:</span>
          <span className="font-medium">{activeDownloads.filter(d => d.status === 'pending').length}</span>
        </div>
      </div>

      {/* Individual Download Progress (up to 3) */}
      {activeDownloads.length > 0 && (
        <div className="space-y-2">
          <div className="text-sm font-medium text-muted-foreground">Current Downloads</div>
          {activeDownloads.slice(0, 3).map(download => (
            <div key={download.id} className="bg-muted/50 rounded p-2 text-sm">
              <div className="flex items-center justify-between mb-1">
                <span className="truncate font-medium" title={download.fileName}>
                  {download.fileName}
                </span>
                <div className="flex items-center gap-2">
                  {download.status === 'downloading' ? (
                    <FiLoader className="h-3 w-3 animate-spin text-blue-500" />
                  ) : download.status === 'pending' ? (
                    <FiLoader className="h-3 w-3 text-yellow-500" />
                  ) : download.status === 'paused' ? (
                    <FiPause className="h-3 w-3 text-orange-500" />
                  ) : null}
                  <span className="text-xs text-muted-foreground">
                    {download.progress}%
                  </span>
                </div>
              </div>
              
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span>
                  {download.downloadSpeed && download.status === 'downloading' 
                    ? formatSpeed(download.downloadSpeed)
                    : download.status === 'pending' 
                    ? 'Queued'
                    : download.status === 'paused'
                    ? 'Paused'
                    : ''
                  }
                </span>
                {download.estimatedTimeRemaining && download.status === 'downloading' && (
                  <span>{formatTimeRemaining(download.estimatedTimeRemaining)} left</span>
                )}
              </div>
              
              {download.status === 'downloading' && (
                <Progress value={download.progress} className="h-1 mt-1" />
              )}
            </div>
          ))}
          
          {activeDownloads.length > 3 && (
            <div className="text-center">
              <Button variant="ghost" size="sm" onClick={onShowManager} className="text-xs">
                +{activeDownloads.length - 3} more downloads
              </Button>
            </div>
          )}
        </div>
      )}

      {/* Failed Downloads Alert */}
      {failedDownloads.length > 0 && (
        <div className="bg-red-50 border border-red-200 rounded p-2 text-sm">
          <div className="flex items-center gap-2 text-red-700">
            <FiAlertCircle className="h-4 w-4" />
            <span className="font-medium">
              {failedDownloads.length} download{failedDownloads.length > 1 ? 's' : ''} failed
            </span>
            <Button variant="ghost" size="sm" onClick={onShowManager} className="ml-auto text-xs">
              View & Retry
            </Button>
          </div>
        </div>
      )}
    </div>
  );
};
