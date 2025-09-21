const { body, param, query, validationResult } = require('express-validator');
const { sequelize } = require('../../config/database');

/**
 * Handle validation errors
 */
const handleValidationErrors = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      error: 'Validation failed',
      code: 'VALIDATION_ERROR',
      details: errors.array().map(error => ({
        field: error.path,
        message: error.msg,
        value: error.value
      }))
    });
  }
  next();
};

/**
 * File upload validation
 */
const validateFileUpload = [
  body('folderId')
    .optional()
    .isUUID()
    .withMessage('Folder ID must be a valid UUID'),
  
  body('description')
    .optional()
    .trim()
    .isLength({ max: 1000 })
    .withMessage('Description must be less than 1000 characters'),
  
  body('tags')
    .optional()
    .custom((value) => {
      if (typeof value === 'string') {
        try {
          const parsed = JSON.parse(value);
          if (!Array.isArray(parsed)) {
            throw new Error('Tags must be an array');
          }
          if (parsed.length > 20) {
            throw new Error('Maximum 20 tags allowed');
          }
          if (parsed.some(tag => typeof tag !== 'string' || tag.length > 50)) {
            throw new Error('Each tag must be a string with maximum 50 characters');
          }
          return true;
        } catch (e) {
          throw new Error('Tags must be a valid JSON array of strings');
        }
      }
      return true;
    }),
  
  body('isPublic')
    .optional()
    .isBoolean()
    .withMessage('isPublic must be a boolean'),

  // Custom file validation
  (req, res, next) => {
    if (!req.file && !req.files) {
      return res.status(400).json({
        error: 'No file uploaded',
        code: 'NO_FILE'
      });
    }

    const file = req.file || (req.files && req.files[0]);
    if (!file) {
      return res.status(400).json({
        error: 'No valid file found',
        code: 'INVALID_FILE'
      });
    }

    // File size validation
    const maxSize = parseInt(process.env.MAX_FILE_SIZE) || 1073741824; // 1GB
    if (file.size > maxSize) {
      return res.status(413).json({
        error: `File size exceeds maximum limit of ${formatBytes(maxSize)}`,
        code: 'FILE_TOO_LARGE',
        maxSize
      });
    }

    // File name validation
    if (!file.originalname || file.originalname.trim().length === 0) {
      return res.status(400).json({
        error: 'File name is required',
        code: 'INVALID_FILENAME'
      });
    }

    // Check for dangerous file extensions
    const dangerousExtensions = ['.exe', '.bat', '.cmd', '.scr', '.pif', '.vbs', '.js'];
    const fileExtension = file.originalname.toLowerCase().split('.').pop();
    if (dangerousExtensions.includes('.' + fileExtension)) {
      return res.status(400).json({
        error: 'File type not allowed for security reasons',
        code: 'DANGEROUS_FILE_TYPE',
        extension: fileExtension
      });
    }

    next();
  },

  handleValidationErrors
];

/**
 * File access validation
 */
const validateFileAccess = [
  param('id')
    .isUUID()
    .withMessage('File ID must be a valid UUID'),

  async (req, res, next) => {
    try {
      const fileId = req.params.id;
      
      // Check if file exists and user has access
      const file = await sequelize.models.File.findOne({
        where: { id: fileId },
        include: [
          {
            model: sequelize.models.SharedFile,
            as: 'sharedFiles',
            where: { to_user_id: req.user.id },
            required: false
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
          code: 'FILE_ACCESS_DENIED'
        });
      }

      // Attach file to request for use in route handler
      req.fileRecord = file;
      next();

    } catch (error) {
      console.error('File access validation error:', error);
      return res.status(500).json({
        error: 'File access validation failed',
        code: 'VALIDATION_ERROR'
      });
    }
  }
];

/**
 * Folder access validation
 */
const validateFolderAccess = [
  param('id')
    .isUUID()
    .withMessage('Folder ID must be a valid UUID'),

  async (req, res, next) => {
    try {
      const folderId = req.params.id;
      
      const folder = await sequelize.models.Folder.findOne({
        where: { 
          id: folderId,
          user_id: req.user.id 
        }
      });

      if (!folder) {
        return res.status(404).json({
          error: 'Folder not found or access denied',
          code: 'FOLDER_NOT_FOUND'
        });
      }

      req.folderRecord = folder;
      next();

    } catch (error) {
      console.error('Folder access validation error:', error);
      return res.status(500).json({
        error: 'Folder access validation failed',
        code: 'VALIDATION_ERROR'
      });
    }
  }
];

/**
 * User creation validation
 */
const validateUserCreation = [
  body('name')
    .trim()
    .isLength({ min: 1, max: 100 })
    .withMessage('Name must be between 1 and 100 characters')
    .matches(/^[a-zA-Z\s\-'\.]+$/)
    .withMessage('Name contains invalid characters'),

  body('email')
    .trim()
    .isEmail()
    .withMessage('Valid email is required')
    .normalizeEmail()
    .custom(async (email) => {
      const existingUser = await sequelize.models.User.findOne({
        where: { email }
      });
      if (existingUser) {
        throw new Error('Email already in use');
      }
      return true;
    }),

  body('password')
    .isLength({ min: 8, max: 128 })
    .withMessage('Password must be between 8 and 128 characters')
    .matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]/)
    .withMessage('Password must contain at least one lowercase letter, one uppercase letter, one number, and one special character'),

  body('departmentId')
    .isInt({ min: 1 })
    .withMessage('Valid department ID is required')
    .custom(async (departmentId) => {
      const department = await sequelize.models.Department.findByPk(departmentId);
      if (!department) {
        throw new Error('Department not found');
      }
      return true;
    }),

  body('role')
    .optional()
    .isIn(['admin', 'user'])
    .withMessage('Role must be either admin or user'),

  body('bio')
    .optional()
    .trim()
    .isLength({ max: 500 })
    .withMessage('Bio must be less than 500 characters'),

  handleValidationErrors
];

/**
 * User update validation
 */
const validateUserUpdate = [
  param('id')
    .isUUID()
    .withMessage('User ID must be a valid UUID'),

  body('name')
    .optional()
    .trim()
    .isLength({ min: 1, max: 100 })
    .withMessage('Name must be between 1 and 100 characters'),

  body('email')
    .optional()
    .trim()
    .isEmail()
    .withMessage('Valid email is required')
    .normalizeEmail()
    .custom(async (email, { req }) => {
      if (!email) return true;
      
      const existingUser = await sequelize.models.User.findOne({
        where: { 
          email,
          id: { [sequelize.Sequelize.Op.ne]: req.params.id }
        }
      });
      if (existingUser) {
        throw new Error('Email already in use');
      }
      return true;
    }),

  body('departmentId')
    .optional()
    .isInt({ min: 1 })
    .withMessage('Valid department ID is required')
    .custom(async (departmentId) => {
      if (!departmentId) return true;
      
      const department = await sequelize.models.Department.findByPk(departmentId);
      if (!department) {
        throw new Error('Department not found');
      }
      return true;
    }),

  body('role')
    .optional()
    .isIn(['admin', 'user'])
    .withMessage('Role must be either admin or user'),

  body('status')
    .optional()
    .isIn(['active', 'disabled', 'locked'])
    .withMessage('Status must be active, disabled, or locked'),

  body('storageLimit')
    .optional()
    .isInt({ min: 0 })
    .withMessage('Storage limit must be a positive number'),

  handleValidationErrors
];

/**
 * Folder creation validation
 */
const validateFolderCreation = [
  body('name')
    .trim()
    .isLength({ min: 1, max: 255 })
    .withMessage('Folder name must be between 1 and 255 characters')
    .matches(/^[^<>:"/\\|?*\x00-\x1f]+$/)
    .withMessage('Folder name contains invalid characters'),

  body('parentId')
    .optional()
    .isUUID()
    .withMessage('Parent ID must be a valid UUID')
    .custom(async (parentId, { req }) => {
      if (!parentId) return true;
      
      const parentFolder = await sequelize.models.Folder.findOne({
        where: { 
          id: parentId,
          user_id: req.user.id 
        }
      });
      
      if (!parentFolder) {
        throw new Error('Parent folder not found or access denied');
      }
      return true;
    }),

  body('description')
    .optional()
    .trim()
    .isLength({ max: 1000 })
    .withMessage('Description must be less than 1000 characters'),

  handleValidationErrors
];

/**
 * File sharing validation
 */
const validateFileSharing = [
  param('id')
    .isUUID()
    .withMessage('File ID must be a valid UUID'),

  body('userId')
    .isUUID()
    .withMessage('User ID must be a valid UUID')
    .custom(async (userId, { req }) => {
      // Can't share with yourself
      if (userId === req.user.id) {
        throw new Error('Cannot share file with yourself');
      }
      
      // Check if target user exists and is active
      const targetUser = await sequelize.models.User.findOne({
        where: { 
          id: userId,
          status: 'active'
        }
      });
      
      if (!targetUser) {
        throw new Error('Target user not found or inactive');
      }
      return true;
    }),

  body('permission')
    .optional()
    .isIn(['read', 'write', 'admin'])
    .withMessage('Permission must be read, write, or admin'),

  body('expiresAt')
    .optional()
    .isISO8601()
    .withMessage('Expiration date must be a valid ISO 8601 date')
    .custom((expiresAt) => {
      if (expiresAt && new Date(expiresAt) <= new Date()) {
        throw new Error('Expiration date must be in the future');
      }
      return true;
    }),

  body('message')
    .optional()
    .trim()
    .isLength({ max: 500 })
    .withMessage('Message must be less than 500 characters'),

  handleValidationErrors
];

/**
 * Pagination validation
 */
const validatePagination = [
  query('page')
    .optional()
    .isInt({ min: 1, max: 1000 })
    .withMessage('Page must be between 1 and 1000'),

  query('limit')
    .optional()
    .isInt({ min: 1, max: 100 })
    .withMessage('Limit must be between 1 and 100'),

  query('sortBy')
    .optional()
    .isIn(['name', 'size', 'created_at', 'updated_at', 'mime_type'])
    .withMessage('Invalid sort field'),

  query('sortOrder')
    .optional()
    .isIn(['ASC', 'DESC', 'asc', 'desc'])
    .withMessage('Sort order must be ASC or DESC'),

  handleValidationErrors
];

/**
 * Search validation
 */
const validateSearch = [
  query('search')
    .optional()
    .trim()
    .isLength({ min: 1, max: 100 })
    .withMessage('Search term must be between 1 and 100 characters')
    .matches(/^[^<>]+$/)
    .withMessage('Search term contains invalid characters'),

  query('mimeType')
    .optional()
    .matches(/^[a-zA-Z0-9\/\-\+\.]+$/)
    .withMessage('Invalid MIME type format'),

  handleValidationErrors
];

/**
 * Password validation for updates
 */
const validatePasswordUpdate = [
  body('currentPassword')
    .notEmpty()
    .withMessage('Current password is required'),

  body('newPassword')
    .isLength({ min: 8, max: 128 })
    .withMessage('New password must be between 8 and 128 characters')
    .matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]/)
    .withMessage('New password must contain at least one lowercase letter, one uppercase letter, one number, and one special character'),

  body('confirmPassword')
    .custom((confirmPassword, { req }) => {
      if (confirmPassword !== req.body.newPassword) {
        throw new Error('Password confirmation does not match');
      }
      return true;
    }),

  handleValidationErrors
];

/**
 * Storage limit validation
 */
const validateStorageLimit = async (req, res, next) => {
  if (!req.user) return next();

  try {
    // Get user's current storage usage
    const [storageResult] = await sequelize.query(`
      SELECT COALESCE(SUM(size), 0)::bigint as used_storage
      FROM files 
      WHERE user_id = ?
    `, {
      replacements: [req.user.id]
    });

    const usedStorage = parseInt(storageResult[0].used_storage);
    const storageLimit = req.user.storage_limit;

    // Check if user is over storage limit
    if (usedStorage >= storageLimit) {
      return res.status(413).json({
        error: 'Storage limit exceeded',
        code: 'STORAGE_LIMIT_EXCEEDED',
        usedStorage,
        storageLimit,
        availableSpace: 0
      });
    }

    // Add storage info to request
    req.storageInfo = {
      used: usedStorage,
      limit: storageLimit,
      available: storageLimit - usedStorage,
      percentage: (usedStorage / storageLimit) * 100
    };

    next();

  } catch (error) {
    console.error('Storage validation error:', error);
    next(); // Continue on error, but log it
  }
};

// Helper function to format bytes
function formatBytes(bytes, decimals = 2) {
  if (bytes === 0) return '0 Bytes';
  const k = 1024;
  const dm = decimals < 0 ? 0 : decimals;
  const sizes = ['Bytes', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(dm)) + ' ' + sizes[i];
}

module.exports = {
  handleValidationErrors,
  validateFileUpload,
  validateFileAccess,
  validateFolderAccess,
  validateUserCreation,
  validateUserUpdate,
  validateFolderCreation,
  validateFileSharing,
  validatePagination,
  validateSearch,
  validatePasswordUpdate,
  validateStorageLimit,
  formatBytes
};
