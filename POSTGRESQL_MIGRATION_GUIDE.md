# PostgreSQL Migration Guide

This guide provides step-by-step instructions for migrating your file management system from SQLite to PostgreSQL with optimized large file storage capabilities.

## Overview

The migration includes:
- **Database**: SQLite → PostgreSQL with optimized schema
- **File Storage**: Hybrid approach (database for small files, filesystem for large files)
- **Performance**: Connection pooling, indexing, and PostgreSQL-specific optimizations
- **Security**: Enhanced authentication, activity logging, and access controls
- **Scalability**: Support for large files with PostgreSQL Large Objects

## Architecture

```mermaid
graph TD
    A[Client] -->|HTTP Requests| B[Node.js API]
    B --> C[PostgreSQL Metadata]
    B --> D[Local Filesystem Storage]
    B --> E[PostgreSQL Large Objects]
    C -->|Relations| F[(Users)]
    C -->|Relations| G[(Folders)]
    C -->|Relations| H[(Files)]
    C -->|Relations| I[(SharedFiles)]
    D --> J[/uploads/user_id/file_id]
    E --> K[(Large Objects)]
    B --> L[Activity Logging]
    L --> M[(FileActivities)]
```

## Prerequisites

### System Requirements
- **Node.js**: v18 or higher
- **PostgreSQL**: v13 or higher
- **RAM**: Minimum 2GB (4GB+ recommended)
- **Storage**: SSD recommended for database
- **Network**: For distributed deployments

### PostgreSQL Installation

#### Ubuntu/Debian
```bash
sudo apt update
sudo apt install postgresql postgresql-contrib
sudo systemctl start postgresql
sudo systemctl enable postgresql
```

#### CentOS/RHEL
```bash
sudo yum install postgresql postgresql-server postgresql-contrib
sudo postgresql-setup initdb
sudo systemctl start postgresql
sudo systemctl enable postgresql
```

#### macOS
```bash
brew install postgresql
brew services start postgresql
```

#### Docker
```bash
docker run --name postgres-fm \
  -e POSTGRES_PASSWORD=securepassword123 \
  -e POSTGRES_DB=file_manager \
  -e POSTGRES_USER=fm_admin \
  -p 5432:5432 \
  -v postgres_data:/var/lib/postgresql/data \
  -d postgres:15
```

## Migration Steps

### 1. Backup Current System

```bash
# Backup SQLite database
cp file_manager.db file_manager.db.backup

# Backup uploads directory
tar -czf uploads_backup.tar.gz uploads/

# Export current configuration
cp .env .env.backup
```

### 2. Install Dependencies

```bash
# Install additional PostgreSQL dependencies
npm install pg pg-hstore

# Install development dependencies if needed
npm install --save-dev @types/pg
```

### 3. Configure PostgreSQL

#### Create Database and User
```sql
-- Connect as postgres superuser
sudo -u postgres psql

-- Create database and user
CREATE DATABASE file_manager;
CREATE USER fm_admin WITH PASSWORD 'securepassword123';
GRANT ALL PRIVILEGES ON DATABASE file_manager TO fm_admin;
ALTER USER fm_admin CREATEDB;

-- Create required extensions
\c file_manager
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";
```

#### Configure postgresql.conf
```ini
# Memory Settings
shared_buffers = 256MB
effective_cache_size = 1GB
work_mem = 64MB
maintenance_work_mem = 256MB

# WAL Settings
wal_level = replica
max_wal_size = 1GB
min_wal_size = 256MB
checkpoint_timeout = 30min

# Network Settings
listen_addresses = '*'
max_connections = 200

# Performance Settings
random_page_cost = 1.1
effective_io_concurrency = 200
```

### 4. Environment Configuration

Create `.env` file with PostgreSQL configuration:

```bash
# Copy PostgreSQL template
cp .env.postgresql .env

# Edit configuration
nano .env
```

Required environment variables:
```env
# PostgreSQL Database
DB_HOST=localhost
DB_PORT=5432
DB_USER=fm_admin
DB_PASSWORD=securepassword123
DB_NAME=file_manager
DB_SSL=false

# Application
NODE_ENV=production
PORT=8080
JWT_SECRET=your_secure_jwt_secret_here

# File Storage
UPLOAD_DIR=./uploads
MAX_FILE_SIZE=1073741824
DB_STORAGE_THRESHOLD=104857600
```

### 5. Run Migration

#### Option A: Automated Deployment
```bash
# Make script executable
chmod +x scripts/deploy-postgresql.sh

# Run deployment with systemd service setup
./scripts/deploy-postgresql.sh --systemd
```

#### Option B: Manual Migration
```bash
# Run data migration from SQLite
node scripts/migrate-to-postgresql.js

# Initialize PostgreSQL database
npm run init:postgresql
```

### 6. Verification

#### Test Database Connection
```bash
# Test PostgreSQL connection
PGPASSWORD=securepassword123 psql -h localhost -U fm_admin -d file_manager -c "SELECT version();"
```

#### Verify Data Migration
```sql
-- Connect to PostgreSQL
psql -h localhost -U fm_admin -d file_manager

-- Check table counts
SELECT 
  'users' as table_name, COUNT(*) as count FROM users
UNION ALL
SELECT 'departments', COUNT(*) FROM departments
UNION ALL
SELECT 'files', COUNT(*) FROM files
UNION ALL
SELECT 'folders', COUNT(*) FROM folders
UNION ALL
SELECT 'shared_files', COUNT(*) FROM shared_files;

-- Check storage usage function
SELECT * FROM get_user_storage_usage('user-uuid-here');
```

#### Test Application
```bash
# Start application
npm start

# Test endpoints
curl http://localhost:8080/api/ping
curl -X POST http://localhost:8080/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"admin@example.com","password":"admin123"}'
```

## Storage Strategy

### File Storage Logic
- **Small files** (< 100MB): Stored as PostgreSQL Large Objects
- **Large files** (≥ 100MB): Stored in filesystem with metadata in database
- **Special types**: Text files up to 200MB can be stored in database

### Storage Path Structure
```
uploads/
├── user-id-1/
│   ├── file-uuid-1
│   ├── file-uuid-2
│   └── ...
├── user-id-2/
│   └── ...
└── temp/
```

## Performance Optimizations

### Database Indexes
```sql
-- File-related indexes
CREATE INDEX CONCURRENTLY idx_files_user_folder ON files(user_id, folder_id);
CREATE INDEX CONCURRENTLY idx_files_checksum ON files(checksum);
CREATE INDEX CONCURRENTLY idx_files_storage_type ON files(storage_type);

-- Activity indexes
CREATE INDEX CONCURRENTLY idx_file_activities_user ON file_activities(user_id);
CREATE INDEX CONCURRENTLY idx_file_activities_created ON file_activities(created_at);

-- GIN index for JSONB details
CREATE INDEX CONCURRENTLY idx_file_activities_details ON file_activities USING gin(details);
```

### Connection Pooling
```typescript
// PostgreSQL connection pool configuration
const sequelize = new Sequelize({
  pool: {
    max: 20,
    min: 5,
    acquire: 60000,
    idle: 10000
  }
});
```

## Security Features

### Enhanced Authentication
- Bcrypt with 12 rounds for password hashing
- Account lockout after failed attempts
- Session timeout configuration
- JWT token authentication

### Activity Logging
- Comprehensive file operation logging
- IP address and user agent tracking
- JSONB storage for flexible activity details
- Security audit trail

### Access Controls
- Role-based permissions (admin/user)
- File sharing with expiration dates
- Department-level storage limits
- Public/private file settings

## Monitoring and Maintenance

### Health Checks
```bash
# Application health
curl http://localhost:8080/api/health

# Database health
PGPASSWORD=securepassword123 psql -h localhost -U fm_admin -d file_manager -c "SELECT 1;"
```

### Log Monitoring
```bash
# Application logs
tail -f logs/application.log

# PostgreSQL logs (Ubuntu/Debian)
sudo tail -f /var/log/postgresql/postgresql-15-main.log

# System service logs
sudo journalctl -u file-manager -f
```

### Backup Strategy
```bash
# Database backup
pg_dump -h localhost -U fm_admin -d file_manager > backup_$(date +%Y%m%d_%H%M%S).sql

# File storage backup
tar -czf uploads_backup_$(date +%Y%m%d_%H%M%S).tar.gz uploads/
```

### Cleanup Tasks
```sql
-- Clean expired file shares
DELETE FROM shared_files WHERE expires_at < NOW();

-- Clean old activity logs (older than 1 year)
DELETE FROM file_activities WHERE created_at < NOW() - INTERVAL '1 year';

-- Vacuum and analyze tables
VACUUM ANALYZE;
```

## Troubleshooting

### Common Issues

#### Connection Refused
```bash
# Check PostgreSQL status
sudo systemctl status postgresql

# Check listen addresses
sudo grep listen_addresses /etc/postgresql/*/main/postgresql.conf

# Check port binding
sudo netstat -tlnp | grep 5432
```

#### Permission Denied
```sql
-- Grant necessary permissions
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO fm_admin;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO fm_admin;
GRANT ALL PRIVILEGES ON ALL FUNCTIONS IN SCHEMA public TO fm_admin;
```

#### Large Object Issues
```sql
-- Check large object permissions
GRANT ALL ON LARGE OBJECT TO fm_admin;

-- Test large object creation
SELECT lo_create(0) AS test_oid;
SELECT lo_unlink(:oid); -- Replace :oid with the returned value
```

#### File Upload Issues
```bash
# Check upload directory permissions
ls -la uploads/
chmod 755 uploads/

# Check disk space
df -h

# Check file size limits
grep MAX_FILE_SIZE .env
```

### Debug Mode
```bash
# Enable debug logging
NODE_ENV=development npm start

# PostgreSQL query logging
# In postgresql.conf:
log_statement = 'all'
log_min_duration_statement = 0
```

## Production Deployment

### Security Checklist
- [ ] Change default passwords
- [ ] Configure SSL/TLS
- [ ] Set up firewall rules
- [ ] Enable PostgreSQL SSL
- [ ] Configure rate limiting
- [ ] Set up monitoring
- [ ] Configure log rotation

### Performance Tuning
- [ ] Optimize PostgreSQL configuration
- [ ] Set up connection pooling
- [ ] Configure file system caching
- [ ] Set up CDN for static files
- [ ] Monitor query performance
- [ ] Set up database replication (if needed)

### Backup and Recovery
- [ ] Automated database backups
- [ ] File storage backups
- [ ] Backup verification
- [ ] Recovery testing
- [ ] Offsite backup storage

## API Changes

### New Endpoints
- `GET /api/files/storage/usage` - Get storage usage statistics
- `POST /api/files/:id/copy` - Copy file
- `POST /api/files/:id/move` - Move file
- `GET /api/files/shared/received` - Get received shared files

### Enhanced Features
- Range request support for video/audio streaming
- Duplicate file detection
- File checksum verification
- Storage type optimization
- Enhanced activity logging

## Migration Validation

### Data Integrity Checks
```sql
-- Compare record counts between SQLite and PostgreSQL
-- Check for missing foreign key relationships
-- Verify file checksums
-- Test file upload and download
-- Verify user authentication
-- Test file sharing functionality
```

### Performance Testing
```bash
# Load testing with artillery
npm install -g artillery
artillery run performance-test.yml

# File upload testing
curl -X POST http://localhost:8080/api/files/upload \
  -H "Authorization: Bearer $JWT_TOKEN" \
  -F "file=@test-file.pdf"
```

## Support

### Getting Help
- Check application logs: `tail -f logs/application.log`
- Check PostgreSQL logs: `sudo journalctl -u postgresql`
- Review migration report: `cat migration-report.json`
- Test database functions: Use provided SQL test queries

### Additional Resources
- [PostgreSQL Documentation](https://www.postgresql.org/docs/)
- [Node.js PostgreSQL Guide](https://node-postgres.com/)
- [File Storage Best Practices](https://www.postgresql.org/docs/current/largeobjects.html)

---

**Note**: This migration guide provides a comprehensive approach to upgrading your file management system. Follow the steps carefully and test thoroughly in a development environment before applying to production.
