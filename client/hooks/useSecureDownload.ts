import { useState, useCallback, useRef, useEffect } from "react";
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

interface FileToDownload {
  id: string;
  name: string;
  size?: number;
  source?: 'shared' | 'personal' | 'recent';
  category?: string;
}

const STORAGE_KEY = 'download_history';
const SETTINGS_KEY = 'download_settings';
const MAX_HISTORY_ITEMS = 100;

interface DownloadSettings {
  maxConcurrentDownloads: number;
  autoRetryAttempts: number;
  downloadLocation: string;
  bandwidthLimit?: number;
  autoExportHistory: boolean;
  notificationEnabled: boolean;
}

const DEFAULT_SETTINGS: DownloadSettings = {
  maxConcurrentDownloads: 3,
  autoRetryAttempts: 2,
  downloadLocation: 'Downloads',
  autoExportHistory: false,
  notificationEnabled: true,
};

// Local storage utilities
const saveToStorage = (downloads: DownloadItem[]) => {
  try {
    // Only save completed, failed, or cancelled downloads to history
    const historyItems = downloads
      .filter(d => ['completed', 'failed', 'cancelled', 'paused'].includes(d.status))
      .slice(0, MAX_HISTORY_ITEMS)
      .map(item => ({
        ...item,
        startTime: item.startTime.toISOString(),
        endTime: item.endTime?.toISOString(),
      }));

    localStorage.setItem(STORAGE_KEY, JSON.stringify(historyItems));
  } catch (error) {
    console.warn('Failed to save download history to localStorage:', error);
  }
};

const saveSettings = (settings: DownloadSettings) => {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch (error) {
    console.warn('Failed to save download settings:', error);
  }
};

const loadSettings = (): DownloadSettings => {
  try {
    const stored = localStorage.getItem(SETTINGS_KEY);
    if (!stored) return DEFAULT_SETTINGS;
    return { ...DEFAULT_SETTINGS, ...JSON.parse(stored) };
  } catch (error) {
    console.warn('Failed to load download settings:', error);
    return DEFAULT_SETTINGS;
  }
};

const loadFromStorage = (): DownloadItem[] => {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (!stored) return [];

    const parsed = JSON.parse(stored);
    return parsed.map((item: any) => ({
      ...item,
      startTime: new Date(item.startTime),
      endTime: item.endTime ? new Date(item.endTime) : undefined,
    }));
  } catch (error) {
    console.warn('Failed to load download history from localStorage:', error);
    return [];
  }
};

export const useSecureDownload = () => {
  const [downloads, setDownloads] = useState<DownloadItem[]>(() => loadFromStorage());
  const [downloadingFiles, setDownloadingFiles] = useState<Set<string>>(new Set());
  const [downloadProgress, setDownloadProgress] = useState<{[key: string]: number}>({});
  const [downloadSettings, setDownloadSettings] = useState<DownloadSettings>(() => loadSettings());
  const [pausedDownloads, setPausedDownloads] = useState<Set<string>>(new Set());
  const abortControllers = useRef<Map<string, AbortController>>(new Map());
  const downloadQueue = useRef<string[]>([]);

  // Persist downloads and settings to localStorage
  useEffect(() => {
    saveToStorage(downloads);
  }, [downloads]);

  useEffect(() => {
    saveSettings(downloadSettings);
  }, [downloadSettings]);

  // Process download queue based on concurrent download limit
  useEffect(() => {
    const activeDownloadCount = downloadingFiles.size;
    const queuedDownloads = downloadQueue.current;

    if (activeDownloadCount < downloadSettings.maxConcurrentDownloads && queuedDownloads.length > 0) {
      const nextDownloadId = queuedDownloads.shift();
      if (nextDownloadId) {
        const download = downloads.find(d => d.id === nextDownloadId);
        if (download && download.status === 'pending') {
          // Start the next download
          updateDownload(nextDownloadId, { status: 'downloading' });
        }
      }
    }
  }, [downloadingFiles.size, downloadSettings.maxConcurrentDownloads, downloads]);

  const addDownload = useCallback((file: FileToDownload): DownloadItem => {
    // Get file extension for categorization
    const fileExtension = file.name.split('.').pop()?.toLowerCase() || '';
    const getFileType = (ext: string): string => {
      const imageTypes = ['jpg', 'jpeg', 'png', 'gif', 'webp', 'svg'];
      const videoTypes = ['mp4', 'avi', 'mov', 'wmv', 'webm'];
      const audioTypes = ['mp3', 'wav', 'flac', 'aac'];
      const documentTypes = ['pdf', 'doc', 'docx', 'txt', 'rtf'];
      const spreadsheetTypes = ['xls', 'xlsx', 'csv'];
      const presentationTypes = ['ppt', 'pptx'];
      const archiveTypes = ['zip', 'rar', '7z', 'tar', 'gz'];

      if (imageTypes.includes(ext)) return 'Image';
      if (videoTypes.includes(ext)) return 'Video';
      if (audioTypes.includes(ext)) return 'Audio';
      if (documentTypes.includes(ext)) return 'Document';
      if (spreadsheetTypes.includes(ext)) return 'Spreadsheet';
      if (presentationTypes.includes(ext)) return 'Presentation';
      if (archiveTypes.includes(ext)) return 'Archive';
      return 'Other';
    };

    const downloadItem: DownloadItem = {
      id: file.id,
      fileName: file.name,
      fileSize: file.size,
      progress: 0,
      status: 'pending',
      startTime: new Date(),
      category: file.category,
      source: file.source || 'personal',
      fileType: getFileType(fileExtension),
      downloadSpeed: 0,
      averageSpeed: 0,
      totalBytes: 0,
      priority: 'normal',
      downloadedBytes: 0,
      peakSpeed: 0,
      attempts: 1,
    };

    setDownloads(prev => [downloadItem, ...prev]);
    return downloadItem;
  }, []);

  const updateDownload = useCallback((id: string, updates: Partial<DownloadItem>) => {
    setDownloads(prev => prev.map(item => 
      item.id === id ? { ...item, ...updates } : item
    ));
  }, []);

  const removeDownload = useCallback((id: string) => {
    setDownloads(prev => prev.filter(item => item.id !== id));
    setDownloadingFiles(prev => {
      const newSet = new Set(prev);
      newSet.delete(id);
      return newSet;
    });
    setDownloadProgress(prev => {
      const newProgress = { ...prev };
      delete newProgress[id];
      return newProgress;
    });
    
    // Cancel any ongoing download
    const controller = abortControllers.current.get(id);
    if (controller) {
      controller.abort();
      abortControllers.current.delete(id);
    }
  }, []);

  const cancelDownload = useCallback((id: string) => {
    const controller = abortControllers.current.get(id);
    if (controller) {
      controller.abort();
      abortControllers.current.delete(id);
    }

    updateDownload(id, {
      status: 'cancelled',
      endTime: new Date()
    });

    setDownloadingFiles(prev => {
      const newSet = new Set(prev);
      newSet.delete(id);
      return newSet;
    });

    setPausedDownloads(prev => {
      const newSet = new Set(prev);
      newSet.delete(id);
      return newSet;
    });

    setDownloadProgress(prev => {
      const newProgress = { ...prev };
      delete newProgress[id];
      return newProgress;
    });

    // Remove from queue if pending
    downloadQueue.current = downloadQueue.current.filter(qId => qId !== id);

    toast.info("Download cancelled");
  }, [updateDownload]);

  const pauseDownload = useCallback((id: string) => {
    const controller = abortControllers.current.get(id);
    if (controller) {
      controller.abort();
      abortControllers.current.delete(id);
    }

    updateDownload(id, { status: 'paused' });

    setDownloadingFiles(prev => {
      const newSet = new Set(prev);
      newSet.delete(id);
      return newSet;
    });

    setPausedDownloads(prev => new Set(prev).add(id));

    toast.info("Download paused");
  }, [updateDownload]);

  // Create a ref for downloadFile to avoid circular dependency
  const downloadFileRef = useRef<((file: FileToDownload) => Promise<void>) | null>(null);

  const resumeDownload = useCallback((id: string) => {
    const download = downloads.find(d => d.id === id);
    if (download && download.status === 'paused') {
      setPausedDownloads(prev => {
        const newSet = new Set(prev);
        newSet.delete(id);
        return newSet;
      });

      // Add to queue or start immediately if under limit
      if (downloadingFiles.size < downloadSettings.maxConcurrentDownloads) {
        updateDownload(id, { status: 'downloading' });
        // Use ref to avoid circular dependency
        if (downloadFileRef.current) {
          downloadFileRef.current({
            id: download.id,
            name: download.fileName,
            size: download.fileSize,
            source: download.source
          });
        }
      } else {
        updateDownload(id, { status: 'pending' });
        downloadQueue.current.push(id);
      }

      toast.info("Download resumed");
    }
  }, [downloads, downloadingFiles.size, downloadSettings.maxConcurrentDownloads, updateDownload]);

  const changePriority = useCallback((id: string, priority: 'low' | 'normal' | 'high') => {
    updateDownload(id, { priority });

    // Reorder queue based on priority
    const priorityOrder = { high: 3, normal: 2, low: 1 };
    downloadQueue.current.sort((a, b) => {
      const downloadA = downloads.find(d => d.id === a);
      const downloadB = downloads.find(d => d.id === b);
      const priorityA = priorityOrder[downloadA?.priority || 'normal'];
      const priorityB = priorityOrder[downloadB?.priority || 'normal'];
      return priorityB - priorityA;
    });

    toast.success(`Priority changed to ${priority}`);
  }, [updateDownload, downloads]);

  const clearCompleted = useCallback(() => {
    setDownloads(prev => prev.filter(item =>
      item.status !== 'completed' && item.status !== 'cancelled'
    ));
    toast.success("Completed downloads cleared");
  }, []);

  const updateSettings = useCallback((newSettings: Partial<DownloadSettings>) => {
    setDownloadSettings(prev => ({ ...prev, ...newSettings }));
    toast.success("Settings updated");
  }, []);

  const downloadFile = useCallback(async (file: FileToDownload) => {
    // Prevent duplicate downloads
    if (downloadingFiles.has(file.id)) {
      toast.warning(`Download of "${file.name}" is already in progress`);
      return;
    }

    // Add to downloads list
    const downloadItem = addDownload(file);

    // Add to downloading set
    setDownloadingFiles(prev => new Set(prev).add(file.id));
    setDownloadProgress(prev => ({ ...prev, [file.id]: 0 }));

    // Create abort controller for this download
    const controller = new AbortController();
    abortControllers.current.set(file.id, controller);

    try {
      const token = sessionStorage.getItem("authToken") || localStorage.getItem("authToken");

      if (!token) {
        throw new Error("Authentication token not found. Please log in again.");
      }

      console.log(`Starting download for file: ${file.name} (ID: ${file.id})`);

      // Check concurrent download limit
      if (downloadingFiles.size >= downloadSettings.maxConcurrentDownloads) {
        updateDownload(file.id, { status: 'pending' });
        downloadQueue.current.push(file.id);
        toast.info(`Download queued: "${file.name}"`);
        return;
      }

      // Update status to downloading
      updateDownload(file.id, { status: 'downloading' });

      // Show initial progress
      if (downloadSettings.notificationEnabled) {
        toast.info(`Starting download of "${file.name}"...`);
      }
      setDownloadProgress(prev => ({ ...prev, [file.id]: 10 }));

      // Set a timeout for the request (30 seconds)
      const timeoutId = setTimeout(() => {
        controller.abort();
      }, 30000);

      const response = await fetch(`/api/files/${file.id}/download`, {
        headers: {
          Authorization: token ? `Bearer ${token}` : "",
        },
        signal: controller.signal,
      });

      // Clear timeout if request completes successfully
      clearTimeout(timeoutId);

      if (!response.ok) {
        let errorMessage = 'Download failed';
        let errorDetails = '';

        try {
          // Try to get error details from response
          const errorData = await response.json();
          errorDetails = errorData.details || errorData.error || '';
        } catch (e) {
          // Fallback if response is not JSON
          errorDetails = `HTTP ${response.status} ${response.statusText}`;
        }

        if (response.status === 403) {
          errorMessage = 'You do not have permission to download this file';
        } else if (response.status === 404) {
          errorMessage = 'File not found or has been removed';
        } else if (response.status === 500) {
          errorMessage = 'Server error occurred while preparing download';
        } else {
          errorMessage = `Download failed with status ${response.status}`;
        }

        const fullError = errorDetails ? `${errorMessage}. ${errorDetails}` : errorMessage;
        throw new Error(fullError);
      }

      // Update progress
      setDownloadProgress(prev => ({ ...prev, [file.id]: 50 }));

      // Get the content length for progress tracking
      const contentLength = response.headers.get('content-length');
      const total = contentLength ? parseInt(contentLength, 10) : file.size || 0;

      let loaded = 0;
      let startTime = Date.now();
      let lastProgressTime = startTime;
      let speedSamples: number[] = [];
      const reader = response.body?.getReader();
      const chunks: Uint8Array[] = [];

      if (reader) {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;

          // Check if download was cancelled
          if (controller.signal.aborted) {
            throw new Error('Download cancelled');
          }

          chunks.push(value);
          loaded += value.length;

          // Calculate download speed and ETA
          const currentTime = Date.now();
          const timeDiff = currentTime - lastProgressTime;

          if (timeDiff > 100) { // Update every 100ms
            const currentSpeed = (value.length / timeDiff) * 1000; // bytes per second
            speedSamples.push(currentSpeed);

            // Keep only last 10 samples for averaging
            if (speedSamples.length > 10) {
              speedSamples = speedSamples.slice(-10);
            }

            const averageSpeed = speedSamples.reduce((a, b) => a + b, 0) / speedSamples.length;
            const peakSpeed = Math.max(...speedSamples);

            if (total > 0) {
              const progress = Math.round((loaded / total) * 90) + 10; // 10-100%
              const remainingBytes = total - loaded;
              const estimatedTimeRemaining = averageSpeed > 0 ? remainingBytes / averageSpeed : 0;

              setDownloadProgress(prev => ({ ...prev, [file.id]: progress }));
              updateDownload(file.id, {
                progress,
                downloadSpeed: currentSpeed,
                averageSpeed,
                totalBytes: loaded,
                downloadedBytes: loaded,
                peakSpeed,
                estimatedTimeRemaining
              });
            }

            lastProgressTime = currentTime;
          }
        }
      }

      // Create blob from chunks
      const blob = new Blob(chunks);
      const url = window.URL.createObjectURL(blob);
      
      // Create and trigger download
      const link = document.createElement("a");
      link.href = url;
      
      // Preserve original file name and extension
      const fileName = file.name || 'download';
      link.download = fileName;
      link.style.display = "none";

      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);

      // Clean up URL
      setTimeout(() => window.URL.revokeObjectURL(url), 100);

      // Update progress to complete
      setDownloadProgress(prev => ({ ...prev, [file.id]: 100 }));
      
      // Calculate final statistics
      const totalTime = (Date.now() - startTime) / 1000; // seconds
      const finalAverageSpeed = loaded / totalTime; // bytes per second

      // Update download status with final statistics
      updateDownload(file.id, {
        status: 'completed',
        progress: 100,
        endTime: new Date(),
        averageSpeed: finalAverageSpeed,
        totalBytes: loaded,
        downloadedBytes: loaded
      });

      if (downloadSettings.notificationEnabled) {
        toast.success(
          `Successfully downloaded "${fileName}"`,
          {
            description: `File saved • ${formatFileSize(loaded)} • ${formatSpeed(finalAverageSpeed)} avg`,
            duration: 4000,
          }
        );
      }

      // Auto-export history if enabled
      if (downloadSettings.autoExportHistory && downloads.length > 0 && downloads.length % 10 === 0) {
        exportDownloadHistory?.();
      }

    } catch (error: any) {
      // Only log unexpected errors, not user-facing ones like 404/403
      if (!error.message.includes('not found') &&
          !error.message.includes('permission') &&
          !error.message.includes('404') &&
          !error.message.includes('403')) {
        console.error("Error downloading file:", error);
      } else {
        console.warn(`Download failed for file ${file.id}:`, error.message);
      }

      let errorMessage = "Failed to download file";
      let showRetryOption = true;

      if (error.name === 'AbortError' || error.message.includes('cancelled')) {
        // Download was cancelled, don't show error
        return;
      } else if (error.message.includes('permission') || error.message.includes('403')) {
        errorMessage = "You don't have permission to download this file";
        showRetryOption = false;
      } else if (error.message.includes('not found') || error.message.includes('404')) {
        errorMessage = "This file is no longer available. It may have been removed or moved.";
        showRetryOption = false;
      } else if (error.message.includes('File path not found') || error.message.includes('missing from the database')) {
        errorMessage = "File storage error. Please refresh the page or contact support if the problem persists.";
        showRetryOption = false;
      } else if (error.message.includes('Server error') || error.message.includes('500')) {
        errorMessage = "Server error occurred. Please try again later";
      } else if (error.message.includes('network') || error.message.includes('fetch')) {
        errorMessage = "Network error - please check your connection";
      } else if (error.message.includes('Failed to fetch')) {
        errorMessage = "Connection failed - please check your network";
      }

      // Attempt auto-retry if enabled
      const currentDownload = downloads.find(d => d.id === file.id);
      const attempts = (currentDownload?.attempts || 1) + 1;

      if (showRetryOption && downloadSettings.autoRetryAttempts > 0 && attempts <= downloadSettings.autoRetryAttempts) {
        updateDownload(file.id, {
          attempts,
          lastError: errorMessage,
          status: 'pending'
        });

        // Retry after delay using ref to avoid circular dependency
        setTimeout(() => {
          if (downloadSettings.notificationEnabled) {
            toast.info(`Retrying download (${attempts}/${downloadSettings.autoRetryAttempts})...`);
          }
          if (downloadFileRef.current) {
            downloadFileRef.current(file);
          }
        }, 2000 * attempts); // Exponential backoff
      } else {
        // Update download status to failed
        updateDownload(file.id, {
          status: 'failed',
          error: errorMessage,
          endTime: new Date(),
          attempts
        });

        const toastMessage = showRetryOption
          ? `${errorMessage}. Click the retry button to try again.`
          : errorMessage;

        if (downloadSettings.notificationEnabled) {
          toast.error(errorMessage, {
            description: toastMessage,
            duration: showRetryOption ? 8000 : 5000,
          });
        }
      }

    } finally {
      // Remove from downloading set
      setDownloadingFiles(prev => {
        const newSet = new Set(prev);
        newSet.delete(file.id);
        return newSet;
      });
      
      // Clean up progress after delay
      setTimeout(() => {
        setDownloadProgress(prev => {
          const newProgress = { ...prev };
          delete newProgress[file.id];
          return newProgress;
        });
      }, 2000);

      // Clean up abort controller
      abortControllers.current.delete(file.id);
    }
  }, [downloadingFiles, addDownload, updateDownload]);

  // Set the downloadFile ref after it's defined
  useEffect(() => {
    downloadFileRef.current = downloadFile;
  }, [downloadFile]);

  const retryDownload = useCallback((id: string) => {
    const download = downloads.find(d => d.id === id);
    if (download) {
      // Reset the download item
      updateDownload(id, {
        status: 'pending',
        progress: 0,
        error: undefined,
        startTime: new Date(),
        endTime: undefined,
        downloadedBytes: 0,
        estimatedTimeRemaining: undefined
      });

      // Retry the download using ref to avoid circular dependency
      if (downloadFileRef.current) {
        downloadFileRef.current({
          id: download.id,
          name: download.fileName,
          size: download.fileSize,
          source: download.source
        });
      }
    }
  }, [downloads, updateDownload]);

  // Enhanced statistics and utility functions
  const getDownloadStats = useCallback(() => {
    const totalDownloads = downloads.length;
    const completedDownloads = downloads.filter(d => d.status === 'completed').length;
    const failedDownloads = downloads.filter(d => d.status === 'failed').length;
    const totalBytes = downloads.reduce((sum, d) => sum + (d.totalBytes || 0), 0);
    const totalSize = downloads.reduce((sum, d) => sum + (d.fileSize || 0), 0);

    const completedWithSpeed = downloads.filter(d => d.averageSpeed && d.status === 'completed');
    const averageSpeed = completedWithSpeed.length > 0
      ? completedWithSpeed.reduce((sum, d) => sum + (d.averageSpeed || 0), 0) / completedWithSpeed.length
      : 0;

    // Time-based statistics
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const weekAgo = new Date(today.getTime() - 7 * 24 * 60 * 60 * 1000);
    const monthAgo = new Date(today.getTime() - 30 * 24 * 60 * 60 * 1000);

    const todayDownloads = downloads.filter(d => d.startTime >= today).length;
    const weekDownloads = downloads.filter(d => d.startTime >= weekAgo).length;
    const monthDownloads = downloads.filter(d => d.startTime >= monthAgo).length;

    // Group by file type
    const byFileType = downloads.reduce((acc, d) => {
      const type = d.fileType || 'Unknown';
      acc[type] = (acc[type] || 0) + 1;
      return acc;
    }, {} as Record<string, number>);

    // Group by source
    const bySource = downloads.reduce((acc, d) => {
      const source = d.source || 'unknown';
      acc[source] = (acc[source] || 0) + 1;
      return acc;
    }, {} as Record<string, number>);

    // Performance metrics
    const fastestDownload = completedWithSpeed.length > 0
      ? completedWithSpeed.reduce((fastest, current) =>
          (current.averageSpeed || 0) > (fastest.averageSpeed || 0) ? current : fastest
        )
      : null;

    const slowestDownload = completedWithSpeed.length > 0
      ? completedWithSpeed.reduce((slowest, current) =>
          (current.averageSpeed || 0) < (slowest.averageSpeed || 0) ? current : slowest
        )
      : null;

    return {
      totalDownloads,
      completedDownloads,
      failedDownloads,
      successRate: totalDownloads > 0 ? (completedDownloads / totalDownloads) * 100 : 0,
      totalBytes,
      averageSpeed,
      byFileType,
      bySource,
      todayDownloads,
      weekDownloads,
      monthDownloads,
      totalSize,
      averageFileSize: totalDownloads > 0 ? totalSize / totalDownloads : 0,
      fastestDownload,
      slowestDownload,
    };
  }, [downloads]);

  const exportDownloadHistory = useCallback(() => {
    try {
      const csvContent = [
        ['File Name', 'Size', 'Status', 'Start Time', 'End Time', 'Duration', 'Average Speed', 'Source', 'Type'].join(','),
        ...downloads.map(d => [
          `"${d.fileName}"`,
          d.fileSize || 0,
          d.status,
          d.startTime.toISOString(),
          d.endTime?.toISOString() || '',
          d.endTime ? ((d.endTime.getTime() - d.startTime.getTime()) / 1000).toString() : '',
          d.averageSpeed || 0,
          d.source || 'unknown',
          d.fileType || 'unknown'
        ].join(','))
      ].join('\n');

      const blob = new Blob([csvContent], { type: 'text/csv' });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `download-history-${new Date().toISOString().split('T')[0]}.csv`;
      link.click();
      window.URL.revokeObjectURL(url);

      toast.success('Download history exported successfully');
    } catch (error) {
      toast.error('Failed to export download history');
    }
  }, [downloads]);

  // Helper function to format file size
  const formatFileSize = (bytes: number): string => {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
  };

  const formatSpeed = (bytesPerSecond: number): string => {
    return formatFileSize(bytesPerSecond) + '/s';
  };

  const clearDownloadHistory = useCallback(() => {
    const activeDownloads = downloads.filter(d =>
      d.status === 'downloading' || d.status === 'pending'
    );
    setDownloads(activeDownloads);
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch (error) {
      console.warn('Failed to clear download history from localStorage:', error);
    }
  }, [downloads]);

  const getDownloadsByCategory = useCallback((category?: string) => {
    if (!category) return downloads;
    return downloads.filter(d => d.fileType === category);
  }, [downloads]);

  const getRecentDownloads = useCallback((days: number = 7) => {
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - days);
    return downloads.filter(d => d.startTime >= cutoff);
  }, [downloads]);

  return {
    downloads,
    downloadingFiles,
    downloadProgress,
    downloadFile,
    cancelDownload,
    retryDownload,
    removeDownload,
    clearCompleted,
    pauseDownload,
    resumeDownload,
    changePriority,
    getDownloadStats,
    clearDownloadHistory,
    getDownloadsByCategory,
    getRecentDownloads,
    exportDownloadHistory,
    downloadSettings,
    updateSettings,
  };
};
