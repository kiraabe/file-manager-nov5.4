import React, { useMemo } from "react";
import { useAuth } from "@/context/AuthContext";
import {
  PermissionChecker,
  PERMISSIONS,
  ROLES,
  DATA_ACCESS_RULES,
  SECURITY_POLICIES,
} from "@shared/permissions";

interface UsePermissionsReturn {
  hasPermission: (permissionId: string) => boolean;
  hasAnyPermission: (permissionIds: string[]) => boolean;
  hasAllPermissions: (permissionIds: string[]) => boolean;
  canAccessResource: (resource: string, action: string) => boolean;
  canViewUsers: boolean;
  canCreateUsers: boolean;
  canEditUsers: boolean;
  canDeleteUsers: boolean;
  canResetPasswords: boolean;
  canChangeUserStatus: boolean;
  canViewDepartments: boolean;
  canManageDepartments: boolean;
  canViewFiles: boolean;
  canUploadFiles: boolean;
  canDeleteFiles: boolean;
  canViewSystemLogs: boolean;
  canManageSystem: boolean;
  canViewAnalytics: boolean;
  isAdmin: boolean;
  isSuperAdmin: boolean;
  isReadOnly: boolean;
  userRole: string;
  permissions: string[];
  permissionChecker: PermissionChecker | null;
}

export const usePermissions = (): UsePermissionsReturn => {
  const { user } = useAuth();

  const permissionChecker = useMemo(() => {
    if (!user) return null;
    return new PermissionChecker(user.role);
  }, [user?.role]);

  const permissions = useMemo(() => {
    return permissionChecker?.getPermissions() || [];
  }, [permissionChecker]);

  // Helper functions
  const hasPermission = (permissionId: string): boolean => {
    return permissionChecker?.hasPermission(permissionId) || false;
  };

  const hasAnyPermission = (permissionIds: string[]): boolean => {
    return permissionChecker?.hasAnyPermission(permissionIds) || false;
  };

  const hasAllPermissions = (permissionIds: string[]): boolean => {
    return permissionChecker?.hasAllPermissions(permissionIds) || false;
  };

  const canAccessResource = (resource: string, action: string): boolean => {
    return permissionChecker?.canAccessResource(resource, action) || false;
  };

  // Specific permission checks
  const canViewUsers = hasPermission("users.view");
  const canCreateUsers = hasPermission("users.create");
  const canEditUsers = hasPermission("users.edit");
  const canDeleteUsers =
    hasPermission("users.delete") && !SECURITY_POLICIES.PREVENT_USER_DELETION;
  const canResetPasswords = hasPermission("users.password_reset");
  const canChangeUserStatus = hasPermission("users.status_change");

  const canViewDepartments = hasPermission("departments.view");
  const canManageDepartments = hasAnyPermission([
    "departments.create",
    "departments.edit",
    "departments.delete",
  ]);

  const canViewFiles = hasPermission("files.view");
  const canUploadFiles = hasPermission("files.upload");
  const canDeleteFiles = hasPermission("files.delete");

  const canViewSystemLogs = hasPermission("system.logs");
  const canManageSystem = hasPermission("system.admin");
  const canViewAnalytics = hasPermission("system.analytics");

  // Role checks
  const isAdmin = user?.role === "admin" || user?.role === "super_admin";
  const isSuperAdmin = user?.role === "super_admin";
  const isReadOnly = user?.role === "read_only";
  const userRole = user?.role || "user";

  return {
    hasPermission,
    hasAnyPermission,
    hasAllPermissions,
    canAccessResource,
    canViewUsers,
    canCreateUsers,
    canEditUsers,
    canDeleteUsers,
    canResetPasswords,
    canChangeUserStatus,
    canViewDepartments,
    canManageDepartments,
    canViewFiles,
    canUploadFiles,
    canDeleteFiles,
    canViewSystemLogs,
    canManageSystem,
    canViewAnalytics,
    isAdmin,
    isSuperAdmin,
    isReadOnly,
    userRole,
    permissions,
    permissionChecker,
  };
};

// Hook for conditional rendering based on permissions
export const usePermissionGuard = () => {
  const permissions = usePermissions();

  const PermissionGuard: React.FC<{
    permission?: string;
    permissions?: string[];
    requireAll?: boolean;
    fallback?: React.ReactNode;
    children: React.ReactNode;
  }> = ({
    permission,
    permissions: permissionList,
    requireAll = false,
    fallback = null,
    children,
  }) => {
    let hasAccess = false;

    if (permission) {
      hasAccess = permissions.hasPermission(permission);
    } else if (permissionList) {
      hasAccess = requireAll
        ? permissions.hasAllPermissions(permissionList)
        : permissions.hasAnyPermission(permissionList);
    }

    return hasAccess ? <>{children}</> : <>{fallback}</>;
  };

  return { PermissionGuard, ...permissions };
};

// Hook for route protection
export const useRoutePermission = (requiredPermission: string) => {
  const { hasPermission } = usePermissions();
  const { user } = useAuth();

  return {
    hasAccess: hasPermission(requiredPermission),
    isAuthenticated: !!user,
    needsLogin: !user,
    needsPermission: !!user && !hasPermission(requiredPermission),
  };
};

export default usePermissions;
