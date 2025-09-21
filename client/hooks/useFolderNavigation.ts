import { useState, useCallback } from "react";
import { toast } from "sonner";

interface FolderPath {
  id: string | null;
  name: string;
}

interface UseFolderNavigationProps {
  onFolderChange?: (folderId: string | null) => void;
  onPathChange?: (path: FolderPath[]) => void;
}

export const useFolderNavigation = ({
  onFolderChange,
  onPathChange,
}: UseFolderNavigationProps = {}) => {
  const [currentPath, setCurrentPath] = useState<FolderPath[]>([
    { id: null, name: "Home" },
  ]);
  const [isNavigating, setIsNavigating] = useState(false);

  // Load folder path for breadcrumb
  const loadFolderPath = useCallback(
    async (folderId: string | null) => {
      if (!folderId) {
        const rootPath = [{ id: null, name: "Home" }];
        setCurrentPath(rootPath);
        onPathChange?.(rootPath);
        return;
      }

      try {
        const token = localStorage.getItem("authToken");
        if (!token) {
          console.warn("No auth token for folder path");
          return;
        }

        const response = await fetch(`/api/folders/${folderId}/path`, {
          headers: { Authorization: `Bearer ${token}` },
        });

        if (response.ok) {
          const data = await response.json();
          // Build breadcrumb path from root to current folder
          const path = [{ id: null, name: "Home" }, ...data.path];
          setCurrentPath(path);
          onPathChange?.(path);
        } else {
          // Fallback to just showing current folder name if path loading fails
          setCurrentPath([{ id: null, name: "Home" }]);
          onPathChange?.([{ id: null, name: "Home" }]);
        }
      } catch (error) {
        console.error("Failed to load folder path:", error);
        // Fallback to home path
        const fallbackPath = [{ id: null, name: "Home" }];
        setCurrentPath(fallbackPath);
        onPathChange?.(fallbackPath);
      }
    },
    [onPathChange],
  );

  // Navigate to a specific folder
  const navigateToFolder = useCallback(
    async (folderId: string | null, options: { updateUrl?: boolean } = {}) => {
      const { updateUrl = true } = options;

      if (isNavigating) return; // Prevent concurrent navigation

      setIsNavigating(true);

      try {
        // Load the folder path first
        await loadFolderPath(folderId);

        // Notify parent component of folder change
        onFolderChange?.(folderId);

        // Update URL without page refresh if requested
        if (updateUrl) {
          const newUrl = folderId ? `/folder/${folderId}` : "/";
          window.history.pushState({ folderId }, "", newUrl);
        }
      } catch (error) {
        console.error("Failed to navigate to folder:", error);
        toast.error("Failed to open folder");
      } finally {
        setIsNavigating(false);
      }
    },
    [isNavigating, loadFolderPath, onFolderChange],
  );

  // Navigate back to parent folder
  const navigateBack = useCallback(() => {
    if (currentPath.length > 1) {
      const parentIndex = currentPath.length - 2;
      const parentFolder = currentPath[parentIndex];
      navigateToFolder(parentFolder.id);
    }
  }, [currentPath, navigateToFolder]);

  // Navigate to a specific level in the breadcrumb
  const navigateToLevel = useCallback(
    (folderId: string | null) => {
      navigateToFolder(folderId);
    },
    [navigateToFolder],
  );

  // Get parent folder info
  const getParentFolder = useCallback(() => {
    if (currentPath.length > 1) {
      return currentPath[currentPath.length - 2];
    }
    return null;
  }, [currentPath]);

  // Check if we can go back
  const canGoBack = currentPath.length > 1;

  // Get current folder info
  const getCurrentFolder = useCallback(() => {
    return currentPath[currentPath.length - 1];
  }, [currentPath]);

  return {
    currentPath,
    isNavigating,
    canGoBack,
    navigateToFolder,
    navigateBack,
    navigateToLevel,
    loadFolderPath,
    getParentFolder,
    getCurrentFolder,
  };
};
