import { useState, useCallback } from "react";
import { toast } from "sonner";
import { safeFetch, safeJsonParse } from "@/utils/networkErrorHandler";

interface SearchResult {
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
  path: string; // Full path to the item for navigation
  parentFolder?: {
    id: string;
    name: string;
  };
}

export const useRecursiveSearch = () => {
  const [searchResults, setSearchResults] = useState<SearchResult[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");

  // Get auth token
  const getAuthHeader = () => {
    const token = localStorage.getItem("authToken");
    return token ? { Authorization: `Bearer ${token}` } : {};
  };

  const searchRecursively = useCallback(async (query: string) => {
    if (!query.trim() || query.trim().length < 1) {
      setSearchResults([]);
      setSearchTerm("");
      return;
    }

    const trimmedQuery = query.trim();
    setIsSearching(true);
    setSearchTerm(trimmedQuery);

    console.log(`Starting search for: "${trimmedQuery}"`);

    try {
      const token = localStorage.getItem("authToken");
      if (!token) {
        console.warn("No auth token available for search");
        setSearchResults([]);
        setIsSearching(false);
        return;
      }

      // Call backend API for recursive search using safeFetch
      const response = await safeFetch(
        `/api/files/search/recursive?q=${encodeURIComponent(trimmedQuery)}`,
        {
          method: "GET",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
        },
        {
          operation: "recursive search",
          showToast: false, // Don't show toast for search failures
        },
      );

      if (response?.ok) {
        try {
          const data = await safeJsonParse(response, { results: [] });

          if (data?.results && Array.isArray(data.results)) {
            console.log(
              `Search API returned ${data.results.length} results for "${trimmedQuery}"`,
            );

            const results = data.results.map((item: any) => {
              const modifiedAt = item.modifiedAt
                ? new Date(item.modifiedAt)
                : new Date();
              const createdAt = item.createdAt
                ? new Date(item.createdAt)
                : undefined;
              const sharedAt = item.sharedAt
                ? new Date(item.sharedAt)
                : undefined;

              return {
                ...item,
                modifiedAt: isNaN(modifiedAt.getTime())
                  ? new Date()
                  : modifiedAt,
                createdAt:
                  createdAt && !isNaN(createdAt.getTime())
                    ? createdAt
                    : undefined,
                sharedAt:
                  sharedAt && !isNaN(sharedAt.getTime()) ? sharedAt : undefined,
                sharedWithUsers: item.sharedWithUsers || [],
              };
            });

            console.log(
              `Successfully processed ${results.length} search results`,
            );
            setSearchResults(results);
          } else {
            console.log(`Search returned no results for "${trimmedQuery}"`);
            setSearchResults([]);
          }
        } catch (parseError) {
          console.warn("Failed to parse search response:", parseError);
          setSearchResults([]);
        }
      } else if (response) {
        console.warn(`Search request failed with status: ${response.status}`);
        if (response.status === 400) {
          console.warn("Search query may be invalid");
        } else if (response.status === 500) {
          console.warn("Search endpoint returned 500 - server error");
        }
        setSearchResults([]);
      } else {
        // No response (network error)
        console.warn("Search request failed - no response received");
        setSearchResults([]);
      }
    } catch (error: any) {
      console.warn("Search error:", error?.message || "Unknown error");
      setSearchResults([]);
    } finally {
      setIsSearching(false);
    }
  }, []);

  const clearSearch = useCallback(() => {
    setSearchResults([]);
    setSearchTerm("");
    setIsSearching(false);
  }, []);

  return {
    searchResults,
    isSearching,
    searchTerm,
    searchRecursively,
    clearSearch,
  };
};
