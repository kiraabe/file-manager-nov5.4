import React, { useState, useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "@/context/AuthContext";
import { useTheme } from "@/context/ThemeContext";
import { useNotifications } from "@/context/NotificationContext";
import { Button } from "@/components/ui/button";
import { NotificationDropdown } from "@/components/ui/notification-dropdown";
import { TopbarAlertContainer } from "@/components/ui/topbar-alert";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  FiUser,
  FiSettings,
  FiMoon,
  FiSun,
  FiLogOut,
  FiHelpCircle,
  FiPhone,
  FiMail,
  FiClock,
  FiShield,
} from "react-icons/fi";
import { formatHeaderTime } from "@/utils/dateUtils";

export const Header: React.FC = () => {
  const { user, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const {
    notifications,
    topbarAlerts,
    unreadCount,
    isLoading,
    markAsRead,
    markAllAsRead,
    clearAll,
    dismissTopbarAlert,
    refreshNotifications,
    isConnected,
  } = useNotifications();
  const [supportDialogOpen, setSupportDialogOpen] = useState(false);
  const [currentTime, setCurrentTime] = useState(new Date());

  const handleTopbarNotificationClick = (notification: import("@/context/NotificationContext").Notification) => {
    // Determine target route based on notification type
    let pathname = "/dashboard";
    switch (notification.type) {
      case "file_received":
      case "share":
        pathname = "/shared";
        break;
      case "upload":
      case "download":
      case "folder_created":
        pathname = "/recent";
        break;
      case "storage_full":
      case "storage_warning":
        pathname = "/settings";
        break;
      case "security":
      case "user_activity":
        pathname = "/admin";
        break;
      case "system":
      case "reset":
      case "readonly":
      default:
        pathname = user?.role === "admin" ? "/admin" : "/dashboard";
        break;
    }

    const params = new URLSearchParams();
    if (notification.relatedFile?.id) params.set("fileId", notification.relatedFile.id);
    if (notification.relatedUser?.id) params.set("userId", notification.relatedUser.id);

    navigate({ pathname, search: params.toString() ? `?${params.toString()}` : "" });
  };

  // Update time every second
  useEffect(() => {
    const timeInterval = setInterval(() => {
      setCurrentTime(new Date());
    }, 1000);
    return () => clearInterval(timeInterval);
  }, []);

  return (
    <>
      <TopbarAlertContainer
        alerts={topbarAlerts}
        onDismiss={dismissTopbarAlert}
      />
      <header className="h-16 border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60 sticky top-0 z-50">
        <div className="flex h-16 items-center justify-between px-6">
          {/* Logo */}
          <Link
            to="/"
            className="flex items-center space-x-3 hover:opacity-80 transition-opacity"
          >
            <img
              src="https://cdn.builder.io/api/v1/image/assets%2Ff0ebf5a9a66d4de6a219bc304ee11d18%2F917a296d08de4097aacd2e1300dcdb07?format=webp&width=800"
              alt="Addis Ababa City Admin Logo"
              className="h-10 w-10 rounded-full object-contain"
            />
            <div className="flex flex-col">
              <span className="text-lg font-bold text-foreground leading-tight">
                Addis Ababa City Admin
              </span>
              <span className="text-xs text-muted-foreground leading-tight">
                Landholding Registration & Information Agency
              </span>
            </div>
          </Link>

          {/* Center - Date/Time Display */}
          <div className="hidden md:flex items-center space-x-2 bg-accent/50 rounded-lg px-3 py-2">
            <FiClock className="h-4 w-4 text-primary" />
            <div className="text-center">
              <div className="text-sm font-medium text-foreground">
                {formatHeaderTime()}
              </div>
            </div>
          </div>

          {/* Right side - Support, Notifications and Profile */}
          <div className="flex items-center space-x-4">
            {/* Support - Only show for non-admin users */}
            {user?.role !== "admin" && (
              <Dialog
                open={supportDialogOpen}
                onOpenChange={setSupportDialogOpen}
              >
                <DialogTrigger asChild>
                  <Button variant="ghost" size="sm" className="relative">
                    <FiHelpCircle className="h-5 w-5" />
                  </Button>
                </DialogTrigger>
                <DialogContent className="max-w-md">
                  <DialogHeader>
                    <DialogTitle className="flex items-center space-x-2">
                      <FiHelpCircle className="h-5 w-5" />
                      <span>Support Information</span>
                    </DialogTitle>
                  </DialogHeader>
                  <div className="space-y-4 pt-4">
                    <div className="space-y-3">
                      <div className="flex items-center space-x-3 p-3 rounded-lg bg-muted/50">
                        <FiPhone className="h-5 w-5 text-primary" />
                        <div>
                          <p className="font-medium">Phone Support</p>
                          <p className="text-sm text-muted-foreground">
                            +251-11-xxx-xxxx
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center space-x-3 p-3 rounded-lg bg-muted/50">
                        <FiMail className="h-5 w-5 text-primary" />
                        <div>
                          <p className="font-medium">Email Support</p>
                          <p className="text-sm text-muted-foreground">
                            support@aa.gov.et
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center space-x-3 p-3 rounded-lg bg-muted/50">
                        <FiClock className="h-5 w-5 text-primary" />
                        <div>
                          <p className="font-medium">Office Hours</p>
                          <p className="text-sm text-muted-foreground">
                            Monday - Friday: 8:00 AM - 5:00 PM
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className="pt-4 border-t">
                      <h4 className="font-medium mb-2">Quick Help</h4>
                      <ul className="text-sm text-muted-foreground space-y-1">
                        <li>
                          • Upload files by dragging and dropping or using the
                          upload button
                        </li>
                        <li>• Create folders to organize your documents</li>
                        <li>
                          �� Share files with colleagues using the share button
                        </li>
                        <li>• Monitor your storage usage in the sidebar</li>
                      </ul>
                    </div>
                  </div>
                </DialogContent>
              </Dialog>
            )}

            {/* Notifications */}
            <NotificationDropdown
              onNotificationClick={handleTopbarNotificationClick}
            />

            {/* Profile Dropdown */}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="ghost"
                  className="relative h-8 w-8 rounded-full"
                >
                  <Avatar className="h-8 w-8">
                    <AvatarFallback className="bg-primary text-primary-foreground">
                      {user?.name?.charAt(0).toUpperCase() || "U"}
                    </AvatarFallback>
                  </Avatar>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent className="w-56" align="end">
                <div className="p-2">
                  <p className="text-sm font-medium">{user?.name}</p>
                  <p className="text-xs text-muted-foreground">{user?.email}</p>
                  <p className="text-xs text-muted-foreground capitalize">
                    {user?.role} • {user?.department}
                  </p>
                </div>
                <DropdownMenuSeparator />
                <DropdownMenuItem asChild>
                  <Link to="/profile" className="flex items-center">
                    <FiUser className="mr-2 h-4 w-4" />
                    <span>Profile</span>
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link
                    to={
                      user?.role === "admin"
                        ? "/admin?tab=settings"
                        : "/settings"
                    }
                    className="flex items-center"
                  >
                    <FiSettings className="mr-2 h-4 w-4" />
                    <span>
                      {user?.role === "admin" ? "Admin Settings" : "Settings"}
                    </span>
                  </Link>
                </DropdownMenuItem>

                <DropdownMenuItem onClick={toggleTheme}>
                  {theme === "light" ? (
                    <FiMoon className="mr-2 h-4 w-4" />
                  ) : (
                    <FiSun className="mr-2 h-4 w-4" />
                  )}
                  <span>{theme === "light" ? "Dark Mode" : "Light Mode"}</span>
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={logout} className="text-destructive">
                  <FiLogOut className="mr-2 h-4 w-4" />
                  <span>Sign Out</span>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
      </header>
    </>
  );
};
