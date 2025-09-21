import React, { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import {
  useAutoRefresh,
  useRefreshOnEvent,
  useRefreshSubscription,
} from "@/context/AutoRefreshContext";
import {
  useDialogRefresh,
  useFormRefresh,
  useBulkOperationRefresh,
} from "@/hooks/useDialogRefresh";
import { SmartRefreshWrapper } from "./SmartRefreshWrapper";
import { RefreshIndicator } from "./RefreshIndicator";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  FiRefreshCw,
  FiEdit,
  FiTrash2,
  FiPlus,
  FiUsers,
  FiActivity,
} from "react-icons/fi";

export const AutoRefreshDemo: React.FC = () => {
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [lastAction, setLastAction] = useState<string>("");

  // Auto-refresh hooks
  const { refreshAll, triggerRefresh, state } = useAutoRefresh();
  const { onDialogClose, onRecordUpdate, onRecordCreate, onRecordDelete } =
    useDialogRefresh(["users", "statistics"]);
  const { onSubmitSuccess } = useFormRefresh(["users"], "record_update");
  const { onBulkUpdate, onBulkDelete } = useBulkOperationRefresh(["users"]);

  // Manual refresh trigger
  const triggerManualRefresh = useRefreshOnEvent("manual_refresh", ["all"]);

  // Subscribe to refresh events for demo
  useRefreshSubscription(
    ["dialog_close", "record_update", "record_create", "record_delete"],
    ["users", "statistics"],
    (event) => {
      setLastAction(
        `${event.trigger} triggered for ${event.domains.join(", ")} at ${new Date(event.timestamp).toLocaleTimeString()}`,
      );
    },
  );

  const simulateDialogClose = async () => {
    setIsDialogOpen(false);
    await onDialogClose({ action: "User dialog closed" });
  };

  const simulateRecordUpdate = async () => {
    await onRecordUpdate({
      userId: "demo-user-1",
      changes: ["name", "email"],
      action: "Updated user profile",
    });
  };

  const simulateRecordCreate = async () => {
    await onRecordCreate({
      userId: "new-user-1",
      userData: { name: "New User", email: "new@example.com" },
      action: "Created new user",
    });
  };

  const simulateRecordDelete = async () => {
    await onRecordDelete({
      userId: "deleted-user-1",
      action: "Deleted user account",
    });
  };

  const simulateBulkOperation = async () => {
    await onBulkUpdate(["user-1", "user-2", "user-3"], "status_change");
  };

  const simulateFormSubmit = async () => {
    // Simulate a form submission
    await new Promise((resolve) => setTimeout(resolve, 1000));
    await onSubmitSuccess({
      formType: "user_edit",
      userId: "demo-user-1",
    });
    toast.success("Form submitted successfully!");
  };

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Auto-Refresh System Demo</h1>
        <RefreshIndicator />
      </div>

      {/* Status Cards */}
      <div className="grid md:grid-cols-3 gap-4">
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Refresh Status
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              <Badge
                variant={state.isRefreshing ? "default" : "secondary"}
                className="w-full justify-center"
              >
                {state.isRefreshing ? (
                  <>
                    <FiRefreshCw className="h-3 w-3 mr-1 animate-spin" />
                    Refreshing...
                  </>
                ) : (
                  "Ready"
                )}
              </Badge>
              <div className="text-xs text-center text-muted-foreground">
                Pending: {state.pendingRefreshes.size}
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Last Action
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-xs">{lastAction || "No actions yet"}</div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Errors
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-1">
              {state.errors.size === 0 ? (
                <div className="text-xs text-green-600">No errors</div>
              ) : (
                Array.from(state.errors.entries()).map(([domain, error]) => (
                  <div key={domain} className="text-xs text-red-600">
                    {domain}: {error}
                  </div>
                ))
              )}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Action Buttons */}
      <Card>
        <CardHeader>
          <CardTitle>Trigger Refresh Events</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-3">
            <Button onClick={triggerManualRefresh} className="w-full">
              <FiRefreshCw className="h-4 w-4 mr-2" />
              Manual Refresh
            </Button>

            <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
              <DialogTrigger asChild>
                <Button variant="outline" className="w-full">
                  <FiEdit className="h-4 w-4 mr-2" />
                  Open Dialog
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Demo Dialog</DialogTitle>
                </DialogHeader>
                <div className="py-4">
                  <p>This dialog will trigger auto-refresh when closed.</p>
                  <Button onClick={simulateDialogClose} className="mt-4">
                    Close & Refresh
                  </Button>
                </div>
              </DialogContent>
            </Dialog>

            <Button onClick={simulateRecordUpdate} variant="outline">
              <FiEdit className="h-4 w-4 mr-2" />
              Update Record
            </Button>

            <Button onClick={simulateRecordCreate} variant="outline">
              <FiPlus className="h-4 w-4 mr-2" />
              Create Record
            </Button>

            <Button onClick={simulateRecordDelete} variant="outline">
              <FiTrash2 className="h-4 w-4 mr-2" />
              Delete Record
            </Button>

            <Button onClick={simulateBulkOperation} variant="outline">
              <FiUsers className="h-4 w-4 mr-2" />
              Bulk Operation
            </Button>
          </div>

          <div className="pt-4 border-t">
            <Button onClick={simulateFormSubmit} className="w-full">
              <FiActivity className="h-4 w-4 mr-2" />
              Submit Form (with refresh)
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Smart Refresh Wrapper Demo */}
      <SmartRefreshWrapper
        domains={["users"]}
        refreshOnMount
        refreshOnVisible
        className="border rounded-lg"
      >
        <Card>
          <CardHeader>
            <CardTitle>Smart Refresh Zone</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-muted-foreground">
              This area automatically refreshes when:
            </p>
            <ul className="text-xs text-muted-foreground mt-2 space-y-1">
              <li>• Component becomes visible (intersection observer)</li>
              <li>• Window regains focus</li>
              <li>• Component mounts</li>
              <li>• Relevant events are triggered</li>
            </ul>
          </CardContent>
        </Card>
      </SmartRefreshWrapper>

      {/* Configuration Info */}
      <Card>
        <CardHeader>
          <CardTitle>Auto-Refresh Configuration</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="text-sm space-y-2">
            <div>
              <strong>Enabled:</strong> {state.isRefreshing ? "Yes" : "No"}
            </div>
            <div>
              <strong>Refresh Counts:</strong>
            </div>
            <div className="pl-4 text-xs space-y-1">
              {Array.from(state.refreshCounts.entries()).map(
                ([domain, count]) => (
                  <div key={domain}>
                    {domain}: {count} refreshes
                  </div>
                ),
              )}
            </div>
            <div>
              <strong>Last Refresh:</strong>{" "}
              {state.lastRefresh
                ? state.lastRefresh.toLocaleTimeString()
                : "Never"}
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
};
