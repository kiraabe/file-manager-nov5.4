import { useState, useMemo, useCallback, useEffect } from "react";

interface UseEnhancedPaginationProps<T> {
  items: T[];
  initialItemsPerPage?: number;
  viewMode?: "grid" | "list";
}

interface EnhancedPaginationResult<T> {
  // Current state
  currentPage: number;
  totalPages: number;
  itemsPerPage: number;
  paginatedItems: T[];
  
  // Navigation
  goToPage: (page: number) => void;
  nextPage: () => void;
  previousPage: () => void;
  firstPage: () => void;
  lastPage: () => void;
  
  // Status
  canGoNext: boolean;
  canGoPrevious: boolean;
  isTransitioning: boolean;
  
  // Information
  startIndex: number;
  endIndex: number;
  totalItems: number;
  hasMultiplePages: boolean;
  
  // Controls
  setItemsPerPage: (itemsPerPage: number) => void;
  getPageNumbers: () => (number | string)[];
  
  // Advanced navigation
  goToPageWithItem: (itemIndex: number) => number; // Returns the page number
  getItemsInRange: (startPage: number, endPage: number) => T[];
  
  // Performance
  preloadNextPage: () => T[];
  preloadPreviousPage: () => T[];
}

export const useEnhancedPagination = <T>({
  items,
  initialItemsPerPage = 18,
  viewMode = "grid",
}: UseEnhancedPaginationProps<T>): EnhancedPaginationResult<T> => {
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPageState] = useState(initialItemsPerPage);
  const [isTransitioning, setIsTransitioning] = useState(false);

  const totalPages = Math.ceil(items.length / itemsPerPage);
  const hasMultiplePages = totalPages > 1;

  // Calculate paginated items
  const paginatedItems = useMemo(() => {
    const startIndex = (currentPage - 1) * itemsPerPage;
    const endIndex = startIndex + itemsPerPage;
    return items.slice(startIndex, endIndex);
  }, [items, currentPage, itemsPerPage]);

  // Calculate display indices
  const startIndex = useMemo(() => {
    return items.length === 0 ? 0 : (currentPage - 1) * itemsPerPage + 1;
  }, [currentPage, itemsPerPage, items.length]);

  const endIndex = useMemo(() => {
    return Math.min(currentPage * itemsPerPage, items.length);
  }, [currentPage, itemsPerPage, items.length]);

  // Navigation functions with transition effects
  const goToPage = useCallback(
    (page: number) => {
      const newPage = Math.max(1, Math.min(page, totalPages));
      if (newPage !== currentPage && totalPages > 0) {
        setIsTransitioning(true);
        // Small delay for smooth animation
        setTimeout(() => {
          setCurrentPage(newPage);
          setIsTransitioning(false);
        }, 150);
      }
    },
    [currentPage, totalPages],
  );

  const nextPage = useCallback(() => {
    if (currentPage < totalPages) {
      goToPage(currentPage + 1);
    }
  }, [currentPage, totalPages, goToPage]);

  const previousPage = useCallback(() => {
    if (currentPage > 1) {
      goToPage(currentPage - 1);
    }
  }, [currentPage, goToPage]);

  const firstPage = useCallback(() => {
    goToPage(1);
  }, [goToPage]);

  const lastPage = useCallback(() => {
    goToPage(totalPages);
  }, [goToPage, totalPages]);

  // Advanced navigation
  const goToPageWithItem = useCallback(
    (itemIndex: number): number => {
      const targetPage = Math.ceil((itemIndex + 1) / itemsPerPage);
      goToPage(targetPage);
      return targetPage;
    },
    [itemsPerPage, goToPage],
  );

  const getItemsInRange = useCallback(
    (startPage: number, endPage: number): T[] => {
      const startIndex = (startPage - 1) * itemsPerPage;
      const endIndex = endPage * itemsPerPage;
      return items.slice(startIndex, endIndex);
    },
    [items, itemsPerPage],
  );

  // Performance: Preload adjacent pages
  const preloadNextPage = useCallback((): T[] => {
    if (currentPage < totalPages) {
      const startIndex = currentPage * itemsPerPage;
      const endIndex = startIndex + itemsPerPage;
      return items.slice(startIndex, endIndex);
    }
    return [];
  }, [currentPage, totalPages, itemsPerPage, items]);

  const preloadPreviousPage = useCallback((): T[] => {
    if (currentPage > 1) {
      const startIndex = (currentPage - 2) * itemsPerPage;
      const endIndex = startIndex + itemsPerPage;
      return items.slice(startIndex, endIndex);
    }
    return [];
  }, [currentPage, itemsPerPage, items]);

  // Generate smart page numbers for pagination controls
  const getPageNumbers = useCallback((): (number | string)[] => {
    const pages: (number | string)[] = [];
    const maxVisible = 7;

    if (totalPages <= maxVisible) {
      for (let i = 1; i <= totalPages; i++) {
        pages.push(i);
      }
    } else {
      if (currentPage <= 4) {
        for (let i = 1; i <= 5; i++) {
          pages.push(i);
        }
        pages.push("ellipsis");
        pages.push(totalPages);
      } else if (currentPage >= totalPages - 3) {
        pages.push(1);
        pages.push("ellipsis");
        for (let i = totalPages - 4; i <= totalPages; i++) {
          pages.push(i);
        }
      } else {
        pages.push(1);
        pages.push("ellipsis");
        for (let i = currentPage - 1; i <= currentPage + 1; i++) {
          pages.push(i);
        }
        pages.push("ellipsis");
        pages.push(totalPages);
      }
    }

    return pages;
  }, [currentPage, totalPages]);

  // Items per page management
  const setItemsPerPage = useCallback(
    (newItemsPerPage: number) => {
      if (newItemsPerPage !== itemsPerPage && newItemsPerPage > 0) {
        setItemsPerPageState(newItemsPerPage);
        // Adjust current page to maintain context - try to show the same first item
        const currentFirstItemIndex = (currentPage - 1) * itemsPerPage;
        const newPage = Math.max(1, Math.ceil((currentFirstItemIndex + 1) / newItemsPerPage));

        // Ensure the new page doesn't exceed total pages with new items per page
        const newTotalPages = Math.ceil(items.length / newItemsPerPage);
        const finalPage = Math.min(newPage, newTotalPages);

        setCurrentPage(finalPage || 1);
      }
    },
    [itemsPerPage, currentPage, items.length],
  );

  // Status flags
  const canGoNext = currentPage < totalPages;
  const canGoPrevious = currentPage > 1;

  // Reset to page 1 when items change significantly
  useEffect(() => {
    if (totalPages > 0 && currentPage > totalPages) {
      setCurrentPage(1);
    }
  }, [totalPages, currentPage]);

  // Adjust items per page based on view mode if not explicitly set
  useEffect(() => {
    const defaultItemsPerPage = viewMode === "grid" ? 18 : 10;
    // Only auto-adjust if we're still at the initial value
    if (itemsPerPage === initialItemsPerPage && itemsPerPage !== defaultItemsPerPage) {
      setItemsPerPageState(defaultItemsPerPage);
      // Reset to page 1 when changing view mode
      setCurrentPage(1);
    }
  }, [viewMode, itemsPerPage, initialItemsPerPage]);

  return {
    // Current state
    currentPage,
    totalPages,
    itemsPerPage,
    paginatedItems,
    
    // Navigation
    goToPage,
    nextPage,
    previousPage,
    firstPage,
    lastPage,
    
    // Status
    canGoNext,
    canGoPrevious,
    isTransitioning,
    
    // Information
    startIndex,
    endIndex,
    totalItems: items.length,
    hasMultiplePages,
    
    // Controls
    setItemsPerPage,
    getPageNumbers,
    
    // Advanced navigation
    goToPageWithItem,
    getItemsInRange,
    
    // Performance
    preloadNextPage,
    preloadPreviousPage,
  };
};
