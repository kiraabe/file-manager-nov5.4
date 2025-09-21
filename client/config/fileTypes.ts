// Shared configuration for supported file types across the application
// This ensures consistency between client-side validation and server-side acceptance
// Supported categories: Documents (PDF, DOC, DOCX, XLS, XLSX, PPT, PPTX), Text & Data (TXT, CSV, JSON, XML), and CAD (DWG, DXF)

export const SUPPORTED_FILE_TYPES = {
  // Documents
  "application/pdf": [".pdf"],
  "application/vnd.ms-excel": [".xls"],
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": [".xlsx"],
  "application/msword": [".doc"],
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": [".docx"],
  "application/vnd.ms-powerpoint": [".ppt"],
  "application/vnd.openxmlformats-officedocument.presentationml.presentation": [".pptx"],

  // Text and Data files
  "text/plain": [".txt"],
  "text/csv": [".csv"],
  "application/json": [".json"],
  "text/xml": [".xml"],
  "application/xml": [".xml"],

  // CAD files
  "image/vnd.dwg": [".dwg"],
  "application/dxf": [".dxf"],
} as const;

// Maximum file size (10MB)
export const MAX_FILE_SIZE = 10 * 1024 * 1024;

// Get all supported file extensions
export const getSupportedExtensions = (): string[] => {
  return Object.values(SUPPORTED_FILE_TYPES).flat();
};

// Check if a file extension is supported
export const isExtensionSupported = (extension: string): boolean => {
  const normalizedExt = extension.toLowerCase().startsWith('.') 
    ? extension.toLowerCase() 
    : `.${extension.toLowerCase()}`;
  return getSupportedExtensions().includes(normalizedExt);
};

// Get file categories for UI display
export const getFileTypeCategories = () => [
  {
    category: "Documents",
    types: ["PDF", "DOC", "DOCX", "XLS", "XLSX", "PPT", "PPTX"],
  },
  {
    category: "Text & Data",
    types: ["TXT", "CSV", "JSON", "XML"],
  },
  {
    category: "CAD Files",
    types: ["DWG", "DXF"],
  },
];
