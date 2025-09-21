# Admin Dashboard Troubleshooting Guide

## Issue: "Admin access required" and Unable to Fetch Data After PostgreSQL Migration

**Problem Description:**
After migrating the database to PostgreSQL, the admin dashboard displays "Admin access required" notifications and fails to retrieve system data, statistics, and other administrative information. The dashboard interface loads correctly but shows placeholder content and setup notices instead of real data.

**Root Cause Analysis:**
This issue occurs due to a combination of missing API endpoints and authentication/authorization problems following the database migration. The primary causes include:

1. **Missing API Endpoints**: The frontend admin dashboard is attempting to fetch data from server endpoints that are not implemented or have been removed during the PostgreSQL migration (evidenced by 404 errors for `/api/dashboard/stats`, `/api/notifications`, and other admin-specific routes).

2. **Authentication Token Issues**: The admin authentication system may not be properly validating user credentials against the new PostgreSQL database structure, causing legitimate admin users to be treated as unauthorized.

3. **Database Permission Mismatches**: The PostgreSQL migration may have altered user roles, permissions, or table structures that the admin authentication middleware depends on, preventing proper admin privilege verification.

4. **Session Management Problems**: Existing admin sessions may be invalidated due to changes in the authentication system's token validation or session storage mechanisms.

**Resolution Steps:**

1. **Verify Admin Credentials**: Log out completely and attempt to log back in with verified admin credentials. Clear browser cache and cookies to eliminate stale session data.

2. **Check Database User Permissions**: Ensure that admin users in the PostgreSQL database have the correct `role` field set to 'admin' and their `status` is 'active'. Verify the user record exists and permissions are properly migrated.

3. **Implement Missing API Endpoints**: The server needs the following admin-specific API routes to be implemented:
   - `/api/admin/stats` or `/api/dashboard/stats` for system statistics
   - `/api/notifications` for admin notifications
   - `/api/admin/users`, `/api/admin/analytics`, and other admin management endpoints

4. **Validate Authentication Middleware**: Ensure the `authenticateToken` middleware and admin role checking functions are working correctly with the new PostgreSQL user schema.

5. **Database Connection Verification**: Confirm that the application can successfully read from and write to the PostgreSQL database, and that all required tables and indexes are present.

**Immediate Diagnostic Steps:**
- Check browser developer console for specific API error messages
- Verify that the database connection is established and working
- Test basic authentication with non-admin endpoints first
- Review server logs for authentication and database connection errors
- Confirm that the admin user exists in the PostgreSQL `users` table with `role = 'admin'`

Once these API endpoints are properly implemented and the authentication system is verified against the PostgreSQL database, the admin dashboard will be able to fetch and display real system data instead of the current placeholder content.
