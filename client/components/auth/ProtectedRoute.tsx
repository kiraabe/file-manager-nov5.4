import React from "react";
import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "@/context/AuthContext";
import { usePermissions } from "@/hooks/usePermissions";
import { ForcePasswordChangeDialog } from "./ForcePasswordChangeDialog";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  FiShield,
  FiLock,
  FiAlertTriangle,
  FiUser,
  FiHome,
} from "react-icons/fi";

interface ProtectedRouteProps {
  children: React.ReactNode;
  requiredPermission?: string;
  requiredPermissions?: string[];
  requireAll?: boolean;
  adminOnly?: boolean;
  fallback?: React.ReactNode;
}

export const ProtectedRoute: React.FC<ProtectedRouteProps> = ({
  children,
  requiredPermission,
  requiredPermissions,
  requireAll = false,
  adminOnly = false,
  fallback,
}) => {
  const { user, isLoading } = useAuth();
  const {
    hasPermission,
    hasAnyPermission,
    hasAllPermissions,
    isAdmin,
    userRole,
  } = usePermissions();
  const location = useLocation();

  // Show loading state while checking authentication
  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
      </div>
    );
  }

  // Redirect to login if not authenticated
  if (!user) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  // Force password change if required - this blocks ALL system access (except for admin users)
  if (user.force_password_change && user.role !== 'admin') {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="text-center space-y-6">
          <div className="mx-auto h-16 w-16 rounded-full bg-amber-100 dark:bg-amber-900/20 flex items-center justify-center">
            <FiAlertTriangle className="h-8 w-8 text-amber-600 dark:text-amber-400" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-foreground mb-2">
              Password Change Required
            </h1>
            <p className="text-muted-foreground max-w-md mx-auto">
              You must change your password before accessing the system. This is required for security purposes.
            </p>
          </div>
        </div>

        <ForcePasswordChangeDialog
          isOpen={true}
          onPasswordChanged={() => {
            // The dialog will handle refreshing auth state
            // User will be able to access the system after password change
          }}
        />
      </div>
    );
  }

  // Check admin-only access
  if (adminOnly && !isAdmin) {
    return (
      <AccessDenied
        reason="admin_required"
        userRole={userRole}
        requiredRole="admin"
        currentPath={location.pathname}
      />
    );
  }

  // Check specific permission requirements
  let hasAccess = true;

  if (requiredPermission) {
    hasAccess = hasPermission(requiredPermission);
  } else if (requiredPermissions) {
    hasAccess = requireAll
      ? hasAllPermissions(requiredPermissions)
      : hasAnyPermission(requiredPermissions);
  }

  if (!hasAccess) {
    return (
      fallback || (
        <AccessDenied
          reason="permission_required"
          userRole={userRole}
          requiredPermission={requiredPermission}
          requiredPermissions={requiredPermissions}
          currentPath={location.pathname}
        />
      )
    );
  }

  return <>{children}</>;
};

interface AccessDeniedProps {
  reason: "admin_required" | "permission_required";
  userRole: string;
  requiredRole?: string;
  requiredPermission?: string;
  requiredPermissions?: string[];
  currentPath: string;
}

const AccessDenied: React.FC<AccessDeniedProps> = ({
  reason,
  userRole,
  requiredRole,
  requiredPermission,
  requiredPermissions,
  currentPath,
}) => {
  const { user, logout } = useAuth();

  const handleGoHome = () => {
    window.location.href = "/";
  };

  const handleLogout = () => {
    logout();
  };

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-6">
      <Card className="w-full max-w-md">
        <CardHeader className="text-center">
          <div className="flex justify-center mb-4">
            <div className="p-3 bg-red-100 rounded-full">
              <FiShield className="h-8 w-8 text-red-600" />
            </div>
          </div>
          <CardTitle className="text-2xl font-bold text-red-700">
            Access Denied
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="text-center space-y-3">
            <div className="flex items-center justify-center space-x-2">
              <FiUser className="h-4 w-4 text-muted-foreground" />
              <span className="text-sm text-muted-foreground">
                Signed in as: <strong>{user?.name}</strong>
              </span>
            </div>

            <div className="flex items-center justify-center space-x-2">
              <Badge variant="outline" className="text-xs">
                Role: {userRole}
              </Badge>
            </div>

            {reason === "admin_required" && (
              <div className="bg-red-50 border border-red-200 rounded-lg p-4">
                <div className="flex items-start space-x-2">
                  <FiLock className="h-4 w-4 text-red-600 mt-0.5" />
                  <div className="text-sm">
                    <p className="font-medium text-red-800">
                      Administrator Access Required
                    </p>
                    <p className="text-red-700 mt-1">
                      This page requires administrator privileges. Your current
                      role ({userRole}) does not have sufficient permissions.
                    </p>
                  </div>
                </div>
              </div>
            )}

            {reason === "permission_required" && (
              <div className="bg-orange-50 border border-orange-200 rounded-lg p-4">
                <div className="flex items-start space-x-2">
                  <FiAlertTriangle className="h-4 w-4 text-orange-600 mt-0.5" />
                  <div className="text-sm">
                    <p className="font-medium text-orange-800">
                      Insufficient Permissions
                    </p>
                    <p className="text-orange-700 mt-1">
                      You don't have the required permissions to access this
                      resource.
                    </p>
                    {requiredPermission && (
                      <p className="text-xs text-orange-600 mt-2">
                        Required: {requiredPermission}
                      </p>
                    )}
                    {requiredPermissions && (
                      <div className="mt-2">
                        <p className="text-xs text-orange-600">Required:</p>
                        <ul className="list-disc list-inside text-xs text-orange-600 mt-1">
                          {requiredPermissions.map((perm) => (
                            <li key={perm}>{perm}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}

            <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
              <div className="flex items-start space-x-2">
                <FiShield className="h-4 w-4 text-blue-600 mt-0.5" />
                <div className="text-sm">
                  <p className="font-medium text-blue-800">Security Notice</p>
                  <p className="text-blue-700 mt-1">
                    If you believe you should have access to this resource,
                    please contact your system administrator.
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div className="pt-4 space-y-2">
            <Button onClick={handleGoHome} className="w-full" variant="outline">
              <FiHome className="h-4 w-4 mr-2" />
              Go to Dashboard
            </Button>
            <Button
              onClick={handleLogout}
              className="w-full"
              variant="secondary"
            >
              <FiUser className="h-4 w-4 mr-2" />
              Switch Account
            </Button>
          </div>

          <div className="text-center text-xs text-muted-foreground">
            <p>Path: {currentPath}</p>
            <p>Session ID: {user?.id?.slice(-8)}</p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
};

export default ProtectedRoute;
