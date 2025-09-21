import React, { useState, useEffect } from "react";
import { Layout } from "@/components/layout/Layout";
import { SecureShareFileDialog } from "@/components/file-manager/SecureShareFileDialog";
import { FileDetailsDialog } from "@/components/file-manager/FileDetailsDialog";
import { SentFilesGrid } from "@/components/file-manager/SentFilesGrid";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  FiSearch,
  FiShare2,
  FiSend,
  FiInfo,
  FiRefreshCw,
  FiLoader,
} from "react-icons/fi";
import { toast } from "sonner";
import { useUIStateManager } from "@/hooks/useUIStateManager";
import { useDialogState } from "@/hooks/useDialogState";
import { useEnhancedDialog } from "@/hooks/useEnhancedDialog";
import { useSecureDownload } from "@/hooks/useSecureDownload";
import {
  SharedFileItem,
  GetSharedFilesResponse,
} from "@shared/api";

export const SentFiles: React.FC = () => {
  const [searchTerm, setSearchTerm] = useState("");
  const [sentFiles, setSentFiles] = useState<SharedFileItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [selectedFile, setSelectedFile] = useState<SharedFileItem | null>(null);
  const [selectedFileForDetails, setSelectedFileForDetails] =
    useState<SharedFileItem | null>(null);
  const [checkingFiles, setCheckingFiles] = useState<Set<string>>(new Set());

  // Secure download management
  const {
    downloadingFiles,
    downloadProgress,
    downloadFile
  } = useSecureDownload();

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
        loadSentFiles();
      }
    },
    enableEventTracking: true,
  });

  const loadSentFiles = async () => {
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
        setSentFiles(
          data.sharedByMe.map((file) => {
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
            };
          }),
        );
      } else {
        toast.error("Failed to load sent files");
      }
    } catch (error: any) {
      if (error.name === "AbortError") {
        toast.error("Request timed out. Please try again.");
      } else {
        toast.error("Failed to load sent files");
      }
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadSentFiles();
  }, []);

  const handleItemClick = (item: SharedFileItem) => {
    toast.info(`Opening: ${item.name}`);
  };

  const handleDetails = (item: SharedFileItem) => {
    setSelectedFileForDetails(item);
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
          description: "Please check your file manager or contact an administrator for assistance.",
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
    }
  };

  const filterItems = (items: SharedFileItem[]) =>
    items.filter((item) =>
      item.name.toLowerCase().includes(searchTerm.toLowerCase()),
    );

  const totalRecipients = sentFiles.reduce(
    (acc, item) => acc + (item.sharedWithUsers?.length || 0),
    0,
  );

  return (
    <Layout>
      <div className="p-6 space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold flex items-center">
              <FiSend className="h-8 w-8 mr-3 text-primary" />
              Sent
            </h1>
            <p className="text-muted-foreground">
              Files you've shared with others
            </p>
          </div>
          <div className="flex gap-2">
            <Button
              variant="outline"
              onClick={loadSentFiles}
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
              Files Sent
            </h3>
            <p className="text-2xl font-bold">
              {isLoading ? "..." : sentFiles.length}
            </p>
          </div>
          <div className="p-4 rounded-lg border bg-card">
            <h3 className="text-sm font-medium text-muted-foreground">
              Total Recipients
            </h3>
            <p className="text-2xl font-bold">
              {isLoading ? "..." : totalRecipients}
            </p>
          </div>
          <div className="p-4 rounded-lg border bg-card">
            <h3 className="text-sm font-medium text-muted-foreground">
              Active Shares
            </h3>
            <p className="text-2xl font-bold">
              {isLoading ? "..." : sentFiles.filter(f => f.sharedWithUsers?.length).length}
            </p>
          </div>
        </div>

        {/* Search */}
        <div className="flex items-center space-x-4">
          <div className="relative flex-1 max-w-md">
            <FiSearch className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search sent files..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-10"
            />
          </div>
          <Badge variant="outline" className="flex items-center gap-1">
            <FiInfo className="h-3 w-3" />
            {filterItems(sentFiles).length} items
          </Badge>
        </div>

        {/* Files Grid */}
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-semibold">Files You've Shared</h3>
            <div className="flex items-center gap-2">
              <Badge variant="secondary">
                {filterItems(sentFiles).length} {filterItems(sentFiles).length === 1 ? 'file' : 'files'}
              </Badge>
              {searchTerm && (
                <Badge variant="outline" className="text-xs">
                  Filtered
                </Badge>
              )}
            </div>
          </div>
          
          <SentFilesGrid
            items={filterItems(sentFiles)}
            downloadingFiles={downloadingFiles}
            downloadProgress={downloadProgress}
            onDownload={handleDownload}
            onDetails={handleDetails}
            onShare={handleShare}
            isLoading={isLoading}
            enablePagination={true}
            itemsPerPage={6}
            checkingFiles={checkingFiles}
          />
        </div>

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
          isReceived={false}
        />

      </div>
    </Layout>
  );
};

export default SentFiles;
