const { DataTypes, Model } = require('sequelize');
const bcrypt = require('bcryptjs');

// Define all models for PostgreSQL
function defineModels(sequelize) {
  
  // Department Model
  class Department extends Model {
    static associate(models) {
      Department.hasMany(models.User, { 
        foreignKey: 'department_id', 
        as: 'users' 
      });
      Department.belongsTo(models.Department, { 
        foreignKey: 'parent_id', 
        as: 'parent' 
      });
      Department.hasMany(models.Department, { 
        foreignKey: 'parent_id', 
        as: 'children' 
      });
    }
  }

  Department.init({
    id: {
      type: DataTypes.INTEGER,
      primaryKey: true,
      autoIncrement: true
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
    storage_limit: {
      type: DataTypes.BIGINT,
      allowNull: true,
      validate: {
        min: 0
      }
    },
    path: {
      type: DataTypes.TEXT,
      allowNull: false,
      defaultValue: ''
    },
    created_at: {
      type: DataTypes.DATE,
      allowNull: false,
      defaultValue: DataTypes.NOW
    },
    updated_at: {
      type: DataTypes.DATE,
      allowNull: false,
      defaultValue: DataTypes.NOW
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

  // User Model with enhanced security
  class User extends Model {
    static associate(models) {
      User.belongsTo(models.Department, { 
        foreignKey: 'department_id', 
        as: 'department' 
      });
      User.hasMany(models.File, { 
        foreignKey: 'user_id', 
        as: 'files' 
      });
      User.hasMany(models.Folder, { 
        foreignKey: 'user_id', 
        as: 'folders' 
      });
      User.hasMany(models.SharedFile, { 
        foreignKey: 'from_user_id', 
        as: 'sharedFiles' 
      });
      User.hasMany(models.SharedFile, { 
        foreignKey: 'to_user_id', 
        as: 'receivedFiles' 
      });
      User.hasMany(models.FileActivity, { 
        foreignKey: 'user_id', 
        as: 'activities' 
      });
      User.hasMany(models.Notification, { 
        foreignKey: 'user_id', 
        as: 'notifications' 
      });
    }

    async comparePassword(candidatePassword) {
      return bcrypt.compare(candidatePassword, this.password);
    }

    async updateLastLogin(ipAddress, userAgent) {
      await this.update({
        last_login_at: new Date(),
        failed_login_attempts: 0
      });
    }

    async incrementFailedLogins() {
      const newCount = this.failed_login_attempts + 1;
      const updates = {
        failed_login_attempts: newCount,
        last_failed_login: new Date()
      };

      // Admin accounts are exempt from lockout - preserve attempts for audit but never lock
      if (this.role === 'admin') {
        console.warn(`Failed login attempt for admin account ${this.email} - admin accounts are exempt from lockout`);
        await this.update(updates);
        return newCount;
      }

      // Lock account if too many failures (non-admin only)
      const maxAttempts = parseInt(process.env.MAX_FAILED_LOGINS) || 5;
      if (newCount >= maxAttempts) {
        const lockoutDuration = parseInt(process.env.LOCKOUT_DURATION) || 900; // 15 minutes
        updates.status = 'locked';
        updates.locked_at = new Date();
        updates.locked_until = new Date(Date.now() + lockoutDuration * 1000);
      }

      await this.update(updates);
      return newCount;
    }

    isLocked() {
      return this.status === 'locked' && 
             this.locked_until && 
             new Date() < this.locked_until;
    }

    async resetFailedAttempts() {
      await this.update({
        failed_login_attempts: 0,
        last_failed_login: null,
        locked_at: null,
        locked_until: null
      });
    }

    async unlock() {
      await this.update({
        status: 'active',
        failed_login_attempts: 0,
        locked_at: null,
        locked_until: null,
        unlock_token: null
      });
    }
  }

  User.init({
    id: {
      type: DataTypes.UUID,
      primaryKey: true,
      defaultValue: DataTypes.UUIDV4
    },
    email: {
      type: DataTypes.STRING(255),
      allowNull: false,
      unique: true,
      validate: {
        isEmail: true,
        notEmpty: true
      }
    },
    password: {
      type: DataTypes.STRING(255),
      allowNull: false,
      validate: {
        notEmpty: true,
        len: [60, 255] // bcrypt hash length
      }
    },
    plain_password: {
      type: DataTypes.STRING(255),
      allowNull: true,
      comment: 'Admin-only access field'
    },
    name: {
      type: DataTypes.STRING(100),
      allowNull: false,
      validate: {
        notEmpty: true,
        len: [1, 100]
      }
    },
    department_id: {
      type: DataTypes.INTEGER,
      allowNull: false,
      references: {
        model: 'departments',
        key: 'id'
      }
    },
    role: {
      type: DataTypes.ENUM('admin', 'user'),
      allowNull: false,
      defaultValue: 'user'
    },
    status: {
      type: DataTypes.ENUM('active', 'disabled', 'locked'),
      allowNull: false,
      defaultValue: 'active'
    },
    bio: {
      type: DataTypes.TEXT,
      allowNull: true
    },
    last_login_at: {
      type: DataTypes.DATE,
      allowNull: true
    },
    force_password_change: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false
    },
    // Security fields
    failed_login_attempts: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 0
    },
    last_failed_login: {
      type: DataTypes.DATE,
      allowNull: true
    },
    locked_at: {
      type: DataTypes.DATE,
      allowNull: true
    },
    locked_until: {
      type: DataTypes.DATE,
      allowNull: true
    },
    unlock_token: {
      type: DataTypes.STRING(255),
      allowNull: true
    },
    // Storage settings
    storage_limit: {
      type: DataTypes.BIGINT,
      allowNull: false,
      defaultValue: 10737418240, // 10GB
      validate: {
        min: 0
      }
    },
    max_file_size: {
      type: DataTypes.BIGINT,
      allowNull: false,
      defaultValue: 104857600, // 100MB
      validate: {
        min: 0
      }
    },
    compression_enabled: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: true
    },
    auto_delete_old_files: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false
    },
    auto_delete_days: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 30,
      validate: {
        min: 1
      }
    },
    // Notification settings
    email_notifications: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: true
    },
    share_notifications: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: true
    },
    upload_notifications: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false
    },
    activity_digest: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: true
    },
    security_alerts: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: true
    },
    // Privacy settings
    profile_visible: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: true
    },
    activity_visible: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false
    },
    allow_file_sharing: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: true
    },
    show_online_status: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: true
    },
    created_at: {
      type: DataTypes.DATE,
      allowNull: false,
      defaultValue: DataTypes.NOW
    },
    updated_at: {
      type: DataTypes.DATE,
      allowNull: false,
      defaultValue: DataTypes.NOW
    }
  }, {
    sequelize,
    modelName: 'User',
    tableName: 'users',
    timestamps: true,
    underscored: true,
    hooks: {
      beforeCreate: async (user) => {
        if (user.password && !user.password.startsWith('$2')) {
          const salt = await bcrypt.genSalt(12);
          user.password = await bcrypt.hash(user.password, salt);
        }
      },
      beforeUpdate: async (user) => {
        if (user.changed('password') && !user.password.startsWith('$2')) {
          const salt = await bcrypt.genSalt(12);
          user.password = await bcrypt.hash(user.password, salt);
        }
      }
    },
    indexes: [
      {
        unique: true,
        fields: ['email']
      },
      {
        fields: ['department_id']
      },
      {
        fields: ['status', 'role']
      },
      {
        fields: ['last_login_at']
      }
    ]
  });

  // Folder Model
  class Folder extends Model {
    static associate(models) {
      Folder.belongsTo(models.User, { 
        foreignKey: 'user_id', 
        as: 'user' 
      });
      Folder.belongsTo(models.Folder, { 
        foreignKey: 'parent_id', 
        as: 'parent' 
      });
      Folder.hasMany(models.Folder, { 
        foreignKey: 'parent_id', 
        as: 'children' 
      });
      Folder.hasMany(models.File, { 
        foreignKey: 'folder_id', 
        as: 'files' 
      });
    }
  }

  Folder.init({
    id: {
      type: DataTypes.UUID,
      primaryKey: true,
      defaultValue: DataTypes.UUIDV4
    },
    name: {
      type: DataTypes.STRING(255),
      allowNull: false,
      validate: {
        notEmpty: true,
        len: [1, 255]
      }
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
      allowNull: false
    },
    full_path: {
      type: DataTypes.STRING(2048),
      allowNull: false
    },
    description: {
      type: DataTypes.TEXT,
      allowNull: true
    },
    is_shared: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false
    },
    created_at: {
      type: DataTypes.DATE,
      allowNull: false,
      defaultValue: DataTypes.NOW
    },
    updated_at: {
      type: DataTypes.DATE,
      allowNull: false,
      defaultValue: DataTypes.NOW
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
        fields: ['full_path'],
        using: 'gin'
      }
    ]
  });

  // File Model with hybrid storage support
  class File extends Model {
    static associate(models) {
      File.belongsTo(models.User, { 
        foreignKey: 'user_id', 
        as: 'user' 
      });
      File.belongsTo(models.Folder, { 
        foreignKey: 'folder_id', 
        as: 'folder' 
      });
      File.hasMany(models.SharedFile, { 
        foreignKey: 'file_id', 
        as: 'sharedFiles' 
      });
      File.hasMany(models.FileActivity, { 
        foreignKey: 'file_id', 
        as: 'activities' 
      });
      File.belongsTo(models.File, { 
        foreignKey: 'parent_version_id', 
        as: 'parentVersion' 
      });
      File.hasMany(models.File, { 
        foreignKey: 'parent_version_id', 
        as: 'versions' 
      });
    }

    isImage() {
      return this.mime_type?.startsWith('image/');
    }

    isDocument() {
      const docTypes = ['application/pdf', 'application/msword', 'application/vnd.openxmlformats-officedocument'];
      return docTypes.some(type => this.mime_type?.startsWith(type));
    }

    getFileExtension() {
      return this.name?.split('.').pop()?.toLowerCase();
    }

    async incrementDownloadCount() {
      await this.update({
        download_count: this.download_count + 1,
        last_accessed_at: new Date()
      });
    }
  }

  File.init({
    id: {
      type: DataTypes.UUID,
      primaryKey: true,
      defaultValue: DataTypes.UUIDV4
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
      validate: {
        notEmpty: true,
        len: [1, 255]
      }
    },
    original_name: {
      type: DataTypes.STRING(255),
      allowNull: false
    },
    mime_type: {
      type: DataTypes.STRING(100),
      allowNull: false
    },
    size: {
      type: DataTypes.BIGINT,
      allowNull: false,
      validate: {
        min: 0
      }
    },
    storage_type: {
      type: DataTypes.ENUM('database', 'filesystem', 's3', 'hybrid'),
      allowNull: false,
      defaultValue: 'filesystem'
    },
    storage_path: {
      type: DataTypes.TEXT,
      allowNull: true
    },
    lo_oid: {
      type: DataTypes.INTEGER,
      allowNull: true,
      comment: 'PostgreSQL Large Object ID'
    },
    checksum: {
      type: DataTypes.STRING(64),
      allowNull: false,
      validate: {
        len: [64, 64] // SHA-256 hash
      }
    },
    encryption_key: {
      type: DataTypes.STRING(255),
      allowNull: true
    },
    is_encrypted: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false
    },
    is_public: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false
    },
    is_versioned: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false
    },
    version_number: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 1,
      validate: {
        min: 1
      }
    },
    parent_version_id: {
      type: DataTypes.UUID,
      allowNull: true,
      references: {
        model: 'files',
        key: 'id'
      }
    },
    description: {
      type: DataTypes.TEXT,
      allowNull: true
    },
    tags: {
      type: DataTypes.ARRAY(DataTypes.STRING),
      allowNull: true,
      defaultValue: []
    },
    thumbnail_path: {
      type: DataTypes.TEXT,
      allowNull: true
    },
    preview_available: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false
    },
    download_count: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 0,
      validate: {
        min: 0
      }
    },
    last_accessed_at: {
      type: DataTypes.DATE,
      allowNull: true
    },
    expires_at: {
      type: DataTypes.DATE,
      allowNull: true
    },
    created_at: {
      type: DataTypes.DATE,
      allowNull: false,
      defaultValue: DataTypes.NOW
    },
    updated_at: {
      type: DataTypes.DATE,
      allowNull: false,
      defaultValue: DataTypes.NOW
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
        fields: ['created_at']
      },
      {
        fields: ['size']
      },
      {
        fields: ['mime_type']
      },
      {
        name: 'files_name_search_idx',
        fields: ['name'],
        using: 'gin'
      }
    ]
  });

  // SharedFile Model
  class SharedFile extends Model {
    static associate(models) {
      SharedFile.belongsTo(models.File, { 
        foreignKey: 'file_id', 
        as: 'file' 
      });
      SharedFile.belongsTo(models.User, { 
        foreignKey: 'from_user_id', 
        as: 'fromUser' 
      });
      SharedFile.belongsTo(models.User, { 
        foreignKey: 'to_user_id', 
        as: 'toUser' 
      });
    }

    isExpired() {
      return this.expires_at && new Date() > this.expires_at;
    }

    hasDownloadsRemaining() {
      return !this.download_limit || this.downloads_used < this.download_limit;
    }

    async incrementDownload() {
      await this.update({
        downloads_used: this.downloads_used + 1,
        last_accessed_at: new Date()
      });
    }
  }

  SharedFile.init({
    id: {
      type: DataTypes.UUID,
      primaryKey: true,
      defaultValue: DataTypes.UUIDV4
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
      defaultValue: 'read'
    },
    expires_at: {
      type: DataTypes.DATE,
      allowNull: true
    },
    message: {
      type: DataTypes.TEXT,
      allowNull: true
    },
    is_public_link: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false
    },
    public_token: {
      type: DataTypes.STRING(255),
      allowNull: true,
      unique: true
    },
    download_limit: {
      type: DataTypes.INTEGER,
      allowNull: true,
      validate: {
        min: 1
      }
    },
    downloads_used: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 0,
      validate: {
        min: 0
      }
    },
    shared_at: {
      type: DataTypes.DATE,
      allowNull: false,
      defaultValue: DataTypes.NOW
    },
    last_accessed_at: {
      type: DataTypes.DATE,
      allowNull: true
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
        fields: ['public_token'],
        unique: true,
        where: { public_token: { [sequelize.Sequelize.Op.ne]: null } }
      },
      {
        fields: ['expires_at']
      }
    ]
  });

  // FileActivity Model
  class FileActivity extends Model {
    static associate(models) {
      FileActivity.belongsTo(models.File, { 
        foreignKey: 'file_id', 
        as: 'file' 
      });
      FileActivity.belongsTo(models.User, { 
        foreignKey: 'user_id', 
        as: 'user' 
      });
    }
  }

  FileActivity.init({
    id: {
      type: DataTypes.UUID,
      primaryKey: true,
      defaultValue: DataTypes.UUIDV4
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
      allowNull: false
    },
    ip_address: {
      type: DataTypes.INET,
      allowNull: true
    },
    user_agent: {
      type: DataTypes.TEXT,
      allowNull: true
    },
    details: {
      type: DataTypes.JSONB,
      allowNull: true
    },
    old_values: {
      type: DataTypes.JSONB,
      allowNull: true
    },
    new_values: {
      type: DataTypes.JSONB,
      allowNull: true
    },
    session_id: {
      type: DataTypes.STRING(255),
      allowNull: true
    },
    created_at: {
      type: DataTypes.DATE,
      allowNull: false,
      defaultValue: DataTypes.NOW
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
        fields: ['created_at']
      },
      {
        fields: ['action']
      },
      {
        fields: ['ip_address']
      }
    ]
  });

  // UserActivity Model
  class UserActivity extends Model {
    static associate(models) {
      UserActivity.belongsTo(models.User, { 
        foreignKey: 'performed_by', 
        as: 'performer' 
      });
    }
  }

  UserActivity.init({
    id: {
      type: DataTypes.UUID,
      primaryKey: true,
      defaultValue: DataTypes.UUIDV4
    },
    target_user_id: {
      type: DataTypes.UUID,
      allowNull: true
    },
    performed_by: {
      type: DataTypes.UUID,
      allowNull: true,
      references: {
        model: 'users',
        key: 'id'
      }
    },
    performed_by_email: {
      type: DataTypes.STRING(255),
      allowNull: false
    },
    action: {
      type: DataTypes.STRING(50),
      allowNull: false
    },
    details: {
      type: DataTypes.TEXT,
      allowNull: true
    },
    changes: {
      type: DataTypes.JSONB,
      allowNull: true
    },
    ip_address: {
      type: DataTypes.INET,
      allowNull: true
    },
    user_agent: {
      type: DataTypes.TEXT,
      allowNull: true
    },
    session_id: {
      type: DataTypes.STRING(255),
      allowNull: true
    },
    created_at: {
      type: DataTypes.DATE,
      allowNull: false,
      defaultValue: DataTypes.NOW
    }
  }, {
    sequelize,
    modelName: 'UserActivity',
    tableName: 'user_activities',
    timestamps: false,
    underscored: true,
    indexes: [
      {
        fields: ['target_user_id']
      },
      {
        fields: ['performed_by']
      },
      {
        fields: ['created_at']
      },
      {
        fields: ['action']
      }
    ]
  });

  // Notification Model
  class Notification extends Model {
    static associate(models) {
      Notification.belongsTo(models.User, { 
        foreignKey: 'user_id', 
        as: 'user' 
      });
      Notification.belongsTo(models.File, { 
        foreignKey: 'related_file_id', 
        as: 'relatedFile' 
      });
      Notification.belongsTo(models.User, { 
        foreignKey: 'related_user_id', 
        as: 'relatedUser' 
      });
    }

    isExpired() {
      return this.expires_at && new Date() > this.expires_at;
    }

    async markAsRead() {
      await this.update({ is_read: true });
    }
  }

  Notification.init({
    id: {
      type: DataTypes.UUID,
      primaryKey: true,
      defaultValue: DataTypes.UUIDV4
    },
    user_id: {
      type: DataTypes.UUID,
      allowNull: false,
      references: {
        model: 'users',
        key: 'id'
      }
    },
    title: {
      type: DataTypes.STRING(255),
      allowNull: false,
      validate: {
        notEmpty: true,
        len: [1, 255]
      }
    },
    message: {
      type: DataTypes.TEXT,
      allowNull: false,
      validate: {
        notEmpty: true
      }
    },
    type: {
      type: DataTypes.ENUM('share', 'upload', 'download', 'error', 'info', 'warning', 'success'),
      allowNull: false
    },
    priority: {
      type: DataTypes.ENUM('low', 'medium', 'high', 'urgent'),
      allowNull: false,
      defaultValue: 'medium'
    },
    is_read: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false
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
    action_url: {
      type: DataTypes.TEXT,
      allowNull: true
    },
    metadata: {
      type: DataTypes.JSONB,
      allowNull: true
    },
    expires_at: {
      type: DataTypes.DATE,
      allowNull: true
    },
    created_at: {
      type: DataTypes.DATE,
      allowNull: false,
      defaultValue: DataTypes.NOW
    },
    updated_at: {
      type: DataTypes.DATE,
      allowNull: false,
      defaultValue: DataTypes.NOW
    }
  }, {
    sequelize,
    modelName: 'Notification',
    tableName: 'notifications',
    timestamps: true,
    underscored: true,
    indexes: [
      {
        fields: ['user_id', 'is_read']
      },
      {
        fields: ['created_at']
      },
      {
        fields: ['priority']
      },
      {
        fields: ['expires_at']
      }
    ]
  });

  // SecurityAudit Model
  class SecurityAudit extends Model {
    static associate(models) {
      SecurityAudit.belongsTo(models.User, { 
        foreignKey: 'user_id', 
        as: 'user' 
      });
      SecurityAudit.belongsTo(models.User, { 
        foreignKey: 'resolved_by', 
        as: 'resolver' 
      });
    }

    async resolve(resolvedBy) {
      await this.update({
        resolved: true,
        resolved_by: resolvedBy,
        resolved_at: new Date()
      });
    }
  }

  SecurityAudit.init({
    id: {
      type: DataTypes.UUID,
      primaryKey: true,
      defaultValue: DataTypes.UUIDV4
    },
    user_id: {
      type: DataTypes.UUID,
      allowNull: true,
      references: {
        model: 'users',
        key: 'id'
      }
    },
    email: {
      type: DataTypes.STRING(255),
      allowNull: false
    },
    event_type: {
      type: DataTypes.STRING(50),
      allowNull: false
    },
    severity: {
      type: DataTypes.ENUM('low', 'medium', 'high', 'critical'),
      allowNull: false,
      defaultValue: 'medium'
    },
    ip_address: {
      type: DataTypes.INET,
      allowNull: true
    },
    user_agent: {
      type: DataTypes.TEXT,
      allowNull: true
    },
    location: {
      type: DataTypes.JSONB,
      allowNull: true
    },
    details: {
      type: DataTypes.JSONB,
      allowNull: true
    },
    session_id: {
      type: DataTypes.STRING(255),
      allowNull: true
    },
    resolved: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false
    },
    resolved_by: {
      type: DataTypes.UUID,
      allowNull: true,
      references: {
        model: 'users',
        key: 'id'
      }
    },
    resolved_at: {
      type: DataTypes.DATE,
      allowNull: true
    },
    created_at: {
      type: DataTypes.DATE,
      allowNull: false,
      defaultValue: DataTypes.NOW
    }
  }, {
    sequelize,
    modelName: 'SecurityAudit',
    tableName: 'security_audits',
    timestamps: false,
    underscored: true,
    indexes: [
      {
        fields: ['email']
      },
      {
        fields: ['event_type']
      },
      {
        fields: ['severity']
      },
      {
        fields: ['created_at']
      },
      {
        fields: ['ip_address']
      },
      {
        fields: ['resolved']
      }
    ]
  });

  // SystemSettings Model
  class SystemSettings extends Model {
    getValue() {
      switch (this.data_type) {
        case 'number':
          return parseFloat(this.value);
        case 'boolean':
          return this.value === 'true';
        case 'json':
          try {
            return JSON.parse(this.value);
          } catch {
            return null;
          }
        default:
          return this.value;
      }
    }

    async setValue(newValue) {
      let stringValue;
      switch (this.data_type) {
        case 'number':
          stringValue = String(Number(newValue));
          break;
        case 'boolean':
          stringValue = String(Boolean(newValue));
          break;
        case 'json':
          stringValue = JSON.stringify(newValue);
          break;
        default:
          stringValue = String(newValue);
      }
      
      await this.update({ value: stringValue });
    }
  }

  SystemSettings.init({
    id: {
      type: DataTypes.INTEGER,
      primaryKey: true,
      autoIncrement: true
    },
    key: {
      type: DataTypes.STRING(100),
      allowNull: false,
      unique: true,
      validate: {
        notEmpty: true
      }
    },
    value: {
      type: DataTypes.TEXT,
      allowNull: true
    },
    category: {
      type: DataTypes.STRING(50),
      allowNull: false,
      defaultValue: 'general'
    },
    description: {
      type: DataTypes.TEXT,
      allowNull: true
    },
    data_type: {
      type: DataTypes.ENUM('string', 'number', 'boolean', 'json'),
      allowNull: false,
      defaultValue: 'string'
    },
    is_encrypted: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false
    },
    is_public: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false
    },
    validation_rule: {
      type: DataTypes.TEXT,
      allowNull: true
    },
    created_at: {
      type: DataTypes.DATE,
      allowNull: false,
      defaultValue: DataTypes.NOW
    },
    updated_at: {
      type: DataTypes.DATE,
      allowNull: false,
      defaultValue: DataTypes.NOW
    }
  }, {
    sequelize,
    modelName: 'SystemSettings',
    tableName: 'system_settings',
    timestamps: true,
    underscored: true,
    indexes: [
      {
        unique: true,
        fields: ['key']
      },
      {
        fields: ['category']
      },
      {
        fields: ['is_public']
      }
    ]
  });

  // Return all models
  return {
    Department,
    User,
    Folder,
    File,
    SharedFile,
    FileActivity,
    UserActivity,
    Notification,
    SecurityAudit,
    SystemSettings
  };
}

module.exports = defineModels;
