-- Complete PostgreSQL File Management System Schema
-- Optimized for large file storage with hybrid approach

-- Enable required extensions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Drop existing tables if they exist (for migration)
DROP TABLE IF EXISTS file_activities CASCADE;
DROP TABLE IF EXISTS shared_files CASCADE;
DROP TABLE IF EXISTS files CASCADE;
DROP TABLE IF EXISTS folders CASCADE;
DROP TABLE IF EXISTS user_activities CASCADE;
DROP TABLE IF EXISTS notifications CASCADE;
DROP TABLE IF EXISTS security_audits CASCADE;
DROP TABLE IF EXISTS system_settings CASCADE;
DROP TABLE IF EXISTS users CASCADE;
DROP TABLE IF EXISTS departments CASCADE;

-- Departments table with hierarchy support
CREATE TABLE departments (
    id SERIAL PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    parent_id INTEGER REFERENCES departments(id),
    level INTEGER NOT NULL DEFAULT 1,
    department_type VARCHAR(20) NOT NULL CHECK (department_type IN ('main_office', 'branch_office', 'admin')) DEFAULT 'main_office',
    storage_limit BIGINT, -- Storage limit in bytes
    path TEXT NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Users table with enhanced security and storage tracking
CREATE TABLE users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email VARCHAR(255) UNIQUE NOT NULL,
    password VARCHAR(255) NOT NULL, -- bcrypt hashed
    plain_password VARCHAR(255), -- Admin-only access (encrypted)
    name VARCHAR(100) NOT NULL,
    department_id INTEGER NOT NULL REFERENCES departments(id),
    role VARCHAR(20) NOT NULL CHECK (role IN ('admin', 'user')) DEFAULT 'user',
    status VARCHAR(20) NOT NULL CHECK (status IN ('active', 'disabled', 'locked')) DEFAULT 'active',
    bio TEXT,
    last_login_at TIMESTAMPTZ,
    force_password_change BOOLEAN DEFAULT FALSE,
    
    -- Security fields
    failed_login_attempts INTEGER DEFAULT 0,
    last_failed_login TIMESTAMPTZ,
    locked_at TIMESTAMPTZ,
    locked_until TIMESTAMPTZ,
    unlock_token VARCHAR(255),
    
    -- Storage settings
    storage_limit BIGINT DEFAULT 10737418240, -- 10GB default
    max_file_size BIGINT DEFAULT 104857600, -- 100MB default
    compression_enabled BOOLEAN DEFAULT TRUE,
    auto_delete_old_files BOOLEAN DEFAULT FALSE,
    auto_delete_days INTEGER DEFAULT 30,
    
    -- Notification settings
    email_notifications BOOLEAN DEFAULT TRUE,
    share_notifications BOOLEAN DEFAULT TRUE,
    upload_notifications BOOLEAN DEFAULT FALSE,
    activity_digest BOOLEAN DEFAULT TRUE,
    security_alerts BOOLEAN DEFAULT TRUE,
    
    -- Privacy settings
    profile_visible BOOLEAN DEFAULT TRUE,
    activity_visible BOOLEAN DEFAULT FALSE,
    allow_file_sharing BOOLEAN DEFAULT TRUE,
    show_online_status BOOLEAN DEFAULT TRUE,
    
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Folder structure with path optimization
CREATE TABLE folders (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(255) NOT NULL,
    parent_id UUID REFERENCES folders(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    path VARCHAR(1024) NOT NULL,
    full_path VARCHAR(2048) NOT NULL,
    description TEXT,
    is_shared BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Enhanced files table with hybrid storage support
CREATE TABLE files (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    folder_id UUID REFERENCES folders(id) ON DELETE SET NULL,
    name VARCHAR(255) NOT NULL,
    original_name VARCHAR(255) NOT NULL,
    mime_type VARCHAR(100) NOT NULL,
    size BIGINT NOT NULL CHECK (size >= 0),
    
    -- Storage configuration
    storage_type VARCHAR(20) NOT NULL CHECK (storage_type IN ('database', 'filesystem', 's3', 'hybrid')) DEFAULT 'filesystem',
    storage_path TEXT, -- File system path or S3 key
    lo_oid OID, -- PostgreSQL Large Object ID for database storage
    
    -- File integrity and security
    checksum VARCHAR(64) NOT NULL, -- SHA-256 hash
    encryption_key VARCHAR(255), -- For encrypted files
    is_encrypted BOOLEAN DEFAULT FALSE,
    is_public BOOLEAN DEFAULT FALSE,
    is_versioned BOOLEAN DEFAULT FALSE,
    version_number INTEGER DEFAULT 1,
    parent_version_id UUID REFERENCES files(id),
    
    -- File metadata
    description TEXT,
    tags TEXT[], -- Array of tags for categorization
    thumbnail_path TEXT, -- Path to thumbnail if generated
    preview_available BOOLEAN DEFAULT FALSE,
    
    -- Access control
    download_count INTEGER DEFAULT 0,
    last_accessed_at TIMESTAMPTZ,
    expires_at TIMESTAMPTZ,
    
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- File sharing with granular permissions
CREATE TABLE shared_files (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    file_id UUID NOT NULL REFERENCES files(id) ON DELETE CASCADE,
    from_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    to_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    permission VARCHAR(20) NOT NULL CHECK (permission IN ('read', 'write', 'admin')) DEFAULT 'read',
    expires_at TIMESTAMPTZ,
    message TEXT,
    is_public_link BOOLEAN DEFAULT FALSE,
    public_token VARCHAR(255) UNIQUE,
    download_limit INTEGER,
    downloads_used INTEGER DEFAULT 0,
    shared_at TIMESTAMPTZ DEFAULT NOW(),
    last_accessed_at TIMESTAMPTZ
);

-- Comprehensive activity logging
CREATE TABLE file_activities (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    file_id UUID REFERENCES files(id) ON DELETE SET NULL,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    action VARCHAR(50) NOT NULL,
    ip_address INET,
    user_agent TEXT,
    details JSONB, -- Flexible metadata storage
    old_values JSONB, -- For tracking changes
    new_values JSONB, -- For tracking changes
    session_id VARCHAR(255),
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- User management activities (admin audit trail)
CREATE TABLE user_activities (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    target_user_id UUID, -- No foreign key constraint for history preservation
    performed_by UUID REFERENCES users(id) ON DELETE SET NULL,
    performed_by_email VARCHAR(255) NOT NULL, -- Backup identification
    action VARCHAR(50) NOT NULL,
    details TEXT,
    changes JSONB, -- JSON representation of changes
    ip_address INET,
    user_agent TEXT,
    session_id VARCHAR(255),
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Enhanced notifications system
CREATE TABLE notifications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title VARCHAR(255) NOT NULL,
    message TEXT NOT NULL,
    type VARCHAR(20) NOT NULL CHECK (type IN ('share', 'upload', 'download', 'error', 'info', 'warning', 'success')),
    priority VARCHAR(10) NOT NULL CHECK (priority IN ('low', 'medium', 'high', 'urgent')) DEFAULT 'medium',
    is_read BOOLEAN DEFAULT FALSE,
    related_file_id UUID REFERENCES files(id) ON DELETE SET NULL,
    related_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    action_url TEXT,
    metadata JSONB,
    expires_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Security audit logging with enhanced tracking
CREATE TABLE security_audits (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    email VARCHAR(255) NOT NULL,
    event_type VARCHAR(50) NOT NULL,
    severity VARCHAR(20) NOT NULL CHECK (severity IN ('low', 'medium', 'high', 'critical')) DEFAULT 'medium',
    ip_address INET,
    user_agent TEXT,
    location JSONB, -- Geographic location if available
    details JSONB,
    session_id VARCHAR(255),
    resolved BOOLEAN DEFAULT FALSE,
    resolved_by UUID REFERENCES users(id) ON DELETE SET NULL,
    resolved_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- System configuration and settings
CREATE TABLE system_settings (
    id SERIAL PRIMARY KEY,
    key VARCHAR(100) UNIQUE NOT NULL,
    value TEXT,
    category VARCHAR(50) NOT NULL DEFAULT 'general',
    description TEXT,
    data_type VARCHAR(20) NOT NULL CHECK (data_type IN ('string', 'number', 'boolean', 'json')) DEFAULT 'string',
    is_encrypted BOOLEAN DEFAULT FALSE,
    is_public BOOLEAN DEFAULT FALSE, -- Can be read by non-admin users
    validation_rule TEXT, -- JSON schema or regex for validation
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- File storage analytics (for monitoring and optimization)
CREATE TABLE storage_analytics (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    date DATE NOT NULL DEFAULT CURRENT_DATE,
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    department_id INTEGER REFERENCES departments(id) ON DELETE CASCADE,
    total_files INTEGER DEFAULT 0,
    total_size BIGINT DEFAULT 0,
    storage_type VARCHAR(20) NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE(date, user_id, storage_type)
);

-- Optimized indexes for performance
CREATE INDEX CONCURRENTLY idx_users_email ON users(email);
CREATE INDEX CONCURRENTLY idx_users_department ON users(department_id);
CREATE INDEX CONCURRENTLY idx_users_status_role ON users(status, role);

CREATE INDEX CONCURRENTLY idx_folders_user_parent ON folders(user_id, parent_id);
CREATE INDEX CONCURRENTLY idx_folders_path ON folders USING GIN(string_to_array(full_path, '/'));

CREATE INDEX CONCURRENTLY idx_files_user_folder ON files(user_id, folder_id);
CREATE INDEX CONCURRENTLY idx_files_checksum ON files(checksum);
CREATE INDEX CONCURRENTLY idx_files_storage_type ON files(storage_type);
CREATE INDEX CONCURRENTLY idx_files_created_at ON files(created_at);
CREATE INDEX CONCURRENTLY idx_files_size ON files(size);
CREATE INDEX CONCURRENTLY idx_files_mime_type ON files(mime_type);

CREATE INDEX CONCURRENTLY idx_shared_files_to_user ON shared_files(to_user_id);
CREATE INDEX CONCURRENTLY idx_shared_files_from_user ON shared_files(from_user_id);
CREATE INDEX CONCURRENTLY idx_shared_files_file ON shared_files(file_id);
CREATE INDEX CONCURRENTLY idx_shared_files_public_token ON shared_files(public_token) WHERE public_token IS NOT NULL;

CREATE INDEX CONCURRENTLY idx_file_activities_user ON file_activities(user_id);
CREATE INDEX CONCURRENTLY idx_file_activities_file ON file_activities(file_id);
CREATE INDEX CONCURRENTLY idx_file_activities_created_at ON file_activities(created_at);
CREATE INDEX CONCURRENTLY idx_file_activities_action ON file_activities(action);
CREATE INDEX CONCURRENTLY idx_file_activities_ip ON file_activities(ip_address);

CREATE INDEX CONCURRENTLY idx_user_activities_target ON user_activities(target_user_id);
CREATE INDEX CONCURRENTLY idx_user_activities_performer ON user_activities(performed_by);
CREATE INDEX CONCURRENTLY idx_user_activities_created_at ON user_activities(created_at);

CREATE INDEX CONCURRENTLY idx_notifications_user_read ON notifications(user_id, is_read);
CREATE INDEX CONCURRENTLY idx_notifications_created_at ON notifications(created_at);
CREATE INDEX CONCURRENTLY idx_notifications_priority ON notifications(priority);

CREATE INDEX CONCURRENTLY idx_security_audits_email ON security_audits(email);
CREATE INDEX CONCURRENTLY idx_security_audits_event_type ON security_audits(event_type);
CREATE INDEX CONCURRENTLY idx_security_audits_severity ON security_audits(severity);
CREATE INDEX CONCURRENTLY idx_security_audits_created_at ON security_audits(created_at);
CREATE INDEX CONCURRENTLY idx_security_audits_ip ON security_audits(ip_address);

CREATE INDEX CONCURRENTLY idx_system_settings_category ON system_settings(category);
CREATE INDEX CONCURRENTLY idx_system_settings_key ON system_settings(key);

CREATE INDEX CONCURRENTLY idx_storage_analytics_date_user ON storage_analytics(date, user_id);
CREATE INDEX CONCURRENTLY idx_storage_analytics_date_dept ON storage_analytics(date, department_id);

-- Full-text search indexes
CREATE INDEX CONCURRENTLY idx_files_name_search ON files USING GIN(to_tsvector('english', name));
CREATE INDEX CONCURRENTLY idx_files_description_search ON files USING GIN(to_tsvector('english', description)) WHERE description IS NOT NULL;
CREATE INDEX CONCURRENTLY idx_folders_name_search ON folders USING GIN(to_tsvector('english', name));

-- Partial indexes for commonly filtered data
CREATE INDEX CONCURRENTLY idx_files_active_user ON files(user_id) WHERE created_at > NOW() - INTERVAL '30 days';
CREATE INDEX CONCURRENTLY idx_shared_files_active ON shared_files(to_user_id) WHERE expires_at IS NULL OR expires_at > NOW();
CREATE INDEX CONCURRENTLY idx_notifications_unread ON notifications(user_id, created_at) WHERE is_read = false;

-- Create triggers for automatic timestamp updates
CREATE OR REPLACE FUNCTION update_timestamp()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Apply timestamp triggers
CREATE TRIGGER update_departments_timestamp
    BEFORE UPDATE ON departments
    FOR EACH ROW EXECUTE FUNCTION update_timestamp();

CREATE TRIGGER update_users_timestamp
    BEFORE UPDATE ON users
    FOR EACH ROW EXECUTE FUNCTION update_timestamp();

CREATE TRIGGER update_folders_timestamp
    BEFORE UPDATE ON folders
    FOR EACH ROW EXECUTE FUNCTION update_timestamp();

CREATE TRIGGER update_files_timestamp
    BEFORE UPDATE ON files
    FOR EACH ROW EXECUTE FUNCTION update_timestamp();

CREATE TRIGGER update_notifications_timestamp
    BEFORE UPDATE ON notifications
    FOR EACH ROW EXECUTE FUNCTION update_timestamp();

CREATE TRIGGER update_system_settings_timestamp
    BEFORE UPDATE ON system_settings
    FOR EACH ROW EXECUTE FUNCTION update_timestamp();

-- Create function for automatic storage analytics
CREATE OR REPLACE FUNCTION update_storage_analytics()
RETURNS TRIGGER AS $$
BEGIN
    -- Update user storage analytics
    INSERT INTO storage_analytics (date, user_id, storage_type, total_files, total_size)
    VALUES (
        CURRENT_DATE,
        COALESCE(NEW.user_id, OLD.user_id),
        COALESCE(NEW.storage_type, OLD.storage_type),
        1,
        COALESCE(NEW.size, 0)
    )
    ON CONFLICT (date, user_id, storage_type)
    DO UPDATE SET
        total_files = storage_analytics.total_files + CASE 
            WHEN TG_OP = 'DELETE' THEN -1 
            WHEN TG_OP = 'INSERT' THEN 1 
            ELSE 0 
        END,
        total_size = storage_analytics.total_size + CASE 
            WHEN TG_OP = 'DELETE' THEN -OLD.size 
            WHEN TG_OP = 'INSERT' THEN NEW.size 
            ELSE NEW.size - OLD.size 
        END;
    
    RETURN COALESCE(NEW, OLD);
END;
$$ LANGUAGE plpgsql;

-- Apply storage analytics triggers
CREATE TRIGGER files_storage_analytics_trigger
    AFTER INSERT OR UPDATE OR DELETE ON files
    FOR EACH ROW EXECUTE FUNCTION update_storage_analytics();

-- Insert default system settings
INSERT INTO system_settings (key, value, category, description, data_type) VALUES
('max_file_size', '1073741824', 'storage', 'Maximum file size in bytes (1GB)', 'number'),
('max_user_storage', '10737418240', 'storage', 'Default user storage limit in bytes (10GB)', 'number'),
('allow_public_sharing', 'true', 'security', 'Allow users to create public file links', 'boolean'),
('file_retention_days', '365', 'storage', 'Days to keep deleted files in backup', 'number'),
('enable_file_versioning', 'true', 'features', 'Enable file version tracking', 'boolean'),
('enable_virus_scanning', 'false', 'security', 'Enable virus scanning for uploads', 'boolean'),
('thumbnail_generation', 'true', 'features', 'Generate thumbnails for images and documents', 'boolean'),
('compress_uploads', 'true', 'storage', 'Compress files on upload when possible', 'boolean'),
('database_storage_threshold', '104857600', 'storage', 'Files smaller than this (100MB) stored in database', 'number');

-- Insert default department structure
INSERT INTO departments (name, parent_id, level, department_type, path) VALUES
('System Administrator', NULL, 0, 'admin', '/System Administrator'),
('Main Office', NULL, 1, 'main_office', '/Main Office'),
('Branch Office', NULL, 1, 'branch_office', '/Branch Office');

-- Get the inserted department IDs for hierarchy
DO $$
DECLARE
    main_office_id INTEGER;
    branch_office_id INTEGER;
    admin_id INTEGER;
BEGIN
    SELECT id INTO admin_id FROM departments WHERE name = 'System Administrator';
    SELECT id INTO main_office_id FROM departments WHERE name = 'Main Office';
    SELECT id INTO branch_office_id FROM departments WHERE name = 'Branch Office';
    
    -- Main Office sub-departments
    INSERT INTO departments (name, parent_id, level, department_type, path) VALUES
    ('Landholding Development Management Officer', main_office_id, 2, 'main_office', '/Main Office/Landholding Development Management Officer');
    
    -- Branch Office sub-departments
    INSERT INTO departments (name, parent_id, level, department_type, path) VALUES
    ('Branch Office Management', branch_office_id, 2, 'branch_office', '/Branch Office/Branch Office Management');
END $$;

-- Create views for common queries
CREATE VIEW user_storage_summary AS
SELECT 
    u.id,
    u.name,
    u.email,
    u.storage_limit,
    COALESCE(f.total_files, 0) as total_files,
    COALESCE(f.total_size, 0) as used_storage,
    ROUND((COALESCE(f.total_size, 0)::DECIMAL / u.storage_limit * 100), 2) as storage_percentage
FROM users u
LEFT JOIN (
    SELECT 
        user_id,
        COUNT(*) as total_files,
        SUM(size) as total_size
    FROM files
    GROUP BY user_id
) f ON u.id = f.user_id;

CREATE VIEW department_storage_summary AS
SELECT 
    d.id,
    d.name,
    d.department_type,
    d.storage_limit,
    COUNT(u.id) as total_users,
    COALESCE(SUM(f.total_files), 0) as total_files,
    COALESCE(SUM(f.total_size), 0) as total_storage_used
FROM departments d
LEFT JOIN users u ON d.id = u.department_id
LEFT JOIN (
    SELECT 
        user_id,
        COUNT(*) as total_files,
        SUM(size) as total_size
    FROM files
    GROUP BY user_id
) f ON u.id = f.user_id
GROUP BY d.id, d.name, d.department_type, d.storage_limit;

-- Create function to clean up expired data
CREATE OR REPLACE FUNCTION cleanup_expired_data()
RETURNS INTEGER AS $$
DECLARE
    cleaned_count INTEGER := 0;
BEGIN
    -- Clean up expired shared files
    DELETE FROM shared_files WHERE expires_at < NOW();
    GET DIAGNOSTICS cleaned_count = ROW_COUNT;
    
    -- Clean up expired notifications
    DELETE FROM notifications WHERE expires_at < NOW();
    
    -- Clean up old activity logs (keep 1 year)
    DELETE FROM file_activities WHERE created_at < NOW() - INTERVAL '1 year';
    
    -- Clean up old security audits (keep 2 years)
    DELETE FROM security_audits WHERE created_at < NOW() - INTERVAL '2 years' AND resolved = true;
    
    RETURN cleaned_count;
END;
$$ LANGUAGE plpgsql;

-- Grant permissions
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO fm_admin;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO fm_admin;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO fm_admin;
