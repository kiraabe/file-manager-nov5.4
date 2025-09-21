import React, { useState } from "react";
import { Button } from "./button";
import { FiUpload, FiShare, FiAlertTriangle, FiZap } from "react-icons/fi";
import { useAuth } from "@/context/AuthContext";
import { useNotifications } from "@/context/NotificationContext";
import { toast } from "sonner";

export const UrgentNotificationTest: React.FC = () => {
  const { token } = useAuth();
  const { isConnected } = useNotifications();
  const [isLoading, setIsLoading] = useState(false);

  const testUrgentNotification = async (type: 'upload' | 'received' | 'storage') => {
    if (!token) {
      toast.error("Please log in to test notifications");
      return;
    }
    
    setIsLoading(true);
    try {
      let endpoint = '';
      let body = {};
      
      switch (type) {
        case 'upload':
          endpoint = '/api/notifications/test-file-upload';
          body = {
            fileName: 'test-urgent-upload.pdf',
            fileSize: 2048576, // 2MB
            fileType: 'application/pdf'
          };
          break;
        case 'received':
          endpoint = '/api/notifications/test-file-received';
          body = {
            fileName: 'shared-urgent-document.docx',
            senderName: 'Test User',
            permission: 'read'
          };
          break;
        case 'storage':
          endpoint = '/api/notifications/test-storage-full';
          body = {
            forceUrgent: true
          };
          break;
      }

      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(body)
      });

      if (response.ok) {
        const result = await response.json();
        toast.success(`🚀 Urgent ${type} notification sent! Check your notifications.`);
        console.log(`Urgent ${type} notification result:`, result);
      } else {
        const error = await response.text();
        toast.error(`Failed to send ${type} notification: ${error}`);
      }
    } catch (error) {
      console.error(`Error sending ${type} notification:`, error);
      toast.error(`Error sending ${type} notification`);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="p-4 border rounded-lg bg-card space-y-4">
      <div className="flex items-center space-x-2 mb-3">
        <FiZap className="h-5 w-5 text-yellow-500" />
        <h4 className="font-medium">Urgent Notification Tests</h4>
        <div className={`w-2 h-2 rounded-full ${
          isConnected ? 'bg-green-500' : 'bg-red-500'
        }`} />
        <span className="text-xs text-muted-foreground">
          {isConnected ? 'Real-time Ready' : 'Offline Mode'}
        </span>
      </div>
      
      <div className="text-xs text-muted-foreground mb-3">
        These tests simulate urgent notifications that are delivered immediately via Socket.IO.
        Watch for browser notifications and topbar alerts!
      </div>
      
      <div className="grid grid-cols-1 gap-2">
        <Button
          variant="outline"
          size="sm"
          onClick={() => testUrgentNotification('upload')}
          disabled={isLoading}
          className="flex items-center justify-start space-x-2 text-left"
        >
          <FiUpload className="h-4 w-4 text-green-600" />
          <div>
            <div className="font-medium">Test Urgent File Upload</div>
            <div className="text-xs text-muted-foreground">Immediate upload success notification</div>
          </div>
        </Button>
        
        <Button
          variant="outline"
          size="sm"
          onClick={() => testUrgentNotification('received')}
          disabled={isLoading}
          className="flex items-center justify-start space-x-2 text-left"
        >
          <FiShare className="h-4 w-4 text-blue-600" />
          <div>
            <div className="font-medium">Test Urgent File Received</div>
            <div className="text-xs text-muted-foreground">Immediate file sharing notification</div>
          </div>
        </Button>
        
        <Button
          variant="outline"
          size="sm"
          onClick={() => testUrgentNotification('storage')}
          disabled={isLoading}
          className="flex items-center justify-start space-x-2 text-left"
        >
          <FiAlertTriangle className="h-4 w-4 text-red-600" />
          <div>
            <div className="font-medium">Test Urgent Storage Alert</div>
            <div className="text-xs text-muted-foreground">Critical storage full notification</div>
          </div>
        </Button>
      </div>
      
      {!isConnected && (
        <div className="p-2 bg-yellow-50 dark:bg-yellow-950/20 text-yellow-800 dark:text-yellow-200 text-xs rounded border border-yellow-200 dark:border-yellow-800">
          ⚠️ Real-time notifications are offline. Notifications will use polling fallback.
        </div>
      )}
    </div>
  );
};
