import React from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useAuth } from "@/context/AuthContext";
import { toast } from "sonner";

export const AdminAccessHelper: React.FC = () => {
  const { user, refreshAuth, logout } = useAuth();

  const handleRefreshAuth = async () => {
    try {
      toast.info("Refreshing authentication...");
      await refreshAuth();
      toast.success("Authentication refreshed successfully");
    } catch (error) {
      toast.error("Failed to refresh authentication");
      console.error("Auth refresh error:", error);
    }
  };

  const handleClearTokenAndLogin = () => {
    toast.info("Clearing token and logging out...");
    localStorage.removeItem("authToken");
    logout();
    // Redirect to login
    window.location.href = "/login";
  };

  const handleForceAdminLogin = async () => {
    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          email: "admin@example.com",
          password: "admin123",
          recaptcha_token: "test",
        }),
      });

      if (response.ok) {
        const data = await response.json();
        localStorage.setItem("authToken", data.token);
        toast.success("Fresh admin token obtained");
        await refreshAuth();
        window.location.reload();
      } else {
        toast.error("Failed to get fresh admin token");
      }
    } catch (error) {
      toast.error("Login request failed");
      console.error("Force login error:", error);
    }
  };

  return (
    <Card className="mb-6 border-orange-200 bg-orange-50">
      <CardHeader>
        <CardTitle className="text-orange-800">
          🔧 Admin Access Troubleshooting
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="text-sm space-y-2">
          <p>
            <strong>Current User:</strong> {user?.name || "None"}
          </p>
          <p>
            <strong>Role:</strong> {user?.role || "None"}
          </p>
          <p>
            <strong>Status:</strong>{" "}
            {user ? "Authenticated" : "Not authenticated"}
          </p>
        </div>

        <div className="flex gap-2 flex-wrap">
          <Button onClick={handleRefreshAuth} variant="outline" size="sm">
            Refresh Auth
          </Button>
          <Button onClick={handleForceAdminLogin} variant="outline" size="sm">
            Get Fresh Token
          </Button>
          <Button
            onClick={handleClearTokenAndLogin}
            variant="destructive"
            size="sm"
          >
            Clear & Re-login
          </Button>
        </div>

        <p className="text-xs text-orange-600">
          If you're seeing "admin access required" errors, try "Get Fresh Token"
          first.
        </p>
      </CardContent>
    </Card>
  );
};
