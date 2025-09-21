import React, { useState, useEffect } from "react";
import { NavLink, useNavigate, useLocation } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { safeFetch, safeJsonParse } from "@/utils/networkErrorHandler";
import { useUIStateManager } from "@/hooks/useUIStateManager";
import { useNotifications } from "@/context/NotificationContext";
import { useStorage } from "@/context/StorageContext";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { StorageGauge } from "@/components/ui/storage-gauge";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  FiHome,
  FiFolder,
  FiShare2,
  FiPlus,
  FiChevronRight,
  FiChevronDown,
  FiHardDrive,
  FiUsers,
  FiClock,
  FiInfo,
  FiFileText,
  FiShield,
  FiTarget,
  FiBell,
  FiAlertTriangle,
} from "react-icons/fi";
import { cn } from "@/lib/utils";

interface FolderItem {
  id: string;
  name: string;
  children?: FolderItem[];
  fileCount?: number;
}

export const Sidebar: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { notifications, unreadCount } = useNotifications();
  const {
    storageStats,
    isStorageFull,
    isStorageCritical,
    isStorageWarning,
    formatBytes,
  } = useStorage();
  const [expandedFolders, setExpandedFolders] = useState<Set<string>>(
    new Set(),
  );
  const [isAllExpanded, setIsAllExpanded] = useState(false);
  const [folders, setFolders] = useState<FolderItem[]>([]);
  const [aboutDialogOpen, setAboutDialogOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [stats, setStats] = useState({
    recentFiles: 0,
    sharedWithMeCount: 0,
    sharedByMeCount: 0,
    totalStorage: 0,
    storageLimit: 10 * 1024 * 1024 * 1024, // 10GB
  });

  // Calculate notification indicators
  const criticalNotifications = notifications.filter(
    (n) => n.severity === "critical" && !n.isRead,
  ).length;
  const urgentNotifications = notifications.filter(
    (n) => n.urgent && !n.isRead,
  ).length;

  // Use storage context values
  const storagePercentage = storageStats.percentage;

  // Storage color and styling logic
  const getStorageBarColor = () => {
    if (isStorageFull) return "bg-red-600";
    if (isStorageCritical) return "bg-red-500";
    if (isStorageWarning) return "bg-yellow-500";
    if (storagePercentage >= 70) return "bg-orange-500";
    return "bg-green-500";
  };

  const getStorageStatusColor = () => {
    if (isStorageFull) return "text-red-600";
    if (isStorageCritical) return "text-red-500";
    if (isStorageWarning) return "text-yellow-600";
    return "text-muted-foreground";
  };

  // Event-based refresh system
  const { triggerRefresh } = useUIStateManager({
    onRefreshNeeded: (event) => {
      // Simple refresh without complex error handling
      const isMountedRef = { current: true };
      loadSidebarData(isMountedRef).catch(() => {
        // Silently handle any refresh errors
      });
    },
    enableEventTracking: true,
  });

  useEffect(() => {
    let isMounted = true;

    const safeLoadData = async () => {
      try {
        if (isMounted) {
          await loadSidebarData({ current: isMounted });
        }
      } catch (error) {
        if (
          isMounted &&
          error instanceof Error &&
          error.name !== "AbortError"
        ) {
          console.warn("Sidebar data loading failed, using defaults");
        }
      }
    };

    safeLoadData();

    return () => {
      isMounted = false;
    };
  }, []);

  // Refresh stats whenever navigating to Recent page
  useEffect(() => {
    if (location.pathname === "/recent") {
      loadSidebarData();
    }
  }, [location.pathname]);

  const loadSidebarData = async (
    isMountedRef?: React.MutableRefObject<boolean>,
  ) => {
    // Set default values immediately to prevent any UI issues
    const defaultStats = {
      recentFiles: 0,
      sharedWithMeCount: 0,
      sharedByMeCount: 0,
      totalStorage: 5 * 1024 * 1024, // 5MB demo data
      storageLimit: 10 * 1024 * 1024 * 1024,
    };

    try {
      if (isMountedRef && !isMountedRef.current) return;
      setIsLoading(true);
      const token = localStorage.getItem("authToken");

      if (!token) {
        setStats(defaultStats);
        setFolders([]);
        return;
      }

      // Load dashboard stats with simple error handling
      try {
        const response = await fetch("/api/dashboard/stats", {
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
        });

        if (response.ok) {
          const data = await response.json();
          if (data && isMountedRef?.current !== false) {
            setStats({
              recentFiles: data.recentFiles || 0,
              sharedWithMeCount: data.sharedWithMeCount || 0,
              sharedByMeCount: data.sharedByMeCount || 0,
              totalStorage: data.usedStorage || 0,
              storageLimit: data.totalStorage || defaultStats.storageLimit,
            });
          }
        } else {
          setStats(defaultStats);
        }
      } catch (error) {
        // Silently use defaults on any error
        setStats(defaultStats);
      }

      // Load folder tree with simple error handling
      try {
        const response = await fetch("/api/folders/tree", {
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
        });

        if (response.ok && isMountedRef?.current !== false) {
          const data = await response.json();
          setFolders(data?.folders || []);
        } else {
          setFolders([]);
        }
      } catch (error) {
        // Silently use empty folders on any error
        setFolders([]);
      }
    } catch (error) {
      // Ultimate fallback
      setStats(defaultStats);
      setFolders([]);
    } finally {
      if (isMountedRef?.current !== false) {
        setIsLoading(false);
      }
    }
  };

  const navigateToFolder = (folderId: string) => {
    navigate(`/folder/${folderId}`);
  };

  const toggleFolder = (folderId: string) => {
    const newExpanded = new Set(expandedFolders);
    if (newExpanded.has(folderId)) {
      newExpanded.delete(folderId);
    } else {
      newExpanded.add(folderId);
    }
    setExpandedFolders(newExpanded);

    // Update all expanded state - only check top-level folders
    const getTopLevelFolderIds = (folderList: FolderItem[]): string[] => {
      return folderList
        .filter((folder) => folder.children && folder.children.length > 0)
        .map((folder) => folder.id);
    };

    const topLevelFolderIds = getTopLevelFolderIds(folders);
    const allTopLevelExpanded = topLevelFolderIds.every((id) =>
      newExpanded.has(id),
    );
    setIsAllExpanded(allTopLevelExpanded);
  };

  const toggleAllFolders = () => {
    // Only get top-level folder IDs (not nested sub-folders)
    const getTopLevelFolderIds = (folderList: FolderItem[]): string[] => {
      return folderList
        .filter((folder) => folder.children && folder.children.length > 0)
        .map((folder) => folder.id);
    };

    const topLevelFolderIds = getTopLevelFolderIds(folders);

    // Check if all top-level folders are expanded
    const allTopLevelExpanded = topLevelFolderIds.every((id) =>
      expandedFolders.has(id),
    );

    if (allTopLevelExpanded) {
      // Collapse only top-level folders (keep sub-folders as they were)
      const newExpanded = new Set(expandedFolders);
      topLevelFolderIds.forEach((id) => newExpanded.delete(id));
      setExpandedFolders(newExpanded);
      setIsAllExpanded(false);
    } else {
      // Expand only top-level folders (don't touch sub-folders)
      const newExpanded = new Set(expandedFolders);
      topLevelFolderIds.forEach((id) => newExpanded.add(id));
      setExpandedFolders(newExpanded);
      setIsAllExpanded(true);
    }
  };

  const renderFolder = (folder: FolderItem, level: number = 0) => {
    const isExpanded = expandedFolders.has(folder.id);
    const hasChildren = folder.children && folder.children.length > 0;

    return (
      <div key={folder.id} className="w-full">
        <div
          className={`flex items-center space-x-2 rounded-lg px-3 py-2 text-sm hover:bg-accent cursor-pointer transition-all duration-200 ${
            level > 0 ? `ml-${Math.min(level * 4, 16)}` : ""
          } ${hasChildren ? "hover:shadow-sm" : ""}`}
          style={{ paddingLeft: level > 0 ? `${8 + level * 16}px` : "12px" }}
        >
          {hasChildren ? (
            <div
              className="flex items-center justify-center w-4 h-4"
              onClick={(e) => {
                e.stopPropagation();
                toggleFolder(folder.id);
              }}
            >
              {isExpanded ? (
                <FiChevronDown className="h-3 w-3 text-muted-foreground transition-transform duration-200 hover:text-foreground" />
              ) : (
                <FiChevronRight className="h-3 w-3 text-muted-foreground transition-transform duration-200 hover:text-foreground" />
              )}
            </div>
          ) : (
            <div className="w-4 h-4" />
          )}
          <FiFolder
            className={`h-4 w-4 transition-colors duration-200 ${
              isExpanded ? "text-primary" : "text-muted-foreground"
            }`}
            onClick={() => navigateToFolder(folder.id)}
          />
          <span
            className="flex-1 truncate cursor-pointer"
            title={folder.name}
            onClick={() => navigateToFolder(folder.id)}
          >
            {folder.name}
          </span>
          {folder.fileCount !== undefined && folder.fileCount > 0 && (
            <Badge variant="secondary" className="text-xs shrink-0 ml-2">
              {folder.fileCount}
            </Badge>
          )}
        </div>

        {/* Collapsible children with smooth animation */}
        {hasChildren && (
          <div
            className={`overflow-hidden transition-all duration-300 ease-in-out ${
              isExpanded ? "max-h-96 opacity-100" : "max-h-0 opacity-0"
            }`}
          >
            <div className="space-y-1 pt-1">
              {folder.children?.map((child) => renderFolder(child, level + 1))}
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="flex flex-col h-full bg-background border-r">
      <ScrollArea className="flex-1">
        <div className="flex flex-col min-h-full">
          {/* Dashboard and Storage section */}
          <div className="p-4 border-b border-border">
            {/* Dashboard Section */}
            <div className="space-y-2">
              <h3 className="text-sm font-semibold text-foreground px-3">
                Dashboard
              </h3>
              <nav className="space-y-1">
                <NavLink
                  to="/"
                  className={({ isActive }) =>
                    `flex items-center space-x-3 rounded-lg px-3 py-2 text-sm transition-colors ${
                      isActive
                        ? "bg-accent text-accent-foreground"
                        : "text-muted-foreground hover:bg-accent hover:text-accent-foreground"
                    }`
                  }
                >
                  <FiHome className="h-4 w-4" />
                  <span>Overview</span>
                  {(criticalNotifications > 0 || urgentNotifications > 0) && (
                    <div className="ml-auto flex items-center space-x-1">
                      {criticalNotifications > 0 && (
                        <Badge className="h-4 text-xs px-1 bg-red-100 text-red-800 border-red-200 dark:bg-red-900/30 dark:text-red-200 dark:border-red-800 animate-pulse">
                          {criticalNotifications}
                        </Badge>
                      )}
                      {urgentNotifications > 0 && (
                        <FiAlertTriangle className="h-3 w-3 text-orange-500 animate-pulse" />
                      )}
                    </div>
                  )}
                </NavLink>
                <NavLink
                  to="/recent"
                  onClick={() => {
                    // Refresh stats so the counter updates immediately when clicking
                    loadSidebarData();
                  }}
                  className={({ isActive }) =>
                    `flex items-center space-x-3 rounded-lg px-3 py-2 text-sm transition-colors ${
                      isActive
                        ? "bg-accent text-accent-foreground"
                        : "text-muted-foreground hover:bg-accent hover:text-accent-foreground"
                    }`
                  }
                >
                  <FiClock className="h-4 w-4" />
                  <span>Recent Files</span>
                  {!isLoading && (
                    <Badge variant="secondary" className="ml-auto text-xs">
                      {stats.recentFiles}
                    </Badge>
                  )}
                </NavLink>
              </nav>
            </div>

            {/* Storage Info */}
            <div className="mt-6 p-4 rounded-lg border bg-card">
              {/* Header */}
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  <FiHardDrive className="h-4 w-4 text-muted-foreground" />
                  <span className="text-sm font-medium">Storage</span>
                  {unreadCount > 0 && (
                    <div className="w-2 h-2 bg-blue-500 rounded-full animate-pulse shadow-sm shadow-blue-500/50" />
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <div
                    className={cn(
                      "text-xs font-medium",
                      isStorageFull
                        ? "text-red-600"
                        : isStorageCritical
                          ? "text-red-500"
                          : isStorageWarning
                            ? "text-yellow-600"
                            : "text-muted-foreground",
                    )}
                  >
                    {storagePercentage.toFixed(0)}%
                  </div>
                  {unreadCount > 0 && (
                    <Badge className="h-4 text-xs px-1 bg-blue-100 text-blue-800 border-blue-200 dark:bg-blue-900/30 dark:text-blue-200 dark:border-blue-800">
                      {unreadCount}
                    </Badge>
                  )}
                </div>
              </div>

              {/* Enhanced Color-Coded Storage Bar */}
              <div className="space-y-2">
                {/* Progress Bar with Dynamic Colors */}
                <div className="relative h-3 bg-muted rounded-full overflow-hidden border border-border">
                  <div
                    className={cn(
                      "h-full rounded-full transition-all duration-700 ease-out relative",
                      getStorageBarColor(),
                      isStorageCritical && "animate-pulse",
                    )}
                    style={{
                      width: `${Math.min(storagePercentage, 100)}%`,
                    }}
                  >
                    {/* Gradient overlay for visual appeal */}
                    <div className="absolute inset-0 bg-gradient-to-r from-transparent to-white/20 rounded-full" />

                    {/* Critical storage indicator */}
                    {isStorageFull && (
                      <div className="absolute inset-0 bg-red-600 animate-pulse rounded-full" />
                    )}
                  </div>

                  {/* Warning threshold markers */}
                  <div
                    className="absolute top-0 h-full w-0.5 bg-yellow-400/50"
                    style={{ left: "85%" }}
                  />
                  <div
                    className="absolute top-0 h-full w-0.5 bg-red-400/50"
                    style={{ left: "95%" }}
                  />
                </div>

                {/* Enhanced Storage Details */}
                <div className="flex items-center justify-between text-xs">
                  <span className={getStorageStatusColor()}>
                    {formatBytes(storageStats.totalStorage)} used
                  </span>
                  <span
                    className={cn(
                      "font-medium",
                      isStorageFull ? "text-red-600" : "text-muted-foreground",
                    )}
                  >
                    {isStorageFull
                      ? "No space left"
                      : `${formatBytes(storageStats.remainingBytes)} free`}
                  </span>
                </div>

                {/* Dynamic Storage Status Alerts */}
                {isStorageFull && (
                  <div className="flex items-center gap-2 p-2 bg-red-50 dark:bg-red-950/50 rounded border border-red-200 dark:border-red-800 animate-pulse">
                    <FiAlertTriangle className="w-3 h-3 text-red-600" />
                    <span className="text-xs text-red-700 dark:text-red-300 font-medium">
                      Storage full - Cannot upload files
                    </span>
                  </div>
                )}
                {isStorageCritical && !isStorageFull && (
                  <div className="flex items-center gap-2 p-2 bg-red-50 dark:bg-red-950/50 rounded border border-red-200 dark:border-red-800">
                    <FiAlertTriangle className="w-3 h-3 text-red-600" />
                    <span className="text-xs text-red-700 dark:text-red-300 font-medium">
                      Critical: {(100 - storagePercentage).toFixed(1)}% space
                      remaining
                    </span>
                  </div>
                )}
                {isStorageWarning && !isStorageCritical && (
                  <div className="flex items-center gap-2 p-2 bg-yellow-50 dark:bg-yellow-950/50 rounded border border-yellow-200 dark:border-yellow-800">
                    <div className="w-1.5 h-1.5 bg-yellow-500 rounded-full animate-pulse"></div>
                    <span className="text-xs text-yellow-700 dark:text-yellow-300 font-medium">
                      Warning: {(100 - storagePercentage).toFixed(1)}% space
                      remaining
                    </span>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Folders and Shared sections */}
          <div className="px-4 py-4 space-y-6 flex-1">
            {/* Folders Section */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-foreground px-3">
                  Folders
                </h3>
                <div className="flex items-center space-x-1">
                  {folders.length > 0 && (
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-6 w-6 p-0 text-muted-foreground hover:text-foreground"
                      onClick={toggleAllFolders}
                      title={
                        isAllExpanded
                          ? "Collapse all folders"
                          : "Expand all folders"
                      }
                    >
                      {isAllExpanded ? (
                        <FiChevronDown className="h-3 w-3" />
                      ) : (
                        <FiChevronRight className="h-3 w-3" />
                      )}
                    </Button>
                  )}
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-6 w-6 p-0 text-muted-foreground hover:text-foreground"
                    title="Create new folder"
                  >
                    <FiPlus className="h-3 w-3" />
                  </Button>
                </div>
              </div>
              {/* Fixed height for approximately 3 folders with scroll for more */}
              <ScrollArea className="h-32">
                <div className="space-y-1 pr-2">
                  {isLoading ? (
                    <div className="space-y-2 animate-pulse">
                      {[1, 2, 3].map((i) => (
                        <div key={i} className="h-8 bg-muted rounded-lg"></div>
                      ))}
                    </div>
                  ) : folders.length > 0 ? (
                    folders.map((folder) => renderFolder(folder))
                  ) : (
                    <div className="px-3 py-2 text-sm text-muted-foreground">
                      No folders found
                    </div>
                  )}
                </div>
              </ScrollArea>
            </div>

            {/* Shared Files Section */}
            <div className="space-y-2">
              <h3 className="text-sm font-semibold text-foreground px-3">
                Shared
              </h3>
              <nav className="space-y-1">
                <NavLink
                  to="/shared"
                  className={({ isActive }) =>
                    `flex items-center space-x-3 rounded-lg px-3 py-2 text-sm transition-colors ${
                      isActive
                        ? "bg-accent text-accent-foreground"
                        : "text-muted-foreground hover:bg-accent hover:text-accent-foreground"
                    }`
                  }
                >
                  <FiShare2 className="h-4 w-4" />
                  <span>Received</span>
                  {!isLoading && (
                    <Badge variant="secondary" className="ml-auto text-xs">
                      {stats.sharedWithMeCount}
                    </Badge>
                  )}
                </NavLink>
                <NavLink
                  to="/shared-by-me"
                  className={({ isActive }) =>
                    `flex items-center space-x-3 rounded-lg px-3 py-2 text-sm transition-colors ${
                      isActive
                        ? "bg-accent text-accent-foreground"
                        : "text-muted-foreground hover:bg-accent hover:text-accent-foreground"
                    }`
                  }
                >
                  <FiUsers className="h-4 w-4" />
                  <span>Sent</span>
                  {!isLoading && (
                    <Badge variant="secondary" className="ml-auto text-xs">
                      {stats.sharedByMeCount}
                    </Badge>
                  )}
                </NavLink>
              </nav>
            </div>
          </div>

          {/* About section - positioned at bottom */}
          <div className="mt-auto p-4 border-t border-border">
            <Dialog open={aboutDialogOpen} onOpenChange={setAboutDialogOpen}>
              <DialogTrigger asChild>
                <div className="p-3 rounded-lg bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800 hover:bg-blue-100 dark:hover:bg-blue-900/50 cursor-pointer transition-colors">
                  <div className="flex items-center space-x-2 mb-1">
                    <FiInfo className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                    <p className="text-xs text-blue-700 dark:text-blue-300 font-medium">
                      About the System
                    </p>
                  </div>
                  <p className="text-xs text-blue-600 dark:text-blue-400">
                    Learn more about our digital file management system.
                  </p>
                </div>
              </DialogTrigger>
              <DialogContent className="max-w-lg">
                <DialogHeader>
                  <DialogTitle className="flex items-center space-x-2">
                    <FiInfo className="h-5 w-5 text-blue-600" />
                    <span>About the System</span>
                  </DialogTitle>
                </DialogHeader>
                <div className="space-y-6 pt-4">
                  <div className="text-center">
                    <div className="p-4 rounded-full bg-blue-100 dark:bg-blue-900/30 w-fit mx-auto mb-4">
                      <FiFileText className="h-8 w-8 text-blue-600" />
                    </div>
                    <h3 className="text-lg font-semibold mb-2">
                      Welcome to Our Digital File Manager!
                    </h3>
                  </div>

                  <div className="space-y-4 text-sm text-muted-foreground leading-relaxed">
                    <p>
                      This system helps the{" "}
                      <strong className="text-foreground">
                        Addis Ababa Landholding Agency
                      </strong>{" "}
                      team work smarter by keeping all registration documents
                      organized and easy to find.
                    </p>

                    <p>
                      It's designed to save you time while keeping important
                      land records safe and accessible.
                    </p>

                    <p className="text-blue-600 dark:text-blue-400 font-medium">
                      Let's make paperwork simpler together! 📄✨
                    </p>
                  </div>

                  <div className="grid grid-cols-2 gap-4 pt-4 border-t">
                    <div className="text-center">
                      <div className="p-2 rounded-lg bg-green-100 dark:bg-green-900/30 w-fit mx-auto mb-2">
                        <FiShield className="h-5 w-5 text-green-600" />
                      </div>
                      <h4 className="font-medium text-sm">Secure Storage</h4>
                      <p className="text-xs text-muted-foreground">
                        Safe & protected records
                      </p>
                    </div>

                    <div className="text-center">
                      <div className="p-2 rounded-lg bg-purple-100 dark:bg-purple-900/30 w-fit mx-auto mb-2">
                        <FiTarget className="h-5 w-5 text-purple-600" />
                      </div>
                      <h4 className="font-medium text-sm">Easy Access</h4>
                      <p className="text-xs text-muted-foreground">
                        Find documents quickly
                      </p>
                    </div>
                  </div>
                </div>
              </DialogContent>
            </Dialog>
          </div>
        </div>
      </ScrollArea>
    </div>
  );
};
