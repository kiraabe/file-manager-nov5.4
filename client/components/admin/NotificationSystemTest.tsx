import React, { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { toast } from "sonner";
import {
  FiBell,
  FiSend,
  FiZap,
  FiUpload,
  FiShare2,
  FiFolderPlus,
  FiHardDrive,
  FiShield,
  FiCheckCircle,
  FiRefreshCw,
  FiTrash2
} from "react-icons/fi";
import { useNotifications } from "@/context/NotificationContext";

const testTypes = [
  { 
    value: 'basic', 
    label: 'Basic Test', 
    icon: FiBell,
    description: 'Simple info notification to test basic functionality'
  },
  { 
    value: 'urgent', 
    label: 'Urgent Test', 
    icon: FiZap,
    description: 'Critical priority notification with urgent delivery'
  },
  { 
    value: 'file_upload', 
    label: 'File Upload', 
    icon: FiUpload,
    description: 'Simulates a file upload completion notification'
  },
  { 
    value: 'file_share', 
    label: 'File Share', 
    icon: FiShare2,
    description: 'Simulates receiving a shared file notification'
  },
  { 
    value: 'storage_warning', 
    label: 'Storage Warning', 
    icon: FiHardDrive,
    description: 'Simulates storage usage warning notification'
  },
];

export const NotificationSystemTest: React.FC = () => {
  const { 
    notifications, 
    unreadCount, 
    isConnected, 
    markAllAsRead, 
    clearAll,
    refreshNotifications 
  } = useNotifications();
  
  const [loading, setLoading] = useState<string | null>(null);
  const [customTitle, setCustomTitle] = useState('Custom Test Notification');
  const [customMessage, setCustomMessage] = useState('This is a custom test message for notification testing.');
  const [selectedType, setSelectedType] = useState('basic');

  const sendTestNotification = async (type: string) => {
    setLoading(type);
    try {
      const response = await fetch('/api/notifications/test-realtime', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${localStorage.getItem('authToken')}`,
        },
        body: JSON.stringify({ type }),
      });

      if (!response.ok) {
        throw new Error('Failed to send test notification');
      }

      const result = await response.json();
      toast.success(`${type.charAt(0).toUpperCase() + type.slice(1)} test notification sent!`);
      console.log('Test notification result:', result);
    } catch (error) {
      console.error('Error sending test notification:', error);
      toast.error('Failed to send test notification');
    } finally {
      setLoading(null);
    }
  };

  const sendCustomNotification = async () => {
    setLoading('custom');
    try {
      const response = await fetch('/api/notifications/urgent', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${localStorage.getItem('authToken')}`,
        },
        body: JSON.stringify({
          title: customTitle,
          message: customMessage,
        }),
      });

      if (!response.ok) {
        throw new Error('Failed to send custom notification');
      }

      const result = await response.json();
      toast.success('Custom notification sent!');
      console.log('Custom notification result:', result);
    } catch (error) {
      console.error('Error sending custom notification:', error);
      toast.error('Failed to send custom notification');
    } finally {
      setLoading(null);
    }
  };

  const handleMarkAllAsRead = async () => {
    setLoading('mark-all');
    try {
      await markAllAsRead();
      toast.success('All notifications marked as read!');
    } catch (error) {
      console.error('Error marking all as read:', error);
      toast.error('Failed to mark all as read');
    } finally {
      setLoading(null);
    }
  };

  const handleClearAll = async () => {
    setLoading('clear-all');
    try {
      await clearAll();
      toast.success('All notifications cleared!');
    } catch (error) {
      console.error('Error clearing all notifications:', error);
      toast.error('Failed to clear all notifications');
    } finally {
      setLoading(null);
    }
  };

  const handleRefresh = async () => {
    setLoading('refresh');
    try {
      await refreshNotifications();
      toast.success('Notifications refreshed!');
    } catch (error) {
      console.error('Error refreshing notifications:', error);
      toast.error('Failed to refresh notifications');
    } finally {
      setLoading(null);
    }
  };

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center space-x-2">
            <FiBell className="h-5 w-5" />
            <span>Notification System Test</span>
            <Badge variant={isConnected ? "default" : "destructive"}>
              {isConnected ? "Connected" : "Disconnected"}
            </Badge>
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-6 max-h-[80vh] overflow-y-auto scrollbar-thin scrollbar-thumb-muted-foreground/20 scrollbar-track-transparent hover:scrollbar-thumb-muted-foreground/40">
          {/* System Status */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="text-center">
              <div className="text-2xl font-bold text-primary">{notifications.length}</div>
              <div className="text-sm text-muted-foreground">Total</div>
            </div>
            <div className="text-center">
              <div className="text-2xl font-bold text-orange-600">{unreadCount}</div>
              <div className="text-sm text-muted-foreground">Unread</div>
            </div>
            <div className="text-center">
              <div className="text-2xl font-bold text-green-600">
                {notifications.filter(n => n.isRead).length}
              </div>
              <div className="text-sm text-muted-foreground">Read</div>
            </div>
            <div className="text-center">
              <div className="text-2xl font-bold text-blue-600">
                {notifications.filter(n => n.urgent).length}
              </div>
              <div className="text-sm text-muted-foreground">Urgent</div>
            </div>
          </div>

          <Separator />

          {/* Quick Actions */}
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={handleRefresh}
              disabled={loading === 'refresh'}
            >
              {loading === 'refresh' ? (
                <FiRefreshCw className="h-4 w-4 mr-2 animate-spin" />
              ) : (
                <FiRefreshCw className="h-4 w-4 mr-2" />
              )}
              Refresh
            </Button>
            
            <Button
              variant="outline"
              size="sm"
              onClick={handleMarkAllAsRead}
              disabled={unreadCount === 0 || loading === 'mark-all'}
            >
              {loading === 'mark-all' ? (
                <FiRefreshCw className="h-4 w-4 mr-2 animate-spin" />
              ) : (
                <FiCheckCircle className="h-4 w-4 mr-2" />
              )}
              Mark All Read
            </Button>
            
            <Button
              variant="outline"
              size="sm"
              onClick={handleClearAll}
              disabled={notifications.length === 0 || loading === 'clear-all'}
              className="text-destructive hover:text-destructive"
            >
              {loading === 'clear-all' ? (
                <FiRefreshCw className="h-4 w-4 mr-2 animate-spin" />
              ) : (
                <FiTrash2 className="h-4 w-4 mr-2" />
              )}
              Clear All
            </Button>
          </div>

          <Separator />

          {/* Test Notification Types */}
          <div>
            <h3 className="text-lg font-semibold mb-4">Pre-defined Test Notifications</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 min-h-0">
              {testTypes.map((test) => {
                const Icon = test.icon;
                return (
                  <Card key={test.value} className="cursor-pointer hover:shadow-md transition-shadow">
                    <CardContent className="p-4">
                      <div className="flex items-start space-x-3 mb-3">
                        <Icon className="h-5 w-5 text-primary mt-0.5" />
                        <div className="flex-1">
                          <h4 className="font-medium">{test.label}</h4>
                          <p className="text-sm text-muted-foreground">{test.description}</p>
                        </div>
                      </div>
                      <Button
                        size="sm"
                        onClick={() => sendTestNotification(test.value)}
                        disabled={loading === test.value}
                        className="w-full"
                      >
                        {loading === test.value ? (
                          <FiRefreshCw className="h-4 w-4 mr-2 animate-spin" />
                        ) : (
                          <FiSend className="h-4 w-4 mr-2" />
                        )}
                        Test {test.label}
                      </Button>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          </div>

          <Separator />

          {/* Custom Notification */}
          <div>
            <h3 className="text-lg font-semibold mb-4">Custom Test Notification</h3>
            <div className="space-y-4">
              <div>
                <Label htmlFor="title">Title</Label>
                <Input
                  id="title"
                  value={customTitle}
                  onChange={(e) => setCustomTitle(e.target.value)}
                  placeholder="Enter notification title"
                />
              </div>
              
              <div>
                <Label htmlFor="message">Message</Label>
                <Textarea
                  id="message"
                  value={customMessage}
                  onChange={(e) => setCustomMessage(e.target.value)}
                  placeholder="Enter notification message"
                  rows={3}
                />
              </div>

              <Button
                onClick={sendCustomNotification}
                disabled={loading === 'custom' || !customTitle.trim() || !customMessage.trim()}
                className="w-full"
              >
                {loading === 'custom' ? (
                  <FiRefreshCw className="h-4 w-4 mr-2 animate-spin" />
                ) : (
                  <FiZap className="h-4 w-4 mr-2" />
                )}
                Send Custom Urgent Notification
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
};
