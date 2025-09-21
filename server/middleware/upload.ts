import multer from "multer";
import path from "path";
import fs from "fs";
import { Request } from "express";

// Extend Express Request to include files
declare global {
  namespace Express {
    interface Request {
      files?: any;
    }
  }
}

// Ensure uploads directory exists
const uploadsDir = path.join(process.cwd(), "uploads");
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}

// Configure multer for file uploads
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, uploadsDir);
  },
  filename: (req, file, cb) => {
    // Generate unique filename with timestamp and original extension
    const uniqueSuffix = Date.now() + "-" + Math.round(Math.random() * 1e9);
    const extension = path.extname(file.originalname);
    const basename = path.basename(file.originalname, extension);
    cb(null, `${basename}-${uniqueSuffix}${extension}`);
  },
});

// File filter to validate file types
const fileFilter = (req: Request, file: any, cb: multer.FileFilterCallback) => {
  const allowedMimes = [
    // Documents
    "application/pdf", // PDF
    "application/vnd.ms-excel", // XLS
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", // XLSX
    "application/msword", // DOC
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document", // DOCX
    "application/vnd.ms-powerpoint", // PPT
    "application/vnd.openxmlformats-officedocument.presentationml.presentation", // PPTX

    // Text and Data files
    "text/plain", // TXT
    "text/csv", // CSV
    "application/json", // JSON
    "text/xml", // XML
    "application/xml", // XML

    // CAD files
    "image/vnd.dwg", // DWG
    "application/dxf", // DXF
  ];

  console.log(
    "Uploading file:",
    file.originalname,
    "with MIME type:",
    file.mimetype,
  );

  if (allowedMimes.includes(file.mimetype)) {
    cb(null, true);
  } else {
    console.error(
      "Rejected file type:",
      file.mimetype,
      "for file:",
      file.originalname,
    );
    const error = new Error(
      `File type not supported. Only the following file types are allowed: PDF, DOC, DOCX, XLS, XLSX, PPT, PPTX, TXT, CSV, JSON, XML, DWG, DXF.`,
    ) as any;
    error.code = "UNSUPPORTED_FILE_TYPE";
    cb(error);
  }
};

// Configure multer
export const upload = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: 10 * 1024 * 1024, // 10MB limit
  },
});

// Error handler for multer
export const handleUploadError = (
  error: any,
  req: Request,
  res: any,
  next: any,
) => {
  if (error instanceof multer.MulterError) {
    if (error.code === "LIMIT_FILE_SIZE") {
      return res
        .status(400)
        .json({ error: "File too large. Maximum size is 10MB." });
    }
    if (error.code === "LIMIT_UNEXPECTED_FILE") {
      return res.status(400).json({ error: "Too many files." });
    }
  }

  if (
    error.message.includes("File type not supported") ||
    error.code === "UNSUPPORTED_FILE_TYPE"
  ) {
    return res.status(400).json({ error: error.message });
  }

  return res.status(500).json({ error: "File upload failed." });
};
