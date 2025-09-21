import React from "react";
import { NotificationTestComprehensive } from "@/components/ui/notification-test-comprehensive";
import { NotificationPanel } from "@/components/ui/notification-panel";

export default function NotificationTest() {
  return (
    <div className="container mx-auto p-6 space-y-8">
      <div className="text-center space-y-2">
        <h1 className="text-3xl font-bold">Notification System Test</h1>
        <p className="text-muted-foreground">
          Test all notification types including upload, create, received, storage full, reset, and readonly notifications.
        </p>
      </div>
      
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Test Controls */}
        <div className="lg:col-span-2">
          <NotificationTestComprehensive />
        </div>
        
        {/* Live Notifications */}
        <div className="lg:col-span-1">
          <NotificationPanel />
        </div>
      </div>
    </div>
  );
}
