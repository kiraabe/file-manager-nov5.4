import React, { useState } from "react";
import { Button } from "./button";
import { Card, CardContent, CardHeader, CardTitle } from "./card";
import { useNotifications } from "@/context/NotificationContext";
import { Badge } from "./badge";
import { Separator } from "./separator";
import { toast } from "sonner";
import { 
  Upload, 
  FileText, 
  Share, 
  HardDrive, 
  RotateCcw, 
  Lock,
  Bell,
  Trash2,
  TestTube
} from "lucide-react";

export const NotificationTestComprehensive = () => {
  const { refreshNotifications, unreadCount } = useNotifications();
  const [isLoading, setIsLoading] = useState<string | null>(null);

  const callApi = async (endpoint: string, data?: any) => {
    try {
      setIsLoading(endpoint);
      const token = localStorage.getItem("authToken");
      
      const response = await fetch(`/api/notifications/test/${endpoint}`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${token}`
        },
        body: data ? JSON.stringify(data) : undefined
      });

      const result = await response.json();
      
      if (response.ok) {
        toast.success(result.message);
        await refreshNotifications();
      } else {
        toast.error(result.error || "Failed to create notification");
      }
    } catch (error) {
      toast.error("Network error occurred");
      console.error("API call failed:", error);
    } finally {
      setIsLoading(null);
    }
  };

  const clearNotifications = async () => {
    try {
      setIsLoading("clear");
      const token = localStorage.getItem("authToken");
      
      const response = await fetch("/api/notifications/test/clear", {
        method: "DELETE",
        headers: {
          "Authorization": `Bearer ${token}`
        }
      });

      const result = await response.json();
      
      if (response.ok) {
        toast.success(result.message);
        await refreshNotifications();
      } else {
        toast.error(result.error || "Failed to clear notifications");
      }
    } catch (error) {
      toast.error("Network error occurred");
      console.error("Clear notifications failed:", error);
    } finally {
      setIsLoading(null);
    }
  };

  const notificationTests = [
    {
      id: "file-upload",
      title: "File Upload",
      description: "Test file upload notification",
      icon: Upload,
      color: "bg-blue-500",
      data: { fileName: "test-document.pdf", fileSize: 2048000 }
    },
    {
      id: "file-create", 
      title: "File Create",
      description: "Test file creation notification",
      icon: FileText,
      color: "bg-green-500",
      data: { fileName: "new-spreadsheet.xlsx" }
    },
    {
      id: "file-received",
      title: "File Received", 
      description: "Test file sharing/received notification",
      icon: Share,
      color: "bg-purple-500",
      data: { fileName: "shared-presentation.pptx", permission: "read" }
    },
    {
      id: "storage-full",
      title: "Storage Full",
      description: "Test storage full/warning notification",
      icon: HardDrive,
      color: "bg-red-500",
      data: { usagePercent: 100 }
    },
    {
      id: "reset",
      title: "Reset",
      description: "Test system reset notification",
      icon: RotateCcw,
      color: "bg-orange-500",
      data: { resetType: "Password Reset", message: "Your password has been reset for security." }
    },
    {
      id: "readonly",
      title: "Read-only",
      description: "Test readonly mode notification", 
      icon: Lock,
      color: "bg-yellow-500",
      data: { reason: "Account under review", duration: "24 hours" }
    }
  ];

  return (
    <Card className="w-full max-w-4xl mx-auto">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <TestTube className="h-5 w-5" />
          Notification System Test Suite
          {unreadCount > 0 && (
            <Badge variant="destructive" className="ml-2">
              {unreadCount} unread
            </Badge>
          )}
        </CardTitle>
        <p className="text-sm text-muted-foreground">
          Test all notification types: upload, create, received, storage full, reset, and readonly notifications.
        </p>
      </CardHeader>
      
      <CardContent className="space-y-6 max-h-[80vh] overflow-y-auto scrollbar-thin scrollbar-thumb-muted-foreground/20 scrollbar-track-transparent hover:scrollbar-thumb-muted-foreground/40">
        {/* Test All Button */}
        <div className="flex items-center justify-between">
          <Button
            onClick={() => callApi("all")}
            disabled={!!isLoading}
            className="bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-700 hover:to-purple-700"
          >
            <Bell className="h-4 w-4 mr-2" />
            {isLoading === "all" ? "Creating All..." : "Test All Notifications"}
          </Button>
          
          <Button
            variant="outline"
            onClick={clearNotifications}
            disabled={!!isLoading}
          >
            <Trash2 className="h-4 w-4 mr-2" />
            {isLoading === "clear" ? "Clearing..." : "Clear All"}
          </Button>
        </div>

        <Separator />

        {/* Individual Tests */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 min-h-0">
          {notificationTests.map((test) => {
            const Icon = test.icon;
            return (
              <Card key={test.id} className="relative overflow-hidden">
                <div className={`absolute top-0 right-0 w-16 h-16 ${test.color} opacity-10 rounded-bl-full`} />
                <CardHeader className="pb-2">
                  <CardTitle className="flex items-center gap-2 text-sm">
                    <Icon className="h-4 w-4" />
                    {test.title}
                  </CardTitle>
                </CardHeader>
                <CardContent className="pt-0">
                  <p className="text-xs text-muted-foreground mb-3">
                    {test.description}
                  </p>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => callApi(test.id, test.data)}
                    disabled={!!isLoading}
                    className="w-full"
                  >
                    {isLoading === test.id ? "Testing..." : "Test"}
                  </Button>
                </CardContent>
              </Card>
            );
          })}
        </div>

        {/* Storage Percentage Tests */}
        <Separator />
        <div>
          <h3 className="text-sm font-medium mb-3 flex items-center gap-2">
            <HardDrive className="h-4 w-4" />
            Storage Usage Tests
          </h3>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
            {[50, 80, 95, 100].map((percent) => (
              <Button
                key={percent}
                size="sm"
                variant="outline"
                onClick={() => callApi("storage-full", { usagePercent: percent })}
                disabled={!!isLoading}
                className={`${
                  percent >= 100 ? "border-red-500 text-red-500" :
                  percent >= 90 ? "border-orange-500 text-orange-500" :
                  percent >= 80 ? "border-yellow-500 text-yellow-500" :
                  "border-green-500 text-green-500"
                }`}
              >
                {percent}% Storage
              </Button>
            ))}
          </div>
        </div>

        {/* Information */}
        <div className="bg-muted/50 p-4 rounded-lg">
          <h4 className="text-sm font-medium mb-2">Test Information</h4>
          <ul className="text-xs text-muted-foreground space-y-1">
            <li>• <strong>Upload:</strong> Simulates file upload completion with storage check</li>
            <li>• <strong>Create:</strong> Simulates new file creation within the system</li>
            <li>• <strong>Received:</strong> Simulates receiving a shared file from another user</li>
            <li>• <strong>Storage:</strong> Tests storage warnings and full notifications</li>
            <li>• <strong>Reset:</strong> Simulates system reset notifications (password, etc.)</li>
            <li>• <strong>Readonly:</strong> Simulates account readonly mode notifications</li>
          </ul>
        </div>
      </CardContent>
    </Card>
  );
};
