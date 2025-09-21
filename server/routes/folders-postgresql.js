const express = require('express');
const { Op } = require('sequelize');
const { sequelize } = require('../../config/database');
const auth = require('../middleware/auth-postgresql');
const { logActivity } = require('../middleware/activityLogger');
const { validateFolderAccess } = require('../middleware/validation');

const router = express.Router();

/**
 * Create new folder with path optimization
 */
router.post('/',
  auth,
  logActivity('folder_create'),
  async (req, res, next) => {
    let transaction;
    
    try {
      const { name, parentId, description } = req.body;

      if (!name || name.trim().length === 0) {
        return res.status(400).json({
          error: 'Folder name is required',
          code: 'NAME_REQUIRED'
        });
      }

      transaction = await sequelize.transaction();

      // Validate parent folder if specified
      let parentFolder = null;
      let fullPath = '';
      let level = 1;

      if (parentId) {
        parentFolder = await sequelize.models.Folder.findOne({
          where: { 
            id: parentId,
            user_id: req.user.id 
          },
          transaction
        });

        if (!parentFolder) {
          await transaction.rollback();
          return res.status(404).json({
            error: 'Parent folder not found',
            code: 'PARENT_NOT_FOUND'
          });
        }

        fullPath = `${parentFolder.full_path}/${name}`;
        level = parentFolder.full_path.split('/').length + 1;
      } else {
        fullPath = `/${name}`;
      }

      // Check for duplicate folder names in the same parent
      const existingFolder = await sequelize.models.Folder.findOne({
        where: {
          user_id: req.user.id,
          parent_id: parentId || null,
          name: name.trim()
        },
        transaction
      });

      if (existingFolder) {
        await transaction.rollback();
        return res.status(409).json({
          error: 'Folder with this name already exists in the same location',
          code: 'DUPLICATE_NAME'
        });
      }

      // Create folder
      const folder = await sequelize.models.Folder.create({
        name: name.trim(),
        parent_id: parentId || null,
        user_id: req.user.id,
        path: parentId ? `${parentFolder.path}/${name}` : `/${name}`,
        full_path: fullPath,
        description: description || null
      }, { transaction });

      // Log activity
      await sequelize.models.FileActivity.create({
        user_id: req.user.id,
        action: 'folder_create',
        details: {
          folderId: folder.id,
          folderName: folder.name,
          parentId: parentId,
          fullPath: folder.full_path
        },
        ip_address: req.ip,
        user_agent: req.get('User-Agent')
      }, { transaction });

      await transaction.commit();

      req.activityDetails = {
        folderName: folder.name,
        fullPath: folder.full_path
      };

      res.status(201).json({
        success: true,
        message: 'Folder created successfully',
        folder: {
          id: folder.id,
          name: folder.name,
          parentId: folder.parent_id,
          path: folder.path,
          fullPath: folder.full_path,
          description: folder.description,
          createdAt: folder.created_at
        }
      });

    } catch (error) {
      if (transaction) await transaction.rollback();
      next(error);
    }
  }
);

/**
 * Get folders with hierarchical structure and file counts
 */
router.get('/',
  auth,
  async (req, res, next) => {
    try {
      const { 
        parentId, 
        includeFiles = 'false',
        search,
        sortBy = 'name',
        sortOrder = 'ASC',
        page = 1,
        limit = 100
      } = req.query;

      const offset = (parseInt(page) - 1) * parseInt(limit);
      const whereClause = { user_id: req.user.id };

      // Filter by parent folder
      if (parentId && parentId !== 'root') {
        whereClause.parent_id = parentId;
      } else if (parentId === 'root') {
        whereClause.parent_id = null;
      }

      // Search functionality
      if (search) {
        whereClause[Op.or] = [
          { name: { [Op.iLike]: `%${search}%` } },
          { description: { [Op.iLike]: `%${search}%` } }
        ];
      }

      // Base query for folders
      const folderQuery = {
        where: whereClause,
        order: [[sortBy, sortOrder.toUpperCase()]],
        limit: parseInt(limit),
        offset,
        attributes: [
          'id', 'name', 'parent_id', 'path', 'full_path', 
          'description', 'is_shared', 'created_at', 'updated_at',
          // Add file and subfolder counts using subqueries
          [
            sequelize.literal(`(
              SELECT COUNT(*)::integer
              FROM files 
              WHERE files.folder_id = "Folder".id
            )`),
            'fileCount'
          ],
          [
            sequelize.literal(`(
              SELECT COUNT(*)::integer
              FROM folders 
              WHERE folders.parent_id = "Folder".id
            )`),
            'subfolderCount'
          ],
          [
            sequelize.literal(`(
              SELECT COALESCE(SUM(files.size), 0)::bigint
              FROM files 
              WHERE files.folder_id = "Folder".id
            )`),
            'totalSize'
          ]
        ],
        raw: true
      };

      const { count, rows: folders } = await sequelize.models.Folder.findAndCountAll(folderQuery);

      let files = [];
      if (includeFiles === 'true' && parentId) {
        // Get files in the current folder
        files = await sequelize.models.File.findAll({
          where: { 
            user_id: req.user.id,
            folder_id: parentId === 'root' ? null : parentId
          },
          attributes: [
            'id', 'name', 'mime_type', 'size', 'storage_type',
            'description', 'tags', 'is_public', 'download_count',
            'created_at', 'preview_available'
          ],
          order: [['name', 'ASC']],
          raw: true
        });
      }

      res.json({
        success: true,
        folders: folders.map(folder => ({
          id: folder.id,
          name: folder.name,
          parentId: folder.parent_id,
          path: folder.path,
          fullPath: folder.full_path,
          description: folder.description,
          isShared: folder.is_shared,
          fileCount: folder.fileCount,
          subfolderCount: folder.subfolderCount,
          totalSize: folder.totalSize,
          createdAt: folder.created_at,
          updatedAt: folder.updated_at
        })),
        files: files.map(file => ({
          id: file.id,
          name: file.name,
          mimeType: file.mime_type,
          size: file.size,
          storageType: file.storage_type,
          description: file.description,
          tags: file.tags,
          isPublic: file.is_public,
          downloadCount: file.download_count,
          previewAvailable: file.preview_available,
          createdAt: file.created_at
        })),
        pagination: {
          total: count,
          page: parseInt(page),
          limit: parseInt(limit),
          totalPages: Math.ceil(count / parseInt(limit))
        },
        currentPath: parentId ? await getFolderPath(parentId, req.user.id) : []
      });

    } catch (error) {
      next(error);
    }
  }
);

/**
 * Get complete folder tree structure
 */
router.get('/tree',
  auth,
  async (req, res, next) => {
    try {
      const { maxDepth = 5, includeFileCounts = 'true' } = req.query;

      // Use recursive CTE to build folder tree
      const query = `
        WITH RECURSIVE folder_tree AS (
          -- Base case: root folders
          SELECT 
            f.id,
            f.name,
            f.parent_id,
            f.path,
            f.full_path,
            f.description,
            f.is_shared,
            f.created_at,
            1 as depth,
            ARRAY[f.id] as path_ids
          FROM folders f
          WHERE f.user_id = ? AND f.parent_id IS NULL
          
          UNION ALL
          
          -- Recursive case: child folders
          SELECT 
            f.id,
            f.name,
            f.parent_id,
            f.path,
            f.full_path,
            f.description,
            f.is_shared,
            f.created_at,
            ft.depth + 1,
            ft.path_ids || f.id
          FROM folders f
          JOIN folder_tree ft ON f.parent_id = ft.id
          WHERE ft.depth < ?
        )
        SELECT 
          ft.*,
          ${includeFileCounts === 'true' ? `
          (SELECT COUNT(*) FROM files WHERE files.folder_id = ft.id) as file_count,
          (SELECT COALESCE(SUM(size), 0) FROM files WHERE files.folder_id = ft.id) as total_size
          ` : '0 as file_count, 0 as total_size'}
        FROM folder_tree ft
        ORDER BY ft.depth, ft.name
      `;

      const [results] = await sequelize.query(query, {
        replacements: [req.user.id, parseInt(maxDepth)]
      });

      // Build hierarchical structure
      const folderMap = new Map();
      const rootFolders = [];

      results.forEach(folder => {
        const folderData = {
          id: folder.id,
          name: folder.name,
          parentId: folder.parent_id,
          path: folder.path,
          fullPath: folder.full_path,
          description: folder.description,
          isShared: folder.is_shared,
          fileCount: parseInt(folder.file_count),
          totalSize: parseInt(folder.total_size),
          depth: folder.depth,
          children: [],
          createdAt: folder.created_at
        };

        folderMap.set(folder.id, folderData);

        if (!folder.parent_id) {
          rootFolders.push(folderData);
        }
      });

      // Link children to parents
      folderMap.forEach(folder => {
        if (folder.parentId) {
          const parent = folderMap.get(folder.parentId);
          if (parent) {
            parent.children.push(folder);
          }
        }
      });

      res.json({
        success: true,
        tree: rootFolders,
        totalFolders: results.length,
        maxDepth: Math.max(...results.map(f => f.depth))
      });

    } catch (error) {
      next(error);
    }
  }
);

/**
 * Get folder details with comprehensive information
 */
router.get('/:id',
  auth,
  validateFolderAccess,
  async (req, res, next) => {
    try {
      const folder = await sequelize.models.Folder.findOne({
        where: { 
          id: req.params.id,
          user_id: req.user.id 
        },
        include: [
          {
            model: sequelize.models.Folder,
            as: 'parent',
            attributes: ['id', 'name', 'path']
          },
          {
            model: sequelize.models.Folder,
            as: 'children',
            attributes: ['id', 'name', 'created_at']
          }
        ]
      });

      if (!folder) {
        return res.status(404).json({
          error: 'Folder not found',
          code: 'FOLDER_NOT_FOUND'
        });
      }

      // Get folder statistics
      const [stats] = await sequelize.query(`
        SELECT 
          COUNT(DISTINCT files.id)::integer as direct_file_count,
          COALESCE(SUM(files.size), 0)::bigint as direct_size,
          (
            WITH RECURSIVE folder_tree AS (
              SELECT id FROM folders WHERE id = ?
              UNION ALL
              SELECT f.id FROM folders f
              JOIN folder_tree ft ON f.parent_id = ft.id
            )
            SELECT COUNT(*)::integer FROM files f
            JOIN folder_tree ft ON f.folder_id = ft.id
          ) as total_file_count,
          (
            WITH RECURSIVE folder_tree AS (
              SELECT id FROM folders WHERE id = ?
              UNION ALL
              SELECT f.id FROM folders f
              JOIN folder_tree ft ON f.parent_id = ft.id
            )
            SELECT COALESCE(SUM(f.size), 0)::bigint FROM files f
            JOIN folder_tree ft ON f.folder_id = ft.id
          ) as total_size
        FROM files
        WHERE files.folder_id = ?
      `, {
        replacements: [req.params.id, req.params.id, req.params.id]
      });

      // Get folder path breadcrumbs
      const breadcrumbs = await getFolderPath(req.params.id, req.user.id);

      res.json({
        success: true,
        folder: {
          id: folder.id,
          name: folder.name,
          parentId: folder.parent_id,
          path: folder.path,
          fullPath: folder.full_path,
          description: folder.description,
          isShared: folder.is_shared,
          createdAt: folder.created_at,
          updatedAt: folder.updated_at,
          parent: folder.parent,
          children: folder.children,
          statistics: {
            directFileCount: stats[0].direct_file_count,
            directSize: stats[0].direct_size,
            totalFileCount: stats[0].total_file_count,
            totalSize: stats[0].total_size
          },
          breadcrumbs
        }
      });

    } catch (error) {
      next(error);
    }
  }
);

/**
 * Update folder with validation
 */
router.put('/:id',
  auth,
  validateFolderAccess,
  logActivity('folder_update'),
  async (req, res, next) => {
    let transaction;
    
    try {
      const { name, description } = req.body;

      if (!name || name.trim().length === 0) {
        return res.status(400).json({
          error: 'Folder name is required',
          code: 'NAME_REQUIRED'
        });
      }

      transaction = await sequelize.transaction();

      const folder = await sequelize.models.Folder.findOne({
        where: { 
          id: req.params.id,
          user_id: req.user.id 
        },
        lock: transaction.LOCK.UPDATE,
        transaction
      });

      if (!folder) {
        await transaction.rollback();
        return res.status(404).json({
          error: 'Folder not found',
          code: 'FOLDER_NOT_FOUND'
        });
      }

      // Check for duplicate names in the same parent
      if (name.trim() !== folder.name) {
        const existingFolder = await sequelize.models.Folder.findOne({
          where: {
            user_id: req.user.id,
            parent_id: folder.parent_id,
            name: name.trim(),
            id: { [Op.ne]: folder.id }
          },
          transaction
        });

        if (existingFolder) {
          await transaction.rollback();
          return res.status(409).json({
            error: 'Folder with this name already exists in the same location',
            code: 'DUPLICATE_NAME'
          });
        }
      }

      const oldValues = {
        name: folder.name,
        description: folder.description
      };

      // Update folder
      await folder.update({
        name: name.trim(),
        description: description || null
      }, { transaction });

      // If name changed, update paths for all subfolders
      if (name.trim() !== oldValues.name) {
        await updateSubfolderPaths(folder.id, folder.full_path, transaction);
      }

      // Log activity
      await sequelize.models.FileActivity.create({
        user_id: req.user.id,
        action: 'folder_update',
        details: {
          folderId: folder.id,
          changes: { name: name.trim(), description }
        },
        old_values: oldValues,
        new_values: { name: name.trim(), description },
        ip_address: req.ip,
        user_agent: req.get('User-Agent')
      }, { transaction });

      await transaction.commit();

      req.activityDetails = {
        folderName: folder.name,
        changes: { name: name.trim(), description }
      };

      res.json({
        success: true,
        message: 'Folder updated successfully',
        folder: {
          id: folder.id,
          name: folder.name,
          description: folder.description,
          path: folder.path,
          fullPath: folder.full_path,
          updatedAt: folder.updated_at
        }
      });

    } catch (error) {
      if (transaction) await transaction.rollback();
      next(error);
    }
  }
);

/**
 * Delete folder with cascade options
 */
router.delete('/:id',
  auth,
  validateFolderAccess,
  logActivity('folder_delete'),
  async (req, res, next) => {
    let transaction;
    
    try {
      const { force = 'false' } = req.query;

      transaction = await sequelize.transaction();

      const folder = await sequelize.models.Folder.findOne({
        where: { 
          id: req.params.id,
          user_id: req.user.id 
        },
        include: [
          {
            model: sequelize.models.File,
            as: 'files',
            attributes: ['id']
          },
          {
            model: sequelize.models.Folder,
            as: 'children',
            attributes: ['id']
          }
        ],
        transaction
      });

      if (!folder) {
        await transaction.rollback();
        return res.status(404).json({
          error: 'Folder not found',
          code: 'FOLDER_NOT_FOUND'
        });
      }

      // Check if folder is empty (unless force delete)
      if (force !== 'true') {
        const hasContent = folder.files.length > 0 || folder.children.length > 0;
        if (hasContent) {
          await transaction.rollback();
          return res.status(400).json({
            error: 'Folder is not empty. Use force=true to delete with contents.',
            code: 'FOLDER_NOT_EMPTY',
            contents: {
              files: folder.files.length,
              subfolders: folder.children.length
            }
          });
        }
      }

      // If force delete, get all nested content for logging
      let deletedContent = null;
      if (force === 'true') {
        deletedContent = await getNestedContent(folder.id, transaction);
      }

      // Delete folder (cascade will handle files and subfolders)
      await folder.destroy({ transaction });

      // Log activity
      await sequelize.models.FileActivity.create({
        user_id: req.user.id,
        action: 'folder_delete',
        details: {
          folderId: req.params.id,
          folderName: folder.name,
          fullPath: folder.full_path,
          force: force === 'true',
          deletedContent
        },
        ip_address: req.ip,
        user_agent: req.get('User-Agent')
      }, { transaction });

      await transaction.commit();

      req.activityDetails = {
        folderName: folder.name,
        fullPath: folder.full_path,
        deletedContent
      };

      res.json({
        success: true,
        message: 'Folder deleted successfully',
        deletedFolder: {
          id: folder.id,
          name: folder.name,
          fullPath: folder.full_path
        },
        deletedContent
      });

    } catch (error) {
      if (transaction) await transaction.rollback();
      next(error);
    }
  }
);

/**
 * Move folder to different location
 */
router.put('/:id/move',
  auth,
  validateFolderAccess,
  logActivity('folder_move'),
  async (req, res, next) => {
    let transaction;
    
    try {
      const { parentId } = req.body;

      transaction = await sequelize.transaction();

      const folder = await sequelize.models.Folder.findOne({
        where: { 
          id: req.params.id,
          user_id: req.user.id 
        },
        lock: transaction.LOCK.UPDATE,
        transaction
      });

      if (!folder) {
        await transaction.rollback();
        return res.status(404).json({
          error: 'Folder not found',
          code: 'FOLDER_NOT_FOUND'
        });
      }

      // Validate new parent
      let newParent = null;
      if (parentId) {
        newParent = await sequelize.models.Folder.findOne({
          where: { 
            id: parentId,
            user_id: req.user.id 
          },
          transaction
        });

        if (!newParent) {
          await transaction.rollback();
          return res.status(404).json({
            error: 'Target parent folder not found',
            code: 'PARENT_NOT_FOUND'
          });
        }

        // Prevent moving folder into itself or its descendants
        if (newParent.full_path.startsWith(folder.full_path + '/') || newParent.id === folder.id) {
          await transaction.rollback();
          return res.status(400).json({
            error: 'Cannot move folder into itself or its descendant',
            code: 'INVALID_MOVE'
          });
        }
      }

      // Check for name conflicts in destination
      const conflictFolder = await sequelize.models.Folder.findOne({
        where: {
          user_id: req.user.id,
          parent_id: parentId || null,
          name: folder.name,
          id: { [Op.ne]: folder.id }
        },
        transaction
      });

      if (conflictFolder) {
        await transaction.rollback();
        return res.status(409).json({
          error: 'Folder with this name already exists in destination',
          code: 'NAME_CONFLICT'
        });
      }

      const oldPath = folder.full_path;
      const newPath = parentId ? `${newParent.full_path}/${folder.name}` : `/${folder.name}`;

      // Update folder
      await folder.update({
        parent_id: parentId || null,
        path: parentId ? `${newParent.path}/${folder.name}` : `/${folder.name}`,
        full_path: newPath
      }, { transaction });

      // Update all subfolder paths
      await updateSubfolderPaths(folder.id, oldPath, transaction, newPath);

      // Log activity
      await sequelize.models.FileActivity.create({
        user_id: req.user.id,
        action: 'folder_move',
        details: {
          folderId: folder.id,
          folderName: folder.name,
          fromPath: oldPath,
          toPath: newPath,
          newParentId: parentId
        },
        ip_address: req.ip,
        user_agent: req.get('User-Agent')
      }, { transaction });

      await transaction.commit();

      req.activityDetails = {
        folderName: folder.name,
        fromPath: oldPath,
        toPath: newPath
      };

      res.json({
        success: true,
        message: 'Folder moved successfully',
        folder: {
          id: folder.id,
          name: folder.name,
          parentId: folder.parent_id,
          path: folder.path,
          fullPath: folder.full_path,
          updatedAt: folder.updated_at
        }
      });

    } catch (error) {
      if (transaction) await transaction.rollback();
      next(error);
    }
  }
);

// Helper Functions

async function getFolderPath(folderId, userId) {
  const [results] = await sequelize.query(`
    WITH RECURSIVE folder_path AS (
      SELECT id, name, parent_id, 0 as level
      FROM folders 
      WHERE id = ? AND user_id = ?
      
      UNION ALL
      
      SELECT f.id, f.name, f.parent_id, fp.level + 1
      FROM folders f
      JOIN folder_path fp ON f.id = fp.parent_id
      WHERE f.user_id = ?
    )
    SELECT id, name, level
    FROM folder_path
    ORDER BY level DESC
  `, {
    replacements: [folderId, userId, userId]
  });

  return results.map(item => ({
    id: item.id,
    name: item.name,
    level: item.level
  }));
}

async function updateSubfolderPaths(folderId, oldPath, transaction, newPath = null) {
  if (!newPath) {
    // If no new path provided, reconstruct from current folder
    const folder = await sequelize.models.Folder.findByPk(folderId, { transaction });
    newPath = folder.full_path;
  }

  await sequelize.query(`
    UPDATE folders 
    SET 
      full_path = REPLACE(full_path, ?, ?),
      path = REPLACE(path, ?, ?)
    WHERE full_path LIKE ? || '/%'
  `, {
    replacements: [oldPath, newPath, oldPath, newPath, oldPath],
    transaction
  });
}

async function getNestedContent(folderId, transaction) {
  const [results] = await sequelize.query(`
    WITH RECURSIVE folder_tree AS (
      SELECT id, name, parent_id, full_path, 1 as level
      FROM folders WHERE id = ?
      
      UNION ALL
      
      SELECT f.id, f.name, f.parent_id, f.full_path, ft.level + 1
      FROM folders f
      JOIN folder_tree ft ON f.parent_id = ft.id
    )
    SELECT 
      'folder' as type,
      ft.id,
      ft.name,
      ft.full_path,
      0 as size,
      ft.level
    FROM folder_tree ft
    WHERE ft.id != ?
    
    UNION ALL
    
    SELECT 
      'file' as type,
      f.id,
      f.name,
      fo.full_path || '/' || f.name as full_path,
      f.size,
      0 as level
    FROM files f
    JOIN folder_tree ft ON f.folder_id = ft.id
    JOIN folders fo ON fo.id = ft.id
    
    ORDER BY level, type, name
  `, {
    replacements: [folderId, folderId],
    transaction
  });

  return {
    folders: results.filter(r => r.type === 'folder').length,
    files: results.filter(r => r.type === 'file').length,
    totalSize: results.filter(r => r.type === 'file').reduce((sum, f) => sum + parseInt(f.size), 0)
  };
}

module.exports = router;
