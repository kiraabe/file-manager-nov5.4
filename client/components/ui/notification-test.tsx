import React from "react";
import { Button } from "./button";
import { Card, CardContent, CardHeader, CardTitle } from "./card";
import { useNotifications } from "@/context/NotificationContext";
import { toast } from "sonner";
import {
  FiBell,
  FiAlertTriangle,
  FiZap,
  FiShield,
  FiActivity,
  FiRefreshCw,
} from "react-icons/fi";

export const NotificationTest: React.FC = () => {
  const { addNotification, addTopbarAlert, refreshNotifications } =
    useNotifications();

  const createTestNotification = async (
    type: "demo" | "urgent" | "realtime",
  ) => {
    try {
      const token = localStorage.getItem("authToken");
      if (!token) {
        toast.error("Please log in to test notifications");
        return;
      }

      let endpoint = "";
      let body = {};

      switch (type) {
        case "demo":
          endpoint = "/api/notifications/demo";
          break;
        case "urgent":
          endpoint = "/api/notifications/urgent";
          body = {
            title: "Test Urgent Alert",
            message:
              "This is a test urgent notification to demonstrate the topbar alert system.",
            type: "system",
            severity: "critical",
          };
          break;
        case "realtime":
          endpoint = "/api/notifications/test-realtime";
          break;
      }

      const response = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(body),
      });

      if (response.ok) {
        const data = await response.json();
        toast.success(data.message);

        // Refresh notifications to show new ones
        setTimeout(() => {
          refreshNotifications();
        }, 500);
      } else {
        toast.error("Failed to create test notification");
      }
    } catch (error) {
      console.error("Error creating test notification:", error);
      toast.error("Error creating test notification");
    }
  };

  const createLocalNotification = (
    type: "success" | "error" | "info" = "info",
  ) => {
    const notifications = {
      success: {
        title: "Operation Successful",
        message:
          "Your request has been processed successfully. All systems are working normally.",
        type: "success" as const,
      },
      error: {
        title: "Operation Failed",
        message:
          "Unable to complete the requested action. Please check your connection and try again.",
        type: "error" as const,
      },
      info: {
        title: "Local Test Notification",
        message:
          "This is a test notification created locally to demonstrate real-time updates.",
        type: "info" as const,
      },
    };

    const notification = notifications[type];
    addNotification({
      ...notification,
      isRead: false,
      urgent: false,
    });
    toast.success(
      `${type.charAt(0).toUpperCase() + type.slice(1)} notification created!`,
    );
  };

  const createUrgentAlert = () => {
    addTopbarAlert({
      message:
        "🚨 Critical System Alert: Database connection has been restored. All services are now operational.",
      type: "success",
      urgent: true,
      autoExpire: 8000,
      actions: [
        {
          label: "View Details",
          action: () => {
            toast.info("This would open detailed system status");
          },
          variant: "outline",
        },
      ],
    });
    toast.success("Urgent topbar alert created!");
  };

  return (
    <Card className="w-full max-w-2xl">
      <CardHeader>
        <CardTitle className="flex items-center space-x-2">
          <FiBell className="h-5 w-5" />
          <span>Notification System Test</span>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4 max-h-[70vh] overflow-y-auto scrollbar-thin scrollbar-thumb-muted-foreground/20 scrollbar-track-transparent hover:scrollbar-thumb-muted-foreground/40">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 min-h-0">
          <Button
            onClick={() => createTestNotification("demo")}
            variant="outline"
            className="flex items-center space-x-2"
          >
            <FiActivity className="h-4 w-4" />
            <span>Create Demo Notifications</span>
          </Button>

          <Button
            onClick={() => createTestNotification("urgent")}
            variant="outline"
            className="flex items-center space-x-2"
          >
            <FiAlertTriangle className="h-4 w-4" />
            <span>Create Urgent Notification</span>
          </Button>

          <Button
            onClick={() => createTestNotification("realtime")}
            variant="outline"
            className="flex items-center space-x-2"
          >
            <FiZap className="h-4 w-4" />
            <span>Test Real-time Update</span>
          </Button>

          <Button
            onClick={() => createLocalNotification("success")}
            variant="outline"
            className="flex items-center space-x-2 border-green-200 text-green-700 hover:bg-green-50 dark:border-green-800 dark:text-green-300 dark:hover:bg-green-950/20"
          >
            <FiBell className="h-4 w-4" />
            <span>Success Notification</span>
          </Button>

          <Button
            onClick={() => createLocalNotification("error")}
            variant="outline"
            className="flex items-center space-x-2 border-red-200 text-red-700 hover:bg-red-50 dark:border-red-800 dark:text-red-300 dark:hover:bg-red-950/20"
          >
            <FiBell className="h-4 w-4" />
            <span>Error Notification</span>
          </Button>

          <Button
            onClick={createUrgentAlert}
            variant="destructive"
            className="flex items-center space-x-2"
          >
            <FiShield className="h-4 w-4" />
            <span>Urgent Topbar Alert</span>
          </Button>

          <Button
            onClick={refreshNotifications}
            variant="secondary"
            className="flex items-center space-x-2"
          >
            <FiRefreshCw className="h-4 w-4" />
            <span>Refresh Notifications</span>
          </Button>
        </div>

        <div className="text-xs text-muted-foreground space-y-1">
          <p>
            • <strong>Demo Notifications:</strong> Creates sample notifications
            for testing
          </p>
          <p>
            • <strong>Urgent Notification:</strong> Creates a high-priority
            server notification
          </p>
          <p>
            • <strong>Real-time Update:</strong> Simulates a live system
            notification
          </p>
          <p>
            • <strong>Success Notification:</strong> Creates a green success
            notification
          </p>
          <p>
            • <strong>Error Notification:</strong> Creates a red error
            notification
          </p>
          <p>
            • <strong>Urgent Alert:</strong> Shows a critical topbar alert with
            actions
          </p>
        </div>
      </CardContent>
    </Card>
  );
};
