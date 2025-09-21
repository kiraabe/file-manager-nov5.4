# Reset Enhanced Security History for Deployment

The Enhanced Security History data can be cleared for deployment using the existing API endpoint.

## What Gets Cleared

The Enhanced Security History displays:
- **Login Events**: Successful/failed login attempts, logout events
- **Security Events**: Permission changes, data access, system config changes
- **Security Audit Logs**: All security-related audit entries
- **Failed Login Attempts**: User account lockout data

## Option 1: Via Browser Console (Recommended)

1. **Login as Admin** to the application
2. **Open browser console** (F12 → Console tab)
3. **Run this command**:

```javascript
// Reset Enhanced Security History data
fetch('/api/admin/security/reset-for-deployment', {
  method: 'POST',
  headers: {
    'Authorization': `Bearer ${localStorage.getItem('token')}`,
    'Content-Type': 'application/json'
  }
})
.then(response => response.json())
.then(data => {
  console.log('✅ Security data reset completed:', data);
  if (data.success) {
    console.log(`📊 Results:
    - Security Audit Logs: ${data.results.securityAuditLogs} cleared
    - Users Reset: ${data.results.resetUsers} accounts
    - Security Activities: ${data.results.securityActivities} cleared
    - Security Notifications: ${data.results.securityNotifications} cleared`);
  }
})
.catch(error => console.error('❌ Reset failed:', error));
```

## Option 2: Via Direct API Call

If you have access to make HTTP requests:

```bash
# Get admin token first
curl -X POST "http://localhost:8080/api/auth/login" \
  -H "Content-Type: application/json" \
  -d '{"email":"admin@example.com","password":"admin123"}'

# Use the token to reset security data
curl -X POST "http://localhost:8080/api/admin/security/reset-for-deployment" \
  -H "Authorization: Bearer YOUR_TOKEN_HERE" \
  -H "Content-Type: application/json"
```

## Option 3: Direct Database Reset

If you need to reset the database directly:

```bash
# Run the database reset script
node scripts/reset-security-data.js
```

## What Happens After Reset

After running the reset:
- ✅ Enhanced Security History will be empty
- ✅ All user accounts will be unlocked
- ✅ Failed login attempt counters reset to 0
- ✅ No security audit logs will be displayed
- ✅ Clean state ready for production deployment

## Verification

To verify the reset worked:
1. Go to **Admin Dashboard → Enhanced Security History**
2. The page should show no login events or security events
3. Check **Security Dashboard** - no locked accounts or failed attempts

---

**Note**: This reset is permanent and cannot be undone. It's designed for deployment preparation to start with a clean security state.
