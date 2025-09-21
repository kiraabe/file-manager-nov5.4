const fs = require('fs').promises;
const path = require('path');
const crypto = require('crypto');
const { Readable, PassThrough } = require('stream');
const { pipeline } = require('stream/promises');
const sharp = require('sharp'); // For image processing
const { sequelize } = require('../../config/database');

class HybridFileStorage {
  constructor() {
    this.uploadDir = process.env.UPLOAD_DIR || path.join(__dirname, '../../uploads');
    this.tempDir = path.join(this.uploadDir, 'temp');
    this.thumbnailDir = path.join(this.uploadDir, 'thumbnails');
    
    // Storage thresholds
    this.databaseStorageThreshold = parseInt(process.env.DB_STORAGE_THRESHOLD) || 104857600; // 100MB
    this.maxFileSize = parseInt(process.env.MAX_FILE_SIZE) || 1073741824; // 1GB
    
    this.initializeDirectories();
  }

  async initializeDirectories() {
    try {
      const directories = [this.uploadDir, this.tempDir, this.thumbnailDir];
      for (const dir of directories) {
        await fs.mkdir(dir, { recursive: true });
      }
      console.log('✅ File storage directories initialized');
    } catch (error) {
      console.error('❌ Failed to initialize storage directories:', error);
    }
  }

  /**
   * Store a file using hybrid approach (database for small, filesystem for large)
   */
  async storeFile(userId, fileStream, fileName, fileSize, mimeType, options = {}) {
    const transaction = await sequelize.transaction();
    
    try {
      // Validate inputs
      await this.validateFileUpload(userId, fileSize, mimeType, transaction);
      
      // Generate file metadata
      const fileId = this.generateFileId();
      const checksum = await this.calculateChecksum(fileStream);
      
      // Check for duplicates
      const existingFile = await this.checkDuplicate(userId, checksum, transaction);
      if (existingFile && !options.allowDuplicates) {
        await transaction.commit();
        return { file: existingFile, wasDuplicate: true, storageMethod: 'duplicate' };
      }
      
      // Determine storage method based on file size
      const storageMethod = this.determineStorageMethod(fileSize, mimeType);
      
      // Create file record
      const fileRecord = await this.createFileRecord({
        id: fileId,
        userId,
        fileName,
        fileSize,
        mimeType,
        checksum,
        storageMethod,
        ...options
      }, transaction);
      
      // Store the actual file data
      let storageResult;
      if (storageMethod === 'database') {
        storageResult = await this.storeInDatabase(fileId, fileStream, transaction);
      } else {
        storageResult = await this.storeInFilesystem(fileId, userId, fileStream);
      }
      
      // Update file record with storage details
      await fileRecord.update({
        storage_path: storageResult.path,
        lo_oid: storageResult.oid,
        storage_type: storageMethod
      }, { transaction });
      
      // Generate thumbnail if applicable
      if (this.shouldGenerateThumbnail(mimeType)) {
        try {
          const thumbnailPath = await this.generateThumbnail(fileId, fileStream, mimeType);
          await fileRecord.update({ thumbnail_path: thumbnailPath }, { transaction });
        } catch (error) {
          console.warn('Thumbnail generation failed:', error.message);
        }
      }
      
      // Log activity
      await this.logFileActivity({
        fileId: fileRecord.id,
        userId,
        action: 'upload',
        details: {
          fileName,
          fileSize,
          storageMethod,
          mimeType,
          checksum
        }
      }, transaction);
      
      await transaction.commit();
      
      return {
        file: fileRecord,
        wasDuplicate: false,
        storageMethod,
        checksum
      };
      
    } catch (error) {
      await transaction.rollback();
      throw new Error(`File storage failed: ${error.message}`);
    }
  }

  /**
   * Retrieve a file stream from either database or filesystem
   */
  async getFileStream(fileId, userId, options = {}) {
    try {
      // Get file record with permissions check
      const fileRecord = await this.getFileWithPermissions(fileId, userId);
      
      if (!fileRecord) {
        throw new Error('File not found or access denied');
      }
      
      // Log access activity
      await this.logFileActivity({
        fileId,
        userId,
        action: 'download',
        details: {
          fileName: fileRecord.name,
          size: fileRecord.size,
          storageType: fileRecord.storage_type
        }
      });
      
      // Update access tracking
      await this.updateFileAccess(fileRecord);
      
      let stream;
      if (fileRecord.storage_type === 'database') {
        stream = await this.getStreamFromDatabase(fileRecord.lo_oid);
      } else {
        stream = await this.getStreamFromFilesystem(fileRecord.storage_path);
      }
      
      return {
        stream,
        metadata: {
          fileName: fileRecord.name,
          mimeType: fileRecord.mime_type,
          size: fileRecord.size,
          checksum: fileRecord.checksum,
          createdAt: fileRecord.created_at,
          isEncrypted: fileRecord.is_encrypted
        }
      };
      
    } catch (error) {
      throw new Error(`File retrieval failed: ${error.message}`);
    }
  }

  /**
   * Delete a file from both record and storage
   */
  async deleteFile(fileId, userId, options = {}) {
    const transaction = await sequelize.transaction();
    
    try {
      // Get file record with ownership check
      const fileRecord = await this.getFileWithOwnership(fileId, userId, transaction);
      
      if (!fileRecord) {
        throw new Error('File not found or insufficient permissions');
      }
      
      // Use PostgreSQL function for secure deletion
      const [result] = await sequelize.query(
        'SELECT secure_delete_file(?, ?) as success',
        {
          replacements: [fileId, userId],
          transaction
        }
      );
      
      if (!result[0]?.success) {
        throw new Error('File deletion failed');
      }
      
      // Clean up filesystem if needed
      if (fileRecord.storage_type === 'filesystem' && fileRecord.storage_path) {
        try {
          await fs.unlink(fileRecord.storage_path);
        } catch (error) {
          console.warn('Filesystem cleanup failed:', error.message);
        }
      }
      
      // Clean up thumbnail
      if (fileRecord.thumbnail_path) {
        try {
          await fs.unlink(fileRecord.thumbnail_path);
        } catch (error) {
          console.warn('Thumbnail cleanup failed:', error.message);
        }
      }
      
      await transaction.commit();
      
      return {
        success: true,
        deletedFile: {
          id: fileRecord.id,
          name: fileRecord.name,
          size: fileRecord.size
        }
      };
      
    } catch (error) {
      await transaction.rollback();
      throw new Error(`File deletion failed: ${error.message}`);
    }
  }

  /**
   * Move file to different folder
   */
  async moveFile(fileId, userId, targetFolderId, options = {}) {
    const transaction = await sequelize.transaction();
    
    try {
      const fileRecord = await this.getFileWithOwnership(fileId, userId, transaction);
      if (!fileRecord) {
        throw new Error('File not found or access denied');
      }
      
      // Validate target folder
      if (targetFolderId) {
        const targetFolder = await sequelize.models.Folder.findOne({
          where: { id: targetFolderId, user_id: userId },
          transaction
        });
        if (!targetFolder) {
          throw new Error('Target folder not found or access denied');
        }
      }
      
      const oldFolderId = fileRecord.folder_id;
      await fileRecord.update({ folder_id: targetFolderId }, { transaction });
      
      // Log activity
      await this.logFileActivity({
        fileId,
        userId,
        action: 'move',
        details: {
          fileName: fileRecord.name,
          fromFolderId: oldFolderId,
          toFolderId: targetFolderId
        }
      }, transaction);
      
      await transaction.commit();
      return { success: true, file: fileRecord };
      
    } catch (error) {
      await transaction.rollback();
      throw new Error(`File move failed: ${error.message}`);
    }
  }

  /**
   * Create a copy of a file
   */
  async copyFile(fileId, userId, targetFolderId, newName, options = {}) {
    const transaction = await sequelize.transaction();
    
    try {
      const sourceFile = await this.getFileWithPermissions(fileId, userId);
      if (!sourceFile) {
        throw new Error('Source file not found or access denied');
      }
      
      // Get source file stream
      const { stream } = await this.getFileStream(fileId, userId);
      
      // Create copy with new ID
      const copyResult = await this.storeFile(
        userId,
        stream,
        newName || `Copy of ${sourceFile.name}`,
        sourceFile.size,
        sourceFile.mime_type,
        {
          folderId: targetFolderId,
          allowDuplicates: true,
          copyOfId: fileId
        }
      );
      
      await transaction.commit();
      return copyResult;
      
    } catch (error) {
      await transaction.rollback();
      throw new Error(`File copy failed: ${error.message}`);
    }
  }

  /**
   * Get user storage statistics
   */
  async getUserStorageStats(userId) {
    try {
      const [result] = await sequelize.query(
        'SELECT * FROM get_user_storage_usage(?)',
        { replacements: [userId] }
      );
      
      const user = await sequelize.models.User.findByPk(userId, {
        attributes: ['storage_limit']
      });
      
      const stats = result[0];
      return {
        totalFiles: parseInt(stats.total_files),
        totalSize: parseInt(stats.total_size),
        databaseFiles: parseInt(stats.database_files),
        filesystemFiles: parseInt(stats.filesystem_files),
        databaseSize: parseInt(stats.database_size),
        filesystemSize: parseInt(stats.filesystem_size),
        storageLimit: user.storage_limit,
        usagePercentage: (stats.total_size / user.storage_limit) * 100,
        availableSpace: user.storage_limit - stats.total_size
      };
    } catch (error) {
      throw new Error(`Failed to get storage stats: ${error.message}`);
    }
  }

  // Helper Methods

  async validateFileUpload(userId, fileSize, mimeType, transaction) {
    // Check file size limits
    if (fileSize > this.maxFileSize) {
      throw new Error(`File size exceeds maximum limit of ${this.maxFileSize} bytes`);
    }
    
    // Check user storage limits
    const user = await sequelize.models.User.findByPk(userId, { transaction });
    if (!user) {
      throw new Error('User not found');
    }
    
    const [storageStats] = await sequelize.query(
      'SELECT * FROM get_user_storage_usage(?)',
      { replacements: [userId], transaction }
    );
    
    if (storageStats[0].total_size + fileSize > user.storage_limit) {
      throw new Error('Storage limit exceeded');
    }
    
    // Validate MIME type (optional - can be extended)
    const allowedTypes = process.env.ALLOWED_MIME_TYPES?.split(',') || [];
    if (allowedTypes.length > 0 && !allowedTypes.includes(mimeType)) {
      throw new Error(`File type ${mimeType} not allowed`);
    }
  }

  generateFileId() {
    return crypto.randomUUID();
  }

  async calculateChecksum(stream) {
    const hash = crypto.createHash('sha256');
    
    if (Buffer.isBuffer(stream)) {
      hash.update(stream);
      return hash.digest('hex');
    }
    
    // For streams, we need to read the data
    const chunks = [];
    const readable = Readable.from(stream);
    
    for await (const chunk of readable) {
      chunks.push(chunk);
      hash.update(chunk);
    }
    
    return hash.digest('hex');
  }

  async checkDuplicate(userId, checksum, transaction) {
    return await sequelize.models.File.findOne({
      where: { user_id: userId, checksum },
      transaction
    });
  }

  determineStorageMethod(fileSize, mimeType) {
    // Store small files in database, large files in filesystem
    if (fileSize <= this.databaseStorageThreshold) {
      return 'database';
    }
    
    // Special handling for certain file types
    const databaseTypes = ['text/plain', 'application/json', 'text/csv'];
    if (databaseTypes.includes(mimeType) && fileSize <= this.databaseStorageThreshold * 2) {
      return 'database';
    }
    
    return 'filesystem';
  }

  async createFileRecord(fileData, transaction) {
    return await sequelize.models.File.create({
      id: fileData.id,
      user_id: fileData.userId,
      folder_id: fileData.folderId || null,
      name: fileData.fileName,
      original_name: fileData.fileName,
      mime_type: fileData.mimeType,
      size: fileData.fileSize,
      checksum: fileData.checksum,
      storage_type: fileData.storageMethod,
      is_encrypted: fileData.isEncrypted || false,
      description: fileData.description || null,
      tags: fileData.tags || [],
      version_number: 1
    }, { transaction });
  }

  async storeInDatabase(fileId, fileStream, transaction) {
    try {
      // Create large object
      const [result] = await sequelize.query(
        'SELECT lo_create(0) AS oid',
        { transaction }
      );
      
      const oid = result[0].oid;
      
      // Convert stream to buffer if necessary
      let buffer;
      if (Buffer.isBuffer(fileStream)) {
        buffer = fileStream;
      } else {
        const chunks = [];
        for await (const chunk of fileStream) {
          chunks.push(chunk);
        }
        buffer = Buffer.concat(chunks);
      }
      
      // Write data to large object
      await sequelize.query(
        'SELECT lo_put(?, 0, ?)',
        {
          replacements: [oid, buffer],
          transaction
        }
      );
      
      return {
        oid,
        path: null,
        size: buffer.length
      };
      
    } catch (error) {
      throw new Error(`Database storage failed: ${error.message}`);
    }
  }

  async storeInFilesystem(fileId, userId, fileStream) {
    try {
      const userDir = path.join(this.uploadDir, userId);
      await fs.mkdir(userDir, { recursive: true });
      
      const filePath = path.join(userDir, fileId);
      
      // Write stream to file
      if (Buffer.isBuffer(fileStream)) {
        await fs.writeFile(filePath, fileStream);
      } else {
        const writeStream = require('fs').createWriteStream(filePath);
        await pipeline(fileStream, writeStream);
      }
      
      return {
        path: filePath,
        oid: null
      };
      
    } catch (error) {
      throw new Error(`Filesystem storage failed: ${error.message}`);
    }
  }

  async getStreamFromDatabase(oid) {
    try {
      const [result] = await sequelize.query(
        'SELECT lo_get(?) AS data',
        { replacements: [oid] }
      );
      
      const buffer = result[0].data;
      const stream = new PassThrough();
      stream.end(buffer);
      
      return stream;
    } catch (error) {
      throw new Error(`Database retrieval failed: ${error.message}`);
    }
  }

  async getStreamFromFilesystem(filePath) {
    try {
      const stats = await fs.stat(filePath);
      if (!stats.isFile()) {
        throw new Error('File not found');
      }
      
      return require('fs').createReadStream(filePath);
    } catch (error) {
      throw new Error(`Filesystem retrieval failed: ${error.message}`);
    }
  }

  async getFileWithPermissions(fileId, userId) {
    return await sequelize.models.File.findOne({
      where: { id: fileId },
      include: [
        {
          model: sequelize.models.SharedFile,
          as: 'SharedFiles',
          where: { to_user_id: userId },
          required: false
        }
      ]
    });
  }

  async getFileWithOwnership(fileId, userId, transaction = null) {
    return await sequelize.models.File.findOne({
      where: { id: fileId, user_id: userId },
      transaction
    });
  }

  async updateFileAccess(fileRecord) {
    await fileRecord.update({
      download_count: fileRecord.download_count + 1,
      last_accessed_at: new Date()
    });
  }

  shouldGenerateThumbnail(mimeType) {
    const thumbnailTypes = [
      'image/jpeg', 'image/jpg', 'image/png', 'image/gif', 'image/webp',
      'application/pdf'
    ];
    return thumbnailTypes.includes(mimeType);
  }

  async generateThumbnail(fileId, fileStream, mimeType) {
    try {
      if (!mimeType.startsWith('image/')) {
        return null; // Skip non-images for now
      }
      
      const thumbnailPath = path.join(this.thumbnailDir, `${fileId}_thumb.jpg`);
      
      let buffer;
      if (Buffer.isBuffer(fileStream)) {
        buffer = fileStream;
      } else {
        const chunks = [];
        for await (const chunk of fileStream) {
          chunks.push(chunk);
        }
        buffer = Buffer.concat(chunks);
      }
      
      await sharp(buffer)
        .resize(200, 200, { fit: 'inside', withoutEnlargement: true })
        .jpeg({ quality: 80 })
        .toFile(thumbnailPath);
      
      return thumbnailPath;
    } catch (error) {
      console.warn('Thumbnail generation failed:', error.message);
      return null;
    }
  }

  async logFileActivity(activityData, transaction = null) {
    await sequelize.models.FileActivity.create({
      file_id: activityData.fileId,
      user_id: activityData.userId,
      action: activityData.action,
      details: activityData.details,
      ip_address: activityData.ipAddress || null,
      user_agent: activityData.userAgent || null,
      session_id: activityData.sessionId || null
    }, { transaction });
  }
}

module.exports = HybridFileStorage;
