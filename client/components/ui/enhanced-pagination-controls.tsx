import React from "react";
import {
  Pagination,
  PaginationContent,
  PaginationEllipsis,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from "@/components/ui/pagination";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { FiChevronLeft, FiChevronRight, FiMoreHorizontal } from "react-icons/fi";

interface EnhancedPaginationControlsProps {
  currentPage: number;
  totalPages: number;
  onPageChange: (page: number) => void;
  canGoPrevious: boolean;
  canGoNext: boolean;
  startIndex: number;
  endIndex: number;
  totalItems: number;
  itemsPerPage: number;
  onItemsPerPageChange?: (itemsPerPage: number) => void;
  viewMode?: "grid" | "list";
  className?: string;
  showItemsPerPageSelector?: boolean;
  alwaysVisible?: boolean; // Show even with single page
}

export const EnhancedPaginationControls: React.FC<EnhancedPaginationControlsProps> = ({
  currentPage,
  totalPages,
  onPageChange,
  canGoPrevious,
  canGoNext,
  startIndex,
  endIndex,
  totalItems,
  itemsPerPage,
  onItemsPerPageChange,
  viewMode = "grid",
  className,
  showItemsPerPageSelector = true,
  alwaysVisible = false,
}) => {
  // Don't show pagination if there's only one page and not forced to be visible
  // But always show if items per page selector is enabled
  if (!alwaysVisible && totalPages <= 1 && !showItemsPerPageSelector) {
    return null;
  }

  // Generate page numbers to show
  const getPageNumbers = () => {
    const pages: (number | string)[] = [];
    const maxVisible = 7; // Increased for better navigation

    if (totalPages <= maxVisible) {
      // Show all pages if total is small
      for (let i = 1; i <= totalPages; i++) {
        pages.push(i);
      }
    } else {
      // Smart pagination with ellipsis
      if (currentPage <= 4) {
        // Show first few pages
        for (let i = 1; i <= 5; i++) {
          pages.push(i);
        }
        pages.push("ellipsis");
        pages.push(totalPages);
      } else if (currentPage >= totalPages - 3) {
        // Show last few pages
        pages.push(1);
        pages.push("ellipsis");
        for (let i = totalPages - 4; i <= totalPages; i++) {
          pages.push(i);
        }
      } else {
        // Show middle pages with ellipsis on both sides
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
  };

  const pageNumbers = getPageNumbers();

  // Items per page options based on view mode
  const itemsPerPageOptions = viewMode === "grid"
    ? [6, 12, 18, 24, 30, 36, 48, 60] // Grid options (6 per row, more flexible)
    : [5, 10, 15, 20, 25, 30, 50, 100]; // List options (including larger sets)

  const handleFirstPage = () => onPageChange(1);
  const handleLastPage = () => onPageChange(totalPages);

  return (
    <div
      className={`bg-background/95 backdrop-blur-sm border rounded-lg p-4 space-y-4 ${className}`}
    >
      {/* Top row: Items info and controls */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
        {/* Items info with enhanced display */}
        <div className="flex items-center space-x-2">
          <Badge variant="outline" className="text-xs">
            {totalItems} {totalItems === 1 ? "item" : "items"} total
          </Badge>
          {totalPages > 1 && (
            <span className="text-sm text-muted-foreground">
              Showing {startIndex}-{endIndex}
            </span>
          )}
        </div>

        {/* Items per page selector */}
        {showItemsPerPageSelector && onItemsPerPageChange && (
          <div className="flex items-center space-x-2">
            <span className="text-sm font-medium text-muted-foreground whitespace-nowrap">
              Items per page:
            </span>
            <Select
              value={itemsPerPage.toString()}
              onValueChange={(value) => {
                const newValue = parseInt(value);
                if (!isNaN(newValue) && newValue > 0) {
                  onItemsPerPageChange(newValue);
                }
              }}
            >
              <SelectTrigger className="w-20 h-8 text-sm border-input bg-background hover:bg-accent hover:text-accent-foreground">
                <SelectValue />
              </SelectTrigger>
              <SelectContent align="end" className="min-w-[80px]">
                {itemsPerPageOptions.map((option) => (
                  <SelectItem
                    key={option}
                    value={option.toString()}
                    className="text-sm cursor-pointer"
                  >
                    {option}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}
      </div>

      {/* Bottom row: Pagination controls (only show if multiple pages) */}
      {totalPages > 1 && (
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
          {/* Quick navigation buttons */}
          <div className="flex items-center space-x-1">
            <Button
              variant="outline"
              size="sm"
              onClick={handleFirstPage}
              disabled={!canGoPrevious}
              className="h-8 px-2"
              title="First page"
            >
              <FiChevronLeft className="h-3 w-3" />
              <FiChevronLeft className="h-3 w-3 -ml-1" />
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => onPageChange(currentPage - 1)}
              disabled={!canGoPrevious}
              className="h-8 px-3"
              title="Previous page"
            >
              <FiChevronLeft className="h-3 w-3 mr-1" />
              Prev
            </Button>
          </div>

          {/* Page numbers */}
          <Pagination>
            <PaginationContent>
              {pageNumbers.map((page, index) => (
                <PaginationItem key={index}>
                  {page === "ellipsis" ? (
                    <PaginationEllipsis />
                  ) : (
                    <PaginationLink
                      onClick={() => onPageChange(page as number)}
                      isActive={currentPage === page}
                      className="cursor-pointer min-w-[2.5rem]"
                    >
                      {page}
                    </PaginationLink>
                  )}
                </PaginationItem>
              ))}
            </PaginationContent>
          </Pagination>

          {/* Quick navigation buttons */}
          <div className="flex items-center space-x-1">
            <Button
              variant="outline"
              size="sm"
              onClick={() => onPageChange(currentPage + 1)}
              disabled={!canGoNext}
              className="h-8 px-3"
              title="Next page"
            >
              Next
              <FiChevronRight className="h-3 w-3 ml-1" />
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={handleLastPage}
              disabled={!canGoNext}
              className="h-8 px-2"
              title="Last page"
            >
              <FiChevronRight className="h-3 w-3" />
              <FiChevronRight className="h-3 w-3 -ml-1" />
            </Button>
          </div>
        </div>
      )}

      {/* Page info for single page */}
      {totalPages <= 1 && alwaysVisible && (
        <div className="text-center">
          <span className="text-sm text-muted-foreground">
            Page 1 of 1
          </span>
        </div>
      )}
    </div>
  );
};
