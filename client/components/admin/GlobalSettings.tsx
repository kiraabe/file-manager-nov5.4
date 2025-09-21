import React, { useState, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import {
  FiSettings,
  FiSave,
  FiAlertTriangle,
  FiShield,
  FiInfo,
} from "react-icons/fi";
import axios from "axios";
import { toast } from "sonner";

interface GlobalSettings {
  // Maintenance Settings
  maintenance_mode: boolean;
  maintenance_message: string;

  compression_enabled: boolean;
  backup_enabled: boolean;
}

export const GlobalSettings: React.FC = () => {
  const [settings, setSettings] = useState<GlobalSettings>({
    // Maintenance Settings
    maintenance_mode: false,
    maintenance_message:
      "System is currently under maintenance. Please check back later.",

    compression_enabled: true,
    backup_enabled: false,
  });

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const fetchSettings = async () => {
    try {
      const token = localStorage.getItem("authToken");
      const response = await axios.get("/api/admin/settings", {
        headers: { Authorization: `Bearer ${token}` },
      });

      setSettings(response.data);
    } catch (error) {
      console.error("Error fetching settings:", error);
      toast.error("Failed to load settings");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSettings();
  }, []);

  const saveSettings = async () => {
    try {
      setSaving(true);
      const token = localStorage.getItem("authToken");

      // Get current maintenance settings from server to preserve them
      const currentSettingsResponse = await axios.get("/api/admin/settings", {
        headers: { Authorization: `Bearer ${token}` },
      });
      const currentSettings = currentSettingsResponse.data;

      // Merge with current settings but preserve maintenance mode state from server
      const settingsToSave = {
        ...settings,
        // Always preserve the server's current maintenance settings
        maintenance_mode: currentSettings.maintenance_mode,
      };

      await axios.put("/api/admin/settings", settingsToSave, {
        headers: { Authorization: `Bearer ${token}` },
      });

      // If backup_enabled changed, update the backup scheduler
      if (settings.backup_enabled !== currentSettings.backup_enabled) {
        try {
          await axios.post(
            "/api/admin/system/automatic-backups",
            { enabled: settings.backup_enabled },
            { headers: { Authorization: `Bearer ${token}` } },
          );
          console.log(
            `Backup scheduler ${settings.backup_enabled ? "enabled" : "disabled"}`,
          );
        } catch (backupError) {
          console.error("Error updating backup scheduler:", backupError);
          toast.error("Settings saved, but failed to update backup scheduler");
          return;
        }
      }

      toast.success("Settings saved successfully");
    } catch (error: any) {
      toast.error(error.response?.data?.error || "Failed to save settings");
    } finally {
      setSaving(false);
    }
  };

  // Emergency toggle maintenance mode
  const emergencyToggle = async (enable: boolean) => {
    try {
      setSaving(true);
      const token = localStorage.getItem("authToken");

      await axios.post(
        "/api/admin/maintenance/toggle",
        {
          enable,
          message: settings.maintenance_message,
        },
        {
          headers: { Authorization: `Bearer ${token}` },
        },
      );

      // Update local state immediately
      setSettings({ ...settings, maintenance_mode: enable });

      toast.success(
        `Maintenance mode ${enable ? "enabled" : "disabled"} immediately`,
      );
    } catch (error: any) {
      toast.error(
        error.response?.data?.error || "Failed to toggle maintenance mode",
      );
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <Card>
        <CardContent className="p-6">
          <div className="animate-pulse space-y-4">
            <div className="h-4 bg-muted rounded w-1/4"></div>
            <div className="space-y-2">
              <div className="h-4 bg-muted rounded w-3/4"></div>
              <div className="h-4 bg-muted rounded w-1/2"></div>
            </div>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold">Maintenance Mode</h2>
          <p className="text-muted-foreground">
            Control system maintenance and user access
          </p>
        </div>
        <div className="flex space-x-2">
          {!settings.maintenance_mode ? (
            <Button
              variant="destructive"
              onClick={() => emergencyToggle(true)}
              disabled={saving}
            >
              <FiAlertTriangle className="h-4 w-4 mr-2" />
              Enable Now
            </Button>
          ) : (
            <Button
              variant="outline"
              onClick={() => emergencyToggle(false)}
              disabled={saving}
            >
              <FiShield className="h-4 w-4 mr-2" />
              Disable Now
            </Button>
          )}
          <Button onClick={saveSettings} disabled={saving}>
            <FiSave className="h-4 w-4 mr-2" />
            {saving ? "Saving..." : "Save Changes"}
          </Button>
        </div>
      </div>

      {/* Maintenance Status */}
      {settings.maintenance_mode && (
        <Card className="border-orange-200 bg-orange-50 dark:bg-orange-950/20">
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <FiAlertTriangle className="h-5 w-5 text-orange-600" />
              <div>
                <h3 className="font-semibold text-orange-800 dark:text-orange-200">
                  Maintenance Mode Active
                </h3>
                <p className="text-sm text-orange-700 dark:text-orange-300">
                  The system is currently in maintenance mode. Users will see
                  the maintenance message.
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Maintenance Mode Settings */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center">
            <FiSettings className="h-5 w-5 mr-2" />
            Maintenance Configuration
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-6">
          {/* Maintenance Mode Status */}
          <div className="p-4 border rounded-lg">
            <div className="space-y-1">
              <Label className="text-base font-medium">
                Maintenance Mode Status
              </Label>
              <p className="text-sm text-muted-foreground">
                Current status of the maintenance mode. Use the controls above
                to enable or disable.
              </p>
              <div className="flex items-center gap-2 mt-2">
                <Badge
                  variant={
                    settings.maintenance_mode ? "destructive" : "secondary"
                  }
                >
                  {settings.maintenance_mode ? "Active" : "Inactive"}
                </Badge>
                {settings.maintenance_mode && (
                  <Badge variant="outline" className="text-xs">
                    <FiShield className="h-3 w-3 mr-1" />
                    Users Blocked
                  </Badge>
                )}
              </div>
            </div>
          </div>

          {/* Maintenance Message */}
          <div className="space-y-2">
            <Label htmlFor="maintenance-message">Maintenance Message</Label>
            <Textarea
              id="maintenance-message"
              value={settings.maintenance_message}
              onChange={(e) =>
                setSettings({
                  ...settings,
                  maintenance_message: e.target.value,
                })
              }
              rows={4}
              placeholder="Enter the message users will see during maintenance..."
              className="resize-none"
            />
            <p className="text-xs text-muted-foreground">
              This message will be displayed to users when they try to access
              the system during maintenance.
            </p>
          </div>

          {/* Impact Information */}
          <div className="bg-blue-50 dark:bg-blue-950/20 border border-blue-200 dark:border-blue-800 rounded-lg p-4">
            <h4 className="font-medium text-blue-900 dark:text-blue-100 mb-2">
              Impact of Maintenance Mode
            </h4>
            <ul className="text-sm text-blue-800 dark:text-blue-200 space-y-1">
              <li>• Users will be unable to log in or access the system</li>
              <li>• Existing user sessions will be terminated</li>
              <li>• File uploads and downloads will be disabled</li>
              <li>• Only administrators can access the admin panel</li>
              <li>
                • The maintenance message will be displayed on all public pages
              </li>
            </ul>
          </div>
        </CardContent>
      </Card>

      {/* Storage Settings */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center">
            <FiInfo className="h-5 w-5 mr-2" />
            Storage Settings
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="flex items-center justify-between">
            <div className="space-y-0.5">
              <Label>Automatic Backups</Label>
              <p className="text-sm text-muted-foreground">
                Enable automatic system backups
              </p>
            </div>
            <Switch
              checked={settings.backup_enabled}
              onCheckedChange={(checked) =>
                setSettings({ ...settings, backup_enabled: checked })
              }
            />
          </div>
        </CardContent>
      </Card>
    </div>
  );
};
