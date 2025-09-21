import React from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { useAdminData } from "@/context/AdminDataContext";
import {
  FiUsers,
  FiActivity,
  FiDatabase,
  FiSettings,
  FiShield,
  FiHome,
  FiBarChart,
  FiBarChart2,
  FiHardDrive,
  FiEye,
  FiLock,
  FiDownload,
} from "react-icons/fi";

// Utility function to format bytes to human readable format
const formatBytes = (bytes: number): string => {
  if (bytes === 0) return "0 Bytes";
  const k = 1024;
  const sizes = ["Bytes", "KB", "MB", "GB", "TB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + " " + sizes[i];
};

interface AdminNavbarProps {
  activeTab: string;
  onTabChange: (tab: string) => void;
}

const adminTabs = [
  {
    id: "overview",
    label: "Overview",
    icon: FiBarChart,
    description: "System statistics and insights",
  },

  {
    id: "charts",
    label: "Analytics Dashboard",
    icon: FiDatabase,
    description: "Comprehensive file and user analytics",
  },
  {
    id: "user-analytics",
    label: "User Analytics",
    icon: FiBarChart2,
    description: "Most active users and engagement insights",
  },
  {
    id: "analytics-export",
    label: "Analytics Export",
    icon: FiDownload,
    description: "Export system data and analytics reports",
  },
  {
    id: "users",
    label: "Users",
    icon: FiUsers,
    description: "Manage user accounts",
  },
  {
    id: "departments",
    label: "Departments",
    icon: FiHome,
    description: "Organization structure",
  },
  {
    id: "activity",
    label: "Activity",
    icon: FiActivity,
    description: "User activity logs",
  },
  {
    id: "security",
    label: "Security",
    icon: FiShield,
    description: "Security monitoring and account lockouts",
  },
  {
    id: "enhanced-security",
    label: "Enhanced Security History",
    icon: FiShield,
    description: "Unified login tracking and security audit events",
  },
  {
    id: "settings",
    label: "Settings",
    icon: FiSettings,
    description: "Global system settings",
  },

];

export const AdminNavbar: React.FC<AdminNavbarProps> = ({
  activeTab,
  onTabChange,
}) => {
  const { statistics, loadingStats } = useAdminData();

  return (
    <div className="w-72 bg-muted/40 border-r border-border p-6 overflow-y-auto">
      {/* Admin Badge */}
      <div className="mb-6">
        <div className="flex items-center space-x-2 mb-2">
          <FiShield className="h-6 w-6 text-red-600" />
          <h2 className="text-xl font-bold">Admin Panel</h2>
        </div>
        <Badge variant="destructive" className="text-xs">
          Administrative Access
        </Badge>
        <p className="text-sm text-muted-foreground mt-2">
          Complete system administration and monitoring tools
        </p>
      </div>

      <Separator className="mb-6" />

      {/* Navigation Items */}
      <nav className="space-y-2">
        {adminTabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;

          return (
            <Button
              key={tab.id}
              variant={isActive ? "secondary" : "ghost"}
              className={`
                w-full justify-start h-auto p-3 text-left transition-all duration-200
                ${
                  isActive
                    ? "bg-primary/10 text-primary border-l-2 border-l-primary"
                    : "hover:bg-muted"
                }
              `}
              onClick={() => onTabChange(tab.id)}
            >
              <div className="flex items-start space-x-3">
                <Icon
                  className={`h-5 w-5 mt-0.5 ${
                    isActive ? "text-primary" : "text-muted-foreground"
                  }`}
                />
                <div className="flex-1 min-w-0">
                  <div
                    className={`font-medium ${
                      isActive ? "text-primary" : "text-foreground"
                    }`}
                  >
                    {tab.label}
                  </div>
                  <div className="text-xs text-muted-foreground mt-0.5">
                    {tab.description}
                  </div>
                </div>
              </div>
            </Button>
          );
        })}
      </nav>

      <Separator className="my-6" />

      {/* Quick Stats */}
      <div className="space-y-3">
        <h3 className="text-sm font-medium text-muted-foreground">
          Quick Stats
        </h3>
        <div className="space-y-2 text-sm">
          <div className="flex justify-between">
            <span className="text-muted-foreground">Active Users</span>
            <span className="font-medium">
              {loadingStats ? (
                <span className="animate-pulse">...</span>
              ) : (
                (statistics?.activeUsers ?? 0)
              )}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-muted-foreground">Storage Used</span>
            <span className="font-medium">
              {loadingStats ? (
                <span className="animate-pulse">...</span>
              ) : (() => {
                const PER_USER_LIMIT_BYTES = 10 * 1024 * 1024 * 1024; // 10GB per user
                const totalUsers = statistics?.totalUsers ?? 0;
                const estimatedCapacity = totalUsers * PER_USER_LIMIT_BYTES;
                const serverCapacity = statistics?.totalStorage ?? 0;
                // Prefer estimated capacity when available to avoid inflated server sums
                const displayCapacity = estimatedCapacity > 0 ? estimatedCapacity : serverCapacity;
                return `${formatBytes(statistics?.usedStorage ?? 0)} / ${formatBytes(displayCapacity)}`;
              })()}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-muted-foreground">System Status</span>
            <span className="font-medium text-green-600">
              {loadingStats ? (
                <span className="animate-pulse">...</span>
              ) : statistics?.systemHealth ? (
                "Online"
              ) : (
                "Checking..."
              )}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
