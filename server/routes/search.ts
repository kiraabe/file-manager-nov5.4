import { Request, Response } from "express";
import { Op, fn, col } from "sequelize";
import { File, Folder, User, SharedFile } from "../db/connection";
import { getCurrentUser } from "../auth";

// Helper function to get folder hierarchy path
const getFolderPath = async (folderId: string | null): Promise<string[]> => {
  if (!folderId) return [];

  const folder = await Folder.findByPk(folderId);
  if (!folder) return [];

  const parentPath = await getFolderPath(folder.parent_id);
  return [...parentPath, folder.name];
};

// Helper function to recursively get all subfolders
const getAllSubfolders = async (
  parentId: string | null,
  userId: string,
): Promise<string[]> => {
  const folders = await Folder.findAll({
    where: {
      parent_id: parentId,
      user_id: userId,
    },
  });

  let allFolderIds: string[] = folders.map((f) => f.id);

  // Recursively get subfolders
  for (const folder of folders) {
    const subFolderIds = await getAllSubfolders(folder.id, userId);
    allFolderIds = [...allFolderIds, ...subFolderIds];
  }

  return allFolderIds;
};

export const handleRecursiveSearch = async (req: Request, res: Response) => {
  try {
    const user = getCurrentUser(req);
    if (!user) {
      return res.status(401).json({ error: "Not authenticated" });
    }

    const { q: query } = req.query;
    if (!query || typeof query !== "string" || query.trim().length < 1) {
      return res.status(400).json({ error: "Search query is required" });
    }

    const searchTerm = query.trim();
    const searchTermLower = searchTerm.toLowerCase();

    console.log(
      `Performing recursive search for user ${user.id} with query: "${searchTerm}"`,
    );

    // Get all folders the user has access to (including subfolders)
    const allFolderIds = await getAllSubfolders(null, user.id);
    console.log(`Found ${allFolderIds.length} accessible folder IDs for user`);

    // Simple search conditions that work with SQLite - we'll handle case-insensitive search in JS
    const folderSearchConditions = {
      user_id: user.id,
    };

    // Simple search conditions for files
    const fileSearchConditions = {
      user_id: user.id,
    };

    // Get all folders for the user and filter in JavaScript
    console.log("Getting all folders for user");
    const allFolders = await Folder.findAll({
      where: folderSearchConditions,
      order: [["name", "ASC"]],
    });

    // Filter folders by search term (case-insensitive)
    const folders = allFolders.filter(
      (folder) =>
        folder.name.toLowerCase().includes(searchTermLower) ||
        (folder.full_path &&
          folder.full_path.toLowerCase().includes(searchTermLower)),
    );
    console.log(
      `Found ${folders.length} matching folders out of ${allFolders.length} total`,
    );

    // Get all files for the user and filter in JavaScript
    console.log("Getting all files for user");
    const allFiles = await File.findAll({
      where: fileSearchConditions,
      include: [
        {
          model: Folder,
          as: "folder",
          required: false,
        },
      ],
      order: [["name", "ASC"]],
    });

    // Filter files by search term (case-insensitive)
    const files = allFiles.filter((file) => {
      const nameLower = file.name.toLowerCase();
      const matchesName = nameLower.includes(searchTermLower);

      // Check for extension search
      const isExtensionSearch =
        searchTerm.startsWith(".") || searchTerm.match(/^[a-z]{1,5}$/i);
      const matchesExtension =
        isExtensionSearch &&
        nameLower.includes(`.${searchTerm.replace(".", "").toLowerCase()}`);

      return matchesName || matchesExtension;
    });
    console.log(
      `Found ${files.length} matching files out of ${allFiles.length} total`,
    );

    // Format results with path information
    const results = [];

    // Process folders
    for (const folder of folders) {
      const folderPath = await getFolderPath(folder.parent_id);
      const pathString =
        folderPath.length > 0 ? folderPath.join(" / ") : "Root";

      // Get folder stats
      const fileCount = await File.count({
        where: { folder_id: folder.id, user_id: user.id },
      });

      const subfolderCount = await Folder.count({
        where: { parent_id: folder.id, user_id: user.id },
      });

      results.push({
        id: folder.id,
        name: folder.name,
        type: "folder",
        modifiedAt: folder.updated_at,
        createdAt: folder.created_at,
        fileCount,
        subfolderCount,
        path: pathString,
        parentFolder: folder.parent_id
          ? {
              id: folder.parent_id,
              name: folderPath[folderPath.length - 1] || "Root",
            }
          : null,
      });
    }

    // Process files
    for (const file of files) {
      const folderPath = file.folder_id
        ? await getFolderPath(file.folder_id)
        : [];
      const pathString =
        folderPath.length > 0 ? folderPath.join(" / ") : "Root";

      // Get shared count
      const sharedCount = await SharedFile.count({
        where: { file_id: file.id },
      });

      // Get file extension
      const fileExtension = file.name.split(".").pop()?.toLowerCase() || "";

      results.push({
        id: file.id,
        name: file.name,
        type: "file",
        size: file.size,
        modifiedAt: file.updated_at,
        createdAt: file.created_at,
        sharedWith: sharedCount,
        mimeType: file.type,
        extension: fileExtension,
        path: pathString,
        parentFolder: file.folder_id
          ? {
              id: file.folder_id,
              name: folderPath[folderPath.length - 1] || "Root",
            }
          : null,
      });
    }

    // Enhanced sorting by relevance with multiple criteria
    results.sort((a, b) => {
      const aNameLower = a.name.toLowerCase();
      const bNameLower = b.name.toLowerCase();

      // 1. Exact matches first
      const aExact = aNameLower === searchTermLower;
      const bExact = bNameLower === searchTermLower;
      if (aExact && !bExact) return -1;
      if (!aExact && bExact) return 1;

      // 2. Starts with search term
      const aStarts = aNameLower.startsWith(searchTermLower);
      const bStarts = bNameLower.startsWith(searchTermLower);
      if (aStarts && !bStarts) return -1;
      if (!aStarts && bStarts) return 1;

      // 3. Files vs folders - prioritize based on search term
      if (a.type !== b.type) {
        // If searching for file extensions, prioritize files
        if (searchTerm.startsWith(".") || searchTerm.match(/^[a-z]{1,5}$/i)) {
          if (a.type === "file" && b.type === "folder") return -1;
          if (a.type === "folder" && b.type === "file") return 1;
        }
      }

      // 4. Shorter names (likely more relevant)
      const lengthDiff = a.name.length - b.name.length;
      if (Math.abs(lengthDiff) > 10) {
        return lengthDiff;
      }

      // 5. Alphabetical as final tie-breaker
      return a.name.localeCompare(b.name);
    });

    console.log(
      `Returning ${results.length} search results for query: "${searchTerm}"`,
    );

    res.json({
      results,
      totalResults: results.length,
      query: searchTerm,
      searchTime: Date.now() - Date.now(), // Could add actual timing if needed
    });
  } catch (error) {
    console.error("Recursive search error:", error);
    res.status(500).json({ error: "Search failed" });
  }
};
