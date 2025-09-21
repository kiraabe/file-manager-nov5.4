import React, { useState, useEffect, useRef } from "react";
import { useAuth } from "@/context/AuthContext";
import { ForcePasswordChangeDialog } from "./ForcePasswordChangeDialog";
import { FiAlertTriangle } from "react-icons/fi";

interface PasswordChangeControllerProps {
  children: React.ReactNode;
}

export const PasswordChangeController: React.FC<PasswordChangeControllerProps> = ({
  children,
}) => {
  const { user, refreshAuth, updateUser, logout } = useAuth();
  const [showPasswordChangeDialog, setShowPasswordChangeDialog] = useState(false);
  const securityTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    // Check if user needs to change password
    if (user && user.force_password_change === true) {
      console.log("PasswordChangeController: Force password change required for user:", user.email);
      setShowPasswordChangeDialog(true);

      // Set a security timeout - if user doesn't change password within 10 minutes, log them out
      securityTimeoutRef.current = setTimeout(() => {
        console.warn("Password change timeout reached. Logging user out for security.");
        logout();
      }, 10 * 60 * 1000); // 10 minutes

    } else {
      setShowPasswordChangeDialog(false);
      // Clear timeout if password was changed or user doesn't need to change password
      if (securityTimeoutRef.current) {
        clearTimeout(securityTimeoutRef.current);
        securityTimeoutRef.current = null;
      }
    }
  }, [user, logout]);

  // Cleanup timeout on unmount
  useEffect(() => {
    return () => {
      if (securityTimeoutRef.current) {
        clearTimeout(securityTimeoutRef.current);
      }
    };
  }, []);

  // Additional security: detect if dialog gets dismissed improperly
  useEffect(() => {
    if (user && user.force_password_change === true && !showPasswordChangeDialog) {
      console.warn("Dialog was dismissed while password change is still required. Re-showing dialog.");
      setShowPasswordChangeDialog(true);
    }
  }, [showPasswordChangeDialog, user]);

  const handlePasswordChanged = async () => {
    console.log("PasswordChangeController: Password change completed, updating user state");
    setShowPasswordChangeDialog(false);

    // Clear the security timeout since password was successfully changed
    if (securityTimeoutRef.current) {
      clearTimeout(securityTimeoutRef.current);
      securityTimeoutRef.current = null;
    }

    // First update user state immediately to prevent UI glitches
    if (user) {
      updateUser({
        ...user,
        force_password_change: false,
      });
    }

    // Give the server a moment to process the password change, then refresh auth
    setTimeout(async () => {
      try {
        await refreshAuth();
        console.log("PasswordChangeController: User should now have access to dashboard");
      } catch (error) {
        console.error("Failed to refresh auth after password change:", error);
        // If refresh fails, the immediate update above should still work
      }
    }, 500); // 500ms delay to ensure server has processed the change
  };

  // If password change is required, don't render children until password is changed
  if (user && user.force_password_change === true) {
    return (
      <>
        <ForcePasswordChangeDialog
          isOpen={showPasswordChangeDialog}
          onPasswordChanged={handlePasswordChanged}
        />
        {/* Security background - shown when dialog might be hidden */}
        <div className="min-h-screen flex items-center justify-center bg-background">
          <div className="text-center max-w-md p-6">
            <div className="mb-4 h-16 w-16 rounded-full bg-amber-100 dark:bg-amber-900/20 flex items-center justify-center mx-auto">
              <FiAlertTriangle className="h-8 w-8 text-amber-600 dark:text-amber-400" />
            </div>
            <h2 className="text-xl font-semibold mb-2">Password Change Required</h2>
            <p className="text-muted-foreground mb-4">
              You must change your password before accessing the system. This is mandatory for security purposes.
            </p>
            <p className="text-sm text-muted-foreground bg-muted p-3 rounded-lg">
              <strong>Security Notice:</strong> Attempting to bypass this requirement will result in automatic logout.
            </p>
          </div>
        </div>
      </>
    );
  }

  // Normal flow - render children
  return <>{children}</>;
};
