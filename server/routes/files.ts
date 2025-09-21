import express, { Request, Response, NextFunction } from 'express';
import multer from 'multer';
import { Op } from 'sequelize';
import { authenticateToken } from '../auth';
import { HybridFileStorage } from '../services/hybridFileStorageOptimized';
import { models } from '../db/postgresql-init';
import { getClientIP, getUserAgent } from '../utils/activityLogger';
import { notificationTriggerService } from '../services/notificationTriggerService';
import { handleUpdateFile } from './files-simple';

interface AuthenticatedRequest extends Request {
  user?: any;
}

export function createFileRoutes(fileStorage: HybridFileStorage) {
  const router = express.Router();

  // IMPORTANT: Specific routes must come BEFORE parameterized routes like /:id

  // Get recent files
  router.get('/recent', authenticateToken, async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const limit = parseInt(req.query.limit as string) || 10;

      const files = await models.File.findAll({
        where: { user_id: req.user.id },
        include: [
          {
            model: models.User,
            as: 'user',
            attributes: ['id', 'name', 'email']
          },
          {
            model: models.Folder,
            as: 'folder',
            attributes: ['id', 'name', 'path']
          }
        ],
        order: [['created_at', 'DESC']],
        limit
      });

      const recentFiles = files.map((file: any) => ({
        id: file.id,
        name: file.name,
        type: 'file' as const,
        size: file.size,
        mimeType: file.mime_type,
        modifiedAt: file.updated_at,
        createdAt: file.created_at,
        folder: file.folder,
        isPublic: file.is_public
      }));

      res.json({ files: recentFiles });
    } catch (error) {
      next(error);
    }
  });

  // Get shared files (received and sent)
  router.get('/shared', authenticateToken, async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      // Get files shared with the current user
      const sharedWithMe = await models.SharedFile.findAll({
        where: { to_user_id: req.user.id },
        include: [
          {
            model: models.File,
            as: 'file',
            include: [
              {
                model: models.User,
                as: 'user',
                attributes: ['id', 'name', 'email']
              }
            ]
          },
          {
            model: models.User,
            as: 'fromUser',
            attributes: ['id', 'name', 'email']
          }
        ],
        order: [['created_at', 'DESC']]
      });

      // Get files shared by the current user
      const sharedByMe = await models.SharedFile.findAll({
        where: { from_user_id: req.user.id },
        include: [
          {
            model: models.File,
            as: 'file'
          },
          {
            model: models.User,
            as: 'toUser',
            attributes: ['id', 'name', 'email']
          }
        ],
        order: [['created_at', 'DESC']]
      });

      const sharedWithMeFormatted = sharedWithMe.map((share: any) => ({
        id: share.file.id,
        name: share.file.name,
        type: 'file' as const,
        size: share.file.size,
        modifiedAt: share.file.updated_at,
        sharedAt: share.created_at,
        sharedBy: share.fromUser.name,
        permission: share.permission,
        message: share.message
      }));

      const sharedByMeFormatted = sharedByMe.map((share: any) => ({
        id: share.file.id,
        name: share.file.name,
        type: 'file' as const,
        size: share.file.size,
        modifiedAt: share.file.updated_at,
        sharedAt: share.created_at,
        sharedWith: share.toUser.name,
        permission: share.permission
      }));

      res.json({
        sharedWithMe: sharedWithMeFormatted,
        sharedByMe: sharedByMeFormatted
      });
    } catch (error) {
      next(error);
    }
  });

  // Configure multer for file uploads with PostgreSQL optimization
  const upload = multer({
    storage: multer.memoryStorage(),
    limits: {
      fileSize: parseInt(process.env.MAX_FILE_SIZE || '1073741824') // 1GB default
    },
    fileFilter: (req, file, cb) => {
      // Enhanced file type validation for PostgreSQL storage
      const allowedMimeTypes = [
        'application/pdf', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        'application/vnd.ms-excel', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'application/vnd.ms-powerpoint', 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
        'text/plain', 'text/csv', 'application/json', 'text/xml', 'application/xml',
        'image/vnd.dwg', 'application/dxf'
      ];
      
      if (allowedMimeTypes.includes(file.mimetype)) {
        cb(null, true);
      } else {
        cb(new Error(`File type ${file.mimetype} is not allowed`));
      }
    }
  });

  // Get files in a folder
  router.get('/', authenticateToken, async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const folderId = req.query.folder_id as string | undefined;
      const page = parseInt(req.query.page as string) || 1;
      const limit = parseInt(req.query.limit as string) || 20;
      const offset = (page - 1) * limit;

      const whereClause: any = {
        user_id: req.user.id,
        folder_id: folderId || null
      };

      const files = await models.File.findAndCountAll({
        where: whereClause,
        include: [
          {
            model: models.User,
            as: 'user',
            attributes: ['id', 'name', 'email']
          },
          {
            model: models.Folder,
            as: 'folder',
            attributes: ['id', 'name', 'path']
          }
        ],
        order: [['created_at', 'DESC']],
        limit,
        offset
      });

      const filesWithSharedInfo = await Promise.all(
        files.rows.map(async (file: any) => {
          const sharedCount = await models.SharedFile.count({
            where: { file_id: file.id }
          });

          return {
            id: file.id,
            name: file.name,
            size: file.size,
            mimeType: file.mime_type,
            storageType: file.storage_type,
            isPublic: file.is_public,
            checksum: file.checksum,
            created_at: file.created_at,
            updated_at: file.updated_at,
            user: file.user,
            folder: file.folder,
            sharedWith: sharedCount
          };
        })
      );

      res.json({
        files: filesWithSharedInfo,
        pagination: {
          total: files.count,
          page,
          limit,
          totalPages: Math.ceil(files.count / limit)
        }
      });
    } catch (error) {
      next(error);
    }
  });

  // Upload file with hybrid storage
  router.post('/upload', authenticateToken, upload.array('files', 10), async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      if (!req.files || !Array.isArray(req.files) || req.files.length === 0) {
        return res.status(400).json({ error: 'No files uploaded' });
      }

      const files = req.files as Express.Multer.File[];
      const folderId = req.body.folder_id || req.body.folderId || null;
      const isPublic = req.body.isPublic === 'true';

      console.log(`📁 Uploading ${files.length} file(s) to folder: ${folderId || 'root'}`);

      const uploadResults = [];
      let hasErrors = false;

      for (const file of files) {
        try {
          const { originalname, mimetype, buffer, size } = file;
          console.log(`📄 Processing file: ${originalname} (${size} bytes) - Storage: ${size > 104857600 ? 'filesystem' : 'database'}`);

          const result = await fileStorage.storeFile(
            req.user.id,
            buffer,
            originalname,
            size,
            mimetype,
            { folderId, isPublic }
          );

          // Trigger real-time notification for successful upload
          try {
            await notificationTriggerService.notifyFileUploaded(
              req.user.id,
              result.file.id,
              result.file.name,
              result.file.size
            );

            // Check storage usage and warn if needed
            await notificationTriggerService.checkAndNotifyStorageUsage(req.user.id);
          } catch (notifyError) {
            console.error('Failed to send upload notification:', notifyError);
            // Don't fail the upload for notification errors
          }

          uploadResults.push({
            success: true,
            file: {
              id: result.file.id,
              name: result.file.name,
              size: result.file.size,
              mimeType: result.file.mime_type,
              storageType: result.file.storage_type,
              isPublic: result.file.is_public,
              createdAt: result.file.created_at
            },
            wasDuplicate: result.wasDuplicate
          });
        } catch (error) {
          console.error(`Error uploading file ${file.originalname}:`, error);
          hasErrors = true;
          uploadResults.push({
            success: false,
            fileName: file.originalname,
            error: error.message || 'Upload failed'
          });
        }
      }

      const successCount = uploadResults.filter(r => r.success).length;
      const totalCount = files.length;

      res.status(hasErrors && successCount === 0 ? 500 : 200).json({
        message: hasErrors
          ? `${successCount}/${totalCount} files uploaded successfully`
          : `All ${totalCount} files uploaded successfully`,
        results: uploadResults,
        summary: {
          total: totalCount,
          successful: successCount,
          failed: totalCount - successCount
        }
      });
    } catch (error) {
      console.error('File upload error:', error);
      next(error);
    }
  });

  // Download file with streaming support
  router.get('/:id/download', authenticateToken, async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const fileInfo = await fileStorage.getFileStream(req.params.id, req.user.id);
      
      console.log(`📥 Downloading file: ${fileInfo.fileName} (${fileInfo.size} bytes)`);

      res.setHeader('Content-Type', fileInfo.mimeType);
      res.setHeader('Content-Length', fileInfo.size);
      res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(fileInfo.fileName)}"`);
      res.setHeader('Cache-Control', 'private, max-age=3600');
      
      fileInfo.stream.pipe(res);
    } catch (error) {
      console.error('File download error:', error);
      next(error);
    }
  });

  // Stream file for preview with range support
  router.get('/:id/stream', authenticateToken, async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const fileInfo = await fileStorage.getFileStream(req.params.id, req.user.id);
      
      res.setHeader('Content-Type', fileInfo.mimeType);
      res.setHeader('Content-Length', fileInfo.size);
      res.setHeader('Cache-Control', 'private, max-age=3600');
      
      // Support range requests for video/audio streaming
      const range = req.headers.range;
      if (range && (fileInfo.mimeType.startsWith('video/') || fileInfo.mimeType.startsWith('audio/'))) {
        const parts = range.replace(/bytes=/, "").split("-");
        const start = parseInt(parts[0], 10);
        const end = parts[1] ? parseInt(parts[1], 10) : fileInfo.size - 1;
        const chunksize = (end - start) + 1;
        
        res.status(206);
        res.setHeader('Content-Range', `bytes ${start}-${end}/${fileInfo.size}`);
        res.setHeader('Accept-Ranges', 'bytes');
        res.setHeader('Content-Length', chunksize);
      }
      
      fileInfo.stream.pipe(res);
    } catch (error) {
      next(error);
    }
  });

  // Get file information
  router.get('/:id', authenticateToken, async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const file = await models.File.findByPk(req.params.id, {
        include: [
          {
            model: models.User,
            as: 'user',
            attributes: ['id', 'name', 'email']
          },
          {
            model: models.Folder,
            as: 'folder',
            attributes: ['id', 'name', 'path']
          },
          {
            model: models.SharedFile,
            as: 'shares',
            where: { to_user_id: req.user.id },
            required: false
          }
        ]
      });

      if (!file) {
        return res.status(404).json({ error: 'File not found' });
      }

      // Check access permissions
      const hasAccess = file.user_id === req.user.id || 
                       file.is_public || 
                       (file.shares && file.shares.length > 0);

      if (!hasAccess) {
        return res.status(403).json({ error: 'Access denied' });
      }

      res.json({
        id: file.id,
        name: file.name,
        size: file.size,
        mimeType: file.mime_type,
        storageType: file.storage_type,
        isPublic: file.is_public,
        checksum: file.checksum,
        createdAt: file.created_at,
        updatedAt: file.updated_at,
        user: file.user,
        folder: file.folder
      });
    } catch (error) {
      next(error);
    }
  });

  // Share file with expiration support
  router.post('/:id/share', authenticateToken, async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const { userId, permission = 'read', expiresAt, message, caption } = req.body;

      if (!userId) {
        return res.status(400).json({ error: 'User ID is required' });
      }

      // Accept both 'message' and 'caption' fields for backward compatibility
      const shareMessage = message || caption;

      const expirationDate = expiresAt ? new Date(expiresAt) : undefined;

      console.log(`📤 Sharing file ${req.params.id} from user ${req.user.id} to user ${userId}`);

      const sharedFile = await fileStorage.shareFile(
        req.params.id,
        req.user.id,
        userId,
        permission,
        expirationDate,
        shareMessage
      );

      // Trigger real-time notifications for file sharing
      try {
        // Get file name for notifications
        const file = await models.File.findByPk(req.params.id, {
          attributes: ['id', 'name']
        });
        const fileName = file?.name || 'Unknown file';

        // Notify the sender (optional - file shared successfully)
        await notificationTriggerService.notifyFileShared(
          req.user.id,
          userId,
          req.params.id,
          fileName,
          permission
        );

        // Notify the recipient (urgent - new file received)
        await notificationTriggerService.notifyFileReceived(
          req.user.id,
          userId,
          req.params.id,
          fileName,
          permission
        );
      } catch (notifyError) {
        console.error('Failed to send sharing notifications:', notifyError);
        // Don't fail the share for notification errors
      }

      res.status(201).json({
        message: 'File shared successfully',
        share: {
          id: sharedFile.id,
          permission: sharedFile.permission,
          expiresAt: sharedFile.expires_at,
          createdAt: sharedFile.created_at
        }
      });
    } catch (error: any) {
      const msg = error?.message || '';
      if (msg.includes('Access denied')) {
        return res.status(403).json({ error: "Access denied - you don't have permission to share this file" });
      }
      if (msg.toLowerCase().includes('not found')) {
        return res.status(404).json({ error: 'File not found' });
      }
      next(error);
    }
  });

  // Delete file with secure cleanup
  router.delete('/:id', authenticateToken, async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      await fileStorage.deleteFile(req.params.id, req.user.id);
      res.json({ message: 'File deleted successfully' });
    } catch (error) {
      next(error);
    }
  });

  // Get user storage usage
  router.get('/storage/usage', authenticateToken, async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const usage = await fileStorage.getUserStorageUsage(req.user.id);
      
      const user = await models.User.findByPk(req.user.id, {
        attributes: ['storage_limit']
      });

      res.json({
        ...usage,
        storageLimit: user?.storage_limit || 0,
        usagePercentage: user?.storage_limit ? (usage.totalSize / user.storage_limit) * 100 : 0,
        breakdown: {
          database: {
            files: usage.databaseFiles,
            size: usage.databaseSize,
            percentage: usage.totalSize > 0 ? (usage.databaseSize / usage.totalSize) * 100 : 0
          },
          filesystem: {
            files: usage.filesystemFiles,
            size: usage.filesystemSize,
            percentage: usage.totalSize > 0 ? (usage.filesystemSize / usage.totalSize) * 100 : 0
          }
        }
      });
    } catch (error) {
      next(error);
    }
  });

  // Batch operations for moving/copying multiple files
  router.post('/batch-operation', authenticateToken, async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const { file_ids, folder_ids = [], target_folder_id, operation } = req.body;

      // Basic validation - at least one of file_ids or folder_ids must be provided
      if ((!file_ids || !Array.isArray(file_ids) || file_ids.length === 0) &&
          (!folder_ids || !Array.isArray(folder_ids) || folder_ids.length === 0)) {
        return res.status(400).json({ error: 'At least one file_id or folder_id is required' });
      }

      if (!operation || !['move', 'copy'].includes(operation)) {
        return res.status(400).json({ error: 'operation must be "move" or "copy"' });
      }

      // Verify target folder if specified
      if (target_folder_id) {
        const targetFolder = await models.Folder.findOne({
          where: { id: target_folder_id, user_id: req.user.id },
        });

        if (!targetFolder) {
          return res.status(404).json({ error: "Target folder not found" });
        }
      }

      const results: any[] = [];
      let successCount = 0;
      let errorCount = 0;

      // Handle files (only if file_ids is provided and not empty)
      if (file_ids && Array.isArray(file_ids) && file_ids.length > 0) {
        for (const fileId of file_ids) {
        try {
          const file = await models.File.findOne({
            where: { id: fileId, user_id: req.user.id },
          });

          if (!file) {
            results.push({ id: fileId, error: "File not found" });
            errorCount++;
            continue;
          }

          if (operation === "move") {
            // Check if file is already in the target location
            if (file.folder_id === target_folder_id) {
              results.push({
                id: fileId,
                error: "File is already in this location",
                skipped: true
              });
              continue;
            }

            await file.update({ folder_id: target_folder_id });

            // Log activity
            await models.FileActivity.create({
              file_id: fileId,
              user_id: req.user.id,
              action: 'moved',
              details: `Moved file to ${target_folder_id ? 'folder' : 'root'}`,
              ip_address: req.ip || req.connection.remoteAddress,
              user_agent: req.get('User-Agent') || 'Unknown'
            });

            results.push({ id: fileId, success: true, operation: "moved" });
            successCount++;
          } else if (operation === "copy") {
            // Generate unique name for copy
            let copyName = `Copy of ${file.name}`;
            let counter = 1;

            while (
              await models.File.findOne({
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

            // Copy file data if it exists in database storage
            let newStoragePath = file.storage_path;
            let newLoOid = null;

            if (file.storage_type === 'database' && file.lo_oid) {
              // Copy large object
              try {
                const [results] = await models.File.sequelize.query('SELECT lo_create(0) AS new_oid');
                const newOid = (results[0] as any).new_oid;

                // Copy data from old to new large object
                await models.File.sequelize.query(`
                  SELECT lo_open(:oldOid, 262144) AS old_fd, lo_open(:newOid, 131072) AS new_fd
                `, {
                  replacements: { oldOid: file.lo_oid, newOid: newOid }
                });

                // Simple copy - for small files this should work
                // For larger files, we might need chunked copying
                await models.File.sequelize.query(`
                  INSERT INTO pg_largeobject
                  SELECT :newOid, pageno, data FROM pg_largeobject WHERE loid = :oldOid
                `, {
                  replacements: { oldOid: file.lo_oid, newOid: newOid }
                });

                newLoOid = newOid;
              } catch (loError) {
                console.warn('Failed to copy large object, using filesystem path:', loError);
                newStoragePath = file.storage_path;
              }
            }

            const copiedFile = await models.File.create({
              name: copyName,
              original_name: file.original_name,
              mime_type: file.mime_type,
              size: file.size,
              user_id: user.id,
              folder_id: target_folder_id,
              storage_type: file.storage_type,
              storage_path: newStoragePath,
              lo_oid: newLoOid,
              checksum: file.checksum,
              is_public: false,
            });

            // Log copy activity
            try {
              const { logActivity } = await import("../utils/activityLogger");
              await logActivity({
                req,
                userId: user.id,
                action: "copied",
                fileId: copiedFile.id,
                details: `Copied from ${file.name}`,
              });
            } catch (activityError) {
              console.warn("Failed to log copy activity:", activityError);
            }

            results.push({
              id: fileId,
              success: true,
              operation: "copied",
              newId: copiedFile.id,
              newName: copyName
            });
            successCount++;
          }
        } catch (fileError) {
          console.error(`Error processing file ${fileId}:`, fileError);
          results.push({ id: fileId, error: "Failed to process file" });
          errorCount++;
        }
      }
      }

      // Handle folders (only if folder_ids is provided and not empty)
      if (folder_ids && Array.isArray(folder_ids) && folder_ids.length > 0) {
        for (const folderId of folder_ids) {
        try {
          const folder = await models.Folder.findOne({
            where: { id: folderId, user_id: req.user.id },
          });

          if (!folder) {
            results.push({ id: folderId, error: "Folder not found" });
            errorCount++;
            continue;
          }

          if (operation === "move") {
            // Check if folder is already in the target location
            if (folder.parent_id === target_folder_id) {
              results.push({
                id: folderId,
                error: "Folder is already in this location",
                skipped: true
              });
              continue;
            }

            // Check if trying to move folder into itself or its descendants
            if (target_folder_id === folderId) {
              results.push({
                id: folderId,
                error: "Cannot move folder into itself",
                skipped: true
              });
              continue;
            }

            // Check if target is a descendant of the folder being moved
            if (target_folder_id) {
              let currentParent = target_folder_id;
              let isDescendant = false;

              while (currentParent && !isDescendant) {
                const parentFolder = await models.Folder.findOne({
                  where: { id: currentParent, user_id: req.user.id }
                });

                if (!parentFolder) break;

                if (parentFolder.parent_id === folderId) {
                  isDescendant = true;
                } else {
                  currentParent = parentFolder.parent_id;
                }
              }

              if (isDescendant) {
                results.push({
                  id: folderId,
                  error: "Cannot move folder into its own descendant",
                  skipped: true
                });
                continue;
              }
            }

            await folder.update({ parent_id: target_folder_id });

            // Log activity
            await models.FileActivity.create({
              folder_id: folderId,
              user_id: req.user.id,
              action: 'moved',
              details: `Moved folder to ${target_folder_id ? 'folder' : 'root'}`,
              ip_address: req.ip || req.connection.remoteAddress,
              user_agent: req.get('User-Agent') || 'Unknown'
            });

            results.push({ id: folderId, success: true, operation: "moved" });
            successCount++;
          } else if (operation === "copy") {
            // Generate unique name for copy
            let copyName = `Copy of ${folder.name}`;
            let counter = 1;

            while (
              await models.Folder.findOne({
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

            const copiedFolder = await models.Folder.create({
              name: copyName,
              user_id: user.id,
              parent_id: target_folder_id,
              path: folder.path ? `${folder.path}/${copyName}` : copyName,
              full_path: target_folder_id ? `${targetFolder?.full_path || ''}/${copyName}` : copyName,
            });

            // Log copy activity
            try {
              const { logActivity } = await import("../utils/activityLogger");
              await logActivity({
                req,
                userId: user.id,
                action: "copied",
                details: `Copied folder: ${copyName} from ${folder.name}`,
              });
            } catch (activityError) {
              console.warn("Failed to log folder copy activity:", activityError);
            }

            results.push({
              id: folderId,
              success: true,
              operation: "copied",
              newId: copiedFolder.id,
              newName: copyName
            });
            successCount++;
          }
        } catch (folderError) {
          console.error(`Error processing folder ${folderId}:`, folderError);
          results.push({ id: folderId, error: "Failed to process folder" });
          errorCount++;
        }
      }
      }

      const skippedCount = results.filter(r => r.skipped).length;
      const actualErrors = errorCount - skippedCount;

      let message = `Batch operation completed: ${successCount} successful`;
      if (skippedCount > 0) {
        message += `, ${skippedCount} skipped (already in location)`;
      }
      if (actualErrors > 0) {
        message += `, ${actualErrors} failed`;
      }

      res.json({
        message,
        results,
        summary: {
          total: (file_ids?.length || 0) + (folder_ids?.length || 0),
          successful: successCount,
          skipped: skippedCount,
          failed: actualErrors
        }
      });
    } catch (error) {
      next(error);
    }
  });

  // Enhanced batch operations with conflict detection and resolution
  router.post('/batch-operation-enhanced', authenticateToken, async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const {
        file_ids = [],
        folder_ids = [],
        target_folder_id,
        operation,
        conflict_resolutions = {},
        check_conflicts_only = false
      } = req.body;

      const user = req.user;

      // Basic validation
      if ((!file_ids || file_ids.length === 0) && (!folder_ids || folder_ids.length === 0)) {
        return res.status(400).json({ error: 'At least one file_id or folder_id is required' });
      }

      if (!operation || !['move', 'copy'].includes(operation)) {
        return res.status(400).json({ error: 'operation must be "move" or "copy"' });
      }

      // Verify target folder if specified
      let targetFolder = null;
      if (target_folder_id) {
        targetFolder = await models.Folder.findOne({
          where: { id: target_folder_id, user_id: user.id },
        });

        if (!targetFolder) {
          return res.status(404).json({ error: "Target folder not found" });
        }
      }

      // Step 1: Detect conflicts
      const conflicts: any[] = [];

      // Check file conflicts
      for (const fileId of file_ids) {
        const file = await models.File.findOne({
          where: { id: fileId, user_id: user.id },
        });

        if (!file) continue;

        // Skip if moving to same folder
        if (operation === 'move' && file.folder_id === target_folder_id) {
          continue;
        }

        // Check for existing file with same name in target folder
        const existingFile = await models.File.findOne({
          where: {
            name: file.name,
            folder_id: target_folder_id,
            user_id: user.id,
            id: { [Op.ne]: fileId } // Exclude the file itself
          },
        });

        if (existingFile) {
          conflicts.push({
            item_id: fileId,
            item_name: file.name,
            item_type: 'file',
            conflict_name: existingFile.name,
            operation
          });
        }
      }

      // Check folder conflicts
      for (const folderId of folder_ids) {
        const folder = await models.Folder.findOne({
          where: { id: folderId, user_id: user.id },
        });

        if (!folder) continue;

        // Skip if moving to same parent
        if (operation === 'move' && folder.parent_id === target_folder_id) {
          continue;
        }

        // Check for existing folder with same name in target folder
        const existingFolder = await models.Folder.findOne({
          where: {
            name: folder.name,
            parent_id: target_folder_id,
            user_id: user.id,
            id: { [Op.ne]: folderId } // Exclude the folder itself
          },
        });

        if (existingFolder) {
          conflicts.push({
            item_id: folderId,
            item_name: folder.name,
            item_type: 'folder',
            conflict_name: existingFolder.name,
            operation
          });
        }
      }

      // If only checking for conflicts, return them
      if (check_conflicts_only) {
        return res.json({
          conflicts,
          has_conflicts: conflicts.length > 0
        });
      }

      // If conflicts exist and no resolutions provided, return conflicts for user decision
      if (conflicts.length > 0 && Object.keys(conflict_resolutions).length === 0) {
        return res.status(409).json({
          error: 'Conflicts detected',
          conflicts,
          requires_resolution: true
        });
      }

      // Helper function to generate unique name
      const generateUniqueName = async (baseName: string, targetFolderId: string | null, type: 'file' | 'folder', userId: string) => {
        let newName = `Copy of ${baseName}`;
        let counter = 1;

        const checkExistence = async (name: string) => {
          if (type === 'file') {
            return await models.File.findOne({
              where: { name, folder_id: targetFolderId, user_id: userId }
            });
          } else {
            return await models.Folder.findOne({
              where: { name, parent_id: targetFolderId, user_id: userId }
            });
          }
        };

        while (await checkExistence(newName)) {
          newName = `Copy (${counter}) of ${baseName}`;
          counter++;
        }

        return newName;
      };

      // Process operations with conflict resolutions
      const results: any[] = [];
      let successCount = 0;
      let errorCount = 0;
      let skippedCount = 0;

      // Process files with enhanced conflict handling
      for (const fileId of file_ids) {
        try {
          const file = await models.File.findOne({
            where: { id: fileId, user_id: user.id },
          });

          if (!file) {
            results.push({ id: fileId, error: "File not found" });
            errorCount++;
            continue;
          }

          // Check if this file has a conflict and how to resolve it
          const conflict = conflicts.find(c => c.item_id === fileId);
          let resolution = null;

          if (conflict) {
            resolution = conflict_resolutions[fileId] || { action: 'rename', applyToAll: false };

            if (resolution.action === 'skip') {
              results.push({ id: fileId, skipped: true, reason: 'User chose to skip' });
              skippedCount++;
              continue;
            }
          }

          if (operation === "move") {
            // For move operations with overwrite, delete the existing file first
            if (conflict && resolution?.action === 'overwrite') {
              const existingFile = await models.File.findOne({
                where: {
                  name: file.name,
                  folder_id: target_folder_id,
                  user_id: user.id,
                  id: { [Op.ne]: fileId }
                },
              });

              if (existingFile) {
                await existingFile.destroy();
              }
            }

            await file.update({ folder_id: target_folder_id });

            // Log activity
            await models.FileActivity.create({
              file_id: fileId,
              user_id: user.id,
              action: 'moved',
              details: `Moved file to ${target_folder_id ? 'folder' : 'root'}`,
              ip_address: req.ip || req.connection.remoteAddress,
              user_agent: req.get('User-Agent') || 'Unknown'
            });

            results.push({ id: fileId, success: true, operation: "moved" });
            successCount++;

          } else if (operation === "copy") {
            let copyName = file.name;

            // Handle conflict resolution for copy
            if (conflict) {
              if (resolution?.action === 'rename') {
                copyName = await generateUniqueName(file.name, target_folder_id, 'file', user.id);
              } else if (resolution?.action === 'overwrite') {
                // For overwrite, delete the existing file first
                const existingFile = await models.File.findOne({
                  where: {
                    name: file.name,
                    folder_id: target_folder_id,
                    user_id: user.id,
                  },
                });

                if (existingFile) {
                  await existingFile.destroy();
                }
              }
            } else {
              // No conflict, check if name exists and auto-rename
              const existingFile = await models.File.findOne({
                where: {
                  name: file.name,
                  folder_id: target_folder_id,
                  user_id: user.id,
                },
              });

              if (existingFile) {
                copyName = await generateUniqueName(file.name, target_folder_id, 'file', user.id);
              }
            }

            // Copy file data if it exists in database storage
            let newStoragePath = file.storage_path;
            let newLoOid = null;

            if (file.storage_type === 'database' && file.lo_oid) {
              try {
                const [results] = await models.File.sequelize.query('SELECT lo_create(0) AS new_oid');
                const newOid = (results[0] as any).new_oid;

                await models.File.sequelize.query(`
                  INSERT INTO pg_largeobject
                  SELECT :newOid, pageno, data FROM pg_largeobject WHERE loid = :oldOid
                `, {
                  replacements: { oldOid: file.lo_oid, newOid: newOid }
                });

                newLoOid = newOid;
              } catch (loError) {
                console.warn('Failed to copy large object, using filesystem path:', loError);
                newStoragePath = file.storage_path;
              }
            }

            const copiedFile = await models.File.create({
              name: copyName,
              original_name: file.original_name,
              mime_type: file.mime_type,
              size: file.size,
              user_id: user.id,
              folder_id: target_folder_id,
              storage_type: file.storage_type,
              storage_path: newStoragePath,
              lo_oid: newLoOid,
              checksum: file.checksum,
              is_public: false,
            });

            // Log copy activity
            try {
              const { logActivity } = await import("../utils/activityLogger");
              await logActivity({
                req,
                userId: user.id,
                action: "copied",
                fileId: copiedFile.id,
                details: `Copied from ${file.name}`,
              });
            } catch (activityError) {
              console.warn("Failed to log copy activity:", activityError);
            }

            results.push({
              id: fileId,
              success: true,
              operation: "copied",
              newId: copiedFile.id,
              newName: copyName
            });
            successCount++;
          }
        } catch (fileError) {
          console.error(`Error processing file ${fileId}:`, fileError);
          results.push({ id: fileId, error: "Failed to process file" });
          errorCount++;
        }
      }

      // Process folders with enhanced conflict handling
      for (const folderId of folder_ids) {
        try {
          const folder = await models.Folder.findOne({
            where: { id: folderId, user_id: user.id },
          });

          if (!folder) {
            results.push({ id: folderId, error: "Folder not found" });
            errorCount++;
            continue;
          }

          const conflict = conflicts.find(c => c.item_id === folderId);
          let resolution = null;

          if (conflict) {
            resolution = conflict_resolutions[folderId] || { action: 'rename', applyToAll: false };

            if (resolution.action === 'skip') {
              results.push({ id: folderId, skipped: true, reason: 'User chose to skip' });
              skippedCount++;
              continue;
            }
          }

          if (operation === "move") {
            if (conflict && resolution?.action === 'overwrite') {
              const existingFolder = await models.Folder.findOne({
                where: {
                  name: folder.name,
                  parent_id: target_folder_id,
                  user_id: user.id,
                  id: { [Op.ne]: folderId }
                },
              });

              if (existingFolder) {
                await existingFolder.destroy();
              }
            }

            await folder.update({ parent_id: target_folder_id });

            await models.FileActivity.create({
              folder_id: folderId,
              user_id: user.id,
              action: 'moved',
              details: `Moved folder to ${target_folder_id ? 'folder' : 'root'}`,
              ip_address: req.ip || req.connection.remoteAddress,
              user_agent: req.get('User-Agent') || 'Unknown'
            });

            results.push({ id: folderId, success: true, operation: "moved" });
            successCount++;

          } else if (operation === "copy") {
            let copyName = folder.name;

            if (conflict) {
              if (resolution?.action === 'rename') {
                copyName = await generateUniqueName(folder.name, target_folder_id, 'folder', user.id);
              } else if (resolution?.action === 'overwrite') {
                const existingFolder = await models.Folder.findOne({
                  where: {
                    name: folder.name,
                    parent_id: target_folder_id,
                    user_id: user.id,
                  },
                });

                if (existingFolder) {
                  await existingFolder.destroy();
                }
              }
            } else {
              const existingFolder = await models.Folder.findOne({
                where: {
                  name: folder.name,
                  parent_id: target_folder_id,
                  user_id: user.id,
                },
              });

              if (existingFolder) {
                copyName = await generateUniqueName(folder.name, target_folder_id, 'folder', user.id);
              }
            }

            const copiedFolder = await models.Folder.create({
              name: copyName,
              user_id: user.id,
              parent_id: target_folder_id,
              path: folder.path ? `${folder.path}/${copyName}` : copyName,
              full_path: target_folder_id ? `${targetFolder?.full_path || ''}/${copyName}` : copyName,
            });

            try {
              const { logActivity } = await import("../utils/activityLogger");
              await logActivity({
                req,
                userId: user.id,
                action: "copied",
                details: `Copied folder: ${copyName} from ${folder.name}`,
              });
            } catch (activityError) {
              console.warn("Failed to log folder copy activity:", activityError);
            }

            results.push({
              id: folderId,
              success: true,
              operation: "copied",
              newId: copiedFolder.id,
              newName: copyName
            });
            successCount++;
          }
        } catch (folderError) {
          console.error(`Error processing folder ${folderId}:`, folderError);
          results.push({ id: folderId, error: "Failed to process folder" });
          errorCount++;
        }
      }

      const total = file_ids.length + folder_ids.length;
      let message = `Batch operation completed: ${successCount} successful`;
      if (errorCount > 0) message += `, ${errorCount} failed`;
      if (skippedCount > 0) message += `, ${skippedCount} skipped`;

      res.json({
        message,
        results,
        summary: {
          total,
          successful: successCount,
          failed: errorCount,
          skipped: skippedCount
        }
      });

    } catch (error) {
      next(error);
    }
  });

  // Enhanced batch operations with conflict detection and resolution
  router.post('/batch-operation-enhanced', authenticateToken, async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const {
        file_ids = [],
        folder_ids = [],
        target_folder_id,
        operation,
        conflict_resolutions = {},
        check_conflicts_only = false
      } = req.body;

      const user = req.user;

      // Basic validation
      if ((!file_ids || file_ids.length === 0) && (!folder_ids || folder_ids.length === 0)) {
        return res.status(400).json({ error: 'At least one file_id or folder_id is required' });
      }

      if (!operation || !['move', 'copy'].includes(operation)) {
        return res.status(400).json({ error: 'operation must be "move" or "copy"' });
      }

      // Verify target folder if specified
      let targetFolder = null;
      if (target_folder_id) {
        targetFolder = await models.Folder.findOne({
          where: { id: target_folder_id, user_id: user.id },
        });

        if (!targetFolder) {
          return res.status(404).json({ error: "Target folder not found" });
        }
      }

      // Step 1: Detect conflicts
      const conflicts: any[] = [];

      // Check file conflicts
      for (const fileId of file_ids) {
        const file = await models.File.findOne({
          where: { id: fileId, user_id: user.id },
        });

        if (!file) continue;

        // Skip if moving to same folder
        if (operation === 'move' && file.folder_id === target_folder_id) {
          continue;
        }

        // Check for existing file with same name in target folder
        const existingFile = await models.File.findOne({
          where: {
            name: file.name,
            folder_id: target_folder_id,
            user_id: user.id,
            id: { [Op.ne]: fileId } // Exclude the file itself
          },
        });

        if (existingFile) {
          conflicts.push({
            item_id: fileId,
            item_name: file.name,
            item_type: 'file',
            conflict_name: existingFile.name,
            operation
          });
        }
      }

      // Check folder conflicts
      for (const folderId of folder_ids) {
        const folder = await models.Folder.findOne({
          where: { id: folderId, user_id: user.id },
        });

        if (!folder) continue;

        // Skip if moving to same parent
        if (operation === 'move' && folder.parent_id === target_folder_id) {
          continue;
        }

        // Check for existing folder with same name in target folder
        const existingFolder = await models.Folder.findOne({
          where: {
            name: folder.name,
            parent_id: target_folder_id,
            user_id: user.id,
            id: { [Op.ne]: folderId } // Exclude the folder itself
          },
        });

        if (existingFolder) {
          conflicts.push({
            item_id: folderId,
            item_name: folder.name,
            item_type: 'folder',
            conflict_name: existingFolder.name,
            operation
          });
        }
      }

      // If only checking for conflicts, return them
      if (check_conflicts_only) {
        return res.json({
          conflicts,
          has_conflicts: conflicts.length > 0
        });
      }

      // If conflicts exist and no resolutions provided, return conflicts for user decision
      if (conflicts.length > 0 && Object.keys(conflict_resolutions).length === 0) {
        return res.status(409).json({
          error: 'Conflicts detected',
          conflicts,
          requires_resolution: true
        });
      }

      // Helper function to generate unique name
      const generateUniqueName = async (baseName: string, targetFolderId: string | null, type: 'file' | 'folder', userId: string) => {
        let newName = `Copy of ${baseName}`;
        let counter = 1;

        const checkExistence = async (name: string) => {
          if (type === 'file') {
            return await models.File.findOne({
              where: { name, folder_id: targetFolderId, user_id: userId }
            });
          } else {
            return await models.Folder.findOne({
              where: { name, parent_id: targetFolderId, user_id: userId }
            });
          }
        };

        while (await checkExistence(newName)) {
          newName = `Copy (${counter}) of ${baseName}`;
          counter++;
        }

        return newName;
      };

      // Process operations with conflict resolutions
      const results: any[] = [];
      let successCount = 0;
      let errorCount = 0;
      let skippedCount = 0;

      // Process files with enhanced conflict handling
      for (const fileId of file_ids) {
        try {
          const file = await models.File.findOne({
            where: { id: fileId, user_id: user.id },
          });

          if (!file) {
            results.push({ id: fileId, error: "File not found" });
            errorCount++;
            continue;
          }

          // Check if this file has a conflict and how to resolve it
          const conflict = conflicts.find(c => c.item_id === fileId);
          let resolution = null;

          if (conflict) {
            resolution = conflict_resolutions[fileId] || { action: 'rename', applyToAll: false };

            if (resolution.action === 'skip') {
              results.push({ id: fileId, skipped: true, reason: 'User chose to skip' });
              skippedCount++;
              continue;
            }
          }

          if (operation === "move") {
            // For move operations with overwrite, delete the existing file first
            if (conflict && resolution?.action === 'overwrite') {
              const existingFile = await models.File.findOne({
                where: {
                  name: file.name,
                  folder_id: target_folder_id,
                  user_id: user.id,
                  id: { [Op.ne]: fileId }
                },
              });

              if (existingFile) {
                await existingFile.destroy();
              }
            }

            await file.update({ folder_id: target_folder_id });

            // Log activity
            await models.FileActivity.create({
              file_id: fileId,
              user_id: user.id,
              action: 'moved',
              details: `Moved file to ${target_folder_id ? 'folder' : 'root'}`,
              ip_address: req.ip || req.connection.remoteAddress,
              user_agent: req.get('User-Agent') || 'Unknown'
            });

            results.push({ id: fileId, success: true, operation: "moved" });
            successCount++;

          } else if (operation === "copy") {
            let copyName = file.name;

            // Handle conflict resolution for copy
            if (conflict) {
              if (resolution?.action === 'rename') {
                copyName = await generateUniqueName(file.name, target_folder_id, 'file', user.id);
              } else if (resolution?.action === 'overwrite') {
                // For overwrite, delete the existing file first
                const existingFile = await models.File.findOne({
                  where: {
                    name: file.name,
                    folder_id: target_folder_id,
                    user_id: user.id,
                  },
                });

                if (existingFile) {
                  await existingFile.destroy();
                }
              }
            } else {
              // No conflict, check if name exists and auto-rename
              const existingFile = await models.File.findOne({
                where: {
                  name: file.name,
                  folder_id: target_folder_id,
                  user_id: user.id,
                },
              });

              if (existingFile) {
                copyName = await generateUniqueName(file.name, target_folder_id, 'file', user.id);
              }
            }

            // Copy file data if it exists in database storage
            let newStoragePath = file.storage_path;
            let newLoOid = null;

            if (file.storage_type === 'database' && file.lo_oid) {
              try {
                const [results] = await models.File.sequelize.query('SELECT lo_create(0) AS new_oid');
                const newOid = (results[0] as any).new_oid;

                await models.File.sequelize.query(`
                  INSERT INTO pg_largeobject
                  SELECT :newOid, pageno, data FROM pg_largeobject WHERE loid = :oldOid
                `, {
                  replacements: { oldOid: file.lo_oid, newOid: newOid }
                });

                newLoOid = newOid;
              } catch (loError) {
                console.warn('Failed to copy large object, using filesystem path:', loError);
                newStoragePath = file.storage_path;
              }
            }

            const copiedFile = await models.File.create({
              name: copyName,
              original_name: file.original_name,
              mime_type: file.mime_type,
              size: file.size,
              user_id: user.id,
              folder_id: target_folder_id,
              storage_type: file.storage_type,
              storage_path: newStoragePath,
              lo_oid: newLoOid,
              checksum: file.checksum,
              is_public: false,
            });

            // Log copy activity
            try {
              const { logActivity } = await import("../utils/activityLogger");
              await logActivity({
                req,
                userId: user.id,
                action: "copied",
                fileId: copiedFile.id,
                details: `Copied from ${file.name}`,
              });
            } catch (activityError) {
              console.warn("Failed to log copy activity:", activityError);
            }

            results.push({
              id: fileId,
              success: true,
              operation: "copied",
              newId: copiedFile.id,
              newName: copyName
            });
            successCount++;
          }
        } catch (fileError) {
          console.error(`Error processing file ${fileId}:`, fileError);
          results.push({ id: fileId, error: "Failed to process file" });
          errorCount++;
        }
      }

      // Process folders with enhanced conflict handling
      for (const folderId of folder_ids) {
        try {
          const folder = await models.Folder.findOne({
            where: { id: folderId, user_id: user.id },
          });

          if (!folder) {
            results.push({ id: folderId, error: "Folder not found" });
            errorCount++;
            continue;
          }

          const conflict = conflicts.find(c => c.item_id === folderId);
          let resolution = null;

          if (conflict) {
            resolution = conflict_resolutions[folderId] || { action: 'rename', applyToAll: false };

            if (resolution.action === 'skip') {
              results.push({ id: folderId, skipped: true, reason: 'User chose to skip' });
              skippedCount++;
              continue;
            }
          }

          if (operation === "move") {
            if (conflict && resolution?.action === 'overwrite') {
              const existingFolder = await models.Folder.findOne({
                where: {
                  name: folder.name,
                  parent_id: target_folder_id,
                  user_id: user.id,
                  id: { [Op.ne]: folderId }
                },
              });

              if (existingFolder) {
                await existingFolder.destroy();
              }
            }

            await folder.update({ parent_id: target_folder_id });

            await models.FileActivity.create({
              folder_id: folderId,
              user_id: user.id,
              action: 'moved',
              details: `Moved folder to ${target_folder_id ? 'folder' : 'root'}`,
              ip_address: req.ip || req.connection.remoteAddress,
              user_agent: req.get('User-Agent') || 'Unknown'
            });

            results.push({ id: folderId, success: true, operation: "moved" });
            successCount++;

          } else if (operation === "copy") {
            let copyName = folder.name;

            if (conflict) {
              if (resolution?.action === 'rename') {
                copyName = await generateUniqueName(folder.name, target_folder_id, 'folder', user.id);
              } else if (resolution?.action === 'overwrite') {
                const existingFolder = await models.Folder.findOne({
                  where: {
                    name: folder.name,
                    parent_id: target_folder_id,
                    user_id: user.id,
                  },
                });

                if (existingFolder) {
                  await existingFolder.destroy();
                }
              }
            } else {
              const existingFolder = await models.Folder.findOne({
                where: {
                  name: folder.name,
                  parent_id: target_folder_id,
                  user_id: user.id,
                },
              });

              if (existingFolder) {
                copyName = await generateUniqueName(folder.name, target_folder_id, 'folder', user.id);
              }
            }

            const copiedFolder = await models.Folder.create({
              name: copyName,
              user_id: user.id,
              parent_id: target_folder_id,
              path: folder.path ? `${folder.path}/${copyName}` : copyName,
              full_path: target_folder_id ? `${targetFolder?.full_path || ''}/${copyName}` : copyName,
            });

            try {
              const { logActivity } = await import("../utils/activityLogger");
              await logActivity({
                req,
                userId: user.id,
                action: "copied",
                details: `Copied folder: ${copyName} from ${folder.name}`,
              });
            } catch (activityError) {
              console.warn("Failed to log folder copy activity:", activityError);
            }

            results.push({
              id: folderId,
              success: true,
              operation: "copied",
              newId: copiedFolder.id,
              newName: copyName
            });
            successCount++;
          }
        } catch (folderError) {
          console.error(`Error processing folder ${folderId}:`, folderError);
          results.push({ id: folderId, error: "Failed to process folder" });
          errorCount++;
        }
      }

      const total = file_ids.length + folder_ids.length;
      let message = `Batch operation completed: ${successCount} successful`;
      if (errorCount > 0) message += `, ${errorCount} failed`;
      if (skippedCount > 0) message += `, ${skippedCount} skipped`;

      res.json({
        message,
        results,
        summary: {
          total,
          successful: successCount,
          failed: errorCount,
          skipped: skippedCount
        }
      });

    } catch (error) {
      next(error);
    }
  });

  // Update/rename file
  router.put('/:id', authenticateToken, handleUpdateFile);

  // Recursive search endpoint
  router.get('/search/recursive', authenticateToken, async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const user = req.user;
      const query = req.query.q as string;

      if (!query || query.trim().length === 0) {
        return res.json({ results: [] });
      }

      const searchTerm = query.trim();
      console.log(`🔍 Recursive search requested by ${user.name} for: "${searchTerm}"`);

      // Search files and folders that match the query
      const whereCondition = {
        user_id: user.id,
        name: {
          [Op.iLike]: `%${searchTerm}%` // Case-insensitive search
        }
      };

      // Search files
      const files = await models.File.findAll({
        where: whereCondition,
        include: [
          {
            model: models.Folder,
            as: 'folder',
            attributes: ['id', 'name', 'path', 'full_path'],
            required: false
          },
          {
            model: models.SharedFile,
            as: 'shares',
            attributes: ['to_user_id', 'from_user_id', 'created_at'],
            include: [
              {
                model: models.User,
                as: 'toUser',
                attributes: ['name']
              }
            ],
            required: false
          }
        ],
        order: [['updated_at', 'DESC']],
        limit: 50 // Limit results for performance
      });

      // Search folders
      const folders = await models.Folder.findAll({
        where: whereCondition,
        include: [
          {
            model: models.Folder,
            as: 'parent',
            attributes: ['id', 'name', 'path'],
            required: false
          }
        ],
        order: [['updated_at', 'DESC']],
        limit: 50 // Limit results for performance
      });

      // Format results for frontend
      const results = [];

      // Add file results
      files.forEach((file: any) => {
        const folderPath = file.folder?.full_path || file.folder?.path || '/';
        const sharedWith = file.shares?.length || 0;
        const sharedUsers = file.shares?.map((sf: any) => sf.toUser?.name).filter(Boolean) || [];

        results.push({
          id: file.id,
          name: file.name,
          type: 'file',
          size: file.size,
          mimeType: file.mime_type,
          modifiedAt: file.updated_at,
          createdAt: file.created_at,
          sharedWith: sharedWith,
          sharedWithUsers: sharedUsers,
          path: folderPath,
          parentFolder: file.folder ? {
            id: file.folder.id,
            name: file.folder.name
          } : null
        });
      });

      // Add folder results
      folders.forEach((folder: any) => {
        const parentPath = folder.parent?.path || '/';

        results.push({
          id: folder.id,
          name: folder.name,
          type: 'folder',
          modifiedAt: folder.updated_at,
          createdAt: folder.created_at,
          path: parentPath,
          parentFolder: folder.parent ? {
            id: folder.parent.id,
            name: folder.parent.name
          } : null,
          fileCount: 0, // Could be enhanced to count files in folder
          subfolderCount: 0 // Could be enhanced to count subfolders
        });
      });

      // Sort by relevance (exact matches first, then by date)
      results.sort((a, b) => {
        // Exact name matches first
        const aExact = a.name.toLowerCase() === searchTerm.toLowerCase();
        const bExact = b.name.toLowerCase() === searchTerm.toLowerCase();

        if (aExact && !bExact) return -1;
        if (!aExact && bExact) return 1;

        // Then by name similarity (starts with search term)
        const aStarts = a.name.toLowerCase().startsWith(searchTerm.toLowerCase());
        const bStarts = b.name.toLowerCase().startsWith(searchTerm.toLowerCase());

        if (aStarts && !bStarts) return -1;
        if (!aStarts && bStarts) return 1;

        // Finally by modification date
        return new Date(b.modifiedAt).getTime() - new Date(a.modifiedAt).getTime();
      });

      console.log(`✅ Search completed: ${results.length} results found for "${searchTerm}"`);

      res.json({
        results: results,
        totalCount: results.length,
        query: searchTerm
      });

    } catch (error) {
      console.error('Error in recursive search:', error);
      res.status(500).json({
        error: 'Search failed',
        message: 'Unable to perform search at this time'
      });
    }
  });

  return router;
}

export default createFileRoutes;
