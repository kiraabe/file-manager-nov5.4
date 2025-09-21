import { Request, Response } from "express";
import { z } from "zod";
import { Op } from "sequelize";
import { Folder, File, sequelize } from "../db/connection";
import { getCurrentUser } from "../auth";
import { notificationTriggerService } from "../services/notificationTriggerService";

// Validation schemas
const createFolderSchema = z.object({
  name: z.string().min(1),
  parent_id: z.string().nullable().optional(),
});

const updateFolderSchema = z.object({
  name: z.string().min(1).optional(),
  parent_id: z.string().nullable().optional(),
  path: z.string().optional(),
  full_path: z.string().optional(),
});

export const handleGetFolders = async (req: Request, res: Response) => {
  try {
    const user = getCurrentUser(req);
    if (!user) {
      return res.status(401).json({ error: "Not authenticated" });
    }

    const { parent_id } = req.query;

    let whereClause: any = { user_id: user.id };
    if (parent_id === "null" || parent_id === undefined) {
      whereClause.parent_id = null;
    } else {
      whereClause.parent_id = parent_id;
    }

    const folders = await Folder.findAll({
      where: whereClause,
      order: [["name", "ASC"]],
    });

    // Use aggregation queries to avoid N+1 problem
    const foldersWithCounts = await Promise.race([
      (async () => {
        const folderIds = folders.map((f) => f.id);

        // Get file counts for all folders in one query
        const fileCounts = await File.findAll({
          attributes: [
            "folder_id",
            [sequelize.fn("COUNT", sequelize.col("id")), "count"],
          ],
          where: { folder_id: folderIds },
          group: ["folder_id"],
          raw: true,
        });

        // Get subfolder counts for all folders in one query
        const subfolderCounts = await Folder.findAll({
          attributes: [
            "parent_id",
            [sequelize.fn("COUNT", sequelize.col("id")), "count"],
          ],
          where: {
            parent_id: folderIds,
            user_id: user.id,
          },
          group: ["parent_id"],
          raw: true,
        });

        // Create maps for fast lookup
        const fileCountMap = new Map();
        fileCounts.forEach((item: any) => {
          fileCountMap.set(item.folder_id, parseInt(item.count) || 0);
        });

        const subfolderCountMap = new Map();
        subfolderCounts.forEach((item: any) => {
          subfolderCountMap.set(item.parent_id, parseInt(item.count) || 0);
        });

        // Map folders with their counts
        return folders.map((folder) => ({
          id: folder.id,
          name: folder.name,
          type: "folder" as const,
          modifiedAt: folder.updated_at,
          created_at: folder.created_at,
          fileCount: fileCountMap.get(folder.id) || 0,
          subfolderCount: subfolderCountMap.get(folder.id) || 0,
        }));
      })(),
      new Promise((_, reject) =>
        setTimeout(() => reject(new Error("Folder count timeout")), 3000),
      ),
    ]);

    res.json({ folders: foldersWithCounts });
  } catch (error) {
    console.error("Get folders error:", error);
    res.status(500).json({ error: "Internal server error" });
  }
};

export const handleCreateFolder = async (req: Request, res: Response) => {
  try {
    console.log("=== CREATE FOLDER REQUEST ===");
    console.log("Request body:", JSON.stringify(req.body, null, 2));

    const user = getCurrentUser(req);
    if (!user) {
      console.log("Authentication failed - no user");
      return res.status(401).json({ error: "Not authenticated" });
    }

    console.log("User authenticated:", { id: user.id, name: user.name });

    const { name, parent_id } = createFolderSchema.parse(req.body);
    console.log("Parsed data:", { name, parent_id });

    // If parent_id is provided, check if user owns the parent folder
    let parentFolder = null;
    if (parent_id) {
      console.log("Looking for parent folder:", parent_id);
      parentFolder = await Folder.findOne({
        where: { id: parent_id, user_id: user.id },
      });
      console.log("Parent folder found:", parentFolder ? "Yes" : "No");
      if (!parentFolder) {
        console.log("Parent folder access denied");
        return res
          .status(403)
          .json({ error: "Access denied to parent folder" });
      }
    } else {
      console.log("Creating folder in root (no parent)");
    }

    // Build paths
    const parentPath = parentFolder ? parentFolder.full_path : "";
    const fullPath = parentPath ? `${parentPath}/${name}` : `/${name}`;

    // Check if folder with same name exists in the same parent
    console.log("Checking for existing folder with same name...");
    const existingFolder = await Folder.findOne({
      where: {
        parent_id: parent_id || null,
        name,
        user_id: user.id,
      },
    });

    console.log(
      "Existing folder check:",
      existingFolder ? "Found duplicate" : "No duplicate",
    );
    if (existingFolder) {
      console.log("Duplicate folder found, returning 400 error");
      return res.status(400).json({
        error: "A folder with this name already exists in this location",
      });
    }

    // Create folder
    const newFolder = await Folder.create({
      name,
      parent_id: parent_id || null,
      user_id: user.id,
      path: fullPath,
      full_path: fullPath,
    });

    // Create notification for successful folder creation
    await notificationTriggerService.notifyFolderCreated(
      user.id,
      newFolder.id,
      newFolder.name,
      fullPath
    );

    // Broadcast folder creation to department members
    // try {
    //   await handleBroadcastFolderCreation(user.id, newFolder.name, fullPath);
    // } catch (error) {
    //   console.error("Failed to broadcast folder creation:", error);
    //   // Don't fail the folder creation if broadcast fails
    // }

    res.status(201).json({
      folder: {
        id: newFolder.id,
        name: newFolder.name,
        type: "folder" as const,
        modifiedAt: newFolder.created_at,
      },
      message: "Folder created successfully",
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ error: "Invalid input data" });
    }
    console.error("Create folder error:", error);
    res.status(500).json({ error: "Internal server error" });
  }
};

export const handleDeleteFolder = async (req: Request, res: Response) => {
  try {
    const user = getCurrentUser(req);
    if (!user) {
      return res.status(401).json({ error: "Not authenticated" });
    }

    const { id } = req.params;
    const folder = await Folder.findOne({
      where: { id, user_id: user.id },
    });

    if (!folder) {
      return res.status(404).json({ error: "Folder not found" });
    }

    // Check if folder has contents
    const subfolders = await Folder.count({
      where: { parent_id: id, user_id: user.id },
    });
    const files = await File.count({
      where: { folder_id: id },
    });

    if (subfolders > 0 || files > 0) {
      return res.status(400).json({
        error:
          "Cannot delete folder with contents. Please delete all files and subfolders first.",
      });
    }

    await folder.destroy();

    res.json({ message: "Folder deleted successfully" });
  } catch (error) {
    console.error("Delete folder error:", error);
    res.status(500).json({ error: "Internal server error" });
  }
};

// Placeholder handlers
export const handleGetFolder = async (req: Request, res: Response) => {
  try {
    const user = getCurrentUser(req);
    if (!user) {
      return res.status(401).json({ error: "Not authenticated" });
    }

    const { id } = req.params;
    const folder = await Folder.findOne({
      where: { id, user_id: user.id },
    });

    if (!folder) {
      return res.status(404).json({ error: "Folder not found" });
    }

    res.json({
      id: folder.id,
      name: folder.name,
      parent_id: folder.parent_id,
      path: folder.path,
      full_path: folder.full_path,
      created_at: folder.created_at,
      updated_at: folder.updated_at,
    });
  } catch (error) {
    console.error("Get folder error:", error);
    res.status(500).json({ error: "Internal server error" });
  }
};

export const handleGetFolderPath = async (req: Request, res: Response) => {
  try {
    const user = getCurrentUser(req);
    if (!user) {
      return res.status(401).json({ error: "Not authenticated" });
    }

    const { id } = req.params;

    // Build path from root to current folder
    const path = [];
    let currentFolderId = id;

    while (currentFolderId) {
      const folder = await Folder.findOne({
        where: { id: currentFolderId, user_id: user.id },
      });

      if (!folder) {
        break;
      }

      path.unshift({
        id: folder.id,
        name: folder.name,
      });

      currentFolderId = folder.parent_id;
    }

    res.json({ path });
  } catch (error) {
    console.error("Get folder path error:", error);
    res.status(500).json({ error: "Internal server error" });
  }
};

export const handleUpdateFolder = async (req: Request, res: Response) => {
  try {
    const user = getCurrentUser(req);
    if (!user) {
      return res.status(401).json({ error: "Not authenticated" });
    }

    const { id } = req.params;
    const { name } = req.body;

    if (!name || name.trim() === "") {
      return res.status(400).json({ error: "Folder name is required" });
    }

    // Find the folder
    const folder = await Folder.findOne({
      where: { id, user_id: user.id },
    });

    if (!folder) {
      return res.status(404).json({ error: "Folder not found" });
    }

    // Check if a folder with the new name already exists in the same parent
    const existingFolder = await Folder.findOne({
      where: {
        parent_id: folder.parent_id,
        name: name.trim(),
        user_id: user.id,
        id: { [Op.ne]: id }, // Exclude current folder
      },
    });

    if (existingFolder) {
      return res.status(400).json({
        error: "A folder with this name already exists in this location",
      });
    }

    // Update folder name and paths
    const parentFolder = folder.parent_id
      ? await Folder.findByPk(folder.parent_id)
      : null;

    const parentPath = parentFolder ? parentFolder.full_path : "";
    const newFullPath = parentPath
      ? `${parentPath}/${name.trim()}`
      : `/${name.trim()}`;

    await folder.update({
      name: name.trim(),
      path: newFullPath,
      full_path: newFullPath,
    });

    // Create notification for successful folder rename
    // TODO: Re-enable when notification functions are properly exported
    // await handleCreateNotification(
    //   user.id,
    //   "Folder Renamed",
    //   `Folder "${folder.name}" renamed to "${name.trim()}"`,
    //   "info",
    // );

    res.json({
      message: "Folder renamed successfully",
      folder: {
        id: folder.id,
        name: folder.name,
        path: folder.path,
        full_path: folder.full_path,
      },
    });
  } catch (error) {
    console.error("Update folder error:", error);
    res.status(500).json({ error: "Internal server error" });
  }
};

export const handleGetFolderTree = async (req: Request, res: Response) => {
  try {
    const user = getCurrentUser(req);
    if (!user) {
      return res.status(401).json({ error: "Not authenticated" });
    }

    // Get all folders for the user
    const folders = await Folder.findAll({
      where: { user_id: user.id },
      order: [["name", "ASC"]],
    });

    // Get file counts for all folders efficiently
    const foldersWithCounts = await Promise.race([
      (async () => {
        const folderIds = folders.map((f) => f.id);

        // Get file counts for all folders in one query
        const fileCounts = await File.findAll({
          attributes: [
            "folder_id",
            [sequelize.fn("COUNT", sequelize.col("id")), "count"],
          ],
          where: {
            folder_id: folderIds,
            user_id: user.id,
          },
          group: ["folder_id"],
          raw: true,
        });

        // Create map for fast lookup
        const fileCountMap = new Map();
        fileCounts.forEach((item: any) => {
          fileCountMap.set(item.folder_id, parseInt(item.count) || 0);
        });

        // Map folders with their counts
        return folders.map((folder) => ({
          id: folder.id,
          name: folder.name,
          parent_id: folder.parent_id,
          fileCount: fileCountMap.get(folder.id) || 0,
        }));
      })(),
      new Promise((_, reject) =>
        setTimeout(() => reject(new Error("Folder tree timeout")), 3000),
      ),
    ]);

    // Build tree structure
    const buildTree = (parentId: string | null = null): any[] => {
      return foldersWithCounts
        .filter((folder) => folder.parent_id === parentId)
        .map((folder) => ({
          id: folder.id,
          name: folder.name,
          fileCount: folder.fileCount,
          children: buildTree(folder.id),
        }));
    };

    const tree = buildTree();
    res.json({ folders: tree });
  } catch (error) {
    console.error("Get folder tree error:", error);
    res.status(500).json({ error: "Internal server error" });
  }
};
