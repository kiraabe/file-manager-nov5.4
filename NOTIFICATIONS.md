# Real-Time Notification System

This document describes the auto-updating event notification system integrated into the dashboard and sidebar with topbar alerts.

## Features

### 🔔 Core Features

- **Real-time updates** with 10-second polling
- **Auto-updating notifications** without page refresh
- **Minimal workflow disruption** with smart positioning
- **Intuitive user interface** with grouped notifications
- **Topbar alerts** for urgent notifications
- **Sidebar indicators** showing notification status
- **Dashboard widgets** for comprehensive notification overview

### 🎯 Design Goals

- **Intuitive**: Easy to understand and use
- **Real-time**: Updates automatically every 10 seconds
- **Minimally disruptive**: Doesn't interfere with user workflow
- **Smart positioning**: Topbar alerts don't block content
- **Auto-dismiss**: Urgent alerts expire automatically

## Components

### 1. NotificationContext

**Location**: `client/context/NotificationContext.tsx`

Central state management for all notifications:

- Polling every 10 seconds for new notifications
- Manages both regular notifications and topbar alerts
- Handles read/unread states
- Provides connection status monitoring
- Page visibility optimizations

**Key Features**:

- Auto-polling with backoff
- Connection health monitoring
- Page visibility detection
- Real-time notification creation
- Automatic urgent notification handling

### 2. TopbarAlert Component

**Location**: `client/components/ui/topbar-alert.tsx`

Displays urgent notifications at the top of the screen:

- Non-blocking positioning (below header)
- Auto-expiring with progress indicator
- Action buttons for quick responses
- Smooth animations for appear/dismiss
- Multiple alert support (max 3 visible)

**Alert Types**:

- `info` - Blue styling for informational alerts
- `warning` - Yellow styling for warnings
- `error` - Red styling for critical issues
- `success` - Green styling for confirmations

### 3. NotificationPanel Component

**Location**: `client/components/ui/notification-panel.tsx`

Enhanced dropdown panel in header:

- Grouped by time (Today, Yesterday, This Week, Older)
- Live/offline status indicator
- Bulk actions (mark all read, clear all)
- Individual notification management
- Severity and urgency indicators

### 4. NotificationWidgets Component

**Location**: `client/components/dashboard/NotificationWidgets.tsx`

Dashboard integration with comprehensive widgets:

- Notification statistics overview
- Recent activity feed
- Notification type breakdown
- Urgent notification alerts
- Interactive charts and progress bars

### 5. Sidebar Integration

**Location**: `client/components/layout/Sidebar.tsx`

Smart indicators throughout sidebar:

- Notification badges on overview
- Critical alert indicators
- Storage section integration
- Visual notification status

## Usage

### Basic Setup

The notification system is automatically available throughout the app:

```tsx
import { useNotifications } from "@/context/NotificationContext";

function MyComponent() {
  const { notifications, unreadCount, addNotification, addTopbarAlert } =
    useNotifications();

  return (
    <div>
      <span>Unread: {unreadCount}</span>
    </div>
  );
}
```

### Creating Notifications

#### Server-side (Recommended)

```typescript
import { handleCreateNotification } from "./routes/notifications";

await handleCreateNotification(
  userId,
  "File Uploaded",
  "Your document has been successfully uploaded.",
  "upload",
);
```

#### Client-side (Local only)

```tsx
const { addNotification } = useNotifications();

addNotification({
  title: "Local Update",
  message: "This is a local notification",
  type: "info",
  isRead: false,
});
```

### Creating Urgent Alerts

```tsx
const { addTopbarAlert } = useNotifications();

addTopbarAlert({
  message: "Critical system maintenance in 10 minutes",
  type: "warning",
  urgent: true,
  autoExpire: 30000, // 30 seconds
  actions: [
    {
      label: "Learn More",
      action: () => window.open("/maintenance-info"),
      variant: "outline",
    },
  ],
});
```

## API Endpoints

### Production Endpoints

- `GET /api/notifications` - Get user notifications
- `POST /api/notifications/mark-read` - Mark notifications as read
- `POST /api/notifications/mark-all-read` - Mark all as read
- `DELETE /api/notifications/clear-all` - Clear all notifications

### Testing Endpoints (Development Only)

- `POST /api/notifications/demo` - Create sample notifications
- `POST /api/notifications/urgent` - Create urgent notification
- `POST /api/notifications/test-realtime` - Test real-time updates

## Notification Types

### Standard Types

- `upload` - File upload events
- `share` - File sharing events
- `folder_created` - New folder creation
- `download` - File download events
- `info` - General information
- `error` - Error notifications

### System Types

- `system` - System-wide announcements
- `security` - Security-related alerts
- `user_activity` - User activity updates
- `storage_full` - Storage warnings

### Severity Levels

- `low` - Minor updates (blue)
- `medium` - Important information (yellow)
- `high` - Requires attention (orange)
- `critical` - Immediate action needed (red)

## Real-time Updates

The system uses intelligent polling for real-time updates:

1. **Active Polling**: Every 10 seconds when page is visible
2. **Background Pause**: Stops polling when page is hidden
3. **Resume Logic**: Fetches updates when page becomes visible
4. **Connection Monitoring**: Shows online/offline status
5. **Retry Logic**: Automatic retry with exponential backoff

## Testing

### Development Testing Component

**Location**: `client/components/ui/notification-test.tsx`

Available in development mode on the dashboard:

- Create demo notifications
- Test urgent alerts
- Simulate real-time updates
- Test local notifications
- Verify topbar alerts

### Usage

1. Navigate to the dashboard (root folder)
2. Scroll down to find the "Notification System Test" card
3. Click various buttons to test different notification types
4. Watch notifications appear in real-time

## Performance Optimizations

### 1. Smart Polling

- Pauses when page is hidden
- Adjusts frequency based on activity
- Connection health monitoring

### 2. Memory Management

- Automatic cleanup of old notifications
- Efficient state updates
- Component-level optimizations

### 3. Network Efficiency

- Debounced API calls
- Abort controllers for cancelled requests
- Timeout handling

## Browser Compatibility

- **Modern browsers**: Full support with all features
- **Older browsers**: Graceful degradation
- **Mobile devices**: Touch-optimized interactions
- **Accessibility**: ARIA labels and keyboard navigation

## Security Considerations

- All notifications require authentication
- User-specific notification isolation
- XSS protection for notification content
- Rate limiting on notification creation
- Sensitive data filtering

## Troubleshooting

### Common Issues

1. **Notifications not appearing**

   - Check authentication status
   - Verify API endpoints are accessible
   - Check browser console for errors

2. **Polling not working**

   - Check page visibility state
   - Verify internet connection
   - Look for JavaScript errors

3. **Topbar alerts not showing**
   - Check notification urgency flag
   - Verify alert creation code
   - Check CSS z-index conflicts

### Debug Tools

- Browser console logging
- Network tab for API calls
- React DevTools for state inspection
- Connection status indicator

## Future Enhancements

- WebSocket integration for true real-time updates
- Push notifications for mobile devices
- Email/SMS notification options
- Advanced filtering and search
- Notification scheduling
- User preference settings
- Analytics and reporting
