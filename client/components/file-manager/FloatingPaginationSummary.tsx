import React, { useState, useEffect } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { 
  FiChevronUp,
  FiChevronDown,
  FiChevronLeft,
  FiChevronRight,
  FiFile,
  FiGrid,
  FiList
} from "react-icons/fi";

interface FloatingPaginationSummaryProps {
  currentPage: number;
  totalPages: number;
  startIndex: number;
  endIndex: number;
  totalItems: number;
  itemsPerPage: number;
  viewMode: "grid" | "list";
  onPageChange: (page: number) => void;
  onScrollToTop: () => void;
  onScrollToBottom: () => void;
  visible: boolean;
  className?: string;
}

export const FloatingPaginationSummary: React.FC<FloatingPaginationSummaryProps> = ({
  currentPage,
  totalPages,
  startIndex,
  endIndex,
  totalItems,
  itemsPerPage,
  viewMode,
  onPageChange,
  onScrollToTop,
  onScrollToBottom,
  visible,
  className,
}) => {
  const [isHovered, setIsHovered] = useState(false);

  // Don't show if there's only one page
  if (totalPages <= 1) {
    return null;
  }

  const canGoPrevious = currentPage > 1;
  const canGoNext = currentPage < totalPages;

  return (
    <div
      className={`fixed bottom-6 right-6 z-40 transition-all duration-300 ${
        visible ? "translate-y-0 opacity-100" : "translate-y-full opacity-0"
      } ${className}`}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
    >
      <Card className="shadow-lg border-2 bg-background/95 backdrop-blur-sm">
        <CardContent className="p-3">
          <div className={`transition-all duration-200 ${
            isHovered ? "space-y-3" : "space-y-2"
          }`}>
            {/* Compact view */}
            <div className="flex items-center space-x-3">
              {/* View mode indicator */}
              <Badge variant="outline" className="text-xs">
                {viewMode === "grid" ? (
                  <FiGrid className="h-3 w-3 mr-1" />
                ) : (
                  <FiList className="h-3 w-3 mr-1" />
                )}
                {viewMode}
              </Badge>

              {/* Page info */}
              <div className="text-sm font-medium">
                Page {currentPage} of {totalPages}
              </div>

              {/* Items info */}
              <div className="text-xs text-muted-foreground">
                {startIndex}-{endIndex} of {totalItems}
              </div>
            </div>

            {/* Expanded controls (show on hover) */}
            {isHovered && (
              <div className="flex items-center justify-between space-x-2">
                {/* Navigation buttons */}
                <div className="flex items-center space-x-1">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => onPageChange(currentPage - 1)}
                    disabled={!canGoPrevious}
                    className="h-7 w-7 p-0"
                    title="Previous page"
                  >
                    <FiChevronLeft className="h-3 w-3" />
                  </Button>
                  
                  <div className="px-2 text-xs font-mono bg-muted rounded">
                    {currentPage}/{totalPages}
                  </div>
                  
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => onPageChange(currentPage + 1)}
                    disabled={!canGoNext}
                    className="h-7 w-7 p-0"
                    title="Next page"
                  >
                    <FiChevronRight className="h-3 w-3" />
                  </Button>
                </div>

                {/* Scroll controls */}
                <div className="flex items-center space-x-1">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={onScrollToTop}
                    className="h-7 w-7 p-0"
                    title="Scroll to top"
                  >
                    <FiChevronUp className="h-3 w-3" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={onScrollToBottom}
                    className="h-7 w-7 p-0"
                    title="Scroll to bottom"
                  >
                    <FiChevronDown className="h-3 w-3" />
                  </Button>
                </div>
              </div>
            )}

            {/* Quick jump to pages (for many pages) */}
            {isHovered && totalPages > 5 && (
              <div className="flex items-center space-x-1 text-xs">
                <span className="text-muted-foreground">Jump:</span>
                {[1, Math.ceil(totalPages / 2), totalPages].map((page, index) => (
                  <Button
                    key={page}
                    variant={currentPage === page ? "default" : "ghost"}
                    size="sm"
                    onClick={() => onPageChange(page)}
                    className="h-6 px-2 text-xs"
                    disabled={currentPage === page}
                  >
                    {index === 1 ? "Mid" : page}
                  </Button>
                ))}
              </div>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
};
