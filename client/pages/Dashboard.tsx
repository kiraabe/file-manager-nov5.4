import React, { useState, useEffect, useCallback } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { useEnhancedDialog } from "@/hooks/useEnhancedDialog";
import { useAuth } from "@/context/AuthContext";
import { usePermissions } from "@/hooks/usePermissions";
import { useDropzone } from "react-dropzone";
import { safeFetch, safeJsonParse } from "@/utils/networkErrorHandler";
import { useUIStateManager } from "@/hooks/useUIStateManager";
import { useRecursiveSearch } from "@/hooks/useRecursiveSearch";
import { useNotifications } from "@/context/NotificationContext";
import { useStorage } from "@/context/StorageContext";
import { Layout } from "@/components/layout/Layout";

import { FileGrid } from "@/components/file-manager/FileGrid";
import { FileList } from "@/components/file-manager/FileList";
import { EmptyStateDropzone } from "@/components/file-manager/EmptyStateDropzone";
import { SecureShareFileDialog } from "@/components/file-manager/SecureShareFileDialog";
import { ItemDetailsDialog } from "@/components/file-manager/ItemDetailsDialog";
import { UnsupportedFileDialog } from "@/components/file-manager/UnsupportedFileDialog";
import { UploadNotAllowedDialog } from "@/components/file-manager/UploadNotAllowedDialog";
import { SearchResultItem } from "@/components/file-manager/SearchResultItem";
import { HorizontalFolderDirectory } from "@/components/file-manager/HorizontalFolderDirectory";
import { EmptySpaceContextMenu } from "@/components/file-manager/EmptySpaceContextMenu";
import { PaginationOverview } from "@/components/file-manager/PaginationOverview";
import { useFileManager } from "@/hooks/useFileManager";
import { useFolderNavigation } from "@/hooks/useFolderNavigation";
import { SUPPORTED_FILE_TYPES, MAX_FILE_SIZE } from "@/config/fileTypes";
import {
  FileClipboardProvider,
  useFileClipboard,
  ClipboardItem,
  FileOperation,
} from "@/context/FileClipboardContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

import { Badge } from "@/components/ui/badge";
import { StorageGauge } from "@/components/ui/storage-gauge";
import { cn } from "@/lib/utils";
import {
  FiSearch,
  FiFilter,
  FiPlus,
  FiUpload,
  FiGrid,
  FiList,
  FiFolderPlus,
  FiHome,
  FiChevronRight,
  FiArrowUp,
  FiArrowDown,
  FiArrowLeft,
  FiAlertTriangle,
} from "react-icons/fi";

interface FileItem {
  id: string;
  name: string;
  type: "file" | "folder";
  size?: number;
  modifiedAt: Date;
  sharedWith?: number;
}

export const Dashboard: React.FC = () => {
  const { user, isAuthenticated } = useAuth();
  const { canUploadFiles, userRole } = usePermissions();

  // Early return if not authenticated
  if (!isAuthenticated || !user) {
    return (
      <Layout>
        <div className="flex items-center justify-center h-64">
          <div className="text-center">
            <h2 className="text-lg font-medium text-muted-foreground">
              Please log in to access the dashboard
            </h2>
          </div>
        </div>
      </Layout>
    );
  }
  const navigate = useNavigate();
  const { folderId } = useParams<{ folderId?: string }>();

  // Redirect admin users to admin dashboard
  useEffect(() => {
    if (user?.role === "admin") {
      navigate("/admin", { replace: true });
    }
  }, [user, navigate]);

  // Add debouncing state to prevent rapid clicks that could cause freezing
  const [isProcessingClick, setIsProcessingClick] = useState(false);

  const {
    notifications,
    unreadCount,
    isLoading: notificationsLoading,
    markAsRead,
    addNotification,
  } = useNotifications();
  const {
    isStorageFull,
    isStorageCritical,
    checkStorageBeforeAction,
    refreshStorageStats,
  } = useStorage();
  const {
    items,
    isLoading,
    currentFolder,
    loadItems,
    uploadFiles,
    createFolder,
    renameItem,
    downloadFile,
    viewFile,
    shareFile,
    moveItem,
  } = useFileManager({
    onFileTypeError: (rejectedFileNames: string[]) => {
      setShowUnsupportedFileDialog(true);
    },
  });

  const [sortBy, setSortBy] = useState("name");
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("asc");
  const [viewMode, setViewMode] = useState<"grid" | "list">("grid");
  const [filterType, setFilterType] = useState<"all" | "files" | "folders">(
    "all",
  );
  // Items per page state with better defaults and persistence
  const [itemsPerPage, setItemsPerPage] = useState(() => {
    // Try to get saved preferences from localStorage
    try {
      const saved = localStorage.getItem('dashboard-items-per-page');
      if (saved) {
        const parsed = JSON.parse(saved);
        // Validate the saved values
        if (parsed.grid > 0 && parsed.list > 0) {
          return parsed;
        }
      }
    } catch (error) {
      console.warn('Failed to load saved items per page preferences:', error);
    }

    // Default values
    return {
      grid: 18,
      list: 10,
    };
  });

  // Save itemsPerPage preferences to localStorage when they change
  useEffect(() => {
    try {
      localStorage.setItem('dashboard-items-per-page', JSON.stringify(itemsPerPage));
    } catch (error) {
      console.warn('Failed to save items per page preferences:', error);
    }
  }, [itemsPerPage]);

  const [paginationInfo, setPaginationInfo] = useState({
    currentPage: 1,
    totalPages: 1,
    startIndex: 1,
    endIndex: 1,
    totalItems: 0,
  });
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [selectedFile, setSelectedFile] = useState<FileItem | null>(null);
  const [shareDialogOpen, setShareDialogOpen] = useState(false);
  const [selectedItemForDetails, setSelectedItemForDetails] =
    useState<FileItem | null>(null);

  // Enhanced dialog for details with automatic cleanup
  const detailsDialog = useEnhancedDialog({
    debugName: 'ItemDetailsDialog',
    onClose: () => {
      setSelectedItemForDetails(null);
    }
  });
  const [showUnsupportedFileDialog, setShowUnsupportedFileDialog] = useState(false);

  // Use clipboard from context (available when wrapped with FileClipboardProvider)
  const {
    clipboard,
    copyItems,
    cutItems,
    pasteItems
  } = useFileClipboard();

  const canPaste = clipboard.length > 0;

  // Copy/paste/move handlers using clipboard context
  const handleCopy = async (item: FileItem) => {
    try {
      const sourceFolderId = folderId || currentFolder;
      copyItems([item], sourceFolderId);

      console.log("Copy operation debug:");
      console.log("- item:", item);
      console.log("- sourceFolderId:", sourceFolderId);
    } catch (error) {
      console.error("Failed to copy item:", error);
      toast.error("Failed to copy item");
    }
  };

  const handleCut = async (item: FileItem) => {
    try {
      const sourceFolderId = folderId || currentFolder;
      cutItems([item], sourceFolderId);

      console.log("Cut operation debug:");
      console.log("- item:", item);
      console.log("- sourceFolderId:", sourceFolderId);
    } catch (error) {
      console.error("Failed to cut item:", error);
      toast.error("Failed to cut item");
    }
  };

  const handlePaste = async () => {
    try {
      const targetFolder = folderId || currentFolder;

      console.log("Paste operation debug:");
      console.log("- folderId from URL:", folderId);
      console.log("- currentFolder from hook:", currentFolder);
      console.log("- targetFolder for paste:", targetFolder);
      console.log("- clipboard items:", clipboard);

      const success = await pasteItems(targetFolder);

      if (success) {
        // Refresh view after successful paste
        try {
          await loadItems(targetFolder);
        } catch (refreshError) {
          console.warn("Failed to refresh view after paste:", refreshError);
        }
      }
    } catch (error) {
      console.error("Paste error:", error);
      toast.error("Failed to paste items");
    }
  };

  const [showUploadNotAllowed, setShowUploadNotAllowed] = useState(false);
  const [uploadNotAllowedReason, setUploadNotAllowedReason] = useState<
    "permissions" | "storage" | "disabled" | "role_restricted"
  >("permissions");
  const {
    searchResults,
    isSearching,
    searchTerm,
    searchRecursively,
    clearSearch,
  } = useRecursiveSearch();
  const [stats, setStats] = useState({
    totalFiles: 0,
    totalFolders: 0,
    totalStorage: 0,
    recentFiles: 0,
    sharedByMeCount: 0,
    sharedWithMeCount: 0,
    storageLimit: 10 * 1024 * 1024 * 1024, // 10GB
  });
  const [isDragOverlay, setIsDragOverlay] = useState(false);
  const [draggedItem, setDraggedItem] = useState<FileItem | null>(null);

  // Folder navigation hook
  const {
    currentPath,
    isNavigating,
    canGoBack,
    navigateToFolder,
    navigateBack,
    navigateToLevel,
    loadFolderPath,
  } = useFolderNavigation({
    onFolderChange: (folderId) => {
      loadItems(folderId);
    },
  });

  // Event-based refresh system
  const { triggerRefresh } = useUIStateManager({
    onRefreshNeeded: (event) => {
      // Refresh data on specific events with safety checks
      if (
        [
          "file_upload",
          "folder_create",
          "file_rename",
          "file_share",
          "manual_refresh",
        ].includes(event)
      ) {
        try {
          // Use setTimeout to prevent blocking the UI thread
          setTimeout(() => {
            loadItems(folderId || null);
          }, 50);

          setTimeout(() => {
            loadDashboardStats();
          }, 100);
        } catch (error) {
          console.error("Error during refresh:", error);
        }
      }
    },
    enableEventTracking: true,
  });

  // Load initial data and stats
  useEffect(() => {
    // Skip loading if not authenticated or no token
    const token = localStorage.getItem("authToken");
    if (!isAuthenticated || !token) {
      console.warn("Skipping data load - not authenticated or no token");
      return;
    }

    const loadInitialData = async () => {
      try {
        // Load folder path for breadcrumb
        try {
          await loadFolderPath(folderId || null);
        } catch (pathError) {
          console.warn("Failed to load folder path:", pathError);
          // Continue with default path
        }

        // Load items for the specific folder if folderId is provided, otherwise load root
        try {
          await loadItems(folderId || null);
        } catch (itemsError) {
          console.error("Failed to load items:", itemsError);
          toast.error("Failed to load folder contents");
          // Continue with empty items
        }

        // Load dashboard stats (non-critical)
        try {
          await loadDashboardStats();
        } catch (statsError) {
          console.warn("Failed to load dashboard stats:", statsError);
          // Continue without stats - not critical for functionality
        }
      } catch (error) {
        console.error("Failed to load initial data:", error);
        // Dashboard should still work with default state
      }
    };

    loadInitialData();
  }, [loadItems, folderId, isAuthenticated]);

  // Local search input state for immediate UI feedback
  const [localSearchTerm, setLocalSearchTerm] = useState("");

  // Debounced search effect
  useEffect(() => {
    const debounceTimer = setTimeout(() => {
      if (localSearchTerm.trim()) {
        searchRecursively(localSearchTerm);
      } else {
        clearSearch();
      }
    }, 300);

    return () => clearTimeout(debounceTimer);
  }, [localSearchTerm, searchRecursively, clearSearch]);

  const loadDashboardStats = async () => {
    try {
      const token = localStorage.getItem("authToken");
      if (!token) {
        console.warn("No auth token found for dashboard stats");
        return;
      }

      let response;
      try {
        response = await fetch("/api/dashboard/stats", {
          method: "GET",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
        });
      } catch (fetchError) {
        console.warn("Dashboard stats fetch failed:", fetchError);
        return;
      }

      if (response && response.ok) {
        try {
          const data = await response.json();
          // The API returns stats directly, not nested under data.stats
          if (data) {
            setStats({
              totalFiles: data.totalFiles || 0,
              totalFolders: data.totalFolders || 0,
              totalStorage: data.usedStorage || 0,
              recentFiles: data.recentFiles || 0,
              sharedByMeCount: data.sharedByMeCount || 0,
              sharedWithMeCount: data.sharedWithMeCount || 0,
              storageLimit: data.totalStorage || (10 * 1024 * 1024 * 1024), // 10GB default
            });
          }
        } catch (jsonError) {
          console.warn("Failed to parse dashboard stats JSON:", jsonError);
        }
      } else if (response) {
        console.warn(
          "Dashboard stats API returned:",
          response.status,
          response.statusText,
        );
      }
    } catch (error) {
      console.warn("Dashboard stats loading error:", error);
      // Continue silently - dashboard can work without stats
    }
  };

  // Use search results when searching, otherwise use filtered local items
  const displayItems = searchTerm.trim() ? searchResults : items;

  const filteredItems = displayItems
    .filter((item) => {
      // If using search results, no need for name filtering (already filtered by API)
      const matchesSearch = searchTerm.trim()
        ? true
        : item.name.toLowerCase().includes(localSearchTerm.toLowerCase());

      // Type filter
      const matchesType =
        filterType === "all" ||
        (filterType === "files" && item.type === "file") ||
        (filterType === "folders" && item.type === "folder");

      return matchesSearch && matchesType;
    })
    .sort((a, b) => {
      let comparison = 0;

      switch (sortBy) {
        case "name":
          comparison = a.name.localeCompare(b.name);
          break;
        case "date":
          comparison = b.modifiedAt.getTime() - a.modifiedAt.getTime();
          break;
        case "size":
          // Handle folders (no size) vs files
          const aSize = a.size || 0;
          const bSize = b.size || 0;
          if (a.type === "folder" && b.type === "file") comparison = -1;
          else if (a.type === "file" && b.type === "folder") comparison = 1;
          else comparison = bSize - aSize;
          break;
        case "type":
          comparison = a.type.localeCompare(b.type);
          break;
        case "shared":
          comparison = (b.sharedWith || 0) - (a.sharedWith || 0);
          break;
        default:
          comparison = 0;
      }

      return sortOrder === "asc" ? comparison : -comparison;
    });

  // Extract subfolders for the horizontal directory
  const subfolders = items
    .filter((item) => item.type === "folder")
    .map((folder) => ({
      id: folder.id,
      name: folder.name,
      fileCount: folder.fileCount,
      subfolderCount: folder.subfolderCount,
    }));

  const handleUpload = async (files: File[]) => {
    console.log("=== UPLOAD ATTEMPT ===");
    console.log("Files:", files.length);
    console.log("folderId from URL:", folderId);
    console.log("currentFolder:", currentFolder);

    // Check user permissions first
    if (!canUploadFiles) {
      console.warn("Upload blocked: No upload permission");
      setUploadNotAllowedReason("permissions");
      setShowUploadNotAllowed(true);
      return;
    }

    // Check user status
    if (user?.status === "disabled") {
      console.warn("Upload blocked: Account disabled");
      setUploadNotAllowedReason("disabled");
      setShowUploadNotAllowed(true);
      return;
    }

    // Check role restrictions (if read-only role)
    if (userRole === "read_only") {
      console.warn("Upload blocked: Read-only role");
      setUploadNotAllowedReason("role_restricted");
      setShowUploadNotAllowed(true);
      return;
    }

    // Check storage limits before upload
    const totalFileSize = files.reduce((total, file) => total + file.size, 0);
    if (!checkStorageBeforeAction("upload", totalFileSize)) {
      // Show storage-specific dialog
      setUploadNotAllowedReason("storage");
      setShowUploadNotAllowed(true);
      return; // Storage check failed, don't proceed
    }

    try {
      setIsUploading(true);
      setUploadProgress(0);

      // Use folderId from URL parameter if available, otherwise use currentFolder
      const targetFolder = folderId || currentFolder;
      console.log("Target folder for upload:", targetFolder);

      // Show immediate feedback
      toast.info(`Starting upload of ${files.length} file(s)...`);

      // Simulate upload progress
      const progressInterval = setInterval(() => {
        setUploadProgress((prev) => {
          if (prev >= 100) {
            clearInterval(progressInterval);
            setIsUploading(false);
            refreshStorageStats(); // Refresh storage stats after upload
            triggerRefresh("file_upload");
            return 100;
          }
          return prev + 10;
        });
      }, 200);

      try {
        await uploadFiles(files, targetFolder);
        console.log("Upload completed successfully");
      } finally {
        // Ensure interval is always cleared
        clearInterval(progressInterval);
        setIsUploading(false);
      }
    } catch (error) {
      console.error("Upload failed:", error);
      toast.error(`Failed to upload files: ${error}`);
      setIsUploading(false);
    }
  };

  const handleItemClick = (item: FileItem) => {
    try {
      // Prevent rapid clicking that could cause freezing
      if (isProcessingClick) {
        console.log("Click ignored - already processing");
        return;
      }

      setIsProcessingClick(true);
      console.log("Item clicked:", item);
      console.log("Current folder before navigation:", currentFolder);
      console.log("folderId from URL:", folderId);

      if (item.type === "folder") {
        console.log("Navigating to folder:", item.id);
        navigateToFolder(item.id);
      } else {
        console.log("Opening file:", item.name);
        toast.info(`Opening file: ${item.name}`);
      }

      // Reset click processing state after a delay
      setTimeout(() => {
        setIsProcessingClick(false);
      }, 1000);

    } catch (error) {
      console.error("Error in handleItemClick:", error);
      toast.error("Failed to open item");
      setIsProcessingClick(false);
    }
  };

  const handleBreadcrumbNavigate = (folderId: string | null) => {
    navigateToFolder(folderId);
  };

  const handleRename = (item: FileItem) => {
    const newName = prompt("Enter new name:", item.name);
    if (newName && newName !== item.name) {
      renameItem(item, newName);
      // Temporarily disabled to prevent freezing
      // triggerRefresh("file_rename");
    }
  };

  const handleDownload = (item: FileItem) => {
    downloadFile(item);
  };

  const handleView = (item: FileItem) => {
    viewFile(item);
  };

  const handleShare = (item: FileItem) => {
    setSelectedFile(item);
    setShareDialogOpen(true);
  };

  const handleDetails = (item: FileItem) => {
    setSelectedItemForDetails(item);
    detailsDialog.openDialog();
  };

  const handleDetailsDialogClose = useCallback((open: boolean) => {
    if (open) {
      detailsDialog.openDialog();
    } else {
      detailsDialog.closeDialog();
    }
  }, [detailsDialog]);

  const handleShareComplete = useCallback(() => {
    setShareDialogOpen(false);
    setSelectedFile(null);
    // Refresh the file list to show updated sharing info
    loadItems(currentFolder);
  }, [loadItems, currentFolder]);

  const handleShareDialogClose = useCallback((open: boolean) => {
    setShareDialogOpen(open);
    if (!open) {
      setSelectedFile(null);
    }
  }, []);

  const handleCreateFolder = () => {
    try {
      // Check storage limits before creating folder
      if (!checkStorageBeforeAction("create")) {
        return; // Storage check failed, don't proceed
      }

      const folderName = prompt("Enter folder name:");
      if (folderName) {
        // Use folderId from URL parameter if available, otherwise use currentFolder
        const targetFolder = folderId || currentFolder;
        createFolder(folderName, targetFolder);
        triggerRefresh("folder_create");
      }
    } catch (error) {
      console.error("Error in handleCreateFolder:", error);
      toast.error("Failed to create folder");
    }
  };

  // Drag and drop handlers for file upload
  const onDropFiles = useCallback(
    (acceptedFiles: File[], rejectedFiles: any[]) => {
      // Manual file type validation to ensure dialog shows
      const supportedExtensions = [
        'pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', // Documents
        'txt', 'csv', 'json', 'xml', // Text & Data
        'dwg', 'dxf' // CAD
      ];

      const validFiles: File[] = [];
      const invalidFiles: File[] = [];

      [...acceptedFiles, ...rejectedFiles.map(r => r.file)].forEach((file: File) => {
        const extension = file.name.split('.').pop()?.toLowerCase();
        if (extension && supportedExtensions.includes(extension)) {
          validFiles.push(file);
        } else {
          invalidFiles.push(file);
        }
      });

      // Show dialog for unsupported files and stop processing
      if (invalidFiles.length > 0) {
        setShowUnsupportedFileDialog(true);
        return; // Important: Don't upload ANY files if some are invalid
      }

      // Process valid files only if ALL files are valid
      if (validFiles.length > 0) {
        handleUpload(validFiles);
      }

      setIsDragOverlay(false);
    },
    [handleUpload],
  );

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop: onDropFiles,
    // Remove accept prop to allow all files through for manual validation
    maxSize: 10 * 1024 * 1024, // 10MB
    noClick: true, // Disable click to upload on main area
    noKeyboard: true,
    onDragEnter: (e) => {
      // Only show overlay for file drops, not element drags
      if (e.dataTransfer?.types.includes('Files')) {
        setIsDragOverlay(true);
      }
    },
    onDragLeave: (e) => {
      // Only hide overlay if leaving the entire drop area
      const rect = e.currentTarget.getBoundingClientRect();
      const x = e.clientX;
      const y = e.clientY;

      if (x < rect.left || x >= rect.right || y < rect.top || y >= rect.bottom) {
        setIsDragOverlay(false);
      }
    },
  });

  // Item drag and drop handlers
  const handleItemDragStart = (item: FileItem) => {
    setDraggedItem(item);
  };

  const handleItemDragEnd = () => {
    setDraggedItem(null);
  };

  const handleItemDrop = async (
    targetItem: FileItem,
    draggedItem: FileItem,
  ) => {
    if (
      draggedItem &&
      draggedItem.id !== targetItem.id &&
      targetItem.type === "folder"
    ) {
      try {
        const token = localStorage.getItem("authToken");

        if (!token) {
          toast.error("Authentication required");
          return;
        }

        // Use batch operation API to handle both files and folders
        const fileIds = draggedItem.type === "file" ? [draggedItem.id] : [];
        const folderIds = draggedItem.type === "folder" ? [draggedItem.id] : [];

        console.log("=== DRAG AND DROP DEBUG ===");
        console.log("Dragged item:", draggedItem);
        console.log("Target item:", targetItem);
        console.log("File IDs:", fileIds);
        console.log("Folder IDs:", folderIds);

        let response;
        try {
          response = await fetch("/api/files/batch-operation", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({
              file_ids: fileIds,
              folder_ids: folderIds,
              target_folder_id: targetItem.id,
              operation: "move",
            }),
          });
        } catch (fetchError) {
          console.error("Network error during drag & drop move:", fetchError);
          toast.error("Network error - please check your connection");
          return;
        }

        if (response.ok) {
          let data;
          try {
            data = await response.json();
          } catch (jsonError) {
            console.error("Failed to parse successful drag & drop response:", jsonError);
            // Continue - we'll show success toast below
          }

          toast.success(`"${draggedItem.name}" moved to "${targetItem.name}"`);

          // Refresh current view
          try {
            await loadItems(currentFolder);
          } catch (refreshError) {
            console.warn(
              "Failed to refresh view after drag & drop:",
              refreshError,
            );
          }
        } else {
          // Handle error responses - only try to read JSON if response has content
          let errorMessage = `Server error (${response.status})`;

          try {
            const contentType = response.headers.get('content-type');
            if (contentType && contentType.includes('application/json')) {
              const data = await response.json();
              errorMessage = data?.error || data?.message || errorMessage;
              console.error("Server error details:", data);
            } else {
              const text = await response.text();
              if (text) {
                errorMessage = text;
              }
            }
          } catch (parseError) {
            console.warn("Failed to parse error response:", parseError);
            // Use default error message
          }

          console.error("=== DRAG AND DROP ERROR ===");
          console.error("Response status:", response.status);
          console.error("Error message:", errorMessage);
          throw new Error(errorMessage);
        }
      } catch (error) {
        console.error("Error moving item:", error);
        const errorMessage =
          error instanceof Error
            ? error.message
            : `Failed to move "${draggedItem.name}"`;
        toast.error(errorMessage);
      }
    }
    setDraggedItem(null);
  };

  // Refresh stats when items change
  useEffect(() => {
    if (items.length > 0) {
      loadDashboardStats().catch((error) => {
        console.warn("Failed to refresh dashboard stats:", error);
      });
    }
  }, [items.length]);

  // Context menu handlers
  const handleContextMenuUpload = useCallback(() => {
    const input = document.createElement("input");
    input.type = "file";
    input.multiple = true;
    input.accept = ".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv,.dwg,.dxf,.jpg,.jpeg,.png,.gif,.mp4,.mp3,.zip,.rar";
    input.onchange = (e) => {
      const files = Array.from(
        (e.target as HTMLInputElement).files || [],
      );
      if (files.length > 0) {
        handleUpload(files);
      }
    };
    input.click();
  }, [handleUpload]);

  const handleContextMenuRefresh = useCallback(() => {
    try {
      loadItems(folderId || null);
      loadDashboardStats();
      triggerRefresh("manual_refresh");
    } catch (error) {
      console.error("Error refreshing:", error);
    }
  }, [loadItems, folderId, loadDashboardStats, triggerRefresh]);

  // Keyboard shortcuts for paste
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      // Only handle when not typing in an input
      if (
        event.target instanceof HTMLInputElement ||
        event.target instanceof HTMLTextAreaElement ||
        (event.target as HTMLElement)?.contentEditable === 'true'
      ) {
        return;
      }

      // Handle Ctrl+V or Cmd+V for paste
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'v') {
        if (canPaste) {
          event.preventDefault();
          handlePaste();
        }
      }

      // Handle F5 for refresh
      if (event.key === 'F5') {
        event.preventDefault();
        handleContextMenuRefresh();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [canPaste, handlePaste, handleContextMenuRefresh]);

  return (
    <Layout>
      <div {...getRootProps()} className="min-h-screen relative">
        <input {...getInputProps()} />

        {/* Drag overlay */}
        {(isDragActive || isDragOverlay) && (
          <div
            className={cn(
              "fixed inset-0 border-4 border-dashed z-50 flex items-center justify-center",
              isStorageFull
                ? "bg-red-100/20 border-red-500"
                : isStorageCritical
                  ? "bg-yellow-100/20 border-yellow-500"
                  : "bg-primary/10 border-primary",
            )}
          >
            <div className="bg-background/95 backdrop-blur-sm p-8 rounded-lg border-2 border-current text-center">
              <div
                className={cn(
                  "p-4 rounded-full mx-auto mb-4 w-fit",
                  isStorageFull
                    ? "bg-red-100 dark:bg-red-950/30"
                    : isStorageCritical
                      ? "bg-yellow-100 dark:bg-yellow-950/30"
                      : "bg-primary/10",
                )}
              >
                {isStorageFull ? (
                  <FiAlertTriangle className="h-12 w-12 text-red-600" />
                ) : (
                  <FiUpload
                    className={cn(
                      "h-12 w-12",
                      isStorageCritical ? "text-yellow-600" : "text-primary",
                    )}
                  />
                )}
              </div>
              <h2
                className={cn(
                  "text-2xl font-bold mb-2",
                  isStorageFull
                    ? "text-red-600"
                    : isStorageCritical
                      ? "text-yellow-600"
                      : "text-primary",
                )}
              >
                {isStorageFull
                  ? "Storage Full!"
                  : isStorageCritical
                    ? "Storage Critical"
                    : "Drop files to upload"}
              </h2>
              <p className="text-muted-foreground">
                {isStorageFull
                  ? "Cannot upload - please free up space first"
                  : isStorageCritical
                    ? "Warning: Very little storage space remaining"
                    : "Release to upload files to the current folder"}
              </p>
            </div>
          </div>
        )}

        <div className="p-6 space-y-6">
          {/* Header with Enhanced Breadcrumb */}
          <div className="space-y-4">
            <div className="flex items-start justify-between gap-4">
              <div className="flex-1 min-w-0">
                <h1 className="text-3xl font-bold mb-2">File Manager</h1>
                <HorizontalFolderDirectory
                  currentPath={currentPath}
                  subfolders={subfolders}
                  onNavigate={navigateToLevel}
                  onBack={navigateBack}
                  showBackButton={canGoBack}
                  isLoading={isLoading || isNavigating}
                  className="mb-2"
                />
              </div>
              <div className="flex items-center space-x-3 flex-shrink-0">
                <Button
                  onClick={handleCreateFolder}
                  variant="outline"
                  disabled={isStorageFull}
                  title={
                    isStorageFull
                      ? "Storage is full - Cannot create folders"
                      : "Create new folder"
                  }
                >
                  <FiFolderPlus className="h-4 w-4 mr-2" />
                  New Folder
                </Button>
                <Button
                  variant="default"
                  disabled={isStorageFull}
                  title={
                    isStorageFull
                      ? "Storage is full - Cannot upload files"
                      : "Upload files"
                  }
                  onClick={() => {
                    const input = document.createElement("input");
                    input.type = "file";
                    input.multiple = true;
                    input.accept =
                      ".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv,.dwg,.dxf,.jpg,.jpeg,.png,.gif,.mp4,.mp3,.zip,.rar";
                    input.onchange = (e) => {
                      const files = Array.from(
                        (e.target as HTMLInputElement).files || [],
                      );
                      if (files.length > 0) {
                        handleUpload(files);
                      }
                    };
                    input.click();
                  }}
                >
                  <FiUpload className="h-4 w-4 mr-2" />
                  Upload Files
                </Button>
              </div>
            </div>
          </div>

          {/* Stats Cards */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div className="p-4 rounded-lg border bg-card">
              <h3 className="text-sm font-medium text-muted-foreground">
                Total Files
              </h3>
              <p className="text-2xl font-bold">{stats.totalFiles}</p>
            </div>
            <div className="p-4 rounded-lg border bg-card">
              <h3 className="text-sm font-medium text-muted-foreground">
                Total Folders
              </h3>
              <p className="text-2xl font-bold">{stats.totalFolders}</p>
            </div>
            <div className="p-4 rounded-lg border bg-card">
              <h3 className="text-sm font-medium text-muted-foreground">
                Recent Files
              </h3>
              <p className="text-2xl font-bold">{stats.recentFiles}</p>
            </div>
            <div className="p-4 rounded-lg border bg-card">
              <h3 className="text-sm font-medium text-muted-foreground">
                Storage Used
              </h3>
              <p className="text-2xl font-bold">
                {(stats.totalStorage / (1024 * 1024)).toFixed(1)} MB
              </p>
            </div>
          </div>

          {/* Search Controls */}
          <div className="space-y-4">
            {/* Search Bar */}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div className="flex items-center space-x-4">
                <div className="relative">
                  <FiSearch className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input
                    placeholder="Search all files and folders (e.g., 'doc', '.pdf', 'project')..."
                    value={localSearchTerm}
                    onChange={(e) => setLocalSearchTerm(e.target.value)}
                    className="pl-10 w-80"
                  />
                  {isSearching && (
                    <div className="absolute right-3 top-1/2 transform -translate-y-1/2">
                      <div className="animate-spin h-4 w-4 border-2 border-primary border-t-transparent rounded-full"></div>
                    </div>
                  )}
                </div>
                {items.length > 0 && (
                  <div className="text-xs text-muted-foreground hidden lg:block">
                    💡 Tip: Drag files to upload, or drag files into folders to move them
                  </div>
                )}
              </div>
            </div>

            {/* Pagination Overview */}
            <PaginationOverview
              totalItems={items.length}
              filteredItems={filteredItems.length}
              viewMode={viewMode}
              filterType={filterType}
              searchTerm={searchTerm.trim() ? searchTerm : localSearchTerm}
              currentPage={paginationInfo.currentPage}
              totalPages={paginationInfo.totalPages}
              itemsPerPage={itemsPerPage[viewMode]}
              startIndex={paginationInfo.startIndex}
              endIndex={paginationInfo.endIndex}
              onViewModeChange={setViewMode}
              onFilterTypeChange={setFilterType}
            />

            {/* Advanced Sorting Controls */}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div className="flex items-center space-x-3">
                {/* Sort Options */}
                <Select value={sortBy} onValueChange={setSortBy}>
                  <SelectTrigger className="w-40">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="name">Sort by Name</SelectItem>
                    <SelectItem value="date">Sort by Date</SelectItem>
                    <SelectItem value="size">Sort by Size</SelectItem>
                    <SelectItem value="type">Sort by Type</SelectItem>
                    <SelectItem value="shared">Sort by Shares</SelectItem>
                  </SelectContent>
                </Select>

                {/* Sort Order */}
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    setSortOrder(sortOrder === "asc" ? "desc" : "asc")
                  }
                  className="min-w-16"
                  title={`Sort ${sortOrder === "asc" ? "Ascending" : "Descending"}`}
                >
                  {sortOrder === "asc" ? "↑" : "↓"}
                </Button>
              </div>

              <div className="flex items-center space-x-2">
                {searchTerm.trim() && (
                  <Badge variant="outline" className="hidden sm:flex">
                    {isSearching
                      ? "Searching all folders..."
                      : searchResults.length > 0
                        ? `Found ${searchResults.length} result${searchResults.length !== 1 ? "s" : ""} across all folders`
                        : "No results found"}
                  </Badge>
                )}
              </div>
            </div>
          </div>

          {/* File Grid/List or Empty State with Context Menu */}
          <EmptySpaceContextMenu
            onPaste={handlePaste}
            onCreateFolder={handleCreateFolder}
            onUpload={handleContextMenuUpload}
            onRefresh={handleContextMenuRefresh}
            disabled={isStorageFull}
            className="empty-space-area"
          >
            <div className="min-h-[400px]" data-empty-space="true">
              {filteredItems.length === 0 && !isLoading && !isSearching ? (
                searchTerm.trim() ? (
                  <div className="text-center py-12" data-empty-space="true">
                    <div className="mx-auto h-24 w-24 text-muted-foreground mb-4">
                      <FiSearch className="h-full w-full" />
                    </div>
                    <h3 className="text-lg font-medium text-muted-foreground mb-2">
                      No results found
                    </h3>
                    <p className="text-sm text-muted-foreground">
                      No files or folders found matching "{searchTerm}" in any
                      folder.
                    </p>
                    <Button
                      variant="outline"
                      onClick={() => {
                        setSearchTerm("");
                        clearSearch();
                      }}
                      className="mt-4"
                    >
                      Clear search
                    </Button>
                  </div>
                ) : (
                  <div data-empty-space="true">
                    <EmptyStateDropzone
                      onUpload={handleUpload}
                      onCreateFolder={handleCreateFolder}
                      isUploading={isUploading}
                      clipboardItemCount={clipboard.length}
                      onPaste={canPaste ? handlePaste : undefined}
                    />
                  </div>
                )
              ) : searchTerm.trim() ? (
                // Show search results with path information
                <div className="space-y-2" data-empty-space="true">
                  <div className="text-sm text-muted-foreground mb-4">
                    Search results for "{searchTerm}" in all folders:
                  </div>
                  {filteredItems.map((item) => (
                    <SearchResultItem
                      key={item.id}
                      item={{ ...item, path: "" }}
                      onClick={() => handleItemClick(item)}
                    />
                  ))}
                </div>
              ) : viewMode === "grid" ? (
                <div data-empty-space="true">
                  <FileGrid
                    items={filteredItems}
                    onItemClick={handleItemClick}
                    onRename={handleRename}
                    onDownload={handleDownload}
                    onShare={handleShare}
                    onDetails={handleDetails}
                    onCopy={handleCopy}
                    onCut={handleCut}
                    onPaste={handlePaste}
                    canPaste={canPaste}
                    isLoading={isLoading}
                    onItemDragStart={handleItemDragStart}
                    onItemDragEnd={handleItemDragEnd}
                    onItemDrop={handleItemDrop}
                    enablePagination={true}
                    itemsPerPage={itemsPerPage.grid}
                    onItemsPerPageChange={(newItemsPerPage) => {
                      if (typeof newItemsPerPage === 'number' && newItemsPerPage > 0) {
                        setItemsPerPage(prev => ({ ...prev, grid: newItemsPerPage }));
                      }
                    }}
                    onPaginationChange={setPaginationInfo}
                  />
                </div>
              ) : (
                <div data-empty-space="true">
                  <FileList
                    items={filteredItems}
                    onItemClick={handleItemClick}
                    onRename={handleRename}
                    onDownload={handleDownload}
                    onShare={handleShare}
                    onDetails={handleDetails}
                    onCopy={handleCopy}
                    onCut={handleCut}
                    onPaste={handlePaste}
                    canPaste={canPaste}
                    isLoading={isLoading}
                    onItemDragStart={handleItemDragStart}
                    onItemDragEnd={handleItemDragEnd}
                    onItemDrop={handleItemDrop}
                    enablePagination={true}
                    itemsPerPage={itemsPerPage.list}
                    onItemsPerPageChange={(newItemsPerPage) => {
                      if (typeof newItemsPerPage === 'number' && newItemsPerPage > 0) {
                        setItemsPerPage(prev => ({ ...prev, list: newItemsPerPage }));
                      }
                    }}
                    onPaginationChange={setPaginationInfo}
                  />
                </div>
              )}
            </div>
          </EmptySpaceContextMenu>

          {/* Share Dialog */}
          {selectedFile && (
          <SecureShareFileDialog
            file={selectedFile}
            open={shareDialogOpen}
            onOpenChange={handleShareDialogClose}
            onShareComplete={handleShareComplete}
          />
        )}

          {/* Item Details Dialog */}
          <ItemDetailsDialog
            item={selectedItemForDetails}
            open={detailsDialog.isOpen}
            onOpenChange={handleDetailsDialogClose}
          />

          {/* Unsupported File Type Dialog */}
          <UnsupportedFileDialog
            isOpen={showUnsupportedFileDialog}
            onClose={() => setShowUnsupportedFileDialog(false)}
          />

          {/* Upload Not Allowed Dialog */}
          <UploadNotAllowedDialog
            isOpen={showUploadNotAllowed}
            onClose={() => setShowUploadNotAllowed(false)}
            reason={uploadNotAllowedReason}
            userRole={userRole}
          />

        </div>
      </div>
    </Layout>
  );
};

export default Dashboard;
