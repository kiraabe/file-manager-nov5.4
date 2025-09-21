import React from "react";
import { FileGrid } from "./FileGrid";

// Sample data for testing pagination
const generateSampleFiles = (count: number) => {
  const fileTypes = ["pdf", "docx", "xlsx", "pptx", "txt", "jpg", "png"];
  const fileNames = [
    "Project Report",
    "Meeting Notes",
    "Budget Analysis",
    "Design Mockup",
    "User Manual",
    "Technical Specification",
    "Marketing Plan",
    "Sales Data",
    "Product Roadmap",
    "Team Photo",
    "Company Logo",
    "Presentation Draft",
    "Financial Report",
    "Customer Feedback",
    "Training Material",
    "Policy Document",
    "Contract Template",
    "Invoice Sample",
    "Progress Update",
    "Final Proposal",
  ];

  return Array.from({ length: count }, (_, index) => {
    const fileType = fileTypes[index % fileTypes.length];
    const fileName = fileNames[index % fileNames.length];

    return {
      id: `demo-file-${index + 1}`,
      name: `${fileName} ${Math.floor(index / fileNames.length) + 1}.${fileType}`,
      type: "file" as const,
      size: Math.floor(Math.random() * 10000000) + 1000, // Random size between 1KB and 10MB
      modifiedAt: new Date(
        Date.now() - Math.random() * 30 * 24 * 60 * 60 * 1000,
      ), // Random date within last 30 days
      extension: fileType,
      mimeType: `application/${fileType}`,
    };
  });
};

interface PaginationDemoProps {
  itemCount?: number;
  itemsPerPage?: number;
}

export const PaginationDemo: React.FC<PaginationDemoProps> = ({
  itemCount = 45, // Default to 45 items to show 3 pages
  itemsPerPage = 18,
}) => {
  const sampleFiles = generateSampleFiles(itemCount);

  const handleItemClick = (item: any) => {
    console.log("Demo: Clicked item", item.name);
  };

  const handleAction = (item: any, action: string) => {
    console.log(`Demo: ${action} on`, item.name);
  };

  return (
    <div className="space-y-4">
      <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
        <h3 className="text-lg font-semibold text-blue-900 mb-2">
          Pagination Demo
        </h3>
        <p className="text-blue-800 text-sm">
          This demo shows {itemCount} sample files with pagination enabled. Each
          page displays {itemsPerPage} items in a 3×6 grid layout.
          {itemCount > itemsPerPage &&
            ` Total pages: ${Math.ceil(itemCount / itemsPerPage)}`}
        </p>
      </div>

      <FileGrid
        items={sampleFiles}
        onItemClick={handleItemClick}
        onRename={(item) => handleAction(item, "Rename")}
        onDownload={(item) => handleAction(item, "Download")}
        onShare={(item) => handleAction(item, "Share")}
        onDetails={(item) => handleAction(item, "Details")}
        enablePagination={true}
        itemsPerPage={itemsPerPage}
        isLoading={false}
      />
    </div>
  );
};
