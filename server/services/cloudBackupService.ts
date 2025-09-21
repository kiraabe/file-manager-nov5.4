import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand,
  ListObjectsV2Command,
} from "@aws-sdk/client-s3";
import { Upload } from "@aws-sdk/lib-storage";
import * as crypto from "crypto";
import * as fs from "fs";
import * as path from "path";
import { backupService } from "./backupService";
import { SystemSettings } from "../db/connection";

interface CloudBackupConfig {
  provider: "aws-s3" | "gcp-storage" | "local";
  region?: string;
  bucket?: string;
  accessKeyId?: string;
  secretAccessKey?: string;
  encryptionKey?: string;
  endpoint?: string;
}

interface EncryptedBackupMetadata {
  originalName: string;
  encryptedPath: string;
  size: number;
  algorithm: string;
  iv: string;
  checksum: string;
  createdAt: string;
  jobId: string;
  backupType: string;
}

class CloudBackupService {
  private s3Client: S3Client | null = null;
  private config: CloudBackupConfig = {
    provider: "local",
  };
  private encryptionKey: string;

  constructor() {
    this.encryptionKey = this.generateEncryptionKey();
    // Don't initialize config in constructor - will be called after DB is ready
  }

  // Public method to initialize after database is ready
  async initialize(): Promise<void> {
    await this.initializeConfig();
  }

  private generateEncryptionKey(): string {
    // Generate a 256-bit encryption key
    return crypto.randomBytes(32).toString("hex");
  }

  private async initializeConfig() {
    try {
      // Load configuration from database settings
      const settings = await Promise.all([
        SystemSettings.findOne({ where: { key: "backup_cloud_provider" } }),
        SystemSettings.findOne({ where: { key: "backup_s3_region" } }),
        SystemSettings.findOne({ where: { key: "backup_s3_bucket" } }),
        SystemSettings.findOne({ where: { key: "backup_s3_access_key" } }),
        SystemSettings.findOne({ where: { key: "backup_s3_secret_key" } }),
        SystemSettings.findOne({ where: { key: "backup_encryption_key" } }),
      ]);

      this.config = {
        provider: (settings[0]?.value as any) || "local",
        region: settings[1]?.value || "us-east-1",
        bucket: settings[2]?.value || "file_manager-backups",
        accessKeyId: settings[3]?.value,
        secretAccessKey: settings[4]?.value,
        encryptionKey: settings[5]?.value || this.encryptionKey,
      };

      // Initialize S3 client if AWS is configured
      if (
        this.config.provider === "aws-s3" &&
        this.config.accessKeyId &&
        this.config.secretAccessKey
      ) {
        this.s3Client = new S3Client({
          region: this.config.region,
          credentials: {
            accessKeyId: this.config.accessKeyId,
            secretAccessKey: this.config.secretAccessKey,
          },
        });
        console.log("✅ AWS S3 backup service initialized");
      } else {
        console.log("📁 Using local backup storage");
      }

      // Store encryption key if not already stored
      if (!settings[5]?.value) {
        await SystemSettings.upsert({
          key: "backup_encryption_key",
          value: this.encryptionKey,
        });
      }
    } catch (error) {
      console.error("Error initializing cloud backup config:", error);
    }
  }

  async updateConfig(newConfig: Partial<CloudBackupConfig>): Promise<void> {
    this.config = { ...this.config, ...newConfig };

    // Save to database
    await Promise.all([
      SystemSettings.upsert({
        key: "backup_cloud_provider",
        value: this.config.provider,
      }),
      SystemSettings.upsert({
        key: "backup_s3_region",
        value: this.config.region || "",
      }),
      SystemSettings.upsert({
        key: "backup_s3_bucket",
        value: this.config.bucket || "",
      }),
      SystemSettings.upsert({
        key: "backup_s3_access_key",
        value: this.config.accessKeyId || "",
      }),
      SystemSettings.upsert({
        key: "backup_s3_secret_key",
        value: this.config.secretAccessKey || "",
      }),
    ]);

    // Reinitialize S3 client
    await this.initializeConfig();
  }

  private encryptFile(filePath: string): {
    encryptedPath: string;
    iv: string;
    checksum: string;
  } {
    const algorithm = "aes-256-cbc";
    const key = Buffer.from(
      this.config.encryptionKey || this.encryptionKey,
      "hex",
    );
    const iv = crypto.randomBytes(16);

    const cipher = crypto.createCipher(algorithm, key);
    const input = fs.createReadStream(filePath);
    const encryptedPath = `${filePath}.encrypted`;
    const output = fs.createWriteStream(encryptedPath);

    // Calculate checksum
    const hash = crypto.createHash("sha256");
    const originalData = fs.readFileSync(filePath);
    hash.update(originalData);
    const checksum = hash.digest("hex");

    // Encrypt file
    input.pipe(cipher).pipe(output);

    return {
      encryptedPath,
      iv: iv.toString("hex"),
      checksum,
    };
  }

  private decryptFile(
    encryptedPath: string,
    iv: string,
    outputPath: string,
  ): void {
    const algorithm = "aes-256-cbc";
    const key = Buffer.from(
      this.config.encryptionKey || this.encryptionKey,
      "hex",
    );
    const ivBuffer = Buffer.from(iv, "hex");

    const decipher = crypto.createDecipher(algorithm, key);
    const input = fs.createReadStream(encryptedPath);
    const output = fs.createWriteStream(outputPath);

    input.pipe(decipher).pipe(output);
  }

  async uploadBackup(
    localFilePath: string,
    jobId: string,
    backupType: string,
  ): Promise<EncryptedBackupMetadata> {
    try {
      const fileName = path.basename(localFilePath);
      const timestamp = new Date().toISOString().replace(/[:.]/g, "-");

      // Encrypt the backup file
      const { encryptedPath, iv, checksum } = this.encryptFile(localFilePath);

      let cloudPath = "";
      const stats = fs.statSync(encryptedPath);

      if (this.config.provider === "aws-s3" && this.s3Client) {
        // Upload to S3
        const s3Key = `backups/${backupType}/${timestamp}/${fileName}.encrypted`;

        const upload = new Upload({
          client: this.s3Client,
          params: {
            Bucket: this.config.bucket!,
            Key: s3Key,
            Body: fs.createReadStream(encryptedPath),
            ServerSideEncryption: "AES256",
            Metadata: {
              originalName: fileName,
              jobId,
              backupType,
              iv,
              checksum,
              createdAt: new Date().toISOString(),
            },
          },
        });

        await upload.done();
        cloudPath = s3Key;
        console.log(`✅ Backup uploaded to S3: ${s3Key}`);
      } else {
        // Store locally with encryption
        const localBackupDir = path.join(process.cwd(), "encrypted-backups");
        if (!fs.existsSync(localBackupDir)) {
          fs.mkdirSync(localBackupDir, { recursive: true });
        }

        cloudPath = path.join(
          localBackupDir,
          `${timestamp}-${fileName}.encrypted`,
        );
        fs.copyFileSync(encryptedPath, cloudPath);
        console.log(`✅ Encrypted backup stored locally: ${cloudPath}`);
      }

      // Clean up temporary encrypted file
      fs.unlinkSync(encryptedPath);

      const metadata: EncryptedBackupMetadata = {
        originalName: fileName,
        encryptedPath: cloudPath,
        size: stats.size,
        algorithm: "aes-256-cbc",
        iv,
        checksum,
        createdAt: new Date().toISOString(),
        jobId,
        backupType,
      };

      // Store metadata in database
      await this.storeBackupMetadata(metadata);

      return metadata;
    } catch (error) {
      console.error("Error uploading backup:", error);
      throw new Error(
        `Failed to upload backup: ${error instanceof Error ? error.message : "Unknown error"}`,
      );
    }
  }

  async downloadBackup(backupId: string, outputPath: string): Promise<void> {
    try {
      const metadata = await this.getBackupMetadata(backupId);
      if (!metadata) {
        throw new Error("Backup not found");
      }

      let tempEncryptedPath = "";

      if (this.config.provider === "aws-s3" && this.s3Client) {
        // Download from S3
        const command = new GetObjectCommand({
          Bucket: this.config.bucket!,
          Key: metadata.encryptedPath,
        });

        const response = await this.s3Client.send(command);
        tempEncryptedPath = path.join(
          process.cwd(),
          "temp",
          `download-${Date.now()}.encrypted`,
        );

        // Ensure temp directory exists
        const tempDir = path.dirname(tempEncryptedPath);
        if (!fs.existsSync(tempDir)) {
          fs.mkdirSync(tempDir, { recursive: true });
        }

        // Write encrypted file
        const chunks: Buffer[] = [];
        const stream = response.Body as any;
        for await (const chunk of stream) {
          chunks.push(chunk);
        }
        fs.writeFileSync(tempEncryptedPath, Buffer.concat(chunks));
      } else {
        // Local encrypted file
        tempEncryptedPath = metadata.encryptedPath;
      }

      // Decrypt file
      this.decryptFile(tempEncryptedPath, metadata.iv, outputPath);

      // Verify checksum
      const hash = crypto.createHash("sha256");
      const decryptedData = fs.readFileSync(outputPath);
      hash.update(decryptedData);
      const verifyChecksum = hash.digest("hex");

      if (verifyChecksum !== metadata.checksum) {
        throw new Error("Backup file integrity check failed");
      }

      // Clean up temp file if it was downloaded from S3
      if (
        this.config.provider === "aws-s3" &&
        fs.existsSync(tempEncryptedPath)
      ) {
        fs.unlinkSync(tempEncryptedPath);
      }

      console.log(`✅ Backup decrypted and downloaded: ${outputPath}`);
    } catch (error) {
      console.error("Error downloading backup:", error);
      throw new Error(
        `Failed to download backup: ${error instanceof Error ? error.message : "Unknown error"}`,
      );
    }
  }

  async listBackups(): Promise<EncryptedBackupMetadata[]> {
    try {
      // Get metadata from database
      const backups = await this.getAllBackupMetadata();

      if (this.config.provider === "aws-s3" && this.s3Client) {
        // Verify files still exist in S3
        const command = new ListObjectsV2Command({
          Bucket: this.config.bucket!,
          Prefix: "backups/",
        });

        const response = await this.s3Client.send(command);
        const s3Keys = new Set(response.Contents?.map((obj) => obj.Key) || []);

        return backups.filter((backup) => s3Keys.has(backup.encryptedPath));
      }

      return backups.filter((backup) => fs.existsSync(backup.encryptedPath));
    } catch (error) {
      console.error("Error listing backups:", error);
      return [];
    }
  }

  async deleteBackup(backupId: string): Promise<void> {
    try {
      const metadata = await this.getBackupMetadata(backupId);
      if (!metadata) {
        throw new Error("Backup not found");
      }

      if (this.config.provider === "aws-s3" && this.s3Client) {
        // Delete from S3
        const command = new DeleteObjectCommand({
          Bucket: this.config.bucket!,
          Key: metadata.encryptedPath,
        });

        await this.s3Client.send(command);
      } else {
        // Delete local file
        if (fs.existsSync(metadata.encryptedPath)) {
          fs.unlinkSync(metadata.encryptedPath);
        }
      }

      // Remove metadata from database
      await this.deleteBackupMetadata(backupId);

      console.log(`✅ Backup deleted: ${backupId}`);
    } catch (error) {
      console.error("Error deleting backup:", error);
      throw new Error(
        `Failed to delete backup: ${error instanceof Error ? error.message : "Unknown error"}`,
      );
    }
  }

  private async storeBackupMetadata(
    metadata: EncryptedBackupMetadata,
  ): Promise<void> {
    // Store in SystemSettings with a unique key
    const key = `backup_metadata_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    await SystemSettings.upsert({
      key,
      value: JSON.stringify(metadata),
    });
  }

  private async getBackupMetadata(
    backupId: string,
  ): Promise<EncryptedBackupMetadata | null> {
    try {
      const settings = await SystemSettings.findAll({
        where: {
          key: {
            [require("sequelize").Op.like]: "backup_metadata_%",
          },
        },
      });

      for (const setting of settings) {
        try {
          const metadata = JSON.parse(setting.value) as EncryptedBackupMetadata;
          if (
            metadata.originalName.includes(backupId) ||
            setting.key.includes(backupId)
          ) {
            return metadata;
          }
        } catch {
          continue;
        }
      }

      return null;
    } catch (error) {
      console.error("Error getting backup metadata:", error);
      return null;
    }
  }

  private async getAllBackupMetadata(): Promise<EncryptedBackupMetadata[]> {
    try {
      const settings = await SystemSettings.findAll({
        where: {
          key: {
            [require("sequelize").Op.like]: "backup_metadata_%",
          },
        },
      });

      const metadataList: EncryptedBackupMetadata[] = [];

      for (const setting of settings) {
        try {
          const metadata = JSON.parse(setting.value) as EncryptedBackupMetadata;
          metadataList.push(metadata);
        } catch {
          continue;
        }
      }

      return metadataList.sort(
        (a, b) =>
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
      );
    } catch (error) {
      console.error("Error getting all backup metadata:", error);
      return [];
    }
  }

  private async deleteBackupMetadata(backupId: string): Promise<void> {
    try {
      const settings = await SystemSettings.findAll({
        where: {
          key: {
            [require("sequelize").Op.like]: "backup_metadata_%",
          },
        },
      });

      for (const setting of settings) {
        try {
          const metadata = JSON.parse(setting.value) as EncryptedBackupMetadata;
          if (
            metadata.originalName.includes(backupId) ||
            setting.key.includes(backupId)
          ) {
            await setting.destroy();
            break;
          }
        } catch {
          continue;
        }
      }
    } catch (error) {
      console.error("Error deleting backup metadata:", error);
    }
  }

  getConfig(): CloudBackupConfig {
    return { ...this.config, secretAccessKey: "***" }; // Hide secret key
  }

  async testConnection(): Promise<{ success: boolean; message: string }> {
    try {
      if (this.config.provider === "aws-s3" && this.s3Client) {
        // Test S3 connection by listing objects
        const command = new ListObjectsV2Command({
          Bucket: this.config.bucket!,
          MaxKeys: 1,
        });

        await this.s3Client.send(command);
        return { success: true, message: "S3 connection successful" };
      } else {
        // Test local storage
        const testDir = path.join(process.cwd(), "encrypted-backups");
        if (!fs.existsSync(testDir)) {
          fs.mkdirSync(testDir, { recursive: true });
        }
        return { success: true, message: "Local storage accessible" };
      }
    } catch (error) {
      return {
        success: false,
        message: `Connection failed: ${error instanceof Error ? error.message : "Unknown error"}`,
      };
    }
  }
}

export const cloudBackupService = new CloudBackupService();
