# 📊 All-in-One Analytics Dashboard - Complete Data Retrieval Guide

## 🚀 Main Analytics API Endpoint

**Primary Endpoint:** `GET /api/admin/statistics`

**Headers Required:**
```javascript
{
  "Authorization": "Bearer YOUR_AUTH_TOKEN",
  "Content-Type": "application/json"
}
```

## 📈 Complete Analytics Data Structure

### 1. **Basic System Metrics**
```javascript
{
  // Core Statistics
  "totalUsers": 125,
  "activeUsers": 89,
  "newUsersThisWeek": 12,
  "newUsersThisMonth": 45,
  "totalFiles": 1847,
  "totalFolders": 234,
  "sharedFiles": 156,
  "sharedFolders": 23,
  "todayUploads": 34,
  "todayDownloads": 67,
  "todayShares": 12,
  "totalDownloads": 5632,
  "averageFileSize": 2048576,
  
  // Storage Information
  "totalStorage": 107374182400, // 100GB in bytes
  "usedStorage": 45678945234,   // Used storage in bytes
}
```

### 2. **Weekly Activity Trends** 
```javascript
{
  "weeklyTrends": [
    {
      "day": "Mon",
      "date": "2025-01-13", 
      "uploads": 23,
      "downloads": 45,
      "shares": 8,
      "totalActivity": 76
    },
    // ... for each day of the week
  ]
}
```

### 3. **File Type Distribution**
```javascript
{
  "fileTypeDistribution": [
    {
      "type": "PDF",
      "count": 245,
      "percentage": 35
    },
    {
      "type": "DOCX", 
      "count": 189,
      "percentage": 27
    },
    {
      "type": "XLSX",
      "count": 134, 
      "percentage": 19
    }
    // ... more file types
  ]
}
```

### 4. **Most Active Users**
```javascript
{
  "mostActiveUsers": [
    {
      "name": "John Smith",
      "email": "john@example.com",
      "department": "Engineering",
      "activityCount": 156,
      "activeDays": 12,
      "uploads": 45,
      "downloads": 89,
      "shares": 22,
      "lastActive": "2025-01-13T10:30:00Z"
    }
    // ... top 8 most active users
  ]
}
```

### 5. **Department Performance Analytics**
```javascript
{
  "topDepartments": [
    {
      "name": "Engineering",
      "userCount": 23,
      "fileCount": 456,
      "activityCount": 789,
      "avgFileSize": 2048576,
      "totalStorage": 1073741824,
      "lastActivity": "2025-01-13T10:30:00Z",
      "department_type": "main_office"
    }
    // ... up to 8 top departments
  ]
}
```

### 6. **Monthly Growth Data**
```javascript
{
  "monthlyGrowth": [
    {
      "month": "Aug",
      "monthKey": "2024-08",
      "files": 123,
      "users": 12,
      "activities": 456,
      "storage": 1073741824
    }
    // ... last 6 months
  ]
}
```

### 7. **Activity Heatmap** (24h x 7 days)
```javascript
{
  "activityHeatmap": [
    {
      "dayOfWeek": 1,    // 0=Sunday, 1=Monday, etc.
      "hour": 9,         // 24-hour format
      "count": 45        // Number of activities
    }
    // ... data points for each hour of each day
  ]
}
```

### 8. **System Health Metrics**
```javascript
{
  "systemHealth": {
    "uptime": 345600,        // Server uptime in seconds
    "responseTime": 120,     // Average response time in ms
    "errorRate": 0.5,        // Error rate percentage
    "activeConnections": 15   // Current active connections
  }
}
```

### 9. **Data Quality Indicators**
```javascript
{
  "dataQuality": {
    "hasRecentData": true,
    "departmentCoverage": 8,
    "fileTypeCoverage": 12,
    "activeUserCoverage": 25,
    "heatmapDataPoints": 168,
    "lastCalculated": "2025-01-13T10:30:00Z"
  }
}
```

## 🔄 How to Fetch All Analytics Data

### JavaScript/React Example:
```javascript
const fetchAllAnalyticsData = async () => {
  try {
    const token = localStorage.getItem('authToken');
    
    const response = await fetch('/api/admin/statistics', {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json'
      },
      timeout: 15000 // 15 second timeout
    });

    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }

    const analyticsData = await response.json();
    
    console.log('📊 Complete Analytics Data:', analyticsData);
    
    return analyticsData;
    
  } catch (error) {
    console.error('❌ Error fetching analytics:', error);
    throw error;
  }
};

// Usage
fetchAllAnalyticsData()
  .then(data => {
    console.log('Total Users:', data.totalUsers);
    console.log('Weekly Trends:', data.weeklyTrends);
    console.log('File Types:', data.fileTypeDistribution);
    console.log('Most Active Users:', data.mostActiveUsers);
    console.log('Top Departments:', data.topDepartments);
    console.log('System Health:', data.systemHealth);
  })
  .catch(error => {
    console.error('Failed to load analytics:', error);
  });
```

### Node.js/Express Example:
```javascript
const axios = require('axios');

const getAllAnalyticsData = async (authToken) => {
  try {
    const response = await axios.get('http://localhost:8080/api/admin/statistics', {
      headers: {
        'Authorization': `Bearer ${authToken}`,
        'Content-Type': 'application/json'
      },
      timeout: 15000
    });

    return response.data;
    
  } catch (error) {
    console.error('Analytics fetch error:', error.response?.data || error.message);
    throw error;
  }
};
```

### cURL Example:
```bash
curl -X GET "http://localhost:8080/api/admin/statistics" \
  -H "Authorization: Bearer YOUR_AUTH_TOKEN" \
  -H "Content-Type: application/json" \
  --max-time 15
```

## 📊 Additional Analytics Export Endpoints

### Export Analytics Data
**Endpoint:** `POST /api/admin/analytics/export`

```javascript
const exportAnalyticsData = async (exportConfig) => {
  const response = await fetch('/api/admin/analytics/export', {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      timeRange: 'last-30-days', // or 'last-3-months', 'last-6-months', 'last-year', 'custom'
      format: 'excel',           // or 'csv'
      categories: [
        'file-analytics',
        'user-activity', 
        'enhanced-security-history',
        'security-audit',
        'user-management',
        'department-management'
      ],
      customStartDate: '2024-01-01', // if timeRange is 'custom'
      customEndDate: '2024-12-31'    // if timeRange is 'custom'
    })
  });

  const result = await response.json();
  
  if (result.downloadUrl) {
    // Direct download available
    window.open(result.downloadUrl, '_blank');
  } else if (result.taskId) {
    // Async processing - check status
    checkExportStatus(result.taskId);
  }
};
```

### Check Export Status
**Endpoint:** `GET /api/admin/analytics/export/status/:taskId`

### Download Export File  
**Endpoint:** `GET /api/admin/analytics/download/:filename`

## 🎯 Key Analytics Components Used

1. **StatisticsOverview.tsx** - Main dashboard component
2. **ComprehensiveAnalytics.tsx** - Advanced visualizations
3. **DepartmentStorageAnalytics.tsx** - Department-specific metrics
4. **Server Route:** `server/routes/admin.ts` - `getStatistics()` function
5. **Export Handler:** `server/routes/analytics-export.ts`

## 🔍 Performance Considerations

- **Timeout Protection:** 15-30 second timeouts on database queries
- **Fallback Data:** Graceful degradation if some queries fail
- **Caching:** Data is calculated in real-time but includes timestamps
- **Async Processing:** Large exports use background processing
- **Data Validation:** All responses include data quality indicators

## 🛡️ Security & Access

- **Admin Only:** Requires admin role authentication
- **Rate Limited:** Protected against excessive requests
- **Audit Logged:** All analytics access is logged
- **IP Tracking:** Request origins are tracked for security

## 📅 Data Freshness

- **Real-time:** Basic metrics updated on each request
- **Historical:** Weekly/monthly trends based on actual data
- **Activity Tracking:** Comprehensive activity logging across all user actions
- **Storage Calculations:** Live storage usage calculations

This analytics dashboard provides comprehensive insights into:
- 👥 User engagement and activity patterns
- 📁 File management and storage usage  
- 🏢 Department performance metrics
- 🔒 Security events and audit trails
- 📈 Growth trends and system health
- ⏰ Activity patterns and peak usage times

All data is sourced from live database queries with proper error handling and fallback mechanisms.
