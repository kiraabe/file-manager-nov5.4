import React, { useState, useEffect } from "react";
import { Layout } from "@/components/layout/Layout";
import { FileGrid } from "@/components/file-manager/FileGrid";
import { SecureShareFileDialog } from "@/components/file-manager/SecureShareFileDialog";
import { FileDetailsDialog } from "@/components/file-manager/FileDetailsDialog";
import { SecureDownloadButton } from "@/components/file-manager/SecureDownloadButton";
import { ReceivedFilesGrid } from "@/components/file-manager/ReceivedFilesGrid";
import { SentFilesGrid } from "@/components/file-manager/SentFilesGrid";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  FiSearch,
  FiShare2,
  FiUsers,
  FiInfo,
  FiRefreshCw,
  FiDownload,
  FiLoader,
} from "react-icons/fi";
import { toast } from "sonner";
import { useUIStateManager } from "@/hooks/useUIStateManager";
import { useDialogState } from "@/hooks/useDialogState";
import { useReadOnlyDialog } from "@/hooks/useReadOnlyDialog";
import { useEnhancedDialog } from "@/hooks/useEnhancedDialog";
import { useSecureDownload } from "@/hooks/useSecureDownload";
import {
  SharedFileItem,
  GetSharedFilesResponse,
  DownloadFileResponse,
} from "@shared/api";

export const SharedFiles: React.FC = () => {
  const [searchTerm, setSearchTerm] = useState("");
  const [sharedWithMe, setSharedWithMe] = useState<SharedFileItem[]>([]);
  const [sharedByMe, setSharedByMe] = useState<SharedFileItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [selectedFile, setSelectedFile] = useState<SharedFileItem | null>(null);
  const [selectedFileForDetails, setSelectedFileForDetails] =
    useState<SharedFileItem | null>(null);
  const [detailsContext, setDetailsContext] = useState<'received' | 'sent' | null>(null);
  const [checkingFiles, setCheckingFiles] = useState<Set<string>>(new Set());
  // Enhanced download management with safe defaults
  const {
    downloadingFiles = new Set(),
    downloadProgress = {},
    downloadFile,
  } = useSecureDownload() || {};

  const shareDialog = useDialogState();
  const detailsDialog = useEnhancedDialog({
    debugName: 'FileDetailsDialog',
    onClose: () => {
      setSelectedFileForDetails(null);
    }
  });
  const { triggerRefresh } = useUIStateManager({
    onRefreshNeeded: (event) => {
      // Only auto refresh after sharing files, not on dialog close
      if (["file_share"].includes(event)) {
        loadSharedFiles();
      }
    },
    enableEventTracking: true,
  });

  const loadSharedFiles = async () => {
    setIsLoading(true);

    try {
      const token =
        sessionStorage.getItem("authToken") ||
        localStorage.getItem("authToken");
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 15000);

      const response = await fetch("/api/files/shared", {
        headers: {
          Authorization: token ? `Bearer ${token}` : "",
        },
        signal: controller.signal,
      });

      clearTimeout(timeoutId);

      if (response.ok) {
        const data: GetSharedFilesResponse = await response.json();
        setSharedWithMe(
          data.sharedWithMe.map((file) => {
            const modifiedDate = file.modifiedAt
              ? new Date(file.modifiedAt)
              : new Date();
            const sharedDate = file.sharedAt
              ? new Date(file.sharedAt)
              : undefined;

            return {
              ...file,
              modifiedAt: isNaN(modifiedDate.getTime())
                ? new Date()
                : modifiedDate,
              sharedAt:
                sharedDate && !isNaN(sharedDate.getTime())
                  ? sharedDate
                  : undefined,
              caption: file.message || file.caption, // Map message to caption for consistency
            };
          }),
        );
        setSharedByMe(
          data.sharedByMe.map((file) => {
            const modifiedDate = file.modifiedAt
              ? new Date(file.modifiedAt)
              : new Date();
            const sharedDate = file.sharedAt
              ? new Date(file.sharedAt)
              : undefined;

            return {
              ...file,
              modifiedAt: isNaN(modifiedDate.getTime()) ? new Date() : modifiedDate,
              sharedAt: sharedDate && !isNaN(sharedDate.getTime()) ? sharedDate : undefined
            };
          }),
        );
      } else {
        toast.error("Failed to load shared files");
      }
    } catch (error: any) {
      if (error.name === "AbortError") {
        toast.error("Request timed out. Please try again.");
        // Remove the resetState call to prevent freezing
      } else {
        toast.error("Failed to load shared files");
      }
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadSharedFiles();
  }, []);

  const handleItemClick = (item: SharedFileItem) => {
    toast.info(`Opening: ${item.name}`);
  };

  const handleRename = (item: SharedFileItem) => {
    toast.info("Rename not available for shared files");
  };

  const handleDetailsReceived = (item: SharedFileItem) => {
    setSelectedFileForDetails(item);
    setDetailsContext('received');
    detailsDialog.openDialog();
  };

  const handleDetailsSent = (item: SharedFileItem) => {
    setSelectedFileForDetails(item);
    setDetailsContext('sent');
    detailsDialog.openDialog();
  };

  const checkFileAvailability = async (fileId: string): Promise<boolean> => {
    try {
      const token = sessionStorage.getItem("authToken") || localStorage.getItem("authToken");
      const response = await fetch(`/api/files/${fileId}`, {
        headers: {
          Authorization: token ? `Bearer ${token}` : "",
        },
      });

      if (response.ok) {
        // If we can get file info successfully, the file is available
        return true;
      } else if (response.status === 404) {
        // File not found
        return false;
      } else if (response.status === 403) {
        // Access denied
        return false;
      } else {
        // Other errors - log but assume not available
        console.warn(`File availability check failed with status ${response.status}`);
        return false;
      }
    } catch (error) {
      console.error("Error checking file availability:", error);
      return false;
    }
  };

  const handleDownload = async (item: SharedFileItem) => {
    // Add file to checking state
    setCheckingFiles(prev => new Set(prev).add(item.id));

    try {
      // First check if the file is available
      const isAvailable = await checkFileAvailability(item.id);

      if (!isAvailable) {
        toast.error("This file is no longer available. It may have been removed or moved.", {
          description: "Please contact the file owner or administrator for assistance.",
          duration: 6000,
        });
        return;
      }

      // File is available, proceed with download
      await downloadFile({
        id: item.id,
        name: item.name,
        size: item.size
      });
    } finally {
      // Remove file from checking state
      setCheckingFiles(prev => {
        const newSet = new Set(prev);
        newSet.delete(item.id);
        return newSet;
      });
    }
  };

  // Legacy handler for backward compatibility
  const handleView = handleDownload;

  const handleShare = (item: SharedFileItem) => {
    setSelectedFile(item);
    shareDialog.openDialog();
  };

  const handleShareComplete = () => {
    shareDialog.closeDialog();
    setSelectedFile(null);
    triggerRefresh("file_share");
  };

  const handleShareDialogClose = (open: boolean) => {
    if (open) {
      shareDialog.openDialog();
    } else {
      shareDialog.closeDialog();
      setSelectedFile(null);
    }
  };

  const handleDetailsDialogClose = (open: boolean) => {
    if (open) {
      detailsDialog.openDialog();
    } else {
      detailsDialog.closeDialog();
      setSelectedFileForDetails(null);
      setDetailsContext(null);
    }
  };

  const filterItems = (items: SharedFileItem[]) =>
    items.filter((item) =>
      item.name.toLowerCase().includes(searchTerm.toLowerCase()),
    );

  return (
    <Layout>
      <div className="p-6 space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold">Shared Files</h1>
            <p className="text-muted-foreground">
              Files shared with you and by you
            </p>
          </div>
          <div className="flex gap-2">
            <Button
              variant="outline"
              onClick={loadSharedFiles}
              disabled={isLoading}
            >
              <FiRefreshCw
                className={`h-4 w-4 mr-2 ${isLoading ? "animate-spin" : ""}`}
              />
              Refresh
            </Button>
            <Button>
              <FiShare2 className="h-4 w-4 mr-2" />
              Share File
            </Button>
          </div>
        </div>

        {/* Stats Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="p-4 rounded-lg border bg-card">
            <h3 className="text-sm font-medium text-muted-foreground">
              Received
            </h3>
            <p className="text-2xl font-bold">
              {isLoading ? "..." : sharedWithMe.length}
            </p>
          </div>
          <div className="p-4 rounded-lg border bg-card">
            <h3 className="text-sm font-medium text-muted-foreground">Sent</h3>
            <p className="text-2xl font-bold">
              {isLoading ? "..." : sharedByMe.length}
            </p>
          </div>
          <div className="p-4 rounded-lg border bg-card">
            <h3 className="text-sm font-medium text-muted-foreground">
              Total Recipients
            </h3>
            <p className="text-2xl font-bold">
              {isLoading
                ? "..."
                : sharedByMe.reduce(
                    (acc, item) => acc + (item.sharedWithUsers?.length || 0),
                    0,
                  )}
            </p>
          </div>
        </div>

        {/* Search */}
        <div className="flex items-center space-x-4">
          <div className="relative flex-1 max-w-md">
            <FiSearch className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search shared files..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-10"
            />
          </div>
        </div>

        {/* Tabs */}
        <Tabs defaultValue="shared-with-me" className="space-y-6">
          <TabsList>
            <TabsTrigger value="shared-with-me" className="flex items-center">
              <FiUsers className="h-4 w-4 mr-2" />
              Received
              <Badge variant="secondary" className="ml-2">
                {sharedWithMe.length}
              </Badge>
            </TabsTrigger>
            <TabsTrigger value="shared-by-me" className="flex items-center">
              <FiShare2 className="h-4 w-4 mr-2" />
              Sent
              <Badge variant="secondary" className="ml-2">
                {sharedByMe.length}
              </Badge>
            </TabsTrigger>
          </TabsList>

          <TabsContent value="shared-with-me" className="space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold">Files Shared with You</h3>
              <div className="flex items-center gap-2">
                <Badge variant="outline">
                  {filterItems(sharedWithMe).length} {filterItems(sharedWithMe).length === 1 ? 'file' : 'files'}
                </Badge>
                {searchTerm && (
                  <Badge variant="secondary" className="text-xs">
                    Filtered
                  </Badge>
                )}
              </div>
            </div>
            <ReceivedFilesGrid
              items={filterItems(sharedWithMe)}
              downloadingFiles={downloadingFiles}
              downloadProgress={downloadProgress}
              onDownload={handleDownload}
              onDetails={handleDetailsReceived}
              onShare={handleShare}
              isLoading={isLoading}
              enablePagination={true}
              itemsPerPage={6}
              checkingFiles={checkingFiles}
            />
          </TabsContent>

          <TabsContent value="shared-by-me" className="space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold">Files You've Shared</h3>
              <div className="flex items-center gap-2">
                <Badge variant="outline">
                  {filterItems(sharedByMe).length} {filterItems(sharedByMe).length === 1 ? 'file' : 'files'}
                </Badge>
                {searchTerm && (
                  <Badge variant="secondary" className="text-xs">
                    Filtered
                  </Badge>
                )}
              </div>
            </div>
            <SentFilesGrid
              items={filterItems(sharedByMe)}
              downloadingFiles={downloadingFiles}
              downloadProgress={downloadProgress}
              onDownload={handleDownload}
              onDetails={handleDetailsSent}
              onShare={handleShare}
              isLoading={isLoading}
              enablePagination={true}
              itemsPerPage={6}
              checkingFiles={checkingFiles}
            />
          </TabsContent>
        </Tabs>

        {/* Share Dialog */}
        {selectedFile && (
          <SecureShareFileDialog
            file={selectedFile}
            open={shareDialog.isOpen}
            onOpenChange={handleShareDialogClose}
            onShareComplete={handleShareComplete}
          />
        )}

        {/* File Details Dialog */}
        <FileDetailsDialog
          file={selectedFileForDetails}
          open={detailsDialog.isOpen}
          onOpenChange={handleDetailsDialogClose}
          isReceived={detailsContext === 'received'}
        />


      </div>
    </Layout>
  );
};

export default SharedFiles;
