import React from "react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { 
  FiFile, 
  FiFolderPlus, 
  FiGrid, 
  FiList, 
  FiFilter,
  FiSearch
} from "react-icons/fi";

interface PaginationOverviewProps {
  totalItems: number;
  filteredItems: number;
  viewMode: "grid" | "list";
  filterType: "all" | "files" | "folders";
  searchTerm: string;
  currentPage: number;
  totalPages: number;
  itemsPerPage: number;
  startIndex: number;
  endIndex: number;
  onViewModeChange: (mode: "grid" | "list") => void;
  onFilterTypeChange: (type: "all" | "files" | "folders") => void;
  className?: string;
}

export const PaginationOverview: React.FC<PaginationOverviewProps> = ({
  totalItems,
  filteredItems,
  viewMode,
  filterType,
  searchTerm,
  currentPage,
  totalPages,
  itemsPerPage,
  startIndex,
  endIndex,
  onViewModeChange,
  onFilterTypeChange,
  className,
}) => {
  const getFilterLabel = () => {
    switch (filterType) {
      case "files": return "Files Only";
      case "folders": return "Folders Only";
      default: return "All Items";
    }
  };

  const getViewModeLabel = () => {
    return viewMode === "grid" ? "Grid View" : "List View";
  };

  return (
    <Card className={`${className}`}>
      <CardContent className="p-4">
        <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
          {/* Left side: Overview information */}
          <div className="flex flex-wrap items-center gap-3">
            {/* Total items */}
            <Badge variant="outline" className="text-sm font-medium">
              <FiFile className="h-3 w-3 mr-1" />
              {totalItems} total items
            </Badge>

            {/* Filtered items (if different from total) */}
            {filteredItems !== totalItems && (
              <Badge variant="secondary" className="text-sm">
                <FiFilter className="h-3 w-3 mr-1" />
                {filteredItems} {getFilterLabel().toLowerCase()}
              </Badge>
            )}

            {/* Search indicator */}
            {searchTerm.trim() && (
              <Badge variant="destructive" className="text-sm">
                <FiSearch className="h-3 w-3 mr-1" />
                Searching: "{searchTerm.slice(0, 20)}{searchTerm.length > 20 ? "..." : ""}"
              </Badge>
            )}

            {/* Pagination info */}
            {totalPages > 1 && (
              <Badge variant="outline" className="text-sm">
                Page {currentPage} of {totalPages}
              </Badge>
            )}

            {/* Current view info */}
            <Badge variant="outline" className="text-sm">
              {getViewModeLabel()} ({itemsPerPage} per page)
            </Badge>
          </div>

          {/* Right side: Quick actions */}
          <div className="flex items-center space-x-2">
            {/* View mode toggle */}
            <div className="flex items-center border rounded-md p-1">
              <Button
                variant={viewMode === "grid" ? "default" : "ghost"}
                size="sm"
                onClick={() => onViewModeChange("grid")}
                className="h-7 w-7 p-0"
                title="Grid View"
              >
                <FiGrid className="h-3 w-3" />
              </Button>
              <Button
                variant={viewMode === "list" ? "default" : "ghost"}
                size="sm"
                onClick={() => onViewModeChange("list")}
                className="h-7 w-7 p-0"
                title="List View"
              >
                <FiList className="h-3 w-3" />
              </Button>
            </div>

            {/* Filter type buttons */}
            <div className="flex items-center border rounded-md p-1">
              <Button
                variant={filterType === "all" ? "default" : "ghost"}
                size="sm"
                onClick={() => onFilterTypeChange("all")}
                className="h-7 px-2 text-xs"
                title="Show All Items"
              >
                All
              </Button>
              <Button
                variant={filterType === "files" ? "default" : "ghost"}
                size="sm"
                onClick={() => onFilterTypeChange("files")}
                className="h-7 px-2 text-xs"
                title="Show Files Only"
              >
                Files
              </Button>
              <Button
                variant={filterType === "folders" ? "default" : "ghost"}
                size="sm"
                onClick={() => onFilterTypeChange("folders")}
                className="h-7 px-2 text-xs"
                title="Show Folders Only"
              >
                Folders
              </Button>
            </div>
          </div>
        </div>

        {/* Pagination summary for multiple pages */}
        {totalPages > 1 && (
          <div className="mt-3 pt-3 border-t">
            <div className="flex items-center justify-between text-sm text-muted-foreground">
              <span>
                Showing items {startIndex} - {endIndex} of {filteredItems}
                {filteredItems !== totalItems && ` (filtered from ${totalItems} total)`}
              </span>
              <span>
                {Math.ceil(filteredItems / itemsPerPage)} {totalPages === 1 ? "page" : "pages"} total
              </span>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
};
