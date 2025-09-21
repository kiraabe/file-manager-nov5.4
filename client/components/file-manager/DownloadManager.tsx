import React, { useState, useEffect, useMemo } from "react";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  FiDownload,
  FiLoader,
  FiCheck,
  FiX,
  FiAlertCircle,
  FiClock,
  FiFileText,
  FiTrash2,
  FiBarChart3,
  FiSearch,
  FiFilter,
  FiRefreshCw,
  FiArchive,
} from "react-icons/fi";
import { toast } from "sonner";

interface DownloadItem {
  id: string;
  fileName: string;
  fileSize?: number;
  progress: number;
  status: 'pending' | 'downloading' | 'completed' | 'failed' | 'cancelled';
  startTime: Date;
  endTime?: Date;
  error?: string;
  url?: string;
  category?: string;
  downloadSpeed?: number;
  averageSpeed?: number;
  totalBytes?: number;
  source?: 'shared' | 'personal' | 'recent';
  fileType?: string;
}

interface DownloadManagerProps {
  downloads: DownloadItem[];
  onClearCompleted: () => void;
  onCancelDownload: (id: string) => void;
  onRetryDownload: (id: string) => void;
  onRemoveDownload: (id: string) => void;
  getDownloadStats?: () => {
    totalDownloads: number;
    completedDownloads: number;
    failedDownloads: number;
    successRate: number;
    totalBytes: number;
    averageSpeed: number;
    byFileType: Record<string, number>;
    bySource: Record<string, number>;
  };
  clearDownloadHistory?: () => void;
  getDownloadsByCategory?: (category?: string) => DownloadItem[];
  getRecentDownloads?: (days?: number) => DownloadItem[];
}

export const DownloadManager: React.FC<DownloadManagerProps> = ({
  downloads,
  onClearCompleted,
  onCancelDownload,
  onRetryDownload,
  onRemoveDownload,
  getDownloadStats,
  clearDownloadHistory,
  getDownloadsByCategory,
  getRecentDownloads,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [sortBy, setSortBy] = useState<'name' | 'date' | 'size' | 'speed'>('date');
  const [activeTab, setActiveTab] = useState('downloads');

  const activeDownloads = downloads.filter(d =>
    d.status === 'downloading' || d.status === 'pending'
  );
  const completedDownloads = downloads.filter(d => d.status === 'completed');
  const failedDownloads = downloads.filter(d => d.status === 'failed');

  // Get statistics
  const stats = useMemo(() => {
    return getDownloadStats ? getDownloadStats() : {
      totalDownloads: downloads.length,
      completedDownloads: completedDownloads.length,
      failedDownloads: failedDownloads.length,
      successRate: downloads.length > 0 ? (completedDownloads.length / downloads.length) * 100 : 0,
      totalBytes: 0,
      averageSpeed: 0,
      byFileType: {},
      bySource: {},
    };
  }, [downloads, completedDownloads.length, failedDownloads.length, getDownloadStats]);

  // Filter and sort downloads
  const filteredDownloads = useMemo(() => {
    let filtered = downloads;

    // Apply search filter
    if (searchTerm) {
      filtered = filtered.filter(d =>
        d.fileName.toLowerCase().includes(searchTerm.toLowerCase())
      );
    }

    // Apply status filter
    if (statusFilter !== 'all') {
      filtered = filtered.filter(d => d.status === statusFilter);
    }

    // Apply type filter
    if (typeFilter !== 'all') {
      filtered = filtered.filter(d => d.fileType === typeFilter);
    }

    // Apply sorting
    filtered.sort((a, b) => {
      switch (sortBy) {
        case 'name':
          return a.fileName.localeCompare(b.fileName);
        case 'date':
          return b.startTime.getTime() - a.startTime.getTime();
        case 'size':
          return (b.fileSize || 0) - (a.fileSize || 0);
        case 'speed':
          return (b.averageSpeed || 0) - (a.averageSpeed || 0);
        default:
          return 0;
      }
    });

    return filtered;
  }, [downloads, searchTerm, statusFilter, typeFilter, sortBy]);

  // Get unique file types for filter dropdown
  const fileTypes = useMemo(() => {
    const types = new Set(downloads.map(d => d.fileType).filter(Boolean));
    return Array.from(types);
  }, [downloads]);

  const formatFileSize = (bytes?: number): string => {
    if (!bytes) return 'Unknown size';
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  const formatDuration = (start: Date, end?: Date): string => {
    const duration = (end || new Date()).getTime() - start.getTime();
    const seconds = Math.floor(duration / 1000);
    if (seconds < 60) return `${seconds}s`;
    const minutes = Math.floor(seconds / 60);
    return `${minutes}m ${seconds % 60}s`;
  };

  const getStatusIcon = (status: DownloadItem['status']) => {
    switch (status) {
      case 'pending':
        return <FiClock className="h-4 w-4 text-yellow-500" />;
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

  const getStatusColor = (status: DownloadItem['status']) => {
    switch (status) {
      case 'pending':
        return 'bg-yellow-500';
      case 'downloading':
        return 'bg-blue-500';
      case 'completed':
        return 'bg-green-500';
      case 'failed':
        return 'bg-red-500';
      case 'cancelled':
        return 'bg-gray-500';
      default:
        return 'bg-gray-500';
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogTrigger asChild>
        <Button 
          variant="outline" 
          size="sm"
          className="relative"
        >
          <FiDownload className="h-4 w-4 mr-2" />
          Downloads
          {(activeDownloads.length > 0 || failedDownloads.length > 0) && (
            <Badge 
              variant="secondary" 
              className="ml-2 text-xs"
            >
              {activeDownloads.length + failedDownloads.length}
            </Badge>
          )}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-2xl max-h-[80vh]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FiDownload className="h-5 w-5" />
            Download Manager
          </DialogTitle>
          <DialogDescription>
            Track and manage your file downloads
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {/* Summary Stats */}
          <div className="grid grid-cols-3 gap-4">
            <Card>
              <CardContent className="p-4">
                <div className="text-center">
                  <div className="text-2xl font-bold text-blue-600">
                    {activeDownloads.length}
                  </div>
                  <div className="text-xs text-muted-foreground">Active</div>
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <div className="text-center">
                  <div className="text-2xl font-bold text-green-600">
                    {completedDownloads.length}
                  </div>
                  <div className="text-xs text-muted-foreground">Completed</div>
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <div className="text-center">
                  <div className="text-2xl font-bold text-red-600">
                    {failedDownloads.length}
                  </div>
                  <div className="text-xs text-muted-foreground">Failed</div>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Download List */}
          <ScrollArea className="h-96">
            <div className="space-y-3">
              {downloads.length === 0 ? (
                <div className="text-center py-8 text-muted-foreground">
                  <FiDownload className="h-12 w-12 mx-auto mb-4 opacity-50" />
                  <p>No downloads yet</p>
                  <p className="text-sm">Downloaded files will appear here</p>
                </div>
              ) : (
                downloads.map((download) => (
                  <Card key={download.id} className="p-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3 flex-1 min-w-0">
                        {getStatusIcon(download.status)}
                        <div className="flex-1 min-w-0">
                          <div className="font-medium truncate" title={download.fileName}>
                            {download.fileName}
                          </div>
                          <div className="text-xs text-muted-foreground flex items-center gap-2">
                            <span>{formatFileSize(download.fileSize)}</span>
                            {download.status === 'completed' && download.endTime && (
                              <span>• {formatDuration(download.startTime, download.endTime)}</span>
                            )}
                            {download.error && (
                              <span className="text-red-500">• {download.error}</span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <Badge 
                          variant="outline" 
                          className={`text-xs ${getStatusColor(download.status)} text-white border-0`}
                        >
                          {download.status}
                        </Badge>
                        
                        {download.status === 'downloading' && (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => onCancelDownload(download.id)}
                            className="h-6 w-6 p-0"
                            title="Cancel download"
                          >
                            <FiX className="h-3 w-3" />
                          </Button>
                        )}
                        
                        {download.status === 'failed' && (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => onRetryDownload(download.id)}
                            className="h-6 w-6 p-0"
                            title="Retry download"
                          >
                            <FiLoader className="h-3 w-3" />
                          </Button>
                        )}
                        
                        {(download.status === 'completed' || download.status === 'failed' || download.status === 'cancelled') && (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => onRemoveDownload(download.id)}
                            className="h-6 w-6 p-0"
                            title="Remove from list"
                          >
                            <FiTrash2 className="h-3 w-3" />
                          </Button>
                        )}
                      </div>
                    </div>

                    {/* Progress Bar */}
                    {download.status === 'downloading' && (
                      <div className="mt-2">
                        <Progress value={download.progress} className="h-1" />
                        <div className="text-xs text-muted-foreground mt-1 text-right">
                          {download.progress}%
                        </div>
                      </div>
                    )}
                  </Card>
                ))
              )}
            </div>
          </ScrollArea>

          {/* Actions */}
          {downloads.length > 0 && (
            <div className="flex justify-between pt-4 border-t">
              <div className="text-sm text-muted-foreground">
                {downloads.length} total downloads
              </div>
              <div className="flex gap-2">
                {completedDownloads.length > 0 && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={onClearCompleted}
                  >
                    Clear Completed
                  </Button>
                )}
              </div>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
};
