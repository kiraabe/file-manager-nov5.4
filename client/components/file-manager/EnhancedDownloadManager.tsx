import React, { useState, useEffect, useMemo } from "react";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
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
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  FiDownload,
  FiLoader,
  FiCheck,
  FiX,
  FiAlertCircle,
  FiClock,
  FiFileText,
  FiTrash2,
  FiBarChart2,
  FiSearch,
  FiFilter,
  FiRefreshCw,
  FiArchive,
  FiPause,
  FiPlay,
  FiFolder,
  FiHardDrive,
  FiTrendingUp,
  FiTrendingDown,
  FiZap,
  FiWifi,
  FiDownloadCloud,
  FiSettings,
  FiEye,
  FiRepeat,
  FiMoreVertical,
  FiCalendar,
} from "react-icons/fi";
import { toast } from "sonner";

interface DownloadItem {
  id: string;
  fileName: string;
  fileSize?: number;
  progress: number;
  status: 'pending' | 'downloading' | 'completed' | 'failed' | 'cancelled' | 'paused';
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
  priority?: 'low' | 'normal' | 'high';
  estimatedTimeRemaining?: number;
  downloadedBytes?: number;
  peakSpeed?: number;
  attempts?: number;
  lastError?: string;
}

interface DownloadManagerProps {
  downloads: DownloadItem[];
  onClearCompleted: () => void;
  onCancelDownload: (id: string) => void;
  onRetryDownload: (id: string) => void;
  onRemoveDownload: (id: string) => void;
  onPauseDownload?: (id: string) => void;
  onResumeDownload?: (id: string) => void;
  onPriorityChange?: (id: string, priority: 'low' | 'normal' | 'high') => void;
  getDownloadStats?: () => {
    totalDownloads: number;
    completedDownloads: number;
    failedDownloads: number;
    successRate: number;
    totalBytes: number;
    averageSpeed: number;
    byFileType: Record<string, number>;
    bySource: Record<string, number>;
    todayDownloads: number;
    weekDownloads: number;
    monthDownloads: number;
    totalSize: number;
    averageFileSize: number;
    fastestDownload: DownloadItem | null;
    slowestDownload: DownloadItem | null;
  };
  clearDownloadHistory?: () => void;
  getDownloadsByCategory?: (category?: string) => DownloadItem[];
  getRecentDownloads?: (days?: number) => DownloadItem[];
  exportDownloadHistory?: () => void;
  settings?: {
    maxConcurrentDownloads: number;
    autoRetryAttempts: number;
    downloadLocation: string;
    bandwidthLimit?: number;
  };
  onSettingsChange?: (settings: any) => void;
}

export const EnhancedDownloadManager: React.FC<DownloadManagerProps> = ({
  downloads,
  onClearCompleted,
  onCancelDownload,
  onRetryDownload,
  onRemoveDownload,
  onPauseDownload,
  onResumeDownload,
  onPriorityChange,
  getDownloadStats,
  clearDownloadHistory,
  getDownloadsByCategory,
  getRecentDownloads,
  exportDownloadHistory,
  settings,
  onSettingsChange,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [sortBy, setSortBy] = useState<'name' | 'date' | 'size' | 'speed' | 'progress'>('date');
  const [activeTab, setActiveTab] = useState('downloads');
  const [viewMode, setViewMode] = useState<'list' | 'compact'>('list');
  const [showClearDialog, setShowClearDialog] = useState(false);
  const [selectedDownloads, setSelectedDownloads] = useState<Set<string>>(new Set());

  const activeDownloads = downloads.filter(d =>
    d.status === 'downloading' || d.status === 'pending' || d.status === 'paused'
  );
  const completedDownloads = downloads.filter(d => d.status === 'completed');
  const failedDownloads = downloads.filter(d => d.status === 'failed');

  // Enhanced statistics
  const stats = useMemo(() => {
    const defaultStats = {
      totalDownloads: downloads.length,
      completedDownloads: completedDownloads.length,
      failedDownloads: failedDownloads.length,
      successRate: downloads.length > 0 ? (completedDownloads.length / downloads.length) * 100 : 0,
      totalBytes: downloads.reduce((sum, d) => sum + (d.totalBytes || 0), 0),
      averageSpeed: 0,
      byFileType: {},
      bySource: {},
      todayDownloads: 0,
      weekDownloads: 0,
      monthDownloads: 0,
      totalSize: downloads.reduce((sum, d) => sum + (d.fileSize || 0), 0),
      averageFileSize: 0,
      fastestDownload: null as DownloadItem | null,
      slowestDownload: null as DownloadItem | null,
    };

    if (getDownloadStats) {
      return { ...defaultStats, ...getDownloadStats() };
    }

    // Calculate additional stats
    const completedWithSpeed = completedDownloads.filter(d => d.averageSpeed);
    if (completedWithSpeed.length > 0) {
      defaultStats.averageSpeed = completedWithSpeed.reduce((sum, d) => sum + (d.averageSpeed || 0), 0) / completedWithSpeed.length;
      defaultStats.fastestDownload = completedWithSpeed.reduce((fastest, current) => 
        (current.averageSpeed || 0) > (fastest.averageSpeed || 0) ? current : fastest
      );
      defaultStats.slowestDownload = completedWithSpeed.reduce((slowest, current) => 
        (current.averageSpeed || 0) < (slowest.averageSpeed || 0) ? current : slowest
      );
    }

    defaultStats.averageFileSize = downloads.length > 0 ? defaultStats.totalSize / downloads.length : 0;

    // Calculate time-based stats
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const weekAgo = new Date(today.getTime() - 7 * 24 * 60 * 60 * 1000);
    const monthAgo = new Date(today.getTime() - 30 * 24 * 60 * 60 * 1000);

    defaultStats.todayDownloads = downloads.filter(d => d.startTime >= today).length;
    defaultStats.weekDownloads = downloads.filter(d => d.startTime >= weekAgo).length;
    defaultStats.monthDownloads = downloads.filter(d => d.startTime >= monthAgo).length;

    // Group by file type and source
    downloads.forEach(d => {
      const type = d.fileType || 'Unknown';
      const source = d.source || 'unknown';
      defaultStats.byFileType[type] = (defaultStats.byFileType[type] || 0) + 1;
      defaultStats.bySource[source] = (defaultStats.bySource[source] || 0) + 1;
    });

    return defaultStats;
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
        case 'progress':
          return b.progress - a.progress;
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
    if (!bytes || bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
  };

  const formatSpeed = (bytesPerSecond?: number): string => {
    if (!bytesPerSecond || bytesPerSecond === 0) return '0 B/s';
    return formatFileSize(bytesPerSecond) + '/s';
  };

  const formatDuration = (start: Date, end?: Date): string => {
    const duration = (end || new Date()).getTime() - start.getTime();
    const seconds = Math.floor(duration / 1000);
    if (seconds < 60) return `${seconds}s`;
    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) return `${minutes}m ${seconds % 60}s`;
    const hours = Math.floor(minutes / 60);
    return `${hours}h ${minutes % 60}m`;
  };

  const formatTimeRemaining = (seconds?: number): string => {
    if (!seconds || seconds === 0) return 'Unknown';
    if (seconds < 60) return `${Math.floor(seconds)}s left`;
    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) return `${minutes}m left`;
    const hours = Math.floor(minutes / 60);
    return `${hours}h ${minutes % 60}m left`;
  };

  const getStatusIcon = (status: DownloadItem['status']) => {
    switch (status) {
      case 'pending':
        return <FiClock className="h-4 w-4 text-yellow-500" />;
      case 'downloading':
        return <FiLoader className="h-4 w-4 text-blue-500 animate-spin" />;
      case 'paused':
        return <FiPause className="h-4 w-4 text-orange-500" />;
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
      case 'paused':
        return 'bg-orange-500';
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

  const getPriorityColor = (priority?: string) => {
    switch (priority) {
      case 'high':
        return 'text-red-600 bg-red-50 border-red-200';
      case 'normal':
        return 'text-blue-600 bg-blue-50 border-blue-200';
      case 'low':
        return 'text-gray-600 bg-gray-50 border-gray-200';
      default:
        return 'text-gray-600 bg-gray-50 border-gray-200';
    }
  };

  const handleBulkAction = (action: 'cancel' | 'retry' | 'remove') => {
    selectedDownloads.forEach(id => {
      switch (action) {
        case 'cancel':
          onCancelDownload(id);
          break;
        case 'retry':
          onRetryDownload(id);
          break;
        case 'remove':
          onRemoveDownload(id);
          break;
      }
    });
    setSelectedDownloads(new Set());
  };

  const handleSelectAll = () => {
    if (selectedDownloads.size === filteredDownloads.length) {
      setSelectedDownloads(new Set());
    } else {
      setSelectedDownloads(new Set(filteredDownloads.map(d => d.id)));
    }
  };

  const totalActiveSize = activeDownloads.reduce((sum, d) => sum + (d.fileSize || 0), 0);
  const totalActiveSpeed = activeDownloads.reduce((sum, d) => sum + (d.downloadSpeed || 0), 0);

  return (
    <TooltipProvider>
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
                className="ml-2 text-xs animate-pulse"
              >
                {activeDownloads.length + failedDownloads.length}
              </Badge>
            )}
            {activeDownloads.length > 0 && (
              <div className="absolute -top-1 -right-1 w-3 h-3 bg-blue-500 rounded-full animate-pulse" />
            )}
          </Button>
        </DialogTrigger>
        <DialogContent className="max-w-4xl max-h-[90vh] p-0">
          <DialogHeader className="p-6 pb-4">
            <DialogTitle className="flex items-center gap-2">
              <FiDownloadCloud className="h-5 w-5" />
              Download Manager
              <Badge variant="outline" className="ml-2">
                {downloads.length} total
              </Badge>
            </DialogTitle>
            <DialogDescription>
              Track, manage, and analyze your file downloads
            </DialogDescription>
          </DialogHeader>

          <div className="flex-1 overflow-hidden">
            <Tabs value={activeTab} onValueChange={setActiveTab} className="h-full flex flex-col">
              <div className="px-6">
                <TabsList className="grid w-full grid-cols-3">
                  <TabsTrigger value="downloads" className="flex items-center gap-2">
                    <FiDownload className="h-4 w-4" />
                    Downloads
                    <Badge variant="secondary" className="ml-1">
                      {filteredDownloads.length}
                    </Badge>
                  </TabsTrigger>
                  <TabsTrigger value="analytics" className="flex items-center gap-2">
                    <FiBarChart2 className="h-4 w-4" />
                    Analytics
                  </TabsTrigger>
                  <TabsTrigger value="settings" className="flex items-center gap-2">
                    <FiSettings className="h-4 w-4" />
                    Settings
                  </TabsTrigger>
                </TabsList>
              </div>

              <TabsContent value="downloads" className="flex-1 px-6 pb-6 space-y-4">
                {/* Real-time Stats Bar */}
                {activeDownloads.length > 0 && (
                  <Card className="bg-blue-50 border-blue-200">
                    <CardContent className="p-4">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-4">
                          <div className="flex items-center gap-2">
                            <FiWifi className="h-4 w-4 text-blue-600" />
                            <span className="text-sm font-medium">
                              {activeDownloads.length} active
                            </span>
                          </div>
                          <div className="flex items-center gap-2">
                            <FiZap className="h-4 w-4 text-green-600" />
                            <span className="text-sm">{formatSpeed(totalActiveSpeed)}</span>
                          </div>
                          <div className="flex items-center gap-2">
                            <FiHardDrive className="h-4 w-4 text-orange-600" />
                            <span className="text-sm">{formatFileSize(totalActiveSize)}</span>
                          </div>
                        </div>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => handleBulkAction('cancel')}
                          disabled={activeDownloads.length === 0}
                        >
                          <FiX className="h-4 w-4 mr-1" />
                          Pause All
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                )}

                {/* Quick Stats */}
                <div className="grid grid-cols-4 gap-4">
                  <Card>
                    <CardContent className="p-4 text-center">
                      <div className="text-2xl font-bold text-blue-600 flex items-center justify-center gap-2">
                        <FiLoader className={activeDownloads.length > 0 ? "animate-spin" : ""} />
                        {activeDownloads.length}
                      </div>
                      <div className="text-xs text-muted-foreground">Active</div>
                    </CardContent>
                  </Card>
                  <Card>
                    <CardContent className="p-4 text-center">
                      <div className="text-2xl font-bold text-green-600 flex items-center justify-center gap-2">
                        <FiCheck />
                        {completedDownloads.length}
                      </div>
                      <div className="text-xs text-muted-foreground">Completed</div>
                    </CardContent>
                  </Card>
                  <Card>
                    <CardContent className="p-4 text-center">
                      <div className="text-2xl font-bold text-red-600 flex items-center justify-center gap-2">
                        <FiAlertCircle />
                        {failedDownloads.length}
                      </div>
                      <div className="text-xs text-muted-foreground">Failed</div>
                    </CardContent>
                  </Card>
                  <Card>
                    <CardContent className="p-4 text-center">
                      <div className="text-2xl font-bold text-purple-600">
                        {Math.round(stats.successRate)}%
                      </div>
                      <div className="text-xs text-muted-foreground">Success Rate</div>
                    </CardContent>
                  </Card>
                </div>

                {/* Filters and Search */}
                <div className="flex flex-wrap items-center gap-4">
                  <div className="flex items-center gap-2 flex-1 min-w-0">
                    <div className="relative flex-1 max-w-md">
                      <FiSearch className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                      <Input
                        placeholder="Search downloads..."
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        className="pl-10"
                      />
                    </div>
                  </div>

                  <Select value={statusFilter} onValueChange={setStatusFilter}>
                    <SelectTrigger className="w-40">
                      <SelectValue placeholder="Status" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Status</SelectItem>
                      <SelectItem value="downloading">Downloading</SelectItem>
                      <SelectItem value="pending">Pending</SelectItem>
                      <SelectItem value="paused">Paused</SelectItem>
                      <SelectItem value="completed">Completed</SelectItem>
                      <SelectItem value="failed">Failed</SelectItem>
                      <SelectItem value="cancelled">Cancelled</SelectItem>
                    </SelectContent>
                  </Select>

                  <Select value={typeFilter} onValueChange={setTypeFilter}>
                    <SelectTrigger className="w-40">
                      <SelectValue placeholder="File Type" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Types</SelectItem>
                      {fileTypes.map(type => (
                        <SelectItem key={type} value={type}>{type}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>

                  <Select value={sortBy} onValueChange={(value: any) => setSortBy(value)}>
                    <SelectTrigger className="w-32">
                      <SelectValue placeholder="Sort by" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="date">Date</SelectItem>
                      <SelectItem value="name">Name</SelectItem>
                      <SelectItem value="size">Size</SelectItem>
                      <SelectItem value="speed">Speed</SelectItem>
                      <SelectItem value="progress">Progress</SelectItem>
                    </SelectContent>
                  </Select>

                  <div className="flex items-center gap-2">
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={handleSelectAll}
                          disabled={filteredDownloads.length === 0}
                        >
                          <FiCheck className="h-4 w-4" />
                        </Button>
                      </TooltipTrigger>
                      <TooltipContent>Select All</TooltipContent>
                    </Tooltip>

                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setViewMode(viewMode === 'list' ? 'compact' : 'list')}
                    >
                      <FiEye className="h-4 w-4" />
                    </Button>
                  </div>
                </div>

                {/* Bulk Actions */}
                {selectedDownloads.size > 0 && (
                  <Card className="bg-blue-50 border-blue-200">
                    <CardContent className="p-3">
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-medium">
                          {selectedDownloads.size} downloads selected
                        </span>
                        <div className="flex gap-2">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => handleBulkAction('cancel')}
                          >
                            <FiX className="h-4 w-4 mr-1" />
                            Cancel
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => handleBulkAction('retry')}
                          >
                            <FiRepeat className="h-4 w-4 mr-1" />
                            Retry
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => handleBulkAction('remove')}
                          >
                            <FiTrash2 className="h-4 w-4 mr-1" />
                            Remove
                          </Button>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                )}

                {/* Download List */}
                <ScrollArea className="h-96">
                  <div className="space-y-2">
                    {filteredDownloads.length === 0 ? (
                      <div className="text-center py-12 text-muted-foreground">
                        <FiDownload className="h-16 w-16 mx-auto mb-4 opacity-30" />
                        <p className="text-lg font-medium">No downloads found</p>
                        <p className="text-sm">
                          {searchTerm || statusFilter !== 'all' || typeFilter !== 'all'
                            ? "Try adjusting your filters"
                            : "Downloaded files will appear here"}
                        </p>
                      </div>
                    ) : (
                      filteredDownloads.map((download) => (
                        <Card 
                          key={download.id} 
                          className={`p-3 transition-all duration-200 ${
                            selectedDownloads.has(download.id) ? 'ring-2 ring-blue-500 bg-blue-50' : ''
                          } ${viewMode === 'compact' ? 'py-2' : ''}`}
                        >
                          <div className="flex items-center gap-3">
                            {/* Selection Checkbox */}
                            <input
                              type="checkbox"
                              checked={selectedDownloads.has(download.id)}
                              onChange={(e) => {
                                const newSelected = new Set(selectedDownloads);
                                if (e.target.checked) {
                                  newSelected.add(download.id);
                                } else {
                                  newSelected.delete(download.id);
                                }
                                setSelectedDownloads(newSelected);
                              }}
                              className="rounded border-gray-300"
                            />

                            {/* Status Icon */}
                            {getStatusIcon(download.status)}

                            {/* File Info */}
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center justify-between">
                                <div className="flex items-center gap-2 min-w-0">
                                  <span className="font-medium truncate" title={download.fileName}>
                                    {download.fileName}
                                  </span>
                                  {download.priority && download.priority !== 'normal' && (
                                    <Badge 
                                      variant="outline" 
                                      className={`text-xs ${getPriorityColor(download.priority)}`}
                                    >
                                      {download.priority}
                                    </Badge>
                                  )}
                                </div>
                                <Badge 
                                  variant="outline" 
                                  className={`text-xs text-white border-0 ${getStatusColor(download.status)}`}
                                >
                                  {download.status}
                                </Badge>
                              </div>

                              {viewMode === 'list' && (
                                <div className="text-xs text-muted-foreground mt-1 flex items-center gap-4 flex-wrap">
                                  <span>{formatFileSize(download.fileSize)}</span>
                                  
                                  {download.status === 'downloading' && download.downloadSpeed && (
                                    <span className="text-blue-600">
                                      {formatSpeed(download.downloadSpeed)}
                                    </span>
                                  )}
                                  
                                  {download.status === 'downloading' && download.estimatedTimeRemaining && (
                                    <span className="text-orange-600">
                                      {formatTimeRemaining(download.estimatedTimeRemaining)}
                                    </span>
                                  )}
                                  
                                  {download.status === 'completed' && download.endTime && (
                                    <>
                                      <span>• {formatDuration(download.startTime, download.endTime)}</span>
                                      {download.averageSpeed && (
                                        <span>• Avg: {formatSpeed(download.averageSpeed)}</span>
                                      )}
                                    </>
                                  )}
                                  
                                  {download.error && (
                                    <span className="text-red-500 font-medium">• {download.error}</span>
                                  )}
                                  
                                  {download.attempts && download.attempts > 1 && (
                                    <span className="text-yellow-600">• Attempt {download.attempts}</span>
                                  )}
                                </div>
                              )}

                              {/* Progress Bar */}
                              {(download.status === 'downloading' || download.status === 'paused') && (
                                <div className="mt-2">
                                  <div className="flex items-center justify-between mb-1">
                                    <span className="text-xs text-muted-foreground">
                                      {download.downloadedBytes && download.fileSize && (
                                        `${formatFileSize(download.downloadedBytes)} / ${formatFileSize(download.fileSize)}`
                                      )}
                                    </span>
                                    <span className="text-xs font-medium">
                                      {download.progress}%
                                    </span>
                                  </div>
                                  <Progress 
                                    value={download.progress} 
                                    className={`h-2 ${download.status === 'paused' ? 'opacity-50' : ''}`}
                                  />
                                </div>
                              )}
                            </div>

                            {/* Action Buttons */}
                            <div className="flex items-center gap-1">
                              {download.status === 'downloading' && (
                                <>
                                  {onPauseDownload && (
                                    <Tooltip>
                                      <TooltipTrigger asChild>
                                        <Button
                                          variant="ghost"
                                          size="sm"
                                          onClick={() => onPauseDownload(download.id)}
                                          className="h-8 w-8 p-0"
                                        >
                                          <FiPause className="h-4 w-4" />
                                        </Button>
                                      </TooltipTrigger>
                                      <TooltipContent>Pause</TooltipContent>
                                    </Tooltip>
                                  )}
                                  <Tooltip>
                                    <TooltipTrigger asChild>
                                      <Button
                                        variant="ghost"
                                        size="sm"
                                        onClick={() => onCancelDownload(download.id)}
                                        className="h-8 w-8 p-0"
                                      >
                                        <FiX className="h-4 w-4" />
                                      </Button>
                                    </TooltipTrigger>
                                    <TooltipContent>Cancel</TooltipContent>
                                  </Tooltip>
                                </>
                              )}

                              {download.status === 'paused' && onResumeDownload && (
                                <Tooltip>
                                  <TooltipTrigger asChild>
                                    <Button
                                      variant="ghost"
                                      size="sm"
                                      onClick={() => onResumeDownload(download.id)}
                                      className="h-8 w-8 p-0"
                                    >
                                      <FiPlay className="h-4 w-4" />
                                    </Button>
                                  </TooltipTrigger>
                                  <TooltipContent>Resume</TooltipContent>
                                </Tooltip>
                              )}

                              {download.status === 'failed' && (
                                <Tooltip>
                                  <TooltipTrigger asChild>
                                    <Button
                                      variant="ghost"
                                      size="sm"
                                      onClick={() => onRetryDownload(download.id)}
                                      className="h-8 w-8 p-0"
                                    >
                                      <FiLoader className="h-4 w-4" />
                                    </Button>
                                  </TooltipTrigger>
                                  <TooltipContent>Retry</TooltipContent>
                                </Tooltip>
                              )}

                              {(download.status === 'completed' || download.status === 'failed' || download.status === 'cancelled') && (
                                <Tooltip>
                                  <TooltipTrigger asChild>
                                    <Button
                                      variant="ghost"
                                      size="sm"
                                      onClick={() => onRemoveDownload(download.id)}
                                      className="h-8 w-8 p-0"
                                    >
                                      <FiTrash2 className="h-4 w-4" />
                                    </Button>
                                  </TooltipTrigger>
                                  <TooltipContent>Remove</TooltipContent>
                                </Tooltip>
                              )}

                              {onPriorityChange && download.status !== 'completed' && download.status !== 'cancelled' && (
                                <Select
                                  value={download.priority || 'normal'}
                                  onValueChange={(value: 'low' | 'normal' | 'high') => onPriorityChange(download.id, value)}
                                >
                                  <SelectTrigger className="h-8 w-16 text-xs">
                                    <SelectValue />
                                  </SelectTrigger>
                                  <SelectContent>
                                    <SelectItem value="low">Low</SelectItem>
                                    <SelectItem value="normal">Normal</SelectItem>
                                    <SelectItem value="high">High</SelectItem>
                                  </SelectContent>
                                </Select>
                              )}
                            </div>
                          </div>
                        </Card>
                      ))
                    )}
                  </div>
                </ScrollArea>

                {/* Actions Footer */}
                {downloads.length > 0 && (
                  <div className="flex justify-between items-center pt-4 border-t">
                    <div className="text-sm text-muted-foreground">
                      {filteredDownloads.length} of {downloads.length} downloads
                      {stats.totalBytes > 0 && (
                        <span> • {formatFileSize(stats.totalBytes)} total</span>
                      )}
                    </div>
                    <div className="flex gap-2">
                      {completedDownloads.length > 0 && (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={onClearCompleted}
                        >
                          <FiArchive className="h-4 w-4 mr-1" />
                          Clear Completed
                        </Button>
                      )}
                      {clearDownloadHistory && (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => setShowClearDialog(true)}
                          className="text-red-600 hover:text-red-700"
                        >
                          <FiTrash2 className="h-4 w-4 mr-1" />
                          Clear All History
                        </Button>
                      )}
                      {exportDownloadHistory && (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={exportDownloadHistory}
                        >
                          <FiDownload className="h-4 w-4 mr-1" />
                          Export
                        </Button>
                      )}
                    </div>
                  </div>
                )}
              </TabsContent>

              {/* Analytics Tab */}
              <TabsContent value="analytics" className="flex-1 px-6 pb-6 space-y-6">
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                  <Card>
                    <CardHeader className="pb-2">
                      <CardTitle className="text-sm font-medium flex items-center gap-2">
                        <FiDownload className="h-4 w-4" />
                        Today
                      </CardTitle>
                    </CardHeader>
                    <CardContent className="pt-0">
                      <div className="text-2xl font-bold">{stats.todayDownloads}</div>
                      <p className="text-xs text-muted-foreground">downloads</p>
                    </CardContent>
                  </Card>

                  <Card>
                    <CardHeader className="pb-2">
                      <CardTitle className="text-sm font-medium flex items-center gap-2">
                        <FiCalendar className="h-4 w-4" />
                        This Week
                      </CardTitle>
                    </CardHeader>
                    <CardContent className="pt-0">
                      <div className="text-2xl font-bold">{stats.weekDownloads}</div>
                      <p className="text-xs text-muted-foreground">downloads</p>
                    </CardContent>
                  </Card>

                  <Card>
                    <CardHeader className="pb-2">
                      <CardTitle className="text-sm font-medium flex items-center gap-2">
                        <FiHardDrive className="h-4 w-4" />
                        Total Size
                      </CardTitle>
                    </CardHeader>
                    <CardContent className="pt-0">
                      <div className="text-2xl font-bold">{formatFileSize(stats.totalSize)}</div>
                      <p className="text-xs text-muted-foreground">downloaded</p>
                    </CardContent>
                  </Card>

                  <Card>
                    <CardHeader className="pb-2">
                      <CardTitle className="text-sm font-medium flex items-center gap-2">
                        <FiZap className="h-4 w-4" />
                        Avg Speed
                      </CardTitle>
                    </CardHeader>
                    <CardContent className="pt-0">
                      <div className="text-2xl font-bold">{formatSpeed(stats.averageSpeed)}</div>
                      <p className="text-xs text-muted-foreground">average</p>
                    </CardContent>
                  </Card>
                </div>

                {/* File Type Distribution */}
                <Card>
                  <CardHeader>
                    <CardTitle className="text-sm font-medium">File Types</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-2">
                      {Object.entries(stats.byFileType).map(([type, count]) => (
                        <div key={type} className="flex items-center justify-between">
                          <span className="text-sm">{type}</span>
                          <div className="flex items-center gap-2">
                            <div className="w-20 h-2 bg-gray-200 rounded">
                              <div
                                className="h-full bg-blue-500 rounded"
                                style={{
                                  width: `${(count / downloads.length) * 100}%`
                                }}
                              />
                            </div>
                            <span className="text-sm text-muted-foreground w-8 text-right">
                              {count}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </CardContent>
                </Card>

                {/* Performance Insights */}
                {stats.fastestDownload && stats.slowestDownload && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <Card>
                      <CardHeader>
                        <CardTitle className="text-sm font-medium flex items-center gap-2">
                          <FiTrendingUp className="h-4 w-4 text-green-500" />
                          Fastest Download
                        </CardTitle>
                      </CardHeader>
                      <CardContent>
                        <div className="space-y-2">
                          <p className="font-medium truncate">{stats.fastestDownload.fileName}</p>
                          <p className="text-sm text-muted-foreground">
                            {formatSpeed(stats.fastestDownload.averageSpeed)} average
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {formatFileSize(stats.fastestDownload.fileSize)}
                          </p>
                        </div>
                      </CardContent>
                    </Card>

                    <Card>
                      <CardHeader>
                        <CardTitle className="text-sm font-medium flex items-center gap-2">
                          <FiTrendingDown className="h-4 w-4 text-red-500" />
                          Slowest Download
                        </CardTitle>
                      </CardHeader>
                      <CardContent>
                        <div className="space-y-2">
                          <p className="font-medium truncate">{stats.slowestDownload.fileName}</p>
                          <p className="text-sm text-muted-foreground">
                            {formatSpeed(stats.slowestDownload.averageSpeed)} average
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {formatFileSize(stats.slowestDownload.fileSize)}
                          </p>
                        </div>
                      </CardContent>
                    </Card>
                  </div>
                )}
              </TabsContent>

              {/* Settings Tab */}
              <TabsContent value="settings" className="flex-1 px-6 pb-6 space-y-6">
                <Card>
                  <CardHeader>
                    <CardTitle className="text-sm font-medium">Download Settings</CardTitle>
                    <CardDescription>Configure download behavior and preferences</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    {settings && (
                      <>
                        <div className="space-y-2">
                          <label className="text-sm font-medium">Max Concurrent Downloads</label>
                          <Select
                            value={settings.maxConcurrentDownloads.toString()}
                            onValueChange={(value) => onSettingsChange?.({
                              ...settings,
                              maxConcurrentDownloads: parseInt(value)
                            })}
                          >
                            <SelectTrigger>
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="1">1</SelectItem>
                              <SelectItem value="2">2</SelectItem>
                              <SelectItem value="3">3</SelectItem>
                              <SelectItem value="5">5</SelectItem>
                              <SelectItem value="10">10</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>

                        <div className="space-y-2">
                          <label className="text-sm font-medium">Auto Retry Attempts</label>
                          <Select
                            value={settings.autoRetryAttempts.toString()}
                            onValueChange={(value) => onSettingsChange?.({
                              ...settings,
                              autoRetryAttempts: parseInt(value)
                            })}
                          >
                            <SelectTrigger>
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="0">Disabled</SelectItem>
                              <SelectItem value="1">1</SelectItem>
                              <SelectItem value="2">2</SelectItem>
                              <SelectItem value="3">3</SelectItem>
                              <SelectItem value="5">5</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>

                        <div className="space-y-2">
                          <label className="text-sm font-medium">Download Location</label>
                          <div className="flex items-center gap-2">
                            <Input
                              value={settings.downloadLocation}
                              readOnly
                              className="flex-1"
                            />
                            <Button variant="outline" size="sm">
                              <FiFolder className="h-4 w-4" />
                            </Button>
                          </div>
                        </div>

                        {settings.bandwidthLimit !== undefined && (
                          <div className="space-y-2">
                            <label className="text-sm font-medium">Bandwidth Limit (KB/s)</label>
                            <Input
                              type="number"
                              value={settings.bandwidthLimit || ''}
                              onChange={(e) => onSettingsChange?.({
                                ...settings,
                                bandwidthLimit: e.target.value ? parseInt(e.target.value) : undefined
                              })}
                              placeholder="Unlimited"
                            />
                            <p className="text-xs text-muted-foreground">
                              Leave empty for unlimited bandwidth
                            </p>
                          </div>
                        )}
                      </>
                    )}
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle className="text-sm font-medium">Data Management</CardTitle>
                    <CardDescription>Manage download history and storage</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-sm font-medium">Download History</p>
                        <p className="text-xs text-muted-foreground">
                          {downloads.length} items stored locally
                        </p>
                      </div>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setShowClearDialog(true)}
                        disabled={downloads.length === 0}
                      >
                        Clear History
                      </Button>
                    </div>

                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-sm font-medium">Export Data</p>
                        <p className="text-xs text-muted-foreground">
                          Download history as CSV or JSON
                        </p>
                      </div>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={exportDownloadHistory}
                        disabled={downloads.length === 0}
                      >
                        Export
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              </TabsContent>
            </Tabs>
          </div>
        </DialogContent>
      </Dialog>

      {/* Clear History Confirmation Dialog */}
      <AlertDialog open={showClearDialog} onOpenChange={setShowClearDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Clear Download History</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete all download history and statistics. Active downloads will not be affected.
              This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                clearDownloadHistory?.();
                setShowClearDialog(false);
                toast.success("Download history cleared");
              }}
              className="bg-red-600 hover:bg-red-700"
            >
              Clear History
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </TooltipProvider>
  );
};
