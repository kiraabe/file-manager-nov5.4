-- Check current users and their roles
SELECT name, email, role, status, failed_login_attempts, locked_until
FROM users 
ORDER BY role DESC, created_at DESC;

-- Check if there are any admin users
SELECT COUNT(*) as admin_count, 
       STRING_AGG(email, ', ') as admin_emails
FROM users 
WHERE role = 'admin';

-- If you need to make a user an admin, uncomment and run one of these:
-- UPDATE users SET role = 'admin' WHERE email = 'admin@example.com';
-- UPDATE users SET role = 'admin' WHERE email = 'john@example.com';
-- UPDATE users SET role = 'admin' WHERE email = 'jane@example.com';

-- Reset any locked admin accounts
UPDATE users 
SET locked_until = NULL, 
    locked_at = NULL, 
    failed_login_attempts = 0,
    status = 'active'
WHERE role = 'admin' 
  AND (locked_until IS NOT NULL OR status != 'active');

-- Verify the changes
SELECT name, email, role, status, failed_login_attempts, locked_until
FROM users 
WHERE role = 'admin';
