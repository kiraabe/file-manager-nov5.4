# Maintenance Mode Enforcement - Complete Fix

## Problem

When maintenance mode was enabled in the admin panel, non-admin users could still log in and access the system. This was incorrect behavior.

## Solution

Updated the entire authentication stack to enforce maintenance mode globally:

### 1. Server-Side Changes

#### Backend Authentication Handlers (server/routes/auth-postgresql.ts)

**Login Handler (`handleLogin`)**

- Added check after user is found: if maintenance mode is active AND user is not admin, return 503 error
- Non-admin users get: `"Service unavailable"` with maintenance message
- Admin users proceed with normal login flow

**Register Handler (`handleRegister`)**

- Added maintenance mode check at the beginning
- Blocks all user registration when maintenance is active
- Returns 503 error with maintenance message

**Password Reset Request Handler (`handlePasswordResetRequest`)**

- Added maintenance mode check at the beginning
- Blocks all password reset requests when maintenance is active
- Returns 503 error with maintenance message

**Password Reset Handler (`handlePasswordReset`)**

- Added maintenance mode check at the beginning
- Blocks all password reset attempts when maintenance is active
- Returns 503 error with maintenance message

#### Maintenance Middleware (server/middleware/maintenance.ts)

**`checkMaintenanceModeForAuth` Middleware**

- Allows login attempts (login handler enforces admin-only)
- Blocks non-authenticated users from:
  - `/api/auth/register`
  - `/api/auth/request-password-reset`
  - `/api/auth/reset-password`
  - `/api/auth/forgot-password`
  - `/api/auth/verify-reset-otp`
  - `/api/auth/secure-reset-password`
- Blocks authenticated non-admin users from accessing protected routes during maintenance
- Admin users always allowed

### 2. Client-Side Behavior

**Login Page (client/pages/ModernLogin.tsx)**

- When non-admin user attempts login during maintenance:
  1. Login request sent to `/api/auth/login`
  2. Server returns 503 status with `{ maintenance: true, message: "..." }`
  3. Login hook detects maintenance flag (line 319 in useLogin.ts)
  4. Shows `MaintenanceNotificationDialog` with maintenance message
  5. User is prevented from accessing the system

**Maintenance Dialog (client/components/ui/MaintenanceNotificationDialog.tsx)**

- Shows clear message about system being under maintenance
- Displays the maintenance message from server
- Has a "Close" button to dismiss
- Professional UI with orange/red theme

## Testing Procedures

### Test 1: Non-Admin User Login During Maintenance

**Prerequisites:**

- Maintenance mode is enabled
- You have a non-admin user account (e.g., `user@example.com`)
- You have an admin account (e.g., `admin@example.com`)

**Steps:**

1. Login to admin panel with admin account
2. Navigate to Settings → System Settings (or Admin Maintenance Control)
3. Enable Maintenance Mode
4. Logout as admin
5. Attempt to login as non-admin user

**Expected Result:**

- ✅ Login form accepts credentials but shows: "System is currently under maintenance"
- ✅ Maintenance dialog appears with message
- ✅ User is NOT logged in
- ✅ Browser does NOT redirect to dashboard
- ✅ No access to any user features

**If you see different result:**

- ❌ Non-admin user logs in successfully → FIX FAILED
- ❌ Page hangs/freezes → Check server logs
- ❌ Error 500 → Check server logs for database issues

### Test 2: Admin User Login During Maintenance

**Prerequisites:**

- Same as Test 1
- Maintenance mode still enabled from Test 1

**Steps:**

1. On login page, login as admin (e.g., `admin@example.com`)
2. Enter correct password

**Expected Result:**

- ✅ Login succeeds
- ✅ Redirected to admin dashboard
- ✅ Admin can access all admin features
- ✅ Maintenance mode indicator shown (optional)

**If you see different result:**

- ❌ Admin cannot login → FIX FAILED, check server logs
- ❌ Admin gets maintenance error → FIX FAILED

### Test 3: User Registration During Maintenance

**Prerequisites:**

- Maintenance mode enabled
- Registration endpoint accessible

**Steps:**

1. Try to access `/register` or registration page
2. If available, try to submit registration form

**Expected Result:**

- ✅ Registration form rejected with "Service unavailable" message
- ✅ User cannot create account
- ✅ 503 error with maintenance flag

**If you see different result:**

- ❌ Registration succeeds → FIX FAILED
- ❌ Form submits without error → FIX FAILED

### Test 4: Password Reset During Maintenance

**Prerequisites:**

- Maintenance mode enabled

**Steps:**

1. On login page, click "Forgot Password"
2. Try to submit password reset request
3. Try to reset password if form allows

**Expected Result:**

- ✅ All password reset operations blocked
- ✅ 503 error with maintenance message
- ✅ Cannot initiate or complete password reset

**If you see different result:**

- ❌ Password reset works → FIX FAILED
- ❌ Can request/reset password → FIX FAILED

### Test 5: Disable Maintenance Mode and Verify Access

**Prerequisites:**

- Non-admin user from Test 1 available
- Maintenance mode currently enabled

**Steps:**

1. Login as admin (should still work)
2. Navigate to Settings → System Settings
3. Disable Maintenance Mode
4. Logout
5. Try to login as non-admin user again

**Expected Result:**

- ✅ Non-admin user can now login
- ✅ Redirected to user dashboard
- ✅ Can access all normal features
- ✅ No maintenance dialog

**If you see different result:**

- ❌ User still blocked → FIX FAILED
- ❌ User can access but maintenance still showing → Check cache

## Implementation Details

### HTTP Status Codes Used

- **503 Service Unavailable** - For maintenance mode blocks
  - Body includes `maintenance: true` flag
  - Includes maintenance message
  - Client recognizes this and shows dialog

- **401 Unauthorized** - For credential issues (unchanged)
- **423 Locked** - For account lockout (unchanged)

### Response Format

When maintenance mode blocks a request:

```json
{
  "error": "Service unavailable",
  "message": "System is currently under maintenance. Please check back later.",
  "maintenance": true,
  "details": "Only administrators can access the system at this time."
}
```

### Database

Maintenance mode settings stored in `system_settings` table:

- `key: "maintenance_mode"` → `value: "true"` or `"false"`
- `key: "maintenance_message"` → Custom message for users

### Cache

Maintenance status cached for 30 seconds to avoid excessive database queries:

- Cache cleared when settings updated from admin panel
- Handles database unavailability gracefully

## Server Logs During Maintenance

When maintenance mode is active, you should see logs like:

```
🔧 Maintenance mode active: Blocking non-admin login attempt for user user@example.com
🔧 Maintenance mode active: Blocking registration attempt
🔧 Maintenance mode active: Blocking password reset request
🔧 Maintenance mode active: Blocking password reset attempt
```

Admin logins should show normal success logs:

```
✅ Successful login with enhanced security tracking
```

## Troubleshooting

### Users can still login during maintenance

1. **Check maintenance flag in database:**

   ```sql
   SELECT key, value FROM system_settings
   WHERE key = 'maintenance_mode';
   ```

   Should show `value = 'true'`

2. **Check cache is being cleared:**
   - Look for cache clear logs in server output
   - Restart server to clear stale cache if needed

3. **Check login response:**
   - Use browser DevTools → Network → XHR
   - Attempt non-admin login
   - Look at `/api/auth/login` response
   - Should have `status: 503` with `maintenance: true`

### Admin cannot login during maintenance

1. **Check user role in database:**

   ```sql
   SELECT email, role FROM users WHERE email = 'admin@example.com';
   ```

   Should show `role = 'admin'`

2. **Check server logs for errors**
3. **Verify maintenance middleware isn't blocking admins**

### Maintenance message not showing to users

1. **Check if message is being sent from server:**
   - Use browser DevTools → Network
   - Check response body for `message` field

2. **Check if client is handling maintenance response:**
   - Look in browser console for JavaScript errors
   - Check if `MaintenanceNotificationDialog` is loading

3. **Verify browser compatibility:**
   - Try in different browser
   - Check if dialog component is rendering

## Files Modified

1. **server/routes/auth-postgresql.ts**
   - Import maintenance helpers
   - Add checks in all auth handlers
   - Return 503 for maintenance blocks

2. **server/middleware/maintenance.ts**
   - Enhanced `checkMaintenanceModeForAuth` middleware
   - Better blocking of specific auth routes
   - Clearer error messages

3. **No client-side changes needed**
   - Existing code already handles 503 responses correctly
   - Existing dialogs already show messages

## Rollback Instructions

If you need to revert these changes:

```bash
# Revert auth routes
git checkout server/routes/auth-postgresql.ts

# Revert middleware
git checkout server/middleware/maintenance.ts

# Restart server
npm run dev
```

## Verification Checklist

- [ ] Non-admin users blocked from login during maintenance
- [ ] Admin users can login during maintenance
- [ ] User registration blocked during maintenance
- [ ] Password reset blocked during maintenance
- [ ] Maintenance message shown to users
- [ ] Maintenance mode can be disabled
- [ ] Users can login normally when maintenance is off
- [ ] No JavaScript errors in console
- [ ] No server errors in logs

## Support

If maintenance mode still isn't working correctly:

1. Check server logs for errors
2. Verify maintenance flag in database
3. Check browser console for JavaScript errors
4. Try clearing browser cache
5. Restart the server
6. Contact the development team with logs from steps 1-4
