import { Request, Response } from "express";
import { z } from "zod";
import multer from "multer";
import fs from "fs";
import path from "path";
import { Op } from "sequelize";
import jwt from "jsonwebtoken";
import {
  File,
  Folder,
  SharedFile,
  FileActivity,
  User,
  Notification,
} from "../db/connection";
import { getCurrentUser } from "../auth";
import { createNotification } from "./notifications";
import { getClientIP } from "../utils/activityLogger";
import { notificationTriggerService } from "../services/notificationTriggerService";

const JWT_SECRET = process.env.JWT_SECRET || "your-secret-key";

// Generate file-specific token for preview
export const handleGenerateFileToken = async (req: Request, res: Response) => {
  try {
    const user = getCurrentUser(req);
    if (!user) {
      return res.status(401).json({ error: "Not authenticated" });
    }

    const { id } = req.params;

    // Verify user has access to this file
    const file = await File.findOne({
      where: { id, user_id: user.id },
    });

    if (!file) {
      return res.status(404).json({ error: "File not found" });
    }

    // Generate token with file-specific information
    const token = jwt.sign(
      {
        userId: user.id,
        fileId: id,
        exp: Math.floor(Date.now() / 1000) + 60 * 60, // 1 hour expiry
      },
      JWT_SECRET,
    );

    res.json({ token, fileId: id });
  } catch (error) {
    console.error("Generate file token error:", error);
    res.status(500).json({ error: "Internal server error" });
  }
};

// Public file serving for office viewers
export const handlePublicFileView = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { token } = req.query;

    if (!token) {
      return res.status(401).json({ error: "Token required" });
    }

    // Verify token
    let user;
    try {
      const decoded = jwt.verify(token as string, JWT_SECRET) as {
        userId: string;
        fileId: string;
      };

      // Check if token is for this specific file
      if (decoded.fileId !== id) {
        return res.status(403).json({ error: "Token not valid for this file" });
      }

      user = await User.findByPk(decoded.userId);
      if (!user) {
        return res.status(401).json({ error: "User not found" });
      }
    } catch (error) {
      return res.status(401).json({ error: "Invalid token" });
    }

    // Find the file
    const file = await File.findOne({
      where: { id, user_id: user.id },
    });

    if (!file) {
      return res.status(404).json({ error: "File not found" });
    }

    let filePath = file.path;
    if (!filePath || !fs.existsSync(filePath)) {
      // Fallback to uploads directory
      let filename = file.path;
      if (filename?.includes("/")) {
        filename = filename.split("/").pop() || filename;
      }
      filePath = path.join(process.cwd(), "uploads", filename || "");
    }

    if (!fs.existsSync(filePath)) {
      return res.status(404).json({ error: "File not found on disk" });
    }

    // Set headers for office viewers
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "*");
    res.setHeader("Content-Type", file.type || "application/octet-stream");
    res.setHeader("Content-Disposition", `inline; filename="${file.name}"`);
    res.setHeader("X-Frame-Options", "ALLOWALL");
    res.setHeader("Content-Security-Policy", "");

    // Stream the file
    const fileStream = fs.createReadStream(filePath);
    fileStream.pipe(res);

    fileStream.on("error", (error: any) => {
      console.error("File stream error:", error);
      if (!res.headersSent) {
        res.status(500).json({ error: "Error streaming file" });
      }
    });
  } catch (error) {
    console.error("Public file view error:", error);
    if (!res.headersSent) {
      res.status(500).json({ error: "Internal server error" });
    }
  }
};

// Validation schemas
const createFileSchema = z.object({
  name: z.string().min(1),
  type: z.string().min(1),
  size: z.number().positive(),
  folder_id: z.string().nullable().optional(),
});

export const handleGetFiles = async (req: Request, res: Response) => {
  try {
    const user = getCurrentUser(req);
    if (!user) {
      return res.status(401).json({ error: "Not authenticated" });
    }

    const { folder_id } = req.query;

    let whereClause: any = { user_id: user.id };
    if (folder_id && folder_id !== "null") {
      whereClause.folder_id = folder_id;
    } else {
      whereClause.folder_id = null;
    }

    const files = await File.findAll({
      where: whereClause,
      order: [["created_at", "DESC"]],
    });

    const filesWithSharedCount = await Promise.all(
      files.map(async (file) => {
        const sharedCount = await SharedFile.count({
          where: { file_id: file.id },
        });

        return {
          id: file.id,
          name: file.name,
          type: "file" as const,
          size: file.size,
          modifiedAt: file.updated_at,
          created_at: file.created_at,
          sharedWith: sharedCount,
          mimeType: file.type,
        };
      }),
    );

    res.json({ files: filesWithSharedCount });
  } catch (error) {
    console.error("Get files error:", error);
    res.status(500).json({ error: "Internal server error" });
  }
};

export const handleFileUpload = async (req: Request, res: Response) => {
  try {
    const user = getCurrentUser(req);
    if (!user) {
      return res.status(401).json({ error: "Not authenticated" });
    }

    const files = req.files as multer.File[];
    if (!files || files.length === 0) {
      return res.status(400).json({ error: "No files uploaded" });
    }

    const { folder_id } = req.body;

    const uploadedFiles = [];

    for (const file of files) {
      // Check for duplicate file name in the same location
      const existingFile = await File.findOne({
        where: {
          name: file.originalname,
          folder_id: folder_id && folder_id !== "null" ? folder_id : null,
          user_id: user.id,
        },
      });

      if (existingFile) {
        return res.status(400).json({
          error: `File "${file.originalname}" already exists in this location`,
          duplicateFile: file.originalname,
        });
      }

      const newFile = await File.create({
        name: file.originalname,
        type: file.mimetype,
        size: file.size,
        folder_id: folder_id && folder_id !== "null" ? folder_id : null,
        user_id: user.id,
        path: file.path,
      });

      // Log upload activity with proper IP and user agent
      const { logActivity } = await import("../utils/activityLogger");
      await logActivity({
        req,
        fileId: newFile.id,
        userId: user.id,
        action: "uploaded",
        details: `Uploaded file "${newFile.name}" (${(newFile.size / 1024 / 1024).toFixed(2)}MB)`,
      });

      // Create notification for successful upload
      await notificationTriggerService.notifyFileUploaded(
        user.id,
        newFile.id,
        newFile.name,
        newFile.size
      );

      // Check storage usage and trigger warnings if needed
      await notificationTriggerService.checkAndNotifyStorageUsage(user.id);

      uploadedFiles.push({
        id: newFile.id,
        name: newFile.name,
        type: "file" as const,
        size: newFile.size,
        modifiedAt: newFile.created_at,
        sharedWith: 0,
      });
    }

    // Check storage usage after uploads
    const totalStorage =
      (await File.sum("size", {
        where: { user_id: user.id },
      })) || 0;

    const storageLimit = 10 * 1024 * 1024 * 1024; // 10GB
    const storageUsagePercent = (totalStorage / storageLimit) * 100;
    const storageUsedGB = (totalStorage / (1024 * 1024 * 1024)).toFixed(2);

    // Create storage warning notifications (only if not already notified recently)
    const recentStorageNotification = await Notification.findOne({
      where: {
        user_id: user.id,
        type: {
          [Op.in]: ["storage_full", "info"],
        },
        created_at: {
          [Op.gte]: new Date(Date.now() - 24 * 60 * 60 * 1000), // Last 24 hours
        },
      },
      order: [["created_at", "DESC"]],
    });

    if (!recentStorageNotification) {
      if (storageUsagePercent >= 95) {
        await createNotification(
          user.id,
          "storage_full",
          "Storage Critical",
          `Your storage is ${storageUsagePercent.toFixed(1)}% full (${storageUsedGB} GB of 10 GB). Immediate action required!`,
          "critical",
          undefined,
          user.id,
        );
      } else if (storageUsagePercent >= 85) {
        await createNotification(
          user.id,
          "storage_warning",
          "Storage Almost Full",
          `Your storage is ${storageUsagePercent.toFixed(1)}% full (${storageUsedGB} GB of 10 GB). Consider cleaning up files.`,
          "high",
          undefined,
          user.id,
        );
      } else if (storageUsagePercent >= 75) {
        await createNotification(
          user.id,
          "info",
          "Storage Warning",
          `Your storage is ${storageUsagePercent.toFixed(1)}% full (${storageUsedGB} GB of 10 GB). You're approaching your limit.`,
          "medium",
          undefined,
          user.id,
        );
      }
    }

    res.status(201).json({
      files: uploadedFiles,
      message: `Successfully uploaded ${files.length} file(s)`,
    });
  } catch (error) {
    console.error("File upload error:", error);
    res.status(500).json({ error: "File upload failed" });
  }
};

export const handleCreateFile = async (req: Request, res: Response) => {
  try {
    const user = getCurrentUser(req);
    if (!user) {
      return res.status(401).json({ error: "Not authenticated" });
    }

    const { name, type, size, folder_id } = createFileSchema.parse(req.body);

    const newFile = await File.create({
      name,
      type,
      size,
      folder_id: folder_id || null,
      user_id: user.id,
      path: `/uploads/placeholder-${Date.now()}-${name}`,
    });

    // Log upload activity with proper IP and user agent
    const { logActivity } = await import("../utils/activityLogger");
    await logActivity({
      req,
      fileId: newFile.id,
      userId: user.id,
      action: "uploaded",
      details: `Quick uploaded file "${newFile.name}" (${(newFile.size / 1024 / 1024).toFixed(2)}MB)`,
    });

    // Trigger real-time notification for file creation
    try {
      const { notificationTriggerService } = await import("../services/notificationTriggerService");
      await notificationTriggerService.notifyFileCreated(
        user.id,
        newFile.id,
        newFile.name,
        user.id
      );
    } catch (notifyError) {
      console.error('Failed to send file creation notification:', notifyError);
      // Don't fail the creation for notification errors
    }

    res.status(201).json({
      file: {
        id: newFile.id,
        name: newFile.name,
        type: "file" as const,
        size: newFile.size,
        modifiedAt: newFile.created_at,
        sharedWith: 0,
      },
      message: "File uploaded successfully",
    });
  } catch (error) {
    console.error("Create file error:", error);
    res.status(500).json({ error: "Internal server error" });
  }
};

export const handleDeleteFile = async (req: Request, res: Response) => {
  try {
    const user = getCurrentUser(req);
    if (!user) {
      return res.status(401).json({ error: "Not authenticated" });
    }

    const { id } = req.params;
    const file = await File.findOne({
      where: { id, user_id: user.id },
    });

    if (!file) {
      return res.status(404).json({ error: "File not found" });
    }

    const fileName = file.name;
    await file.destroy();

    // Log deletion activity with proper IP and user agent
    const { logActivity } = await import("../utils/activityLogger");
    await logActivity({
      req,
      fileId: file.id,
      userId: user.id,
      action: "deleted",
      details: `Deleted file "${fileName}"`,
    });

    res.json({ message: "File deleted successfully" });
  } catch (error) {
    console.error("Delete file error:", error);
    res.status(500).json({ error: "Internal server error" });
  }
};

export const handleGetFile = async (req: Request, res: Response) => {
  try {
    const user = getCurrentUser(req);
    if (!user) {
      return res.status(401).json({ error: "Not authenticated" });
    }

    const { id } = req.params;

    // Check if file belongs to user or is shared with user
    const file = await File.findOne({
      where: { id },
      include: [
        {
          model: User,
          as: "user",
        },
      ],
    });

    if (!file) {
      return res.status(404).json({ error: "File not found" });
    }

    // Check if user owns the file or it's shared with them
    const isOwner = file.user_id === user.id;
    const isSharedWithUser = !isOwner
      ? await SharedFile.findOne({
          where: { file_id: id, to_user_id: user.id },
        })
      : null;

    if (!isOwner && !isSharedWithUser) {
      return res.status(403).json({ error: "Access denied" });
    }

    // Return file metadata
    res.json({
      id: file.id,
      name: file.name,
      type: file.type,
      size: file.size,
      path: file.path,
      created_at: file.created_at,
      updated_at: file.updated_at,
      owner: file.user ? file.user.name : "Unknown",
    });
  } catch (error) {
    console.error("Get file error:", error);
    res.status(500).json({ error: "Internal server error" });
  }
};

export const handleViewFile = async (req: Request, res: Response) => {
  try {
    // Check for token in query params for iframe usage
    let user = getCurrentUser(req);

    if (!user && req.query.token) {
      // Verify token from query parameter for iframe preview
      const token = req.query.token as string;
      try {
        const decoded = jwt.verify(token, JWT_SECRET) as { userId: string };
        user = await User.findByPk(decoded.userId);
      } catch (error) {
        return res.status(401).json({ error: "Invalid token" });
      }
    }

    if (!user) {
      return res.status(401).json({ error: "Not authenticated" });
    }

    const { id } = req.params;

    // Check if file belongs to user or is shared with user
    const file = await File.findOne({
      where: { id },
      include: [
        {
          model: User,
          as: "user",
        },
      ],
    });

    if (!file) {
      return res.status(404).json({ error: "File not found" });
    }

    // Check if user owns the file or it's shared with them
    const isOwner = file.user_id === user.id;
    const isSharedWithUser = !isOwner
      ? await SharedFile.findOne({
          where: { file_id: id, to_user_id: user.id },
        })
      : null;

    if (!isOwner && !isSharedWithUser) {
      return res.status(403).json({ error: "Access denied" });
    }

    // Check if file exists on disk
    let filePath = file.path;

    // Handle cross-platform path issues - extract just the filename if path seems wrong
    if (
      filePath.includes("\\") ||
      filePath.includes("C:") ||
      !fs.existsSync(filePath)
    ) {
      // Extract just the filename from the Windows path
      let filename = filePath;
      // Handle Windows paths - split by both \ and / and get the last part
      if (filename.includes("\\")) {
        filename = filename.split("\\").pop() || filename;
      }
      if (filename.includes("/")) {
        filename = filename.split("/").pop() || filename;
      }
      filePath = path.join(process.cwd(), "uploads", filename);
    }

    // If path doesn't start with '/', it's relative to project root
    if (!path.isAbsolute(filePath)) {
      filePath = path.resolve(process.cwd(), filePath);
    }

    console.log("Trying to view file at path:", filePath);

    if (!fs.existsSync(filePath)) {
      console.log("File does not exist at:", filePath);
      return res
        .status(404)
        .json({ error: "File not found on disk", path: filePath });
    }

    // Log view activity with proper IP and user agent
    const { logActivity } = await import("../utils/activityLogger");
    await logActivity({
      req,
      fileId: id,
      userId: user.id,
      action: "viewed" as any, // Note: 'viewed' should be added to the action enum if needed
      details: `Viewed file: ${file.name}`,
    });

    // Set appropriate headers for inline viewing and iframe embedding
    res.setHeader("Content-Disposition", `inline; filename="${file.name}"`);
    res.setHeader("Content-Type", file.type || "application/octet-stream");
    res.setHeader("Content-Length", file.size);

    // Add CORS headers for Office viewers and iframe embedding
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");
    res.setHeader(
      "Access-Control-Allow-Headers",
      "Content-Type, Authorization",
    );
    res.setHeader("X-Frame-Options", "SAMEORIGIN");
    res.setHeader(
      "Content-Security-Policy",
      "frame-ancestors 'self' https://view.officeapps.live.com https://docs.google.com;",
    );
    res.setHeader("Cache-Control", "private, max-age=3600");
    res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");

    // For security, only allow certain file types to be viewed inline
    const allowedViewTypes = [
      "image/jpeg",
      "image/jpg",
      "image/png",
      "image/gif",
      "image/svg+xml",
      "application/pdf",
      "text/plain",
      "text/csv",
      "text/html",
      "application/json",
      "video/mp4",
      "video/webm",
      "audio/mpeg",
      "audio/wav",
      // Office document types
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document", // .docx
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", // .xlsx
      "application/vnd.openxmlformats-officedocument.presentationml.presentation", // .pptx
      "application/msword", // .doc
      "application/vnd.ms-excel", // .xls
      "application/vnd.ms-powerpoint", // .ppt
    ];

    if (!allowedViewTypes.includes(file.type)) {
      return res.status(400).json({
        error: "File type not supported for preview",
        supportedTypes: allowedViewTypes,
      });
    }

    // Stream the file for viewing
    const fileStream = fs.createReadStream(filePath);
    fileStream.pipe(res);

    fileStream.on("error", (error: any) => {
      console.error("File stream error:", error);
      if (!res.headersSent) {
        res.status(500).json({ error: "Error streaming file" });
      }
    });
  } catch (error) {
    console.error("View file error:", error);
    if (!res.headersSent) {
      res.status(500).json({ error: "Internal server error" });
    }
  }
};

export const handleUpdateFile = async (req: Request, res: Response) => {
  try {
    const user = getCurrentUser(req);
    if (!user) {
      return res.status(401).json({ error: "Not authenticated" });
    }

    const { id } = req.params;
    const { name } = req.body;

    if (!name || name.trim() === "") {
      return res.status(400).json({ error: "File name is required" });
    }

    // Find the file
    const file = await File.findOne({
      where: { id, user_id: user.id },
    });

    if (!file) {
      return res.status(404).json({ error: "File not found" });
    }

    // Check if a file with the new name already exists in the same folder
    const existingFile = await File.findOne({
      where: {
        folder_id: file.folder_id,
        name: name.trim(),
        user_id: user.id,
        id: { [Op.ne]: id }, // Exclude current file
      },
    });

    if (existingFile) {
      return res.status(400).json({
        error: "A file with this name already exists in this location",
      });
    }

    const originalName = file.name;

    // Update file name
    await file.update({
      name: name.trim(),
    });

    // Log rename activity with proper IP and user agent
    const { logActivity } = await import("../utils/activityLogger");
    await logActivity({
      req,
      fileId: file.id,
      userId: user.id,
      action: "renamed",
      details: `Renamed file from "${originalName}" to "${name.trim()}"`,
    });

    // Create notification for successful file rename
    await createNotification(
      user.id,
      "system",
      "File Renamed",
      `File "${originalName}" renamed to "${name.trim()}"`,
      "info",
      file.id,
      user.id
    );

    res.json({
      message: "File renamed successfully",
      file: {
        id: file.id,
        name: file.name,
      },
    });
  } catch (error) {
    console.error("Update file error:", error);
    res.status(500).json({ error: "Internal server error" });
  }
};

export const handleCheckFileAvailability = async (req: Request, res: Response) => {
  try {
    console.log(`File availability check requested for file ID: ${req.params.id}`);

    const user = getCurrentUser(req);
    if (!user) {
      return res.status(401).json({ error: "Not authenticated" });
    }

    console.log(`File availability check by user: ${user.email} (ID: ${user.id})`);

    const { id } = req.params;

    // Validate file ID format
    if (!id || typeof id !== 'string' || id.length < 10) {
      return res.status(400).json({ error: "Invalid file ID" });
    }

    // Check if file exists in database
    const file = await File.findOne({
      where: { id },
      include: [
        {
          model: User,
          as: "user",
          attributes: ['id', 'name', 'email']
        },
      ],
    });

    if (!file) {
      return res.status(404).json({
        available: false,
        error: "File not found",
        reason: "File does not exist in database"
      });
    }

    // Check if user owns the file or it's shared with them
    const isOwner = file.user_id === user.id;
    let isSharedWithUser = null;

    if (!isOwner) {
      isSharedWithUser = await SharedFile.findOne({
        where: { file_id: id, to_user_id: user.id },
      });
    }

    if (!isOwner && !isSharedWithUser) {
      return res.status(403).json({
        available: false,
        error: "Access denied",
        reason: "You do not have permission to access this file"
      });
    }

    // Check if file exists on disk using the same logic as download
    let filePath = file.path;
    console.log(`File availability check: Starting with file.path = "${filePath}" for file "${file.name}"`);

    if (!filePath) {
      console.log(`File path is null/undefined for file ID ${id}: ${file.name}. Attempting to reconstruct path...`);

      // Try to reconstruct the file path using the filename
      const filename = file.name;

      // Handle cases where filename might have path separators
      const cleanFilename = filename.includes('/') ? filename.split('/').pop() :
                           filename.includes('\\') ? filename.split('\\').pop() : filename;

      const uploadDirs = [
        path.join(process.cwd(), "uploads"),

        "/opt/render/project/src/uploads"
      ];

      let foundPath = null;
      for (const uploadDir of uploadDirs) {
        // Try both original filename and cleaned filename
        const testPaths = [
          path.join(uploadDir, filename),
          path.join(uploadDir, cleanFilename || filename)
        ];

        for (const testPath of testPaths) {
          console.log(`Checking for file at: ${testPath}`);
          if (fs.existsSync(testPath)) {
            foundPath = testPath;
            console.log(`Found file at: ${foundPath}`);
            break;
          }
        }

        if (foundPath) break;
      }

      if (foundPath) {
        filePath = foundPath;
        console.log(`Successfully reconstructed file path: ${filePath}`);
      } else {
        console.error(`Could not find file "${file.name}" in any upload directory`);
        console.error(`Searched directories:`, uploadDirs);
        return res.json({
          available: false,
          error: "File not found on storage",
          reason: "File has been removed or moved from storage location"
        });
      }
    }

    // Handle cross-platform path issues - extract just the filename if path seems wrong
    if (
      filePath.includes("\\") ||
      filePath.includes("C:") ||
      !fs.existsSync(filePath)
    ) {
      console.log(`Cross-platform path issue detected for "${filePath}". Attempting to fix...`);

      // Extract just the filename from the Windows path
      let filename = filePath;
      // Handle Windows paths - split by both \ and / and get the last part
      if (filename.includes("\\")) {
        filename = filename.split("\\").pop() || filename;
      }
      if (filename.includes("/")) {
        filename = filename.split("/").pop() || filename;
      }

      // Try different upload directory paths based on environment
      const uploadDirs = [
        path.join(process.cwd(), "uploads"),

        "/opt/render/project/src/uploads"
      ];

      let foundPath = null;
      for (const uploadDir of uploadDirs) {
        const testPath = path.join(uploadDir, filename);
        console.log(`Testing cross-platform path: ${testPath}`);
        if (fs.existsSync(testPath)) {
          foundPath = testPath;
          console.log(`Found file at cross-platform path: ${foundPath}`);
          break;
        }
      }

      if (foundPath) {
        filePath = foundPath;
      } else {
        filePath = path.join(process.cwd(), "uploads", filename);
        console.log(`Fallback to default path: ${filePath}`);
      }
    }

    // If path doesn't start with '/', it's relative to project root
    if (!path.isAbsolute(filePath)) {
      filePath = path.resolve(process.cwd(), filePath);
      console.log(`Resolved relative path to absolute: ${filePath}`);
    }

    console.log("Checking final file path:", filePath);

    if (!fs.existsSync(filePath)) {
      console.log("File does not exist at:", filePath);

      // Try to list the upload directory to see what files are actually there
      try {
        const uploadDir = path.join(process.cwd(), "uploads");
        const actualFiles = fs.readdirSync(uploadDir);
        console.log(`Files actually in uploads directory:`, actualFiles);
        console.log(`Looking for file with name pattern: ${file.name}`);

        // Try to find file with similar name pattern
        const possibleMatches = actualFiles.filter(f =>
          f.includes(file.name.split('.')[0]) ||
          f.includes(file.name.replace(/[^a-zA-Z0-9._-]/g, ''))
        );
        console.log(`Possible matches:`, possibleMatches);
      } catch (dirError) {
        console.log(`Could not read uploads directory:`, dirError);
      }

      return res.json({
        available: false,
        error: "File not found on storage",
        reason: "File has been removed or moved from storage location"
      });
    }

    // File is available
    console.log(`File availability check successful for ${file.name} at ${filePath}`);
    return res.json({
      available: true,
      file: {
        id: file.id,
        name: file.name,
        size: file.size,
        type: file.type,
        path: filePath
      }
    });

  } catch (error) {
    console.error("Error checking file availability:", error);
    return res.status(500).json({
      available: false,
      error: "Internal server error",
      reason: "Server error occurred while checking file availability"
    });
  }
};

export const handleDownloadFile = async (req: Request, res: Response) => {
  try {
    console.log(`Download request received for file ID: ${req.params.id}`);

    const user = getCurrentUser(req);
    if (!user) {
      // Log unauthorized access attempt
      console.warn(`Unauthorized download attempt for file ${req.params.id} from IP: ${getClientIP(req)}`);
      return res.status(401).json({ error: "Not authenticated" });
    }

    console.log(`Download request by user: ${user.email} (ID: ${user.id})`);

    const { id } = req.params;
    const userAgent = req.get('User-Agent') || 'Unknown';
    const ipAddress = getClientIP(req);

    // Validate file ID format
    if (!id || typeof id !== 'string' || id.length < 10) {
      console.warn(`Invalid file ID format in download request: ${id} from user ${user.email}`);
      return res.status(400).json({ error: "Invalid file ID" });
    }

    // Check if file belongs to user or is shared with user
    const file = await File.findOne({
      where: { id },
      include: [
        {
          model: User,
          as: "user",
          attributes: ['id', 'name', 'email']
        },
      ],
    });

    if (!file) {
      // Log file not found attempt
      console.warn(`File not found for download: ${id} requested by ${user.email}`);
      return res.status(404).json({ error: "File not found" });
    }

    // Check if user owns the file or it's shared with them
    const isOwner = file.user_id === user.id;
    let isSharedWithUser = null;
    let shareDetails = null;

    if (!isOwner) {
      isSharedWithUser = await SharedFile.findOne({
        where: { file_id: id, to_user_id: user.id },
        include: [
          {
            model: User,
            as: "fromUser",
            attributes: ['name', 'email']
          }
        ]
      });
      shareDetails = isSharedWithUser;
    }

    if (!isOwner && !isSharedWithUser) {
      // Log unauthorized access attempt with details
      console.warn(`Unauthorized download attempt: File ${file.name} (${id}) by user ${user.email} (${user.id}). File owner: ${file.user?.email}`);

      // Create security audit log with proper activity logger
      const { logActivity } = await import("../utils/activityLogger");
      await logActivity({
        req,
        fileId: id,
        userId: user.id,
        action: "unauthorized_access_attempt" as any,
        details: `Attempted to download file "${file.name}" without permission. Owner: ${file.user?.email}`,
      });

      return res.status(403).json({
        error: "Access denied",
        details: "You do not have permission to download this file"
      });
    }

    // Check if file exists on disk and validate file integrity
    let filePath = file.path;

    if (!filePath) {
      console.warn(`File path is null/undefined for file ID ${id}: ${file.name}. Attempting to reconstruct path...`);

      // Try to reconstruct the file path using the filename
      const filename = file.name;

      // Handle cases where filename might have path separators
      const cleanFilename = filename.includes('/') ? filename.split('/').pop() :
                           filename.includes('\\') ? filename.split('\\').pop() : filename;

      const uploadDirs = [
        path.join(process.cwd(), "uploads"),

        "/opt/render/project/src/uploads"
      ];

      let foundPath = null;
      for (const uploadDir of uploadDirs) {
        // Try both original filename and cleaned filename
        const testPaths = [
          path.join(uploadDir, filename),
          path.join(uploadDir, cleanFilename || filename)
        ];

        for (const testPath of testPaths) {
          console.log(`Checking for file at: ${testPath}`);
          if (fs.existsSync(testPath)) {
            foundPath = testPath;
            console.log(`Found file at: ${foundPath}`);
            break;
          }
        }

        if (foundPath) break;
      }

      if (foundPath) {
        filePath = foundPath;
        console.log(`Successfully reconstructed file path: ${filePath}`);

        // Optionally update the database record with the correct path
        try {
          await file.update({ path: filePath });
          console.log(`Updated database record with correct file path for file ID: ${id}`);
        } catch (updateError) {
          console.warn(`Failed to update file path in database:`, updateError);
          // Continue with download even if update fails
        }
      } else {
        console.error(`Could not find file "${file.name}" in any upload directory`);
        console.error(`Searched directories:`, uploadDirs);
        console.error(`File details:`, {
          id: file.id,
          name: file.name,
          originalPath: file.path,
          userId: file.user_id,
          createdAt: file.created_at
        });

        return res.status(404).json({
          error: "File not found on storage",
          details: process.env.NODE_ENV === 'development'
            ? `File "${file.name}" could not be located in upload directories: ${uploadDirs.join(', ')}`
            : "The file could not be located in the server storage"
        });
      }
    }

    // Handle cross-platform path issues - extract just the filename if path seems wrong
    if (
      filePath.includes("\\") ||
      filePath.includes("C:") ||
      !fs.existsSync(filePath)
    ) {
      // Extract just the filename from the Windows path
      let filename = filePath;
      // Handle Windows paths - split by both \ and / and get the last part
      if (filename.includes("\\")) {
        filename = filename.split("\\").pop() || filename;
      }
      if (filename.includes("/")) {
        filename = filename.split("/").pop() || filename;
      }

      // Try different upload directory paths based on environment
      const uploadDirs = [
        path.join(process.cwd(), "uploads"),

        "/opt/render/project/src/uploads"
      ];

      let foundPath = null;
      for (const uploadDir of uploadDirs) {
        const testPath = path.join(uploadDir, filename);
        if (fs.existsSync(testPath)) {
          foundPath = testPath;
          break;
        }
      }

      if (foundPath) {
        filePath = foundPath;
      } else {
        filePath = path.join(process.cwd(), "uploads", filename);
      }
    }

    // If path doesn't start with '/', it's relative to project root
    if (!path.isAbsolute(filePath)) {
      filePath = path.resolve(process.cwd(), filePath);
    }

    console.log(`Download request: File "${file.name}" (${id}) by ${user.email}. Path: ${filePath}`);

    if (!fs.existsSync(filePath)) {
      console.error(`File not found on disk: ${filePath} for file ID ${id}`);

      // Log missing file issue with proper activity logger
      const { logActivity } = await import("../utils/activityLogger");
      await logActivity({
        req,
        fileId: id,
        userId: user.id,
        action: "download_failed" as any,
        details: `File not found on disk: ${filePath}`,
      });

      return res.status(404).json({
        error: "File not found on storage",
        details: "The file appears to be missing from the server storage"
      });
    }

    // Validate file size and basic integrity
    const stats = fs.statSync(filePath);
    if (stats.size === 0) {
      console.warn(`Empty file detected: ${filePath} for file ID ${id}`);
      return res.status(422).json({
        error: "File is empty",
        details: "The file appears to be corrupted or empty"
      });
    }

    // Log download activity with proper IP and user agent
    const { logActivity } = await import("../utils/activityLogger");
    await logActivity({
      req,
      fileId: id,
      userId: user.id,
      action: "downloaded",
      details: JSON.stringify({
        fileName: file.name,
        fileSize: stats.size,
        isOwner: isOwner,
        sharedBy: shareDetails?.fromUser?.email || null,
        downloadTime: new Date().toISOString()
      })
    });

    // Create notification for file owner if it's a shared file download
    if (!isOwner && shareDetails) {
      await createNotification(
        file.user_id,
        "system",
        "Shared File Downloaded",
        `${user.name} downloaded your shared file "${file.name}"`,
        "info",
        id,
        user.id
      );
    }

    // Set security headers
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Content-Security-Policy', "default-src 'none'");

    // Set proper content disposition with original filename
    const safeFileName = file.name.replace(/[^\w\s.-]/g, '');
    res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(safeFileName)}`);

    console.log(`Starting download: "${file.name}" for user ${user.email}`);

    // Use Express's built-in download method with enhanced error handling
    res.download(filePath, file.name, (err) => {
      if (err) {
        console.error(`Download error for file ${id}:`, err);

        // Log download error with proper activity logger
        (async () => {
          try {
            const { logActivity } = await import("../utils/activityLogger");
            await logActivity({
              req,
              fileId: id,
              userId: user.id,
              action: "download_error" as any,
              details: `Download failed: ${err.message}`,
            });
          } catch (logErr) {
            console.error('Failed to log download error:', logErr);
          }
        })();

        if (!res.headersSent) {
          res.status(500).json({
            error: "Error downloading file",
            details: "An error occurred while preparing the file for download"
          });
        }
      } else {
        console.log(`Download completed: "${file.name}" for user ${user.email}`);
      }
    });
  } catch (error) {
    console.error("Download file error:", error);

    // Log detailed error information
    if (error instanceof Error) {
      console.error("Error details:", {
        message: error.message,
        stack: error.stack,
        name: error.name
      });
    }

    if (!res.headersSent) {
      res.status(500).json({
        error: "Internal server error",
        details: process.env.NODE_ENV === 'development'
          ? `Error: ${error instanceof Error ? error.message : 'Unknown error'}`
          : "An unexpected error occurred while processing your download request"
      });
    }
  }
};

const shareFileSchema = z.object({
  userIds: z.array(z.string().uuid()),
  message: z.string().optional(),
});

const moveFileSchema = z.object({
  target_folder_id: z.string().uuid().nullable(),
});

const copyFileSchema = z.object({
  target_folder_id: z.string().uuid().nullable(),
  new_name: z.string().optional(),
});

const batchOperationSchema = z.object({
  file_ids: z.array(z.string().uuid()),
  folder_ids: z.array(z.string().uuid()).optional(),
  target_folder_id: z.string().uuid().nullable(),
  operation: z.enum(["move", "copy"]),
});

export const handleMoveFile = async (req: Request, res: Response) => {
  try {
    const user = getCurrentUser(req);
    if (!user) {
      return res.status(401).json({ error: "Not authenticated" });
    }

    const { id: fileId } = req.params;
    const { target_folder_id } = moveFileSchema.parse(req.body);

    // Check if file exists and belongs to user
    const file = await File.findOne({
      where: { id: fileId, user_id: user.id },
    });

    if (!file) {
      return res.status(404).json({ error: "File not found" });
    }

    // If moving to a folder, verify the folder exists and belongs to user
    if (target_folder_id) {
      const targetFolder = await Folder.findOne({
        where: { id: target_folder_id, user_id: user.id },
      });

      if (!targetFolder) {
        return res.status(404).json({ error: "Target folder not found" });
      }
    }

    // Update file's folder_id
    await file.update({
      folder_id: target_folder_id,
    });

    // Log file activity with proper IP and user agent
    const { logActivity } = await import("../utils/activityLogger");
    await logActivity({
      req,
      fileId: fileId,
      userId: user.id,
      action: "moved" as any,
      details: `Moved file: ${file.name} to ${targetFolder ? targetFolder.name : "root"}`,
    });

    res.json({
      message: target_folder_id
        ? "File moved to folder successfully"
        : "File moved to root successfully",
    });
  } catch (error) {
    console.error("Move file error:", error);
    res.status(500).json({ error: "Internal server error" });
  }
};

export const handleCopyFile = async (req: Request, res: Response) => {
  try {
    const user = getCurrentUser(req);
    if (!user) {
      return res.status(401).json({ error: "Not authenticated" });
    }

    const { id: fileId } = req.params;
    const { target_folder_id, new_name } = copyFileSchema.parse(req.body);

    // Check if file exists and belongs to user
    const originalFile = await File.findOne({
      where: { id: fileId, user_id: user.id },
    });

    if (!originalFile) {
      return res.status(404).json({ error: "File not found" });
    }

    // If copying to a folder, verify the folder exists and belongs to user
    if (target_folder_id) {
      const targetFolder = await Folder.findOne({
        where: { id: target_folder_id, user_id: user.id },
      });

      if (!targetFolder) {
        return res.status(404).json({ error: "Target folder not found" });
      }
    }

    // Generate new filename if not provided
    const fileName = new_name || `Copy of ${originalFile.name}`;

    // Check for filename conflicts
    const existingFile = await File.findOne({
      where: {
        name: fileName,
        folder_id: target_folder_id,
        user_id: user.id,
      },
    });

    if (existingFile) {
      return res.status(400).json({
        error: `File "${fileName}" already exists in this location`,
        duplicateFile: fileName,
      });
    }

    // Copy the file (create new record)
    const copiedFile = await File.create({
      name: fileName,
      type: originalFile.type,
      size: originalFile.size,
      user_id: user.id,
      folder_id: target_folder_id,
      path: originalFile.path, // Same physical file
    });

    // Log file activity with proper IP and user agent
    const { logActivity } = await import("../utils/activityLogger");
    await logActivity({
      req,
      fileId: copiedFile.id,
      userId: user.id,
      action: "copied" as any,
      details: `Copied file: ${originalFile.name} as ${fileName}`,
    });

    res.json({
      message: `File copied successfully as "${fileName}"`,
      file: copiedFile,
    });
  } catch (error) {
    console.error("Copy file error:", error);
    res.status(500).json({ error: "Internal server error" });
  }
};

export const handleBatchFileOperation = async (req: Request, res: Response) => {
  try {
    const user = getCurrentUser(req);
    if (!user) {
      return res.status(401).json({ error: "Not authenticated" });
    }

    const {
      file_ids,
      folder_ids = [],
      target_folder_id,
      operation,
    } = batchOperationSchema.parse(req.body);

    // Verify target folder if specified
    if (target_folder_id) {
      const targetFolder = await Folder.findOne({
        where: { id: target_folder_id, user_id: user.id },
      });

      if (!targetFolder) {
        return res.status(404).json({ error: "Target folder not found" });
      }
    }

    const results: any[] = [];
    let successCount = 0;
    let errorCount = 0;

    // Handle files
    for (const fileId of file_ids) {
      try {
        const file = await File.findOne({
          where: { id: fileId, user_id: user.id },
        });

        if (!file) {
          results.push({ id: fileId, error: "File not found" });
          errorCount++;
          continue;
        }

        if (operation === "move") {
          await file.update({ folder_id: target_folder_id });
          const { logActivity } = await import("../utils/activityLogger");
          await logActivity({
            req,
            fileId: fileId,
            userId: user.id,
            action: "moved" as any,
            details: `Bulk moved file: ${file.name}`,
          });
        } else if (operation === "copy") {
          // Generate unique name for copy
          let copyName = `Copy of ${file.name}`;
          let counter = 1;

          while (
            await File.findOne({
              where: {
                name: copyName,
                folder_id: target_folder_id,
                user_id: user.id,
              },
            })
          ) {
            copyName = `Copy (${counter}) of ${file.name}`;
            counter++;
          }

          const copiedFile = await File.create({
            name: copyName,
            type: file.type,
            size: file.size,
            user_id: user.id,
            folder_id: target_folder_id,
            path: file.path,
          });

          const { logActivity } = await import("../utils/activityLogger");
          await logActivity({
            req,
            fileId: copiedFile.id,
            userId: user.id,
            action: "copied" as any,
            details: `Bulk copied file: ${file.name} as ${copiedFile.name}`,
          });
        }

        results.push({ id: fileId, success: true });
        successCount++;
      } catch (error) {
        console.error(`Error processing file ${fileId}:`, error);
        results.push({ id: fileId, error: "Processing failed" });
        errorCount++;
      }
    }

    // Handle folders (similar logic for folders)
    for (const folderId of folder_ids) {
      try {
        const folder = await Folder.findOne({
          where: { id: folderId, user_id: user.id },
        });

        if (!folder) {
          results.push({ id: folderId, error: "Folder not found" });
          errorCount++;
          continue;
        }

        // Prevent moving folder into itself or its descendants
        if (operation === "move" && target_folder_id === folderId) {
          results.push({
            id: folderId,
            error: "Cannot move folder into itself",
          });
          errorCount++;
          continue;
        }

        if (operation === "move") {
          await folder.update({ parent_id: target_folder_id });
        } else if (operation === "copy") {
          // Generate unique name for copy
          let copyName = `Copy of ${folder.name}`;
          let counter = 1;

          while (
            await Folder.findOne({
              where: {
                name: copyName,
                parent_id: target_folder_id,
                user_id: user.id,
              },
            })
          ) {
            copyName = `Copy (${counter}) of ${folder.name}`;
            counter++;
          }

          await Folder.create({
            name: copyName,
            user_id: user.id,
            parent_id: target_folder_id,
          });
        }

        results.push({ id: folderId, success: true });
        successCount++;
      } catch (error) {
        console.error(`Error processing folder ${folderId}:`, error);
        results.push({ id: folderId, error: "Processing failed" });
        errorCount++;
      }
    }

    res.json({
      message: `${operation} operation completed: ${successCount} succeeded, ${errorCount} failed`,
      results,
      successCount,
      errorCount,
    });
  } catch (error) {
    console.error("Batch operation error:", error);
    res.status(500).json({ error: "Internal server error" });
  }
};

export const handleShareFile = async (req: Request, res: Response) => {
  try {
    const user = getCurrentUser(req);
    if (!user) {
      return res.status(401).json({ error: "Not authenticated" });
    }

    const { id: fileId } = req.params;

    // Add debugging for the request body
    console.log('Share file request body:', req.body);
    console.log('Share file userIds:', req.body.userIds);

    // Validate the request body with better error handling
    const validationResult = shareFileSchema.safeParse(req.body);
    if (!validationResult.success) {
      console.error('Validation failed:', validationResult.error);
      return res.status(400).json({
        error: "Invalid request data",
        details: validationResult.error.issues.map(issue => ({
          field: issue.path.join('.'),
          message: issue.message
        }))
      });
    }

    const { userIds, message } = validationResult.data;

    // Check if file exists and user has access (owns it or it's shared with them)
    const file = await File.findOne({
      where: { id: fileId },
      include: [
        {
          model: User,
          as: "user",
        },
      ],
    });

    if (!file) {
      return res.status(404).json({ error: "File not found" });
    }

    // Check if user owns the file or it's shared with them
    const isOwner = file.user_id === user.id;
    const isSharedWithUser = !isOwner
      ? await SharedFile.findOne({
          where: { file_id: fileId, to_user_id: user.id },
        })
      : null;

    if (!isOwner && !isSharedWithUser) {
      return res.status(403).json({
        error: "Access denied - you don't have permission to share this file",
      });
    }

    // Verify target users exist
    const targetUsers = await User.findAll({
      where: { id: userIds },
    });

    if (targetUsers.length !== userIds.length) {
      return res.status(400).json({ error: "One or more users not found" });
    }

    // Create shared file records
    const sharedFiles = [];
    for (const userId of userIds) {
      // Check if already shared with this user
      const existingShare = await SharedFile.findOne({
        where: { file_id: fileId, from_user_id: user.id, to_user_id: userId },
      });

      if (!existingShare) {
        const sharedFile = await SharedFile.create({
          file_id: fileId,
          from_user_id: user.id,
          to_user_id: userId,
          message: message || null,
        });
        sharedFiles.push(sharedFile);

        // Log sharing activity with proper IP and user agent
        const { logActivity } = await import("../utils/activityLogger");
        await logActivity({
          req,
          fileId: fileId,
          userId: user.id,
          action: "shared",
          details: `Shared file with user ID: ${userId}`,
        });

        // Create notification for the recipient
        await notificationTriggerService.notifyFileReceived(
          user.id,    // from user
          userId,     // to user
          fileId,
          file.name,
          permission
        );
      }
    }

    // Create confirmation notification for the sharer
    if (sharedFiles.length > 0) {
      const targetUserNames = targetUsers
        .filter((u) => userIds.includes(u.id))
        .map((u) => u.name)
        .join(", ");

      // Notify the sharer about successful sharing
      await notificationTriggerService.notifyFileShared(
        user.id,
        userIds[0], // First recipient (for single sharing)
        fileId,
        file.name,
        permission
      );
    }

    res.json({
      message: `File shared with ${sharedFiles.length} user(s)`,
      sharedWith: sharedFiles.length,
    });
  } catch (error) {
    console.error("Share file error:", error);
    res.status(500).json({ error: "Internal server error" });
  }
};

export const handleGetSharedFiles = async (req: Request, res: Response) => {
  try {
    const user = getCurrentUser(req);
    if (!user) {
      return res.status(401).json({ error: "Not authenticated" });
    }

    // Get files shared with the current user
    const sharedWithMe = await SharedFile.findAll({
      where: { to_user_id: user.id },
      include: [
        {
          model: File,
          as: "file",
          include: [
            {
              model: User,
              as: "user",
              attributes: ["id", "name"],
            },
          ],
        },
      ],
      order: [["shared_at", "DESC"]],
    });

    // Get files shared by the current user
    const sharedByMe = await SharedFile.findAll({
      where: { from_user_id: user.id },
      include: [
        {
          model: File,
          as: "file",
        },
        {
          model: User,
          as: "toUser",
          attributes: ["id", "name"],
        },
      ],
      order: [["shared_at", "DESC"]],
    });

    // Format files shared with me
    const sharedWithMeFormatted = sharedWithMe.map((share: any) => ({
      id: share.file.id,
      name: share.file.name,
      type: "file" as const,
      size: share.file.size,
      modifiedAt: share.file.updated_at,
      sharedAt: share.shared_at,
      sharedBy: share.file.user.name,
      message: share.message,
    }));

    // Format files shared by me - group by file
    const sharedByMeGrouped = sharedByMe.reduce((acc: any, share: any) => {
      const fileId = share.file.id;
      if (!acc[fileId]) {
        acc[fileId] = {
          id: share.file.id,
          name: share.file.name,
          type: "file" as const,
          size: share.file.size,
          modifiedAt: share.file.updated_at,
          sharedWith: 0,
          sharedWithUsers: [],
        };
      }
      acc[fileId].sharedWith += 1;
      acc[fileId].sharedWithUsers.push(share.toUser.name);
      return acc;
    }, {});

    const sharedByMeFormatted = Object.values(sharedByMeGrouped);

    res.json({
      sharedWithMe: sharedWithMeFormatted,
      sharedByMe: sharedByMeFormatted,
    });
  } catch (error) {
    console.error("Get shared files error:", error);
    res.status(500).json({ error: "Internal server error" });
  }
};
