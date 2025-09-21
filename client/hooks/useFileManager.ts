import { useState, useCallback } from "react";
import axios from "axios";
import { toast } from "sonner";

// Helper function to get MIME type from file extension
const getMimeType = (extension: string): string => {
  const mimeTypes: Record<string, string> = {
    pdf: "application/pdf",
    doc: "application/msword",
    docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    xls: "application/vnd.ms-excel",
    xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    ppt: "application/vnd.ms-powerpoint",
    pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    jpg: "image/jpeg",
    jpeg: "image/jpeg",
    png: "image/png",
    gif: "image/gif",
    txt: "text/plain",
    mp4: "video/mp4",
    mp3: "audio/mpeg",
    zip: "application/zip",
    rar: "application/vnd.rar",
  };
  return mimeTypes[extension] || "application/octet-stream";
};

interface FileItem {
  id: string;
  name: string;
  type: "file" | "folder";
  size?: number;
  modifiedAt: Date;
  createdAt?: Date;
  sharedWith?: number;
  sharedBy?: string;
  sharedAt?: Date;
  sharedWithUsers?: string[];
  fileCount?: number;
  subfolderCount?: number;
  mimeType?: string;
  extension?: string;
}

interface FileManagerOptions {
  onFileTypeError?: (rejectedFileNames: string[]) => void;
}

export const useFileManager = (options: FileManagerOptions = {}) => {
  const { onFileTypeError } = options;
  const [items, setItems] = useState<FileItem[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [currentFolder, setCurrentFolder] = useState<string | null>(null);

  // Get auth token
  const getAuthHeader = useCallback(() => {
    const token = localStorage.getItem("authToken");
    return token ? { Authorization: `Bearer ${token}` } : {};
  }, []);

  // Retry helper for 503 errors
  const retryOn503 = async (fn: () => Promise<any>, maxRetries = 3): Promise<any> => {
    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      try {
        return await fn();
      } catch (error: any) {
        if (error.response?.status === 503 && attempt < maxRetries) {
          console.log(`File storage not ready, retrying... (${attempt}/${maxRetries})`);
          // Wait 2 seconds before retrying
          await new Promise(resolve => setTimeout(resolve, 2000));
          continue;
        }
        throw error;
      }
    }
  };

  // Load files and folders
  const loadItems = useCallback(
    async (folderId?: string | null) => {
      setIsLoading(true);
      try {
        const headers = getAuthHeader();

        const [filesResponse, foldersResponse] = await retryOn503(async () => {
          return Promise.all([
            axios.get("/api/files", {
              params: { folder_id: folderId },
              headers,
            }),
            axios.get("/api/folders", {
              params: { parent_id: folderId },
              headers,
            }),
          ]);
        });

        const files = filesResponse.data.files.map((file: any) => {
          const fileExtension = file.name.split(".").pop()?.toLowerCase() || "";
          return {
            ...file,
            type: "file" as const,
            modifiedAt: new Date(
              file.modifiedAt || file.updated_at || Date.now(),
            ),
            createdAt: file.created_at ? new Date(file.created_at) : undefined,
            sharedWith: file.sharedWith || 0,
            sharedBy: file.sharedBy || file.shared_by || undefined,
            sharedAt:
              file.sharedAt || file.shared_at
                ? new Date(file.sharedAt || file.shared_at)
                : undefined,
            sharedWithUsers:
              file.sharedWithUsers || file.shared_with_users || [],
            extension: fileExtension,
            mimeType: file.type || getMimeType(fileExtension),
          };
        });

        const folders = foldersResponse.data.folders.map((folder: any) => ({
          ...folder,
          type: "folder" as const,
          modifiedAt: new Date(
            folder.modifiedAt || folder.updated_at || Date.now(),
          ),
          createdAt: folder.created_at
            ? new Date(folder.created_at)
            : undefined,
          size: undefined,
          sharedWith: folder.sharedWith || 0,
          sharedBy: folder.sharedBy || folder.shared_by || undefined,
          sharedAt:
            folder.sharedAt || folder.shared_at
              ? new Date(folder.sharedAt || folder.shared_at)
              : undefined,
          sharedWithUsers:
            folder.sharedWithUsers || folder.shared_with_users || [],
          fileCount: folder.fileCount || 0,
          subfolderCount: folder.subfolderCount || 0,
        }));

        setItems([...folders, ...files]);
        setCurrentFolder(folderId || null);
      } catch (error) {
        console.error("Error loading items:", error);
        toast.error("Failed to load files and folders");
      } finally {
        setIsLoading(false);
      }
    },
    [getAuthHeader],
  );

  // Upload files
  const uploadFiles = useCallback(
    async (files: File[], folderId?: string | null) => {
      try {
        console.log("=== UPLOAD FILES FUNCTION ===");
        console.log("Files to upload:", files.length);
        console.log("Target folder ID:", folderId);

        // Client-side file type validation BEFORE sending to server
        const supportedExtensions = [
          'pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', // Documents
          'txt', 'csv', 'json', 'xml', // Text & Data
          'dwg', 'dxf' // CAD
        ];

        const validFiles: File[] = [];
        const invalidFiles: File[] = [];

        files.forEach((file) => {
          const extension = file.name.split('.').pop()?.toLowerCase();
          if (extension && supportedExtensions.includes(extension)) {
            validFiles.push(file);
          } else {
            invalidFiles.push(file);
          }
        });

        // If there are invalid files, trigger the error callback and stop
        if (invalidFiles.length > 0) {
          console.log("Invalid files detected:", invalidFiles.map(f => f.name));
          if (onFileTypeError) {
            const rejectedNames = invalidFiles.map(file => file.name);
            onFileTypeError(rejectedNames);
          }
          // Don't process any files if some are invalid
          return;
        }

        // Only proceed with valid files
        console.log("All files are valid, proceeding with upload");

        const formData = new FormData();

        // Add valid files to form data
        validFiles.forEach((file) => {
          console.log("Adding valid file:", file.name, file.size);
          formData.append("files", file);
        });

        // Add folder_id if provided
        if (folderId) {
          console.log("Setting folder_id in FormData:", folderId);
          formData.append("folder_id", folderId);
        } else {
          console.log("No folder_id provided, uploading to root");
        }

        console.log("Making API call to /api/files/upload");
        const response = await retryOn503(async () => {
          return axios.post("/api/files/upload", formData, {
            headers: {
              ...getAuthHeader(),
              "Content-Type": "multipart/form-data",
            },
          });
        });

        console.log("Upload API response:", response.status, response.data);

        toast.success(
          response.data.message ||
            `Successfully uploaded ${validFiles.length} file(s)`,
        );
        loadItems(folderId || currentFolder);
      } catch (error: any) {
        console.error("Error uploading files:", error);
        console.error("Error response:", error.response);
        console.error("Error data:", error.response?.data);
        console.error("Error status:", error.response?.status);

        // Check if it's a file type error from server
        if (
          error.response?.status === 400 &&
          error.response?.data?.error?.includes("File type not supported")
        ) {
          // Extract file names that were rejected
          const rejectedNames = validFiles.map((file) => file.name);
          if (onFileTypeError) {
            onFileTypeError(rejectedNames);
            return; // Don't show toast, let the dialog handle it
          }
        }

        // Check if it's a duplicate file error
        if (
          error.response?.status === 400 &&
          error.response?.data?.error?.includes(
            "already exists in this location",
          )
        ) {
          const duplicateFileName =
            error.response?.data?.duplicateFile || "Unknown file";
          toast.error(
            `File "${duplicateFileName}" already exists in this location. Please rename the file or choose a different location.`,
            {
              duration: 6000, // Show longer for better user experience
            },
          );
          return;
        }

        const message =
          error.response?.data?.error ||
          `Failed to upload files (${error.response?.status || "Unknown error"})`;
        toast.error(message);
      }
    },
    [currentFolder, loadItems],
  );

  // Create folder
  const createFolder = useCallback(
    async (name: string, parentId?: string | null) => {
      try {
        // Ensure name is trimmed and not empty
        const trimmedName = name.trim();
        if (!trimmedName) {
          toast.error("Folder name cannot be empty");
          return;
        }

        const requestData: { name: string; parent_id?: string | null } = {
          name: trimmedName,
        };

        // Only include parent_id if it's a valid string
        if (parentId && typeof parentId === "string") {
          requestData.parent_id = parentId;
        } else {
          requestData.parent_id = null;
        }

        console.log("Creating folder with data:", requestData);

        const response = await axios.post("/api/folders", requestData, {
          headers: getAuthHeader(),
        });
        toast.success(`Folder "${trimmedName}" created successfully`);
        loadItems(parentId || currentFolder);
      } catch (error: any) {
        console.error("Error creating folder:", error);
        console.error(
          "Error response data:",
          JSON.stringify(error.response?.data, null, 2),
        );
        console.error("Error status:", error.response?.status);
        console.error("Error headers:", error.response?.headers);
        console.error("Request config:", {
          url: error.config?.url,
          method: error.config?.method,
          data: error.config?.data,
        });

        const message =
          error.response?.data?.error ||
          error.response?.data?.message ||
          `Failed to create folder (Status: ${error.response?.status || "Unknown"})`;
        toast.error(message);
      }
    },
    [currentFolder, loadItems, getAuthHeader],
  );

  // Rename item
  const renameItem = useCallback(
    async (item: FileItem, newName: string) => {
      try {
        const endpoint =
          item.type === "folder"
            ? `/api/folders/${item.id}`
            : `/api/files/${item.id}`;

        await axios.put(
          endpoint,
          { name: newName },
          {
            headers: getAuthHeader(),
          },
        );

        toast.success(`"${item.name}" renamed to "${newName}"`);
        loadItems(currentFolder);
      } catch (error) {
        console.error("Error renaming item:", error);
        toast.error("Failed to rename item");
      }
    },
    [currentFolder, loadItems],
  );

  // Download file
  const downloadFile = useCallback(async (item: FileItem) => {
    try {
      const token = localStorage.getItem("authToken");
      const downloadUrl = `/api/files/${item.id}/download`;

      // Create a temporary link and trigger download
      const link = document.createElement("a");
      link.href = downloadUrl;
      link.download = item.name;
      link.style.display = "none";

      // Add auth header via a temporary form if needed, or use window.open with auth
      // For simplicity, let's use window.open which will trigger download
      const authHeader = token ? `Bearer ${token}` : "";

      // Use fetch to handle auth properly
      const response = await fetch(downloadUrl, {
        method: "GET",
        headers: {
          Authorization: authHeader,
        },
      });

      if (!response.ok) {
        throw new Error(`Download failed: ${response.status}`);
      }

      // Get the blob and create download
      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      link.href = url;

      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);

      // Clean up
      setTimeout(() => window.URL.revokeObjectURL(url), 100);

      toast.success(`Downloaded "${item.name}"`);
    } catch (error: any) {
      console.error("Error downloading file:", error);
      toast.error("Failed to download file");
    }
  }, []);

  // View file - downloads and opens with system default application
  const viewFile = useCallback(async (item: FileItem) => {
    try {
      toast.info(`Opening "${item.name}" with default application...`);

      const token = localStorage.getItem("authToken");
      const downloadUrl = `/api/files/${item.id}/download`;

      const response = await fetch(downloadUrl, {
        method: "GET",
        headers: {
          Authorization: token ? `Bearer ${token}` : "",
        },
      });

      if (!response.ok) {
        throw new Error(`Failed to open file: ${response.status}`);
      }

      // Get the blob and create download that will open with default app
      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = item.name;
      link.style.display = "none";

      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);

      // Clean up
      setTimeout(() => window.URL.revokeObjectURL(url), 100);

      toast.success(
        `Downloaded "${item.name}" - it will open with your default application`,
      );
    } catch (error: any) {
      console.error("Error viewing file:", error);
      toast.error("Failed to open file");
    }
  }, []);

  // Share file
  const shareFile = useCallback(async (item: FileItem, userId: string) => {
    try {
      await axios.post(
        `/api/files/${item.id}/share`,
        { to_user_id: userId },
        {
          headers: getAuthHeader(),
        },
      );

      toast.success(`"${item.name}" shared successfully`);
    } catch (error: any) {
      console.error("Error sharing file:", error);
      const message = error.response?.data?.error || "Failed to share file";
      toast.error(message);
    }
  }, []);

  // Move item
  const moveItem = useCallback(
    async (item: FileItem, targetFolderId: string | null) => {
      try {
        await axios.put(
          `/api/files/${item.id}/move`,
          { target_folder_id: targetFolderId },
          {
            headers: getAuthHeader(),
          },
        );

        toast.success(`"${item.name}" moved successfully`);
        loadItems(currentFolder);
      } catch (error: any) {
        console.error("Error moving item:", error);
        const message = error.response?.data?.error || "Failed to move item";
        toast.error(message);
      }
    },
    [currentFolder, loadItems],
  );

  return {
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
  };
};
