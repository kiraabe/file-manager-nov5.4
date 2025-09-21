import { Sequelize, DataTypes, Model, Optional } from 'sequelize';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';

// User attributes interface
interface UserAttributes {
  id: string;
  name: string;
  email: string;
  password_hash: string;
  role: 'admin' | 'user';
  status: 'active' | 'suspended';
  storage_limit: number;
  failed_login_attempts: number;
  last_failed_login: Date | null;
  locked_at: Date | null;
  locked_until: Date | null;
  unlock_token: string | null;
  department_id: number | null;
  force_password_change: boolean;
  last_login_at: Date | null;
  created_at: Date;
  updated_at: Date;
}

interface UserCreationAttributes extends Optional<UserAttributes, 'id' | 'created_at' | 'updated_at'> {}

// Department attributes interface
interface DepartmentAttributes {
  id: number;
  name: string;
  parent_id: number | null;
  path: string;
  storage_limit: number | null;
  created_at: Date;
  updated_at: Date;
}

interface DepartmentCreationAttributes extends Optional<DepartmentAttributes, 'id' | 'created_at' | 'updated_at'> {}

// Folder attributes interface
interface FolderAttributes {
  id: string;
  name: string;
  parent_id: string | null;
  user_id: string;
  path: string;
  full_path: string;
  created_at: Date;
  updated_at: Date;
}

interface FolderCreationAttributes extends Optional<FolderAttributes, 'id' | 'created_at' | 'updated_at'> {}

// File attributes interface with hybrid storage support
interface FileAttributes {
  id: string;
  user_id: string;
  folder_id: string | null;
  name: string;
  mime_type: string;
  size: number;
  storage_type: 'database' | 'filesystem' | 's3';
  storage_path: string | null;
  lo_oid: number | null; // PostgreSQL Large Object ID
  checksum: string;
  is_public: boolean;
  created_at: Date;
  updated_at: Date;
}

interface FileCreationAttributes extends Optional<FileAttributes, 'id' | 'created_at' | 'updated_at'> {}

// SharedFile attributes interface
interface SharedFileAttributes {
  id: string;
  file_id: string;
  from_user_id: string;
  to_user_id: string;
  permission: 'read' | 'write' | 'admin';
  expires_at: Date | null;
  message: string | null;
  created_at: Date;
}

interface SharedFileCreationAttributes extends Optional<SharedFileAttributes, 'id' | 'created_at'> {}

// FileActivity attributes interface
interface FileActivityAttributes {
  id: string;
  file_id: string | null;
  user_id: string;
  action: string;
  ip_address: string | null;
  user_agent: string | null;
  details: string | null;
  created_at: Date;
}

interface FileActivityCreationAttributes extends Optional<FileActivityAttributes, 'id' | 'created_at'> {}

// Notification attributes interface
interface NotificationAttributes {
  id: string;
  user_id: string;
  type: 'upload' | 'share' | 'folder_created' | 'storage_full' | 'storage_warning' | 'file_received' | 'system' | 'security' | 'reset' | 'readonly';
  title: string;
  message: string;
  is_read: boolean;
  severity: 'low' | 'medium' | 'high' | 'critical';
  related_file_id: string | null;
  related_user_id: string | null;
  metadata: string | null; // JSON string for additional data
  expires_at: Date | null;
  created_at: Date;
  updated_at: Date;
}

interface NotificationCreationAttributes extends Optional<NotificationAttributes, 'id' | 'is_read' | 'severity' | 'related_file_id' | 'related_user_id' | 'metadata' | 'expires_at' | 'created_at' | 'updated_at'> {}

// SystemSettings attributes interface
interface SystemSettingsAttributes {
  id: number;
  key: string;
  value: string;
  category: string;
  description: string | null;
  created_at: Date;
  updated_at: Date;
}

interface SystemSettingsCreationAttributes extends Optional<SystemSettingsAttributes, 'id' | 'created_at' | 'updated_at'> {}

// Define Models with PostgreSQL optimizations
export function createPostgreSQLModels(sequelize: Sequelize) {
  
  class User extends Model<UserAttributes, UserCreationAttributes> implements UserAttributes {
    declare id: string;
    declare name: string;
    declare email: string;
    declare password_hash: string;
    declare role: 'admin' | 'user';
    declare status: 'active' | 'suspended';
    declare storage_limit: number;
    declare failed_login_attempts: number;
    declare last_failed_login: Date | null;
    declare locked_at: Date | null;
    declare locked_until: Date | null;
    declare unlock_token: string | null;
    declare department_id: number | null;
    declare force_password_change: boolean;
    declare last_login_at: Date | null;
    declare readonly created_at: Date;
    declare readonly updated_at: Date;

    public async comparePassword(candidatePassword: string): Promise<boolean> {
      return bcrypt.compare(candidatePassword, this.password_hash);
    }

    public async updatePassword(newPassword: string): Promise<void> {
      const salt = await bcrypt.genSalt(12);
      this.password_hash = await bcrypt.hash(newPassword, salt);
      await this.save();
    }

    public async resetFailedAttempts(): Promise<void> {
      await this.update({
        failed_login_attempts: 0,
        last_failed_login: null,
        locked_at: null,
        locked_until: null,
        unlock_token: null
      });
    }

    public async lockAccount(duration: number = 900000): Promise<void> { // 15 minutes default
      // Admin accounts cannot be locked to ensure system accessibility
      if (this.role === 'admin') {
        console.warn(`Attempted to lock admin account ${this.email} - operation blocked for security`);
        return;
      }

      const lockUntil = new Date(Date.now() + duration);
      const unlockToken = crypto.randomBytes(32).toString('hex');

      await this.update({
        locked_at: new Date(),
        locked_until: lockUntil,
        unlock_token: unlockToken
      });
    }
  }

  class Department extends Model<DepartmentAttributes, DepartmentCreationAttributes> implements DepartmentAttributes {
    declare id: number;
    declare name: string;
    declare parent_id: number | null;
    declare path: string;
    declare storage_limit: number | null;
    declare readonly created_at: Date;
    declare readonly updated_at: Date;
  }

  class Folder extends Model<FolderAttributes, FolderCreationAttributes> implements FolderAttributes {
    declare id: string;
    declare name: string;
    declare parent_id: string | null;
    declare user_id: string;
    declare path: string;
    declare full_path: string;
    declare readonly created_at: Date;
    declare readonly updated_at: Date;
  }

  class File extends Model<FileAttributes, FileCreationAttributes> implements FileAttributes {
    declare id: string;
    declare user_id: string;
    declare folder_id: string | null;
    declare name: string;
    declare mime_type: string;
    declare size: number;
    declare storage_type: 'database' | 'filesystem' | 's3';
    declare storage_path: string | null;
    declare lo_oid: number | null;
    declare checksum: string;
    declare is_public: boolean;
    declare readonly created_at: Date;
    declare readonly updated_at: Date;

    // Virtual field for compatibility
    get type(): string {
      return this.mime_type;
    }

    public async generateChecksum(buffer: Buffer): Promise<string> {
      return crypto.createHash('sha256').update(buffer).digest('hex');
    }

    public async isDuplicate(userId: string, checksum: string): Promise<boolean> {
      const existing = await File.findOne({
        where: { user_id: userId, checksum }
      });
      return !!existing;
    }
  }

  class SharedFile extends Model<SharedFileAttributes, SharedFileCreationAttributes> implements SharedFileAttributes {
    declare id: string;
    declare file_id: string;
    declare from_user_id: string;
    declare to_user_id: string;
    declare permission: 'read' | 'write' | 'admin';
    declare expires_at: Date | null;
    declare readonly created_at: Date;

    public async isExpired(): Promise<boolean> {
      return this.expires_at ? new Date() > this.expires_at : false;
    }
  }

  class FileActivity extends Model<FileActivityAttributes, FileActivityCreationAttributes> implements FileActivityAttributes {
    declare id: string;
    declare file_id: string | null;
    declare user_id: string;
    declare action: string;
    declare ip_address: string | null;
    declare user_agent: string | null;
    declare details: string | null;
    declare readonly created_at: Date;
  }

  class Notification extends Model<NotificationAttributes, NotificationCreationAttributes> implements NotificationAttributes {
    declare id: string;
    declare user_id: string;
    declare type: 'upload' | 'share' | 'folder_created' | 'storage_full' | 'storage_warning' | 'file_received' | 'system' | 'security';
    declare title: string;
    declare message: string;
    declare is_read: boolean;
    declare severity: 'low' | 'medium' | 'high' | 'critical';
    declare related_file_id: string | null;
    declare related_user_id: string | null;
    declare metadata: string | null;
    declare expires_at: Date | null;
    declare readonly created_at: Date;
    declare readonly updated_at: Date;

    public async markAsRead(): Promise<void> {
      this.is_read = true;
      await this.save();
    }

    public getMetadata(): any {
      return this.metadata ? JSON.parse(this.metadata) : null;
    }

    public setMetadata(data: any): void {
      this.metadata = data ? JSON.stringify(data) : null;
    }

    public static async createNotification(
      userId: string,
      type: NotificationAttributes['type'],
      title: string,
      message: string,
      options?: {
        severity?: NotificationAttributes['severity'];
        relatedFileId?: string;
        relatedUserId?: string;
        metadata?: any;
        expiresAt?: Date;
      }
    ): Promise<Notification> {
      return await Notification.create({
        user_id: userId,
        type,
        title,
        message,
        severity: options?.severity || 'medium',
        related_file_id: options?.relatedFileId || null,
        related_user_id: options?.relatedUserId || null,
        metadata: options?.metadata ? JSON.stringify(options.metadata) : null,
        expires_at: options?.expiresAt || null,
      });
    }

    public static async getUnreadCount(userId: string): Promise<number> {
      return await Notification.count({
        where: { user_id: userId, is_read: false }
      });
    }

    public static async markAllAsRead(userId: string): Promise<void> {
      await Notification.update(
        { is_read: true },
        { where: { user_id: userId, is_read: false } }
      );
    }

    public static async clearExpired(): Promise<number> {
      const result = await Notification.destroy({
        where: {
          expires_at: {
            [sequelize.Sequelize.Op.lt]: new Date()
          }
        }
      });
      return result;
    }
  }

  class SystemSettings extends Model<SystemSettingsAttributes, SystemSettingsCreationAttributes> implements SystemSettingsAttributes {
    declare id: number;
    declare key: string;
    declare value: string;
    declare category: string;
    declare description: string | null;
    declare readonly created_at: Date;
    declare readonly updated_at: Date;

    public static async getSetting(key: string, defaultValue?: string): Promise<string | null> {
      const setting = await SystemSettings.findOne({ where: { key } });
      return setting ? setting.value : (defaultValue || null);
    }

    public static async setSetting(key: string, value: string, category: string = 'general', description?: string): Promise<void> {
      await SystemSettings.upsert({ key, value, category, description });
    }
  }

  // Initialize User model
  User.init({
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    name: {
      type: DataTypes.STRING(100),
      allowNull: false,
    },
    email: {
      type: DataTypes.STRING(255),
      allowNull: false,
      unique: true,
      validate: {
        isEmail: true,
      },
    },
    password_hash: {
      type: DataTypes.STRING(255),
      allowNull: false,
    },
    role: {
      type: DataTypes.ENUM('admin', 'user'),
      allowNull: false,
      defaultValue: 'user',
    },
    status: {
      type: DataTypes.ENUM('active', 'suspended'),
      allowNull: false,
      defaultValue: 'active',
    },
    storage_limit: {
      type: DataTypes.BIGINT,
      allowNull: false,
      defaultValue: 10737418240, // 10GB
    },
    failed_login_attempts: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 0,
    },
    last_failed_login: {
      type: DataTypes.DATE,
      allowNull: true,
    },
    locked_at: {
      type: DataTypes.DATE,
      allowNull: true,
    },
    locked_until: {
      type: DataTypes.DATE,
      allowNull: true,
    },
    unlock_token: {
      type: DataTypes.STRING(64),
      allowNull: true,
    },
    department_id: {
      type: DataTypes.INTEGER,
      allowNull: true,
      references: {
        model: 'departments',
        key: 'id'
      }
    },
    force_password_change: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false
    },
    last_login_at: {
      type: DataTypes.DATE,
      allowNull: true
    },
    created_at: {
      type: DataTypes.DATE,
      allowNull: false,
      defaultValue: DataTypes.NOW,
    },
    updated_at: {
      type: DataTypes.DATE,
      allowNull: false,
      defaultValue: DataTypes.NOW,
    }
  }, {
    sequelize,
    modelName: 'User',
    tableName: 'users',
    timestamps: true,
    underscored: true,
    hooks: {
      beforeCreate: async (user: User) => {
        if (user.password_hash && !user.password_hash.startsWith('$2b$')) {
          const salt = await bcrypt.genSalt(12);
          user.password_hash = await bcrypt.hash(user.password_hash, salt);
        }
      },
      beforeUpdate: async (user: User) => {
        if (user.changed('password_hash') && !user.password_hash.startsWith('$2b$')) {
          const salt = await bcrypt.genSalt(12);
          user.password_hash = await bcrypt.hash(user.password_hash, salt);
        }
      }
    },
    indexes: [
      {
        fields: ['email'],
        unique: true
      },
      {
        fields: ['status']
      },
      {
        fields: ['role']
      }
    ]
  });

  // Initialize Department model
  Department.init({
    id: {
      type: DataTypes.INTEGER,
      autoIncrement: true,
      primaryKey: true,
    },
    name: {
      type: DataTypes.STRING(100),
      allowNull: false,
      validate: {
        notEmpty: true,
        len: [1, 100]
      }
    },
    parent_id: {
      type: DataTypes.INTEGER,
      allowNull: true,
      references: {
        model: 'departments',
        key: 'id'
      }
    },
    level: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 1,
      validate: {
        min: 0,
        max: 10
      }
    },
    department_type: {
      type: DataTypes.ENUM('main_office', 'branch_office', 'admin'),
      allowNull: false,
      defaultValue: 'main_office'
    },
    path: {
      type: DataTypes.TEXT,
      allowNull: false,
      defaultValue: ''
    },
    storage_limit: {
      type: DataTypes.BIGINT,
      allowNull: true,
      validate: {
        min: 0
      }
    },
    created_at: {
      type: DataTypes.DATE,
      allowNull: false,
      defaultValue: DataTypes.NOW,
    },
    updated_at: {
      type: DataTypes.DATE,
      allowNull: false,
      defaultValue: DataTypes.NOW,
    }
  }, {
    sequelize,
    modelName: 'Department',
    tableName: 'departments',
    timestamps: true,
    underscored: true,
    indexes: [
      {
        fields: ['parent_id']
      },
      {
        fields: ['department_type']
      },
      {
        fields: ['level']
      }
    ]
  });

  // Initialize Folder model
  Folder.init({
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    name: {
      type: DataTypes.STRING(255),
      allowNull: false,
    },
    parent_id: {
      type: DataTypes.UUID,
      allowNull: true,
      references: {
        model: 'folders',
        key: 'id'
      }
    },
    user_id: {
      type: DataTypes.UUID,
      allowNull: false,
      references: {
        model: 'users',
        key: 'id'
      }
    },
    path: {
      type: DataTypes.STRING(1024),
      allowNull: false,
    },
    full_path: {
      type: DataTypes.STRING(1024),
      allowNull: false,
    },
    created_at: {
      type: DataTypes.DATE,
      allowNull: false,
      defaultValue: DataTypes.NOW,
    },
    updated_at: {
      type: DataTypes.DATE,
      allowNull: false,
      defaultValue: DataTypes.NOW,
    }
  }, {
    sequelize,
    modelName: 'Folder',
    tableName: 'folders',
    timestamps: true,
    underscored: true,
    indexes: [
      {
        fields: ['user_id', 'parent_id']
      },
      {
        fields: ['path']
      }
    ]
  });

  // Initialize File model with hybrid storage support
  File.init({
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    user_id: {
      type: DataTypes.UUID,
      allowNull: false,
      references: {
        model: 'users',
        key: 'id'
      }
    },
    folder_id: {
      type: DataTypes.UUID,
      allowNull: true,
      references: {
        model: 'folders',
        key: 'id'
      }
    },
    name: {
      type: DataTypes.STRING(255),
      allowNull: false,
    },
    mime_type: {
      type: DataTypes.STRING(100),
      allowNull: false,
    },
    size: {
      type: DataTypes.BIGINT,
      allowNull: false,
      validate: {
        min: 0
      }
    },
    storage_type: {
      type: DataTypes.ENUM('database', 'filesystem', 's3'),
      allowNull: false,
    },
    storage_path: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    lo_oid: {
      type: DataTypes.INTEGER, // OID type for PostgreSQL Large Objects
      allowNull: true,
    },
    checksum: {
      type: DataTypes.STRING(64),
      allowNull: false,
    },
    is_public: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
    },
    created_at: {
      type: DataTypes.DATE,
      allowNull: false,
      defaultValue: DataTypes.NOW,
    },
    updated_at: {
      type: DataTypes.DATE,
      allowNull: false,
      defaultValue: DataTypes.NOW,
    }
  }, {
    sequelize,
    modelName: 'File',
    tableName: 'files',
    timestamps: true,
    underscored: true,
    indexes: [
      {
        fields: ['user_id', 'folder_id']
      },
      {
        fields: ['checksum']
      },
      {
        fields: ['storage_type']
      },
      {
        fields: ['mime_type']
      },
      {
        fields: ['size']
      }
    ]
  });

  // Initialize SharedFile model
  SharedFile.init({
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    file_id: {
      type: DataTypes.UUID,
      allowNull: false,
      references: {
        model: 'files',
        key: 'id'
      }
    },
    from_user_id: {
      type: DataTypes.UUID,
      allowNull: false,
      references: {
        model: 'users',
        key: 'id'
      }
    },
    to_user_id: {
      type: DataTypes.UUID,
      allowNull: false,
      references: {
        model: 'users',
        key: 'id'
      }
    },
    permission: {
      type: DataTypes.ENUM('read', 'write', 'admin'),
      allowNull: false,
      defaultValue: 'read',
    },
    expires_at: {
      type: DataTypes.DATE,
      allowNull: true,
    },
    message: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    created_at: {
      type: DataTypes.DATE,
      allowNull: false,
      defaultValue: DataTypes.NOW,
    }
  }, {
    sequelize,
    modelName: 'SharedFile',
    tableName: 'shared_files',
    timestamps: false,
    underscored: true,
    indexes: [
      {
        fields: ['to_user_id']
      },
      {
        fields: ['from_user_id']
      },
      {
        fields: ['file_id']
      },
      {
        fields: ['expires_at']
      }
    ]
  });

  // Initialize FileActivity model
  FileActivity.init({
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    file_id: {
      type: DataTypes.UUID,
      allowNull: true,
      references: {
        model: 'files',
        key: 'id'
      }
    },
    user_id: {
      type: DataTypes.UUID,
      allowNull: false,
      references: {
        model: 'users',
        key: 'id'
      }
    },
    action: {
      type: DataTypes.STRING(50),
      allowNull: false,
    },
    ip_address: {
      type: DataTypes.STRING(45),
      allowNull: true,
    },
    user_agent: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    session_id: {
      type: DataTypes.STRING(255),
      allowNull: true,
    },
    country: {
      type: DataTypes.STRING(100),
      allowNull: true,
    },
    region: {
      type: DataTypes.STRING(100),
      allowNull: true,
    },
    city: {
      type: DataTypes.STRING(100),
      allowNull: true,
    },
    timezone: {
      type: DataTypes.STRING(50),
      allowNull: true,
    },
    isp: {
      type: DataTypes.STRING(255),
      allowNull: true,
    },
    details: {
      type: DataTypes.JSONB, // Use JSONB for better performance in PostgreSQL
      allowNull: true,
    },
    created_at: {
      type: DataTypes.DATE,
      allowNull: false,
      defaultValue: DataTypes.NOW,
    }
  }, {
    sequelize,
    modelName: 'FileActivity',
    tableName: 'file_activities',
    timestamps: false,
    underscored: true,
    indexes: [
      {
        fields: ['user_id']
      },
      {
        fields: ['file_id']
      },
      {
        fields: ['action']
      },
      {
        fields: ['created_at']
      },
      {
        fields: ['details'],
        using: 'gin' // GIN index for JSONB in PostgreSQL
      }
    ]
  });

  // Initialize Notification model
  Notification.init({
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    user_id: {
      type: DataTypes.UUID,
      allowNull: false,
      references: {
        model: 'users',
        key: 'id'
      }
    },
    type: {
      type: DataTypes.ENUM('upload', 'share', 'folder_created', 'storage_full', 'storage_warning', 'file_received', 'system', 'security'),
      allowNull: false,
    },
    title: {
      type: DataTypes.STRING(255),
      allowNull: false,
    },
    message: {
      type: DataTypes.TEXT,
      allowNull: false,
    },
    is_read: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
    },
    severity: {
      type: DataTypes.ENUM('low', 'medium', 'high', 'critical'),
      allowNull: false,
      defaultValue: 'medium',
    },
    related_file_id: {
      type: DataTypes.UUID,
      allowNull: true,
      references: {
        model: 'files',
        key: 'id'
      }
    },
    related_user_id: {
      type: DataTypes.UUID,
      allowNull: true,
      references: {
        model: 'users',
        key: 'id'
      }
    },
    metadata: {
      type: DataTypes.JSONB,
      allowNull: true,
    },
    expires_at: {
      type: DataTypes.DATE,
      allowNull: true,
    },
    created_at: {
      type: DataTypes.DATE,
      allowNull: false,
      defaultValue: DataTypes.NOW,
    },
    updated_at: {
      type: DataTypes.DATE,
      allowNull: false,
      defaultValue: DataTypes.NOW,
    }
  }, {
    sequelize,
    modelName: 'Notification',
    tableName: 'notifications',
    timestamps: true,
    underscored: true,
    indexes: [
      {
        fields: ['user_id']
      },
      {
        fields: ['user_id', 'is_read']
      },
      {
        fields: ['type']
      },
      {
        fields: ['severity']
      },
      {
        fields: ['created_at']
      },
      {
        fields: ['expires_at']
      },
      {
        fields: ['related_file_id']
      },
      {
        fields: ['related_user_id']
      }
    ]
  });

  // Initialize SystemSettings model
  SystemSettings.init({
    id: {
      type: DataTypes.INTEGER,
      autoIncrement: true,
      primaryKey: true,
    },
    key: {
      type: DataTypes.STRING(100),
      allowNull: false,
      unique: true,
    },
    value: {
      type: DataTypes.TEXT,
      allowNull: false,
    },
    category: {
      type: DataTypes.STRING(50),
      allowNull: false,
    },
    description: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    created_at: {
      type: DataTypes.DATE,
      allowNull: false,
      defaultValue: DataTypes.NOW,
    },
    updated_at: {
      type: DataTypes.DATE,
      allowNull: false,
      defaultValue: DataTypes.NOW,
    }
  }, {
    sequelize,
    modelName: 'SystemSettings',
    tableName: 'system_settings',
    timestamps: true,
    underscored: true,
    indexes: [
      {
        fields: ['key'],
        unique: true
      },
      {
        fields: ['category']
      }
    ]
  });

  // Define associations
  User.hasMany(File, { foreignKey: 'user_id', as: 'files' });
  User.hasMany(Folder, { foreignKey: 'user_id', as: 'folders' });
  User.hasMany(FileActivity, { foreignKey: 'user_id', as: 'activities' });
  User.hasMany(SharedFile, { foreignKey: 'from_user_id', as: 'sharedFiles' });
  User.hasMany(SharedFile, { foreignKey: 'to_user_id', as: 'receivedFiles' });
  User.belongsTo(Department, { foreignKey: 'department_id', as: 'Department' });

  Department.hasMany(User, { foreignKey: 'department_id', as: 'users' });
  Department.belongsTo(Department, { foreignKey: 'parent_id', as: 'parent' });
  Department.hasMany(Department, { foreignKey: 'parent_id', as: 'children' });

  File.belongsTo(User, { foreignKey: 'user_id', as: 'user' });
  File.belongsTo(Folder, { foreignKey: 'folder_id', as: 'folder' });
  File.hasMany(SharedFile, { foreignKey: 'file_id', as: 'shares' });
  File.hasMany(FileActivity, { foreignKey: 'file_id', as: 'activities' });

  Folder.belongsTo(User, { foreignKey: 'user_id', as: 'user' });
  Folder.belongsTo(Folder, { foreignKey: 'parent_id', as: 'parent' });
  Folder.hasMany(Folder, { foreignKey: 'parent_id', as: 'children' });
  Folder.hasMany(File, { foreignKey: 'folder_id', as: 'files' });

  SharedFile.belongsTo(File, { foreignKey: 'file_id', as: 'file' });
  SharedFile.belongsTo(User, { foreignKey: 'from_user_id', as: 'fromUser' });
  SharedFile.belongsTo(User, { foreignKey: 'to_user_id', as: 'toUser' });

  FileActivity.belongsTo(File, { foreignKey: 'file_id', as: 'file' });
  FileActivity.belongsTo(User, { foreignKey: 'user_id', as: 'user' });

  // Notification associations
  Notification.belongsTo(User, { foreignKey: 'user_id', as: 'user' });
  Notification.belongsTo(File, { foreignKey: 'related_file_id', as: 'related_file' });
  Notification.belongsTo(User, { foreignKey: 'related_user_id', as: 'related_user' });

  User.hasMany(Notification, { foreignKey: 'user_id', as: 'notifications' });

  return {
    User,
    Department,
    Folder,
    File,
    SharedFile,
    FileActivity,
    Notification,
    SystemSettings
  };
}
