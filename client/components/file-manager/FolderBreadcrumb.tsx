import React from "react";
import { Button } from "@/components/ui/button";
import {
  Breadcrumb,
  BreadcrumbList,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { FiHome, FiArrowLeft, FiFolder } from "react-icons/fi";

interface FolderPath {
  id: string | null;
  name: string;
}

interface FolderBreadcrumbProps {
  currentPath: FolderPath[];
  onNavigate: (folderId: string | null) => void;
  onBack?: () => void;
  showBackButton?: boolean;
  className?: string;
}

export const FolderBreadcrumb: React.FC<FolderBreadcrumbProps> = ({
  currentPath,
  onNavigate,
  onBack,
  showBackButton = true,
  className = "",
}) => {
  const handleNavigate = (folderId: string | null) => {
    onNavigate(folderId);
  };

  const handleBack = () => {
    if (onBack) {
      onBack();
    } else if (currentPath.length > 1) {
      // Navigate to parent folder
      const parentIndex = currentPath.length - 2;
      const parentFolder = currentPath[parentIndex];
      handleNavigate(parentFolder.id);
    }
  };

  const canGoBack = currentPath.length > 1;

  return (
    <div
      className={`flex items-center space-x-4 p-3 bg-muted/30 rounded-lg border ${className}`}
    >
      {/* Back Button */}
      {showBackButton && canGoBack && (
        <Button
          variant="outline"
          size="sm"
          onClick={handleBack}
          className="flex items-center space-x-1 bg-background hover:bg-accent"
          title="Go back to parent folder"
        >
          <FiArrowLeft className="h-3 w-3" />
          <span className="hidden sm:inline">Back</span>
        </Button>
      )}

      {/* Breadcrumb Navigation */}
      <Breadcrumb className="flex-1">
        <BreadcrumbList className="text-sm">
          {currentPath.map((pathItem, index) => {
            const isLast = index === currentPath.length - 1;
            const isHome = pathItem.id === null;

            return (
              <React.Fragment key={pathItem.id || "home"}>
                <BreadcrumbItem>
                  {isLast ? (
                    <BreadcrumbPage className="flex items-center space-x-1 font-medium">
                      {isHome ? (
                        <FiHome className="h-4 w-4" />
                      ) : (
                        <FiFolder className="h-4 w-4" />
                      )}
                      <span>{pathItem.name}</span>
                    </BreadcrumbPage>
                  ) : (
                    <BreadcrumbLink
                      onClick={() => handleNavigate(pathItem.id)}
                      className="flex items-center space-x-1 cursor-pointer hover:text-primary transition-colors"
                      title={`Navigate to ${pathItem.name}`}
                    >
                      {isHome ? (
                        <FiHome className="h-4 w-4" />
                      ) : (
                        <FiFolder className="h-4 w-4" />
                      )}
                      <span>{pathItem.name}</span>
                    </BreadcrumbLink>
                  )}
                </BreadcrumbItem>
                {!isLast && <BreadcrumbSeparator />}
              </React.Fragment>
            );
          })}
        </BreadcrumbList>
      </Breadcrumb>

      {/* Path Info */}
      <div className="hidden md:flex text-xs text-muted-foreground">
        {currentPath.length > 1 && (
          <span>
            {currentPath.length - 1} level{currentPath.length > 2 ? "s" : ""}{" "}
            deep
          </span>
        )}
      </div>
    </div>
  );
};
