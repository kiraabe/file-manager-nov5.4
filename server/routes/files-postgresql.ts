import express, { Request, Response, NextFunction } from 'express';
import multer from 'multer';
import { authenticateToken } from '../auth';
import { HybridFileStorage } from '../services/hybridFileStorageOptimized';
import { models } from '../db/postgresql-init';
import { getClientIP, getUserAgent } from '../utils/activityLogger';

interface AuthenticatedRequest extends Request {
  user?: any;
}

export function createFileRoutes(fileStorage: HybridFileStorage) {
  const router = express.Router();

  // Configure multer for file uploads
  const upload = multer({
    storage: multer.memoryStorage(),
    limits: {
      fileSize: parseInt(process.env.MAX_FILE_SIZE || '1073741824') // 1GB default
    },
    fileFilter: (req, file, cb) => {
      // Basic file type validation
      const allowedMimeTypes = [
        'image/jpeg', 'image/png', 'image/gif', 'image/webp',
        'application/pdf', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        'application/vnd.ms-excel', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'application/vnd.ms-powerpoint', 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
        'text/plain', 'text/csv', 'application/json',
        'video/mp4', 'video/mpeg', 'video/quicktime',
        'audio/mpeg', 'audio/wav', 'audio/ogg',
        'application/zip', 'application/x-rar-compressed'
      ];
      
      if (allowedMimeTypes.includes(file.mimetype)) {
        cb(null, true);
      } else {
        cb(new Error(`File type ${file.mimetype} is not allowed`));
      }
    }
  });

  // Upload file
  router.post('/upload', authenticateToken, upload.single('file'), async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      if (!req.file) {
        return res.status(400).json({ error: 'No file uploaded' });
      }

      const { originalname, mimetype, buffer, size } = req.file;
      const folderId = req.body.folderId || null;
      const isPublic = req.body.isPublic === 'true';

      const result = await fileStorage.storeFile(
        req.user.id,
        buffer,
        originalname,
        size,
        mimetype,
        { folderId, isPublic }
      );

      // Log activity with client info
      await models.FileActivity.create({
        file_id: result.file.id,
        user_id: req.user.id,
        action: 'upload',
        ip_address: getClientIP(req),
        user_agent: getUserAgent(req),
        details: JSON.stringify({
          fileName: originalname,
          fileSize: size,
          mimeType: mimetype,
          storageType: result.file.storage_type,
          wasDuplicate: result.wasDuplicate
        })
      });

      res.status(result.wasDuplicate ? 200 : 201).json({
        message: result.wasDuplicate ? 'File already exists' : 'File uploaded successfully',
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
      next(error);
    }
  });

  // Download file
  router.get('/:id/download', authenticateToken, async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const fileInfo = await fileStorage.getFileStream(req.params.id, req.user.id);
      
      // Log download activity
      await models.FileActivity.create({
        file_id: req.params.id,
        user_id: req.user.id,
        action: 'download',
        ip_address: getClientIP(req),
        user_agent: getUserAgent(req),
        details: JSON.stringify({
          fileName: fileInfo.fileName,
          fileSize: fileInfo.size
        })
      });

      res.setHeader('Content-Type', fileInfo.mimeType);
      res.setHeader('Content-Length', fileInfo.size);
      res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(fileInfo.fileName)}"`);
      res.setHeader('Cache-Control', 'private, max-age=3600'); // Cache for 1 hour
      
      fileInfo.stream.pipe(res);
    } catch (error) {
      next(error);
    }
  });

  // Stream file (for preview)
  router.get('/:id/stream', authenticateToken, async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const fileInfo = await fileStorage.getFileStream(req.params.id, req.user.id);
      
      res.setHeader('Content-Type', fileInfo.mimeType);
      res.setHeader('Content-Length', fileInfo.size);
      res.setHeader('Cache-Control', 'private, max-age=3600');
      
      // Support range requests for video/audio streaming
      const range = req.headers.range;
      if (range && fileInfo.mimeType.startsWith('video/') || fileInfo.mimeType.startsWith('audio/')) {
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

  // Get file info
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
            required: false,
            include: [
              {
                model: models.User,
                as: 'fromUser',
                attributes: ['id', 'name', 'email']
              }
            ]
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
        folder: file.folder,
        sharedBy: file.shares?.[0]?.fromUser || null
      });
    } catch (error) {
      next(error);
    }
  });

  // Update file metadata
  router.patch('/:id', authenticateToken, async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const file = await models.File.findOne({
        where: { id: req.params.id, user_id: req.user.id }
      });

      if (!file) {
        return res.status(404).json({ error: 'File not found or access denied' });
      }

      const allowedUpdates = ['name', 'is_public'];
      const updates: any = {};
      
      for (const field of allowedUpdates) {
        if (req.body[field] !== undefined) {
          updates[field] = req.body[field];
        }
      }

      if (Object.keys(updates).length === 0) {
        return res.status(400).json({ error: 'No valid updates provided' });
      }

      await file.update(updates);

      // Log activity
      await models.FileActivity.create({
        file_id: file.id,
        user_id: req.user.id,
        action: 'update',
        ip_address: getClientIP(req),
        user_agent: getUserAgent(req),
        details: JSON.stringify({ updates })
      });

      res.json({
        message: 'File updated successfully',
        file: {
          id: file.id,
          name: file.name,
          isPublic: file.is_public,
          updatedAt: file.updated_at
        }
      });
    } catch (error) {
      next(error);
    }
  });

  // Delete file
  router.delete('/:id', authenticateToken, async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      await fileStorage.deleteFile(req.params.id, req.user.id);
      
      res.json({ message: 'File deleted successfully' });
    } catch (error) {
      next(error);
    }
  });

  // Move file to different folder
  router.post('/:id/move', authenticateToken, async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const { folderId } = req.body;
      
      await fileStorage.moveFile(req.params.id, req.user.id, folderId);
      
      res.json({ message: 'File moved successfully' });
    } catch (error) {
      next(error);
    }
  });

  // Copy file
  router.post('/:id/copy', authenticateToken, async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const { folderId, name } = req.body;
      
      const copiedFile = await fileStorage.copyFile(req.params.id, req.user.id, folderId, name);
      
      res.status(201).json({
        message: 'File copied successfully',
        file: {
          id: copiedFile.id,
          name: copiedFile.name,
          size: copiedFile.size,
          mimeType: copiedFile.mime_type
        }
      });
    } catch (error) {
      next(error);
    }
  });

  // Share file with another user
  router.post('/:id/share', authenticateToken, async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const { userId, permission = 'read', expiresAt } = req.body;
      
      if (!userId) {
        return res.status(400).json({ error: 'User ID is required' });
      }

      const expirationDate = expiresAt ? new Date(expiresAt) : undefined;
      
      const sharedFile = await fileStorage.shareFile(
        req.params.id,
        req.user.id,
        userId,
        permission,
        expirationDate
      );

      res.status(201).json({
        message: 'File shared successfully',
        share: {
          id: sharedFile.id,
          permission: sharedFile.permission,
          expiresAt: sharedFile.expires_at,
          createdAt: sharedFile.created_at
        }
      });
    } catch (error) {
      next(error);
    }
  });

  // Get user's files
  router.get('/', authenticateToken, async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const page = parseInt(req.query.page as string) || 1;
      const limit = parseInt(req.query.limit as string) || 20;
      const offset = (page - 1) * limit;
      
      const folderId = req.query.folderId as string || null;
      const search = req.query.search as string;
      const sortBy = req.query.sortBy as string || 'created_at';
      const sortOrder = req.query.sortOrder as string || 'DESC';

      const whereClause: any = { user_id: req.user.id };
      
      if (folderId) {
        whereClause.folder_id = folderId;
      } else if (req.query.folderId === null) {
        whereClause.folder_id = null; // Root level files
      }

      if (search) {
        whereClause.name = { [models.File.sequelize!.Sequelize.Op.iLike]: `%${search}%` };
      }

      const { rows: files, count } = await models.File.findAndCountAll({
        where: whereClause,
        include: [
          {
            model: models.Folder,
            as: 'folder',
            attributes: ['id', 'name', 'path']
          }
        ],
        order: [[sortBy, sortOrder]],
        limit,
        offset,
        attributes: [
          'id', 'name', 'size', 'mime_type', 'storage_type', 
          'is_public', 'created_at', 'updated_at'
        ]
      });

      res.json({
        files,
        pagination: {
          page,
          limit,
          total: count,
          pages: Math.ceil(count / limit)
        }
      });
    } catch (error) {
      next(error);
    }
  });

  // Get shared files
  router.get('/shared/received', authenticateToken, async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const sharedFiles = await models.SharedFile.findAll({
        where: { to_user_id: req.user.id },
        include: [
          {
            model: models.File,
            as: 'file',
            attributes: ['id', 'name', 'size', 'mime_type', 'created_at']
          },
          {
            model: models.User,
            as: 'fromUser',
            attributes: ['id', 'name', 'email']
          }
        ],
        order: [['created_at', 'DESC']]
      });

      res.json({ sharedFiles });
    } catch (error) {
      next(error);
    }
  });

  // Get storage usage
  router.get('/storage/usage', authenticateToken, async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const usage = await fileStorage.getUserStorageUsage(req.user.id);
      
      const user = await models.User.findByPk(req.user.id, {
        attributes: ['storage_limit']
      });

      res.json({
        ...usage,
        storageLimit: user?.storage_limit || 0,
        usagePercentage: user?.storage_limit ? (usage.totalSize / user.storage_limit) * 100 : 0
      });
    } catch (error) {
      next(error);
    }
  });

  return router;
}

export default createFileRoutes;
