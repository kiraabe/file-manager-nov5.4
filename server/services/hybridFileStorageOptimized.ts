import { Sequelize, Transaction } from 'sequelize';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { pipeline } from 'stream/promises';
import { Readable, PassThrough } from 'stream';

interface FileUploadOptions {
  folderId?: string;
  isPublic?: boolean;
  metadata?: Record<string, any>;
}

interface FileRecord {
  id: string;
  name: string;
  mime_type: string;
  size: number;
  storage_type: 'database' | 'filesystem' | 's3';
  storage_path?: string;
  lo_oid?: number;
  checksum: string;
  user_id: string;
  folder_id?: string;
  is_public: boolean;
  created_at: Date;
  updated_at: Date;
}

interface StorageStats {
  totalFiles: number;
  totalSize: number;
  databaseFiles: number;
  filesystemFiles: number;
  databaseSize: number;
  filesystemSize: number;
}

export class HybridFileStorage {
  private sequelize: Sequelize;
  private models: any;
  private uploadDir: string;
  private databaseThreshold: number;
  private maxFileSize: number;

  constructor(sequelize: Sequelize, models: any) {
    this.sequelize = sequelize;
    this.models = models;
    this.uploadDir = process.env.UPLOAD_DIR || path.join(process.cwd(), 'uploads');
    this.databaseThreshold = parseInt(process.env.DB_STORAGE_THRESHOLD || '104857600'); // 100MB
    this.maxFileSize = parseInt(process.env.MAX_FILE_SIZE || '1073741824'); // 1GB
    
    // Ensure upload directory exists
    this.ensureUploadDirectory();
  }

  private ensureUploadDirectory(): void {
    try {
      if (!fs.existsSync(this.uploadDir)) {
        fs.mkdirSync(this.uploadDir, { recursive: true });
      }
    } catch (error) {
      console.error('Failed to create upload directory:', error);
    }
  }

  /**
   * Store a file using hybrid approach (database for small, filesystem for large)
   */
  async storeFile(
    userId: string,
    fileStream: Buffer | Readable,
    fileName: string,
    fileSize: number,
    mimeType: string,
    options: FileUploadOptions = {}
  ): Promise<{ file: FileRecord; wasDuplicate: boolean }> {
    const transaction = await this.sequelize.transaction();
    
    try {
      // Verify user exists and has storage space
      await this.verifyUserStorageQuota(userId, fileSize, transaction);

      // Convert stream to buffer if needed and calculate checksum
      const { buffer, checksum } = await this.processFileData(fileStream);

      // Check for duplicate files
      const existingFile = await this.checkDuplicate(userId, checksum, transaction);
      if (existingFile) {
        await transaction.commit();
        return { file: existingFile, wasDuplicate: true };
      }

      // Determine storage method
      const storageMethod = this.determineStorageMethod(fileSize, mimeType);

      // Create file record
      const fileRecord = await this.createFileRecord({
        userId,
        fileName,
        mimeType,
        fileSize,
        storageMethod,
        checksum,
        folderId: options.folderId,
        isPublic: options.isPublic || false
      }, transaction);

      // Store file based on method
      if (storageMethod === 'database') {
        await this.storeInDatabase(fileRecord.id, buffer, transaction);
      } else {
        await this.storeInFilesystem(fileRecord.id, userId, buffer, transaction);
      }

      // Log activity
      await this.logFileActivity({
        fileId: fileRecord.id,
        userId,
        action: 'upload',
        details: { name: fileName, size: fileSize, storage: storageMethod }
      }, transaction);

      await transaction.commit();
      return { file: fileRecord, wasDuplicate: false };
      
    } catch (error) {
      await transaction.rollback();
      throw error;
    }
  }

  /**
   * Retrieve a file stream from either database or filesystem
   */
  async getFileStream(fileId: string, userId: string): Promise<{
    stream: Readable;
    size: number;
    mimeType: string;
    fileName: string;
  }> {
    const fileRecord = await this.getFileWithPermissions(fileId, userId);
    if (!fileRecord) {
      throw new Error('File not found or access denied');
    }

    let stream: Readable;
    
    if (fileRecord.storage_type === 'database') {
      stream = await this.getStreamFromDatabase(fileRecord.lo_oid!);
    } else {
      stream = await this.getStreamFromFilesystem(fileRecord.storage_path!);
    }

    return {
      stream,
      size: fileRecord.size,
      mimeType: fileRecord.mime_type,
      fileName: fileRecord.name
    };
  }

  /**
   * Delete a file and clean up storage
   */
  async deleteFile(fileId: string, userId: string): Promise<void> {
    const transaction = await this.sequelize.transaction();
    
    try {
      // Use PostgreSQL function for secure deletion
      const [result] = await this.sequelize.query(
        'SELECT secure_delete_file(?, ?) as success',
        {
          replacements: [fileId, userId],
          transaction
        }
      );

      if (!(result as any)[0]?.success) {
        throw new Error('File deletion failed - file not found or access denied');
      }

      await transaction.commit();
    } catch (error) {
      await transaction.rollback();
      throw error;
    }
  }

  /**
   * Move file to a different folder
   */
  async moveFile(fileId: string, userId: string, targetFolderId: string | null): Promise<void> {
    const transaction = await this.sequelize.transaction();
    
    try {
      const fileRecord = await this.getFileWithOwnership(fileId, userId, transaction);
      if (!fileRecord) {
        throw new Error('File not found or access denied');
      }

      if (targetFolderId) {
        const targetFolder = await this.models.Folder.findOne({
          where: { id: targetFolderId, user_id: userId },
          transaction
        });
        if (!targetFolder) {
          throw new Error('Target folder not found');
        }
      }

      await fileRecord.update({ folder_id: targetFolderId }, { transaction });

      await this.logFileActivity({
        fileId,
        userId,
        action: 'move',
        details: { targetFolderId }
      }, transaction);

      await transaction.commit();
    } catch (error) {
      await transaction.rollback();
      throw error;
    }
  }

  /**
   * Copy file to create a duplicate
   */
  async copyFile(fileId: string, userId: string, targetFolderId: string | null, newName?: string): Promise<FileRecord> {
    const transaction = await this.sequelize.transaction();
    
    try {
      const originalFile = await this.getFileWithPermissions(fileId, userId);
      if (!originalFile) {
        throw new Error('Original file not found or access denied');
      }

      // Get file content
      const { stream } = await this.getFileStream(fileId, userId);
      const buffer = await this.streamToBuffer(stream);

      // Create copy with new name if provided
      const fileName = newName || `Copy of ${originalFile.name}`;
      
      const result = await this.storeFile(
        userId,
        buffer,
        fileName,
        originalFile.size,
        originalFile.mime_type,
        { folderId: targetFolderId }
      );

      await transaction.commit();
      return result.file;
    } catch (error) {
      await transaction.rollback();
      throw error;
    }
  }

  /**
   * Get user storage usage statistics
   */
  async getUserStorageUsage(userId: string): Promise<StorageStats> {
    try {
      const [result] = await this.sequelize.query(
        'SELECT * FROM get_user_storage_usage(?)',
        { replacements: [userId] }
      );
      
      const stats = (result as any)[0];
      
      return {
        totalFiles: parseInt(stats.total_files),
        totalSize: parseInt(stats.total_size),
        databaseFiles: parseInt(stats.database_files),
        filesystemFiles: parseInt(stats.filesystem_files),
        databaseSize: parseInt(stats.database_size),
        filesystemSize: parseInt(stats.filesystem_size)
      };
    } catch (error) {
      console.error('Error getting storage usage:', error);
      return {
        totalFiles: 0,
        totalSize: 0,
        databaseFiles: 0,
        filesystemFiles: 0,
        databaseSize: 0,
        filesystemSize: 0
      };
    }
  }

  /**
   * Share file with another user
   */
  async shareFile(
    fileId: string,
    fromUserId: string,
    toUserId: string,
    permission: 'read' | 'write' | 'admin' = 'read',
    expiresAt?: Date,
    message?: string
  ): Promise<any> {
    const transaction = await this.sequelize.transaction();

    try {
      // Find file and validate permission to share
      const file = await this.models.File.findByPk(fileId, { transaction });
      if (!file) {
        throw new Error('File not found');
      }

      // Allow if sender is owner OR has an existing share with write/admin permission
      let canShare = file.user_id === fromUserId;
      if (!canShare) {
        const existingAccess = await this.models.SharedFile.findOne({
          where: {
            file_id: fileId,
            to_user_id: fromUserId
          },
          transaction
        });
        canShare = !!existingAccess;
      }

      if (!canShare) {
        throw new Error('Access denied: You do not have permission to share this file');
      }

      // Prevent duplicate shares to the same user with same permission
      const alreadyShared = await this.models.SharedFile.findOne({
        where: { file_id: fileId, from_user_id: fromUserId, to_user_id: toUserId },
        transaction
      });
      if (alreadyShared) {
        await transaction.rollback();
        return alreadyShared;
      }

      const sharedFile = await this.models.SharedFile.create({
        file_id: fileId,
        from_user_id: fromUserId,
        to_user_id: toUserId,
        permission,
        expires_at: expiresAt,
        message: message || null
      }, { transaction });

      await this.logFileActivity({
        fileId,
        userId: fromUserId,
        action: 'share',
        details: { toUserId, permission, expiresAt, message }
      }, transaction);

      await transaction.commit();
      return sharedFile;
    } catch (error) {
      await transaction.rollback();
      console.error(`❌ Share file failed:`, error);
      throw error;
    }
  }

  // Private helper methods

  private async verifyUserStorageQuota(userId: string, fileSize: number, transaction: Transaction): Promise<void> {
    const user = await this.models.User.findByPk(userId, { transaction });
    if (!user) {
      throw new Error('User not found');
    }

    const [storageStats] = await this.sequelize.query(
      'SELECT * FROM get_user_storage_usage(?)',
      { replacements: [userId], transaction }
    );

    const usedSpace = parseInt((storageStats as any)[0]?.total_size || '0');
    if (usedSpace + fileSize > user.storage_limit) {
      throw new Error(`Storage limit exceeded. Used: ${usedSpace}, Limit: ${user.storage_limit}, Requested: ${fileSize}`);
    }
  }

  private async processFileData(fileStream: Buffer | Readable): Promise<{ buffer: Buffer; checksum: string }> {
    let buffer: Buffer;
    
    if (Buffer.isBuffer(fileStream)) {
      buffer = fileStream;
    } else {
      buffer = await this.streamToBuffer(fileStream);
    }

    const checksum = crypto.createHash('sha256').update(buffer).digest('hex');
    return { buffer, checksum };
  }

  private async checkDuplicate(userId: string, checksum: string, transaction: Transaction): Promise<FileRecord | null> {
    return await this.models.File.findOne({
      where: { user_id: userId, checksum },
      transaction
    });
  }

  private determineStorageMethod(fileSize: number, mimeType: string): 'database' | 'filesystem' {
    // Store small files in database, large files in filesystem
    if (fileSize <= this.databaseThreshold) {
      return 'database';
    }
    
    // Special handling for certain file types
    const databaseTypes = ['text/plain', 'application/json', 'text/csv'];
    if (databaseTypes.includes(mimeType) && fileSize <= this.databaseThreshold * 2) {
      return 'database';
    }
    
    return 'filesystem';
  }

  private async createFileRecord(fileData: {
    userId: string;
    fileName: string;
    mimeType: string;
    fileSize: number;
    storageMethod: string;
    checksum: string;
    folderId?: string;
    isPublic: boolean;
  }, transaction: Transaction): Promise<FileRecord> {
    return await this.models.File.create({
      user_id: fileData.userId,
      folder_id: fileData.folderId,
      name: fileData.fileName,
      mime_type: fileData.mimeType,
      size: fileData.fileSize,
      storage_type: fileData.storageMethod,
      checksum: fileData.checksum,
      is_public: fileData.isPublic
    }, { transaction });
  }

  private async storeInDatabase(fileId: string, buffer: Buffer, transaction: Transaction): Promise<void> {
    try {
      // Create large object
      const [result] = await this.sequelize.query(
        'SELECT lo_create(0) AS oid',
        { transaction }
      );
      
      const oid = (result as any)[0].oid;
      
      if (!oid) {
        throw new Error('Failed to create large object');
      }

      // Write data to large object
      await this.sequelize.query(
        'SELECT lo_put(?, 0, ?)',
        {
          replacements: [oid, buffer],
          transaction
        }
      );

      // Update file record with OID
      await this.models.File.update(
        { lo_oid: oid },
        { where: { id: fileId }, transaction }
      );

    } catch (error) {
      throw new Error(`Database storage failed: ${(error as Error).message}`);
    }
  }

  private async storeInFilesystem(fileId: string, userId: string, buffer: Buffer, transaction: Transaction): Promise<void> {
    try {
      const userDir = path.join(this.uploadDir, userId);
      if (!fs.existsSync(userDir)) {
        fs.mkdirSync(userDir, { recursive: true });
      }

      const filePath = path.join(userDir, fileId);
      await fs.promises.writeFile(filePath, buffer);

      // Update file record with path
      await this.models.File.update(
        { storage_path: filePath },
        { where: { id: fileId }, transaction }
      );

    } catch (error) {
      throw new Error(`Filesystem storage failed: ${(error as Error).message}`);
    }
  }

  private async getStreamFromDatabase(oid: number): Promise<Readable> {
    try {
      const [result] = await this.sequelize.query(
        'SELECT lo_get(?) AS data',
        { replacements: [oid] }
      );
      
      const buffer = (result as any)[0].data;
      return this.bufferToStream(buffer);
    } catch (error) {
      throw new Error(`Database retrieval failed: ${(error as Error).message}`);
    }
  }

  private async getStreamFromFilesystem(filePath: string): Promise<Readable> {
    try {
      if (!fs.existsSync(filePath)) {
        throw new Error('File not found in storage');
      }
      return fs.createReadStream(filePath);
    } catch (error) {
      throw new Error(`Filesystem retrieval failed: ${(error as Error).message}`);
    }
  }

  private async getFileWithPermissions(fileId: string, userId: string): Promise<FileRecord | null> {
    return await this.models.File.findOne({
      where: { id: fileId },
      include: [
        {
          model: this.models.SharedFile,
          as: 'shares',
          where: { to_user_id: userId },
          required: false
        }
      ]
    });
  }

  private async getFileWithOwnership(fileId: string, userId: string, transaction?: Transaction): Promise<FileRecord | null> {
    return await this.models.File.findOne({
      where: { id: fileId, user_id: userId },
      transaction
    });
  }

  private async logFileActivity(activityData: {
    fileId?: string;
    userId: string;
    action: string;
    details?: any;
    ipAddress?: string;
    userAgent?: string;
  }, transaction?: Transaction): Promise<void> {
    await this.models.FileActivity.create({
      file_id: activityData.fileId,
      user_id: activityData.userId,
      action: activityData.action,
      details: activityData.details ? JSON.stringify(activityData.details) : null,
      ip_address: activityData.ipAddress,
      user_agent: activityData.userAgent
    }, { transaction });
  }

  private async streamToBuffer(stream: Readable): Promise<Buffer> {
    const chunks: Buffer[] = [];
    
    return new Promise((resolve, reject) => {
      stream.on('data', (chunk) => chunks.push(chunk));
      stream.on('end', () => resolve(Buffer.concat(chunks)));
      stream.on('error', reject);
    });
  }

  private bufferToStream(buffer: Buffer): Readable {
    const readable = new PassThrough();
    readable.end(buffer);
    return readable;
  }

  /**
   * Cleanup expired shared files
   */
  async cleanupExpiredShares(): Promise<number> {
    const result = await this.models.SharedFile.destroy({
      where: {
        expires_at: {
          [this.sequelize.Sequelize.Op.lt]: new Date()
        }
      }
    });

    console.log(`Cleaned up ${result} expired file shares`);
    return result;
  }

  /**
   * Get file statistics
   */
  async getFileStatistics(): Promise<{
    totalFiles: number;
    totalSize: number;
    storageDistribution: { database: number; filesystem: number; s3: number };
    mimeTypeDistribution: Record<string, number>;
  }> {
    const [totalStats] = await this.sequelize.query(`
      SELECT 
        COUNT(*) as total_files,
        SUM(size) as total_size
      FROM files
    `);

    const [storageStats] = await this.sequelize.query(`
      SELECT 
        storage_type,
        COUNT(*) as count
      FROM files
      GROUP BY storage_type
    `);

    const [mimeStats] = await this.sequelize.query(`
      SELECT 
        mime_type,
        COUNT(*) as count
      FROM files
      GROUP BY mime_type
      ORDER BY count DESC
      LIMIT 10
    `);

    const storageDistribution = { database: 0, filesystem: 0, s3: 0 };
    (storageStats as any[]).forEach(stat => {
      storageDistribution[stat.storage_type as keyof typeof storageDistribution] = parseInt(stat.count);
    });

    const mimeTypeDistribution: Record<string, number> = {};
    (mimeStats as any[]).forEach(stat => {
      mimeTypeDistribution[stat.mime_type] = parseInt(stat.count);
    });

    return {
      totalFiles: parseInt((totalStats as any)[0].total_files || '0'),
      totalSize: parseInt((totalStats as any)[0].total_size || '0'),
      storageDistribution,
      mimeTypeDistribution
    };
  }
}

export default HybridFileStorage;
