-- Create test login activities and security audit events
-- Insert failed login attempts
INSERT INTO file_activities (user_id, action, ip_address, user_agent, details, created_at) VALUES 
(
  (SELECT id FROM users WHERE email = 'admin@aacalria.com' LIMIT 1),
  'failed_login',
  '192.168.1.101',
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36',
  '{"failure_reason": "invalid_password", "attempt_number": 1}',
  NOW() - INTERVAL '1 day'
),
(
  (SELECT id FROM users WHERE email = 'admin@aacalria.com' LIMIT 1),
  'failed_login',
  '192.168.1.101',
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36',
  '{"failure_reason": "invalid_password", "attempt_number": 2}',
  NOW() - INTERVAL '1 day'
),
(
  (SELECT id FROM users WHERE email = 'john.smith@aacalria.com' LIMIT 1),
  'failed_login',
  '192.168.1.102',
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36',
  '{"failure_reason": "invalid_password", "attempt_number": 1}',
  NOW() - INTERVAL '2 hours'
);

-- Insert successful login attempts
INSERT INTO file_activities (user_id, action, ip_address, user_agent, details, created_at) VALUES 
(
  (SELECT id FROM users WHERE email = 'admin@aacalria.com' LIMIT 1),
  'successful_login',
  '192.168.1.101',
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36',
  '{"login_method": "password", "session_id": "sess_123456789"}',
  NOW() - INTERVAL '30 minutes'
),
(
  (SELECT id FROM users WHERE email = 'john.smith@aacalria.com' LIMIT 1),
  'login',
  '192.168.1.102',
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36',
  '{"login_method": "password", "session_id": "sess_987654321"}',
  NOW() - INTERVAL '1 hour'
),
(
  (SELECT id FROM users WHERE email = 'sarah.johnson@aacalria.com' LIMIT 1),
  'successful_login',
  '192.168.1.103',
  'Mozilla/5.0 (iPhone; CPU iPhone OS 14_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/14.0 Mobile/15E148 Safari/604.1',
  '{"login_method": "password", "session_id": "sess_mobile_456"}',
  NOW() - INTERVAL '2 hours'
);

-- Insert logout events
INSERT INTO file_activities (user_id, action, ip_address, user_agent, details, created_at) VALUES 
(
  (SELECT id FROM users WHERE email = 'admin@aacalria.com' LIMIT 1),
  'logout',
  '192.168.1.101',
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36',
  '{"logout_type": "manual", "session_duration": 1800}',
  NOW() - INTERVAL '10 minutes'
),
(
  (SELECT id FROM users WHERE email = 'john.smith@aacalria.com' LIMIT 1),
  'logout',
  '192.168.1.102',
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36',
  '{"logout_type": "timeout", "session_duration": 3600}',
  NOW() - INTERVAL '30 minutes'
);

-- Insert security audit events
INSERT INTO file_activities (user_id, action, ip_address, user_agent, details, created_at) VALUES 
(
  (SELECT id FROM users WHERE email = 'admin@aacalria.com' LIMIT 1),
  'password_changed',
  '192.168.1.101',
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36',
  '{"event_type": "password_changed", "strength": "strong"}',
  NOW() - INTERVAL '3 days'
),
(
  (SELECT id FROM users WHERE email = 'john.smith@aacalria.com' LIMIT 1),
  'suspicious_activity',
  '10.0.0.15',
  'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36',
  '{"event_type": "suspicious_activity", "risk_level": "high", "reason": "unusual_location"}',
  NOW() - INTERVAL '5 hours'
),
(
  (SELECT id FROM users WHERE email = 'sarah.johnson@aacalria.com' LIMIT 1),
  'account_unlocked',
  '192.168.1.103',
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:89.0) Gecko/20100101 Firefox/89.0',
  '{"event_type": "account_unlocked", "unlocked_by": "admin", "reason": "false_positive"}',
  NOW() - INTERVAL '1 day'
),
(
  (SELECT id FROM users WHERE email = 'admin@aacalria.com' LIMIT 1),
  'admin_action',
  '192.168.1.101',
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36',
  '{"event_type": "admin_action", "action": "user_management", "target": "john.smith@aacalria.com"}',
  NOW() - INTERVAL '6 hours'
),
(
  (SELECT id FROM users WHERE email = 'john.smith@aacalria.com' LIMIT 1),
  'file_download',
  '192.168.1.102',
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36',
  '{"event_type": "file_download", "file_name": "sensitive_document.pdf", "file_size": 2048576}',
  NOW() - INTERVAL '8 hours'
);

-- Add some older data for testing date filtering
INSERT INTO file_activities (user_id, action, ip_address, user_agent, details, created_at) VALUES 
(
  (SELECT id FROM users WHERE email = 'admin@aacalria.com' LIMIT 1),
  'failed_login',
  '203.0.113.45',
  'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36',
  '{"failure_reason": "account_locked", "attempt_number": 5}',
  NOW() - INTERVAL '7 days'
),
(
  (SELECT id FROM users WHERE email = 'sarah.johnson@aacalria.com' LIMIT 1),
  'account_locked',
  '203.0.113.45',
  'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36',
  '{"event_type": "account_locked", "reason": "multiple_failed_attempts", "failed_attempts": 5}',
  NOW() - INTERVAL '7 days'
);

-- Verify the data was inserted
SELECT 'Login Activities Created:' as status, COUNT(*) as count 
FROM file_activities 
WHERE action IN ('login', 'successful_login', 'failed_login', 'logout');

SELECT 'Security Events Created:' as status, COUNT(*) as count 
FROM file_activities 
WHERE action IN ('password_changed', 'suspicious_activity', 'account_locked', 'account_unlocked', 'admin_action', 'file_download');
