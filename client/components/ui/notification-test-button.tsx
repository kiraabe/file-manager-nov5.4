import React, { useState } from "react";
import { Button } from "./button";
import { FiBell, FiZap, FiLoader } from "react-icons/fi";
import { useAuth } from "@/context/AuthContext";
import { useNotifications } from "@/context/NotificationContext";

export const NotificationTestButton: React.FC = () => {
  const { token } = useAuth();
  const { isConnected } = useNotifications();
  const [isLoading, setIsLoading] = useState(false);

  const sendTestNotification = async (type: 'demo' | 'urgent' | 'realtime') => {
    if (!token) return;
    
    setIsLoading(true);
    try {
      const endpoint = type === 'demo' 
        ? '/api/notifications/demo'
        : type === 'urgent'
        ? '/api/notifications/urgent'
        : '/api/notifications/test-realtime';

      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: type === 'urgent' ? JSON.stringify({
          title: 'Test Urgent Alert',
          message: 'This is a test urgent notification to verify real-time delivery'
        }) : undefined
      });

      if (response.ok) {
        console.log(`${type} notification sent successfully`);
      } else {
        console.error(`Failed to send ${type} notification`);
      }
    } catch (error) {
      console.error(`Error sending ${type} notification:`, error);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="flex flex-col space-y-2 p-4 border rounded-lg bg-card">
      <div className="flex items-center space-x-2 mb-2">
        <h4 className="font-medium text-sm">Notification Test</h4>
        <div className={`w-2 h-2 rounded-full ${
          isConnected ? 'bg-green-500' : 'bg-red-500'
        }`} />
        <span className="text-xs text-muted-foreground">
          {isConnected ? 'Real-time' : 'Polling'}
        </span>
      </div>
      
      <div className="flex space-x-2">
        <Button
          variant="outline"
          size="sm"
          onClick={() => sendTestNotification('demo')}
          disabled={isLoading}
          className="flex-1"
        >
          {isLoading ? <FiLoader className="h-3 w-3 animate-spin" /> : <FiBell className="h-3 w-3" />}
          <span className="ml-1 text-xs">Demo</span>
        </Button>
        
        <Button
          variant="outline"
          size="sm"
          onClick={() => sendTestNotification('urgent')}
          disabled={isLoading}
          className="flex-1"
        >
          {isLoading ? <FiLoader className="h-3 w-3 animate-spin" /> : <FiZap className="h-3 w-3" />}
          <span className="ml-1 text-xs">Urgent</span>
        </Button>
        
        <Button
          variant="outline"
          size="sm"
          onClick={() => sendTestNotification('realtime')}
          disabled={isLoading}
          className="flex-1"
        >
          {isLoading ? <FiLoader className="h-3 w-3 animate-spin" /> : <FiBell className="h-3 w-3" />}
          <span className="ml-1 text-xs">Real-time</span>
        </Button>
      </div>
    </div>
  );
};
