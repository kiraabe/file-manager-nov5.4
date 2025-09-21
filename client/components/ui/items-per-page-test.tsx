import React, { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { EnhancedPaginationControls } from './enhanced-pagination-controls';
import { useEnhancedPagination } from '@/hooks/useEnhancedPagination';

interface TestItem {
  id: string;
  name: string;
}

interface ItemsPerPageTestProps {
  className?: string;
}

export const ItemsPerPageTest: React.FC<ItemsPerPageTestProps> = ({ className }) => {
  // Generate test data
  const [testData] = useState<TestItem[]>(() => 
    Array.from({ length: 100 }, (_, i) => ({
      id: `item-${i + 1}`,
      name: `Test Item ${i + 1}`
    }))
  );

  const [viewMode, setViewMode] = useState<"grid" | "list">("grid");
  
  const pagination = useEnhancedPagination({
    items: testData,
    initialItemsPerPage: viewMode === "grid" ? 18 : 10,
    viewMode
  });

  return (
    <Card className={className}>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          Items Per Page Test
          <Badge variant="outline">{testData.length} total items</Badge>
        </CardTitle>
        <div className="flex gap-2">
          <Button 
            variant={viewMode === "grid" ? "default" : "outline"}
            size="sm"
            onClick={() => setViewMode("grid")}
          >
            Grid View
          </Button>
          <Button 
            variant={viewMode === "list" ? "default" : "outline"}
            size="sm"
            onClick={() => setViewMode("list")}
          >
            List View
          </Button>
        </div>
      </CardHeader>
      
      <CardContent className="space-y-4">
        {/* Test grid */}
        <div className={
          viewMode === "grid" 
            ? "grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-2"
            : "space-y-1"
        }>
          {pagination.paginatedItems.map((item) => (
            <div 
              key={item.id}
              className={
                viewMode === "grid"
                  ? "p-2 border rounded text-center text-xs"
                  : "p-2 border rounded text-sm"
              }
            >
              {item.name}
            </div>
          ))}
        </div>

        {/* Pagination Controls */}
        <EnhancedPaginationControls
          currentPage={pagination.currentPage}
          totalPages={pagination.totalPages}
          onPageChange={pagination.goToPage}
          canGoPrevious={pagination.canGoPrevious}
          canGoNext={pagination.canGoNext}
          startIndex={pagination.startIndex}
          endIndex={pagination.endIndex}
          totalItems={pagination.totalItems}
          itemsPerPage={pagination.itemsPerPage}
          onItemsPerPageChange={pagination.setItemsPerPage}
          viewMode={viewMode}
          showItemsPerPageSelector={true}
          alwaysVisible={true}
        />
        
        {/* Debug info */}
        <div className="text-xs text-muted-foreground space-y-1 p-2 bg-muted/50 rounded">
          <div>Current Page: {pagination.currentPage}</div>
          <div>Items Per Page: {pagination.itemsPerPage}</div>
          <div>Total Pages: {pagination.totalPages}</div>
          <div>Showing: {pagination.startIndex}-{pagination.endIndex} of {pagination.totalItems}</div>
          <div>View Mode: {viewMode}</div>
        </div>
      </CardContent>
    </Card>
  );
};
