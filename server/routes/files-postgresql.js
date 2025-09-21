const express = require('express');
const multer = require('multer');
const { Op } = require('sequelize');
const HybridFileStorage = require('../services/hybridFileStorage');
const { sequelize } = require('../../config/database');
const auth = require('../middleware/auth-postgresql');
const { validateFileUpload, validateFileAccess } = require('../middleware/validation');
const { rateLimitFileOperations } = require('../middleware/rateLimiting');
const { logActivity } = require('../middleware/activityLogger');

const router = express.Router();
const fileStorage = new HybridFileStorage();

// Configure multer for memory storage with size limits
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: parseInt(process.env.MAX_FILE_SIZE) || 1073741824, // 1GB
    files: 10 // Max 10 files per request
  },
  fileFilter: (req, file, cb) => {
    // Basic file type validation
    const allowedMimes = process.env.ALLOWED_MIME_TYPES?.split(',') || [];
    if (allowedMimes.length === 0 || allowedMimes.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error(`File type ${file.mimetype} not allowed`), false);
    }
  }
});

/**
 * Upload single file with optimized transaction handling
 */
router.post('/upload', 
  auth,
  rateLimitFileOperations,
  upload.single('file'),
  validateFileUpload,
  logActivity('file_upload_attempt'),
  async (req, res, next) => {
    let transaction;
    
    try {
      if (!req.file) {
        return res.status(400).json({ 
          error: 'No file uploaded',
          code: 'NO_FILE'
        });
      }

      const { originalname, mimetype, buffer, size } = req.file;
      const { folderId, description, tags, isPublic } = req.body;
      
      // Parse tags if provided
      const parsedTags = tags ? JSON.parse(tags) : [];
      
      // Start transaction
      transaction = await sequelize.transaction({
        isolationLevel: sequelize.Transaction.ISOLATION_LEVELS.READ_COMMITTED
      });

      // Store file with transaction
      const result = await fileStorage.storeFile(
        req.user.id,
        buffer,
        originalname,
        size,
        mimetype,
        {
          folderId: folderId || null,
          description: description || null,
          tags: parsedTags,
          isPublic: isPublic === 'true',
          transaction,
          ipAddress: req.ip,
          userAgent: req.get('User-Agent'),
          sessionId: req.session?.id
        }
      );

      await transaction.commit();

      // Log successful upload
      req.activityDetails = {
        fileName: originalname,
        fileSize: size,
        storageMethod: result.storageMethod,
        wasDuplicate: result.wasDuplicate
      };

      res.status(result.wasDuplicate ? 200 : 201).json({
        success: true,
        message: result.wasDuplicate ? 'File already exists' : 'File uploaded successfully',
        file: {
          id: result.file.id,
          name: result.file.name,
          size: result.file.size,
          mimeType: result.file.mime_type,
          storageType: result.file.storage_type,
          checksum: result.file.checksum,
          createdAt: result.file.created_at
        },
        wasDuplicate: result.wasDuplicate
      });

    } catch (error) {
      if (transaction) await transaction.rollback();
      
      // Enhanced error handling
      if (error.message.includes('Storage limit exceeded')) {
        return res.status(413).json({
          error: 'Storage limit exceeded',
          code: 'STORAGE_LIMIT_EXCEEDED'
        });
      }
      
      if (error.message.includes('File size exceeds')) {
        return res.status(413).json({
          error: 'File too large',
          code: 'FILE_TOO_LARGE'
        });
      }

      next(error);
    }
  }
);

/**
 * Batch file upload with optimized processing
 */
router.post('/upload/batch',
  auth,
  rateLimitFileOperations,
  upload.array('files', 10),
  async (req, res, next) => {
    let transaction;
    const results = [];
    const errors = [];

    try {
      if (!req.files || req.files.length === 0) {
        return res.status(400).json({
          error: 'No files uploaded',
          code: 'NO_FILES'
        });
      }

      transaction = await sequelize.transaction({
        isolationLevel: sequelize.Transaction.ISOLATION_LEVELS.READ_COMMITTED
      });

      // Process files concurrently but with controlled parallelism
      const batchSize = 3; // Process 3 files at a time
      for (let i = 0; i < req.files.length; i += batchSize) {
        const batch = req.files.slice(i, i + batchSize);
        
        const batchPromises = batch.map(async (file) => {
          try {
            const result = await fileStorage.storeFile(
              req.user.id,
              file.buffer,
              file.originalname,
              file.size,
              file.mimetype,
              {
                folderId: req.body.folderId || null,
                transaction,
                ipAddress: req.ip,
                userAgent: req.get('User-Agent')
              }
            );
            
            return { success: true, file: result.file, fileName: file.originalname };
          } catch (error) {
            return { success: false, fileName: file.originalname, error: error.message };
          }
        });

        const batchResults = await Promise.all(batchPromises);
        
        batchResults.forEach(result => {
          if (result.success) {
            results.push(result);
          } else {
            errors.push(result);
          }
        });
      }

      await transaction.commit();

      res.json({
        success: true,
        message: `${results.length} files uploaded successfully`,
        results,
        errors: errors.length > 0 ? errors : undefined,
        summary: {
          successful: results.length,
          failed: errors.length,
          total: req.files.length
        }
      });

    } catch (error) {
      if (transaction) await transaction.rollback();
      next(error);
    }
  }
);

/**
 * Download file with streaming and caching
 */
router.get('/:id/download',
  auth,
  validateFileAccess,
  logActivity('file_download'),
  async (req, res, next) => {
    try {
      const { stream, metadata } = await fileStorage.getFileStream(
        req.params.id,
        req.user.id,
        {
          ipAddress: req.ip,
          userAgent: req.get('User-Agent'),
          sessionId: req.session?.id
        }
      );

      // Set appropriate headers
      res.setHeader('Content-Type', metadata.mimeType);
      res.setHeader('Content-Length', metadata.size);
      res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(metadata.fileName)}"`);
      res.setHeader('Cache-Control', 'private, max-age=3600'); // 1 hour cache
      res.setHeader('ETag', `"${metadata.checksum}"`);
      
      // Check if client has cached version
      if (req.headers['if-none-match'] === `"${metadata.checksum}"`) {
        return res.status(304).end();
      }

      // Pipe stream to response
      stream.pipe(res);

      // Log download details
      req.activityDetails = {
        fileName: metadata.fileName,
        fileSize: metadata.size,
        mimeType: metadata.mimeType
      };

    } catch (error) {
      if (error.message.includes('File not found')) {
        return res.status(404).json({
          error: 'File not found',
          code: 'FILE_NOT_FOUND'
        });
      }
      
      if (error.message.includes('Access denied')) {
        return res.status(403).json({
          error: 'Access denied',
          code: 'ACCESS_DENIED'
        });
      }

      next(error);
    }
  }
);

/**
 * Get file information with related data
 */
router.get('/:id',
  auth,
  validateFileAccess,
  async (req, res, next) => {
    try {
      const file = await sequelize.models.File.findOne({
        where: { id: req.params.id },
        include: [
          {
            model: sequelize.models.User,
            as: 'user',
            attributes: ['id', 'name', 'email']
          },
          {
            model: sequelize.models.Folder,
            as: 'folder',
            attributes: ['id', 'name', 'path', 'full_path']
          },
          {
            model: sequelize.models.SharedFile,
            as: 'sharedFiles',
            where: { to_user_id: req.user.id },
            required: false,
            attributes: ['permission', 'expires_at', 'shared_at']
          },
          {
            model: sequelize.models.File,
            as: 'versions',
            attributes: ['id', 'version_number', 'created_at'],
            order: [['version_number', 'DESC']],
            limit: 5
          }
        ]
      });

      if (!file) {
        return res.status(404).json({
          error: 'File not found',
          code: 'FILE_NOT_FOUND'
        });
      }

      // Check access permissions
      const hasAccess = file.user_id === req.user.id || 
                       file.is_public || 
                       file.sharedFiles.length > 0 ||
                       req.user.role === 'admin';

      if (!hasAccess) {
        return res.status(403).json({
          error: 'Access denied',
          code: 'ACCESS_DENIED'
        });
      }

      // Get storage usage stats if user owns the file
      let storageStats = null;
      if (file.user_id === req.user.id) {
        storageStats = await fileStorage.getUserStorageStats(req.user.id);
      }

      res.json({
        success: true,
        file: {
          id: file.id,
          name: file.name,
          originalName: file.original_name,
          mimeType: file.mime_type,
          size: file.size,
          storageType: file.storage_type,
          description: file.description,
          tags: file.tags,
          isPublic: file.is_public,
          isEncrypted: file.is_encrypted,
          downloadCount: file.download_count,
          lastAccessedAt: file.last_accessed_at,
          createdAt: file.created_at,
          updatedAt: file.updated_at,
          user: file.user,
          folder: file.folder,
          versions: file.versions,
          sharedFiles: file.sharedFiles,
          previewAvailable: file.preview_available,
          thumbnailPath: file.thumbnail_path
        },
        storageStats
      });

    } catch (error) {
      next(error);
    }
  }
);

/**
 * Update file metadata with optimistic locking
 */
router.put('/:id',
  auth,
  validateFileAccess,
  logActivity('file_update'),
  async (req, res, next) => {
    let transaction;
    
    try {
      const { name, description, tags, isPublic } = req.body;
      
      transaction = await sequelize.transaction();

      // Get current file with row-level locking
      const file = await sequelize.models.File.findOne({
        where: { 
          id: req.params.id,
          user_id: req.user.id 
        },
        lock: transaction.LOCK.UPDATE,
        transaction
      });

      if (!file) {
        await transaction.rollback();
        return res.status(404).json({
          error: 'File not found or access denied',
          code: 'FILE_NOT_FOUND'
        });
      }

      // Track changes for activity log
      const oldValues = {
        name: file.name,
        description: file.description,
        tags: file.tags,
        isPublic: file.is_public
      };

      const updates = {};
      if (name && name !== file.name) updates.name = name;
      if (description !== undefined) updates.description = description;
      if (tags) updates.tags = Array.isArray(tags) ? tags : JSON.parse(tags);
      if (isPublic !== undefined) updates.is_public = isPublic;

      if (Object.keys(updates).length === 0) {
        await transaction.rollback();
        return res.status(400).json({
          error: 'No valid updates provided',
          code: 'NO_UPDATES'
        });
      }

      await file.update(updates, { transaction });

      // Log the update activity
      await sequelize.models.FileActivity.create({
        file_id: file.id,
        user_id: req.user.id,
        action: 'update',
        details: { updates },
        old_values: oldValues,
        new_values: updates,
        ip_address: req.ip,
        user_agent: req.get('User-Agent')
      }, { transaction });

      await transaction.commit();

      res.json({
        success: true,
        message: 'File updated successfully',
        file: {
          id: file.id,
          name: file.name,
          description: file.description,
          tags: file.tags,
          isPublic: file.is_public,
          updatedAt: file.updated_at
        }
      });

    } catch (error) {
      if (transaction) await transaction.rollback();
      next(error);
    }
  }
);

/**
 * Delete file with secure cleanup
 */
router.delete('/:id',
  auth,
  validateFileAccess,
  logActivity('file_delete'),
  async (req, res, next) => {
    try {
      const result = await fileStorage.deleteFile(
        req.params.id,
        req.user.id,
        {
          ipAddress: req.ip,
          userAgent: req.get('User-Agent'),
          sessionId: req.session?.id
        }
      );

      req.activityDetails = {
        deletedFile: result.deletedFile
      };

      res.json({
        success: true,
        message: 'File deleted successfully',
        deletedFile: result.deletedFile
      });

    } catch (error) {
      if (error.message.includes('File not found')) {
        return res.status(404).json({
          error: 'File not found',
          code: 'FILE_NOT_FOUND'
        });
      }

      next(error);
    }
  }
);

/**
 * Move file to different folder
 */
router.put('/:id/move',
  auth,
  validateFileAccess,
  logActivity('file_move'),
  async (req, res, next) => {
    try {
      const { folderId } = req.body;
      
      const result = await fileStorage.moveFile(
        req.params.id,
        req.user.id,
        folderId,
        {
          ipAddress: req.ip,
          userAgent: req.get('User-Agent')
        }
      );

      req.activityDetails = {
        fileName: result.file.name,
        toFolderId: folderId
      };

      res.json({
        success: true,
        message: 'File moved successfully',
        file: result.file
      });

    } catch (error) {
      next(error);
    }
  }
);

/**
 * Copy file with new name
 */
router.post('/:id/copy',
  auth,
  validateFileAccess,
  rateLimitFileOperations,
  logActivity('file_copy'),
  async (req, res, next) => {
    try {
      const { folderId, newName } = req.body;
      
      const result = await fileStorage.copyFile(
        req.params.id,
        req.user.id,
        folderId,
        newName,
        {
          ipAddress: req.ip,
          userAgent: req.get('User-Agent')
        }
      );

      req.activityDetails = {
        originalFileName: req.body.originalFileName,
        newFileName: newName || `Copy of ${req.body.originalFileName}`,
        toFolderId: folderId
      };

      res.status(201).json({
        success: true,
        message: 'File copied successfully',
        file: result.file
      });

    } catch (error) {
      next(error);
    }
  }
);

/**
 * Share file with user
 */
router.post('/:id/share',
  auth,
  validateFileAccess,
  logActivity('file_share'),
  async (req, res, next) => {
    let transaction;
    
    try {
      const { userId, permission = 'read', expiresAt, message } = req.body;

      if (!userId) {
        return res.status(400).json({
          error: 'User ID is required',
          code: 'USER_ID_REQUIRED'
        });
      }

      transaction = await sequelize.transaction();

      // Verify target user exists
      const targetUser = await sequelize.models.User.findByPk(userId, {
        attributes: ['id', 'name', 'email'],
        transaction
      });

      if (!targetUser) {
        await transaction.rollback();
        return res.status(404).json({
          error: 'Target user not found',
          code: 'USER_NOT_FOUND'
        });
      }

      // Verify file ownership
      const file = await sequelize.models.File.findOne({
        where: { 
          id: req.params.id,
          user_id: req.user.id 
        },
        transaction
      });

      if (!file) {
        await transaction.rollback();
        return res.status(404).json({
          error: 'File not found or access denied',
          code: 'FILE_NOT_FOUND'
        });
      }

      // Check if already shared
      const existingShare = await sequelize.models.SharedFile.findOne({
        where: {
          file_id: req.params.id,
          from_user_id: req.user.id,
          to_user_id: userId
        },
        transaction
      });

      if (existingShare) {
        await transaction.rollback();
        return res.status(409).json({
          error: 'File already shared with this user',
          code: 'ALREADY_SHARED'
        });
      }

      // Create share record
      const sharedFile = await sequelize.models.SharedFile.create({
        file_id: req.params.id,
        from_user_id: req.user.id,
        to_user_id: userId,
        permission,
        expires_at: expiresAt ? new Date(expiresAt) : null,
        message: message || null
      }, { transaction });

      // Create notification for target user
      await sequelize.models.Notification.create({
        user_id: userId,
        title: 'File shared with you',
        message: `${req.user.name} shared "${file.name}" with you${message ? ': ' + message : ''}`,
        type: 'share',
        priority: 'medium',
        related_file_id: req.params.id,
        related_user_id: req.user.id,
        action_url: `/files/${req.params.id}`
      }, { transaction });

      // Log activity
      await sequelize.models.FileActivity.create({
        file_id: req.params.id,
        user_id: req.user.id,
        action: 'share',
        details: {
          sharedWith: targetUser.email,
          permission,
          expiresAt,
          message
        },
        ip_address: req.ip,
        user_agent: req.get('User-Agent')
      }, { transaction });

      await transaction.commit();

      res.status(201).json({
        success: true,
        message: 'File shared successfully',
        sharedFile: {
          id: sharedFile.id,
          permission: sharedFile.permission,
          expiresAt: sharedFile.expires_at,
          sharedAt: sharedFile.shared_at,
          targetUser: {
            id: targetUser.id,
            name: targetUser.name,
            email: targetUser.email
          }
        }
      });

    } catch (error) {
      if (transaction) await transaction.rollback();
      next(error);
    }
  }
);

/**
 * List user's files with advanced filtering and pagination
 */
router.get('/',
  auth,
  async (req, res, next) => {
    try {
      const {
        folderId,
        search,
        mimeType,
        tags,
        sortBy = 'created_at',
        sortOrder = 'DESC',
        page = 1,
        limit = 50
      } = req.query;

      const offset = (parseInt(page) - 1) * parseInt(limit);
      const whereClause = { user_id: req.user.id };

      // Filter by folder
      if (folderId) {
        whereClause.folder_id = folderId;
      }

      // Search in file names and descriptions
      if (search) {
        whereClause[Op.or] = [
          { name: { [Op.iLike]: `%${search}%` } },
          { description: { [Op.iLike]: `%${search}%` } }
        ];
      }

      // Filter by MIME type
      if (mimeType) {
        whereClause.mime_type = { [Op.iLike]: `${mimeType}%` };
      }

      // Filter by tags
      if (tags) {
        const tagArray = Array.isArray(tags) ? tags : [tags];
        whereClause.tags = { [Op.overlap]: tagArray };
      }

      // Execute query with counting
      const { count, rows } = await sequelize.models.File.findAndCountAll({
        where: whereClause,
        include: [
          {
            model: sequelize.models.Folder,
            as: 'folder',
            attributes: ['id', 'name', 'path']
          }
        ],
        order: [[sortBy, sortOrder.toUpperCase()]],
        limit: parseInt(limit),
        offset,
        distinct: true
      });

      // Get storage stats
      const storageStats = await fileStorage.getUserStorageStats(req.user.id);

      res.json({
        success: true,
        files: rows.map(file => ({
          id: file.id,
          name: file.name,
          mimeType: file.mime_type,
          size: file.size,
          storageType: file.storage_type,
          description: file.description,
          tags: file.tags,
          isPublic: file.is_public,
          downloadCount: file.download_count,
          lastAccessedAt: file.last_accessed_at,
          createdAt: file.created_at,
          folder: file.folder,
          previewAvailable: file.preview_available
        })),
        pagination: {
          total: count,
          page: parseInt(page),
          limit: parseInt(limit),
          totalPages: Math.ceil(count / parseInt(limit)),
          hasNext: offset + parseInt(limit) < count,
          hasPrev: parseInt(page) > 1
        },
        storageStats
      });

    } catch (error) {
      next(error);
    }
  }
);

/**
 * Get user storage statistics
 */
router.get('/storage/stats',
  auth,
  async (req, res, next) => {
    try {
      const stats = await fileStorage.getUserStorageStats(req.user.id);
      
      res.json({
        success: true,
        storageStats: stats
      });

    } catch (error) {
      next(error);
    }
  }
);

module.exports = router;
