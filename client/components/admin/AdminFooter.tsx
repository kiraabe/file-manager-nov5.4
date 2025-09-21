import React from "react";
import { FiShield, FiSettings, FiUsers, FiDatabase } from "react-icons/fi";

export const AdminFooter: React.FC = () => {
  const currentYear = new Date().getFullYear();

  return (
    <footer className="border-t bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
      <div className="px-6 py-3">
        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <div className="flex items-center space-x-4">
            <span className="flex items-center space-x-1">
              <FiShield className="h-3 w-3" />
              <span>Admin Panel</span>
            </span>
            <span>•</span>
            <span>
              © {currentYear} Addis Ababa City Admin Landholding Registration &
              Information Agency
            </span>
          </div>

          <div className="flex items-center space-x-4">
            <span className="flex items-center space-x-1">
              <FiUsers className="h-3 w-3" />
              <span>User Management</span>
            </span>
            <span>•</span>
            <span className="flex items-center space-x-1">
              <FiDatabase className="h-3 w-3" />
              <span>System Control</span>
            </span>
          </div>
        </div>
      </div>
    </footer>
  );
};
