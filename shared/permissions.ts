// Permission system for role-based access control

export interface Permission {
  id: string;
  name: string;
  description: string;
  resource: string;
  action: string;
}

export interface Role {
  id: string;
  name: string;
  description: string;
  permissions: string[];
  isSystemRole: boolean;
}

// Define all available permissions
export const PERMISSIONS: Record<string, Permission> = {
  // User Management Permissions
  "users.view": {
    id: "users.view",
    name: "View Users",
    description: "View user profiles and basic information",
    resource: "users",
    action: "view",
  },
  "users.create": {
    id: "users.create",
    name: "Create Users",
    description: "Create new user accounts",
    resource: "users",
    action: "create",
  },
  "users.edit": {
    id: "users.edit",
    name: "Edit Users",
    description: "Modify user information and settings",
    resource: "users",
    action: "edit",
  },
  "users.delete": {
    id: "users.delete",
    name: "Delete Users",
    description: "Permanently delete user accounts",
    resource: "users",
    action: "delete",
  },
  "users.password_reset": {
    id: "users.password_reset",
    name: "Reset Passwords",
    description: "Reset user passwords",
    resource: "users",
    action: "password_reset",
  },
  "users.status_change": {
    id: "users.status_change",
    name: "Change User Status",
    description: "Enable or disable user accounts",
    resource: "users",
    action: "status_change",
  },

  // Department Management Permissions
  "departments.view": {
    id: "departments.view",
    name: "View Departments",
    description: "View department information",
    resource: "departments",
    action: "view",
  },
  "departments.create": {
    id: "departments.create",
    name: "Create Departments",
    description: "Create new departments",
    resource: "departments",
    action: "create",
  },
  "departments.edit": {
    id: "departments.edit",
    name: "Edit Departments",
    description: "Modify department information",
    resource: "departments",
    action: "edit",
  },
  "departments.delete": {
    id: "departments.delete",
    name: "Delete Departments",
    description: "Delete departments",
    resource: "departments",
    action: "delete",
  },

  // File Management Permissions
  "files.view": {
    id: "files.view",
    name: "View Files",
    description: "View and download files",
    resource: "files",
    action: "view",
  },
  "files.upload": {
    id: "files.upload",
    name: "Upload Files",
    description: "Upload new files",
    resource: "files",
    action: "upload",
  },
  "files.edit": {
    id: "files.edit",
    name: "Edit Files",
    description: "Rename and modify file properties",
    resource: "files",
    action: "edit",
  },
  "files.delete": {
    id: "files.delete",
    name: "Delete Files",
    description: "Delete files permanently",
    resource: "files",
    action: "delete",
  },
  "files.share": {
    id: "files.share",
    name: "Share Files",
    description: "Share files with other users",
    resource: "files",
    action: "share",
  },

  // System Administration Permissions
  "system.admin": {
    id: "system.admin",
    name: "System Administration",
    description: "Full system administration access",
    resource: "system",
    action: "admin",
  },
  "system.settings": {
    id: "system.settings",
    name: "System Settings",
    description: "Modify system configuration",
    resource: "system",
    action: "settings",
  },
  "system.logs": {
    id: "system.logs",
    name: "View System Logs",
    description: "Access system logs and audit trails",
    resource: "system",
    action: "logs",
  },
  "system.analytics": {
    id: "system.analytics",
    name: "View Analytics",
    description: "Access system analytics and reports",
    resource: "system",
    action: "analytics",
  },

  // Storage Management Permissions
  "storage.view": {
    id: "storage.view",
    name: "View Storage",
    description: "View storage usage information",
    resource: "storage",
    action: "view",
  },
  "storage.manage": {
    id: "storage.manage",
    name: "Manage Storage",
    description: "Configure storage limits and policies",
    resource: "storage",
    action: "manage",
  },

  // Audit and Security Permissions
  "audit.view": {
    id: "audit.view",
    name: "View Audit Logs",
    description: "Access audit trails and user activity logs",
    resource: "audit",
    action: "view",
  },
  "security.manage": {
    id: "security.manage",
    name: "Manage Security",
    description: "Configure security settings and policies",
    resource: "security",
    action: "manage",
  },
};

// Define system roles
export const ROLES: Record<string, Role> = {
  super_admin: {
    id: "super_admin",
    name: "Super Administrator",
    description: "Full system access with all permissions",
    isSystemRole: true,
    permissions: Object.keys(PERMISSIONS),
  },
  admin: {
    id: "admin",
    name: "Administrator",
    description: "System administrator with user and department management",
    isSystemRole: true,
    permissions: [
      "users.view",
      "users.create",
      "users.edit",
      "users.password_reset",
      "users.status_change",
      "departments.view",
      "departments.create",
      "departments.edit",
      "files.view",
      "files.upload",
      "files.edit",
      "files.share",
      "system.settings",
      "system.logs",
      "system.analytics",
      "storage.view",
      "storage.manage",
      "audit.view",
      "security.manage",
    ],
  },
  dept_manager: {
    id: "dept_manager",
    name: "Department Manager",
    description: "Manage users within own department",
    isSystemRole: true,
    permissions: [
      "users.view",
      "users.create",
      "users.edit",
      "users.password_reset",
      "users.status_change",
      "departments.view",
      "files.view",
      "files.upload",
      "files.edit",
      "files.delete",
      "files.share",
      "storage.view",
      "audit.view",
    ],
  },
  user: {
    id: "user",
    name: "Standard User",
    description: "Basic file management and personal data access",
    isSystemRole: true,
    permissions: [
      "files.view",
      "files.upload",
      "files.edit",
      "files.delete",
      "files.share",
      "storage.view",
    ],
  },
  read_only: {
    id: "read_only",
    name: "Read Only User",
    description: "View-only access to files and basic information",
    isSystemRole: true,
    permissions: ["files.view", "storage.view"],
  },
};

// Permission checking utilities
export class PermissionChecker {
  private userPermissions: string[];

  constructor(userRole: string, customPermissions: string[] = []) {
    const role = ROLES[userRole];
    this.userPermissions = role
      ? [...role.permissions, ...customPermissions]
      : customPermissions;
  }

  hasPermission(permissionId: string): boolean {
    return this.userPermissions.includes(permissionId);
  }

  hasAnyPermission(permissionIds: string[]): boolean {
    return permissionIds.some((id) => this.hasPermission(id));
  }

  hasAllPermissions(permissionIds: string[]): boolean {
    return permissionIds.every((id) => this.hasPermission(id));
  }

  canAccessResource(resource: string, action: string): boolean {
    const permissionId = `${resource}.${action}`;
    return this.hasPermission(permissionId);
  }

  getPermissions(): string[] {
    return [...this.userPermissions];
  }

  getPermissionsByResource(resource: string): Permission[] {
    return this.userPermissions
      .filter((id) => id.startsWith(`${resource}.`))
      .map((id) => PERMISSIONS[id])
      .filter(Boolean);
  }
}

// Data access restrictions
export const DATA_ACCESS_RULES = {
  // Users can only view/edit their own data unless they have admin permissions
  users: {
    view: ["users.view"],
    create: ["users.create"],
    edit: ["users.edit"],
    delete: ["users.delete"], // Strictly controlled
    password_reset: ["users.password_reset"],
    status_change: ["users.status_change"],
  },
  departments: {
    view: ["departments.view"],
    create: ["departments.create"],
    edit: ["departments.edit"],
    delete: ["departments.delete"], // Strictly controlled
  },
  files: {
    view: ["files.view"],
    upload: ["files.upload"],
    edit: ["files.edit"],
    delete: ["files.delete"],
    share: ["files.share"],
  },
  system: {
    admin: ["system.admin"],
    settings: ["system.settings"],
    logs: ["system.logs"],
    analytics: ["system.analytics"],
  },
};

// Security policies
export const SECURITY_POLICIES = {
  // Prevent unauthorized deletion of critical data
  PREVENT_USER_DELETION: true,
  PREVENT_ADMIN_DELETION: true,
  REQUIRE_CONFIRMATION_FOR_DELETION: true,

  // Strict user access controls
  ENFORCE_USER_STATUS_VALIDATION: true,
  PREVENT_DISABLED_USER_ACCESS: true,
  REQUIRE_ACTIVE_STATUS_FOR_ADMIN_ACTIONS: true,
  VALIDATE_USER_STATUS_ON_EVERY_REQUEST: true,

  // Admin role protection
  REQUIRE_ADMIN_ROLE_FOR_USER_MANAGEMENT: true,
  PREVENT_ROLE_ESCALATION: true,
  LOG_ROLE_CHANGES: true,
  REQUIRE_SUPER_ADMIN_FOR_ADMIN_DELETION: true,

  // Data exposure prevention
  PREVENT_USER_DATA_EXPOSURE: true,
  SANITIZE_USER_RESPONSES: true,
  HIDE_SENSITIVE_FIELDS: true,
  PREVENT_MASS_DATA_EXPORT: true,

  // Audit requirements
  LOG_ALL_ADMIN_ACTIONS: true,
  LOG_DATA_ACCESS: true,
  LOG_PERMISSION_CHANGES: true,
  LOG_FAILED_ACCESS_ATTEMPTS: true,
  LOG_USER_STATUS_CHANGES: true,

  // Session and access controls
  REQUIRE_RECENT_AUTH_FOR_SENSITIVE_ACTIONS: true,
  MAX_FAILED_ATTEMPTS: 5,
  SESSION_TIMEOUT: 8 * 60 * 60 * 1000, // 8 hours
  REQUIRE_REAUTHENTICATION_FOR_CRITICAL_ACTIONS: true,

  // Data protection
  ENCRYPT_SENSITIVE_DATA: true,
  REQUIRE_2FA_FOR_ADMIN: false, // Can be enabled later
  MASK_SENSITIVE_LOGS: true,
  PREVENT_SQL_INJECTION: true,
  VALIDATE_ALL_INPUTS: true,
};

export default {
  PERMISSIONS,
  ROLES,
  PermissionChecker,
  DATA_ACCESS_RULES,
  SECURITY_POLICIES,
};
