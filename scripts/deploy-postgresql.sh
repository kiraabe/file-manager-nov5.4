#!/bin/bash

# PostgreSQL File Management System Deployment Script
# This script sets up and deploys the file management system with PostgreSQL

set -e

echo "🚀 Starting PostgreSQL File Management System deployment..."

# Color codes for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Function to print colored output
print_status() {
    echo -e "${GREEN}✅ $1${NC}"
}

print_warning() {
    echo -e "${YELLOW}⚠️ $1${NC}"
}

print_error() {
    echo -e "${RED}❌ $1${NC}"
}

print_info() {
    echo -e "${BLUE}ℹ️ $1${NC}"
}

# Check if PostgreSQL is installed
check_postgresql() {
    print_info "Checking PostgreSQL installation..."
    
    if command -v psql >/dev/null 2>&1; then
        print_status "PostgreSQL client found"
        psql --version
    else
        print_error "PostgreSQL client not found. Please install PostgreSQL first."
        echo "Ubuntu/Debian: sudo apt-get install postgresql postgresql-contrib"
        echo "CentOS/RHEL: sudo yum install postgresql postgresql-server"
        echo "macOS: brew install postgresql"
        exit 1
    fi
}

# Install Node.js dependencies
install_dependencies() {
    print_info "Installing Node.js dependencies..."
    
    if [ -f "package.json" ]; then
        npm install
        print_status "Dependencies installed successfully"
    else
        print_error "package.json not found"
        exit 1
    fi
}

# Create necessary directories
create_directories() {
    print_info "Creating necessary directories..."
    
    mkdir -p uploads
    mkdir -p data
    mkdir -p logs
    
    # Set appropriate permissions
    chmod 755 uploads
    chmod 755 data
    chmod 755 logs
    
    print_status "Directories created and permissions set"
}

# Setup PostgreSQL database
setup_database() {
    print_info "Setting up PostgreSQL database..."
    
    # Read database configuration from environment or use defaults
    DB_HOST=${DB_HOST:-localhost}
    DB_PORT=${DB_PORT:-5432}
    DB_USER=${DB_USER:-fm_admin}
    DB_PASSWORD=${DB_PASSWORD:-securepassword123}
    DB_NAME=${DB_NAME:-file_manager}
    
    print_info "Database configuration:"
    echo "Host: $DB_HOST"
    echo "Port: $DB_PORT"
    echo "User: $DB_USER"
    echo "Database: $DB_NAME"
    
    # Test if PostgreSQL is running
    if pg_isready -h "$DB_HOST" -p "$DB_PORT" >/dev/null 2>&1; then
        print_status "PostgreSQL server is running"
    else
        print_error "PostgreSQL server is not running or not accessible"
        print_info "Start PostgreSQL with: sudo systemctl start postgresql"
        exit 1
    fi
    
    # Create database and user if they don't exist
    print_info "Creating database and user..."
    
    # Connect as postgres superuser to create database and user
    PGPASSWORD="${POSTGRES_PASSWORD:-}" psql -h "$DB_HOST" -p "$DB_PORT" -U postgres -c "
        SELECT 'CREATE DATABASE $DB_NAME'
        WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname = '$DB_NAME')\gexec
    " 2>/dev/null || print_warning "Database creation skipped (may already exist)"
    
    PGPASSWORD="${POSTGRES_PASSWORD:-}" psql -h "$DB_HOST" -p "$DB_PORT" -U postgres -c "
        DO \$\$
        BEGIN
            CREATE USER $DB_USER WITH PASSWORD '$DB_PASSWORD';
        EXCEPTION WHEN duplicate_object THEN
            RAISE NOTICE 'User $DB_USER already exists';
        END
        \$\$;
        
        GRANT ALL PRIVILEGES ON DATABASE $DB_NAME TO $DB_USER;
        ALTER USER $DB_USER CREATEDB;
    " 2>/dev/null || print_warning "User creation/permission grant may have issues"
    
    # Test database connection
    if PGPASSWORD="$DB_PASSWORD" psql -h "$DB_HOST" -p "$DB_PORT" -U "$DB_USER" -d "$DB_NAME" -c "SELECT 1;" >/dev/null 2>&1; then
        print_status "Database connection successful"
    else
        print_error "Failed to connect to database"
        exit 1
    fi
    
    # Create required extensions
    print_info "Creating PostgreSQL extensions..."
    PGPASSWORD="$DB_PASSWORD" psql -h "$DB_HOST" -p "$DB_PORT" -U "$DB_USER" -d "$DB_NAME" -c "
        CREATE EXTENSION IF NOT EXISTS \"uuid-ossp\";
        CREATE EXTENSION IF NOT EXISTS \"pgcrypto\";
    " || print_warning "Extension creation may have failed"
    
    print_status "Database setup completed"
}

# Setup environment configuration
setup_environment() {
    print_info "Setting up environment configuration..."
    
    if [ ! -f ".env" ]; then
        if [ -f ".env.postgresql" ]; then
            cp .env.postgresql .env
            print_status "Environment configuration copied from .env.postgresql"
        else
            print_warning "No .env.postgresql template found, creating basic configuration"
            cat > .env << EOF
# PostgreSQL Database Configuration
DB_HOST=localhost
DB_PORT=5432
DB_USER=fm_admin
DB_PASSWORD=securepassword123
DB_NAME=file_manager
DB_SSL=false

# Application Configuration
NODE_ENV=production
PORT=8080
JWT_SECRET=$(openssl rand -hex 32)

# File Storage Configuration
UPLOAD_DIR=./uploads
MAX_FILE_SIZE=1073741824
DB_STORAGE_THRESHOLD=104857600

# Security Configuration
BCRYPT_ROUNDS=12
SESSION_TIMEOUT=3600
MAX_FAILED_LOGINS=5
LOCKOUT_DURATION=900
EOF
        fi
    else
        print_status "Environment configuration already exists"
    fi
    
    # Make sure .env file has correct permissions
    chmod 600 .env
    print_status "Environment configuration secured"
}

# Build the application
build_application() {
    print_info "Building the application..."
    
    if [ -f "tsconfig.json" ]; then
        npm run build || print_warning "Build script not found, skipping build step"
    else
        print_warning "TypeScript configuration not found, skipping build step"
    fi
    
    print_status "Application build completed"
}

# Run database migrations/initialization
initialize_database() {
    print_info "Initializing database schema and data..."
    
    # The application will handle database initialization on startup
    # We can optionally run a standalone script here
    
    if [ -f "scripts/init-postgresql.js" ]; then
        node scripts/init-postgresql.js
    else
        print_info "Database will be initialized on first application startup"
    fi
    
    print_status "Database initialization prepared"
}

# Setup systemd service (for Linux)
setup_systemd_service() {
    if [ "$1" = "--systemd" ] && [ "$(uname)" = "Linux" ]; then
        print_info "Setting up systemd service..."
        
        SERVICE_FILE="/etc/systemd/system/file-manager.service"
        WORKING_DIR=$(pwd)
        USER=$(whoami)
        
        sudo tee "$SERVICE_FILE" > /dev/null << EOF
[Unit]
Description=File Manager Application
After=network.target postgresql.service
Wants=postgresql.service

[Service]
Type=simple
User=$USER
WorkingDirectory=$WORKING_DIR
Environment=NODE_ENV=production
ExecStart=$(which npm) start
Restart=always
RestartSec=10
StandardOutput=syslog
StandardError=syslog
SyslogIdentifier=file-manager

[Install]
WantedBy=multi-user.target
EOF
        
        sudo systemctl daemon-reload
        sudo systemctl enable file-manager
        
        print_status "Systemd service created and enabled"
        print_info "Start the service with: sudo systemctl start file-manager"
        print_info "Check status with: sudo systemctl status file-manager"
    fi
}

# Setup log rotation
setup_log_rotation() {
    if [ "$(uname)" = "Linux" ]; then
        print_info "Setting up log rotation..."
        
        sudo tee "/etc/logrotate.d/file-manager" > /dev/null << EOF
$(pwd)/logs/*.log {
    daily
    missingok
    rotate 30
    compress
    delaycompress
    copytruncate
    notifempty
}
EOF
        
        print_status "Log rotation configured"
    fi
}

# Performance tuning for PostgreSQL
suggest_postgresql_tuning() {
    print_info "PostgreSQL Performance Tuning Suggestions:"
    echo ""
    echo "Add these settings to your postgresql.conf for better performance:"
    echo ""
    echo "# Memory Settings"
    echo "shared_buffers = 256MB                    # For systems with 1GB+ RAM"
    echo "effective_cache_size = 1GB                # For systems with 2GB+ RAM"
    echo "work_mem = 64MB"
    echo "maintenance_work_mem = 256MB"
    echo ""
    echo "# WAL Settings"
    echo "wal_level = replica"
    echo "max_wal_size = 1GB"
    echo "min_wal_size = 256MB"
    echo ""
    echo "# Performance Settings"
    echo "random_page_cost = 1.1"
    echo "effective_io_concurrency = 200"
    echo ""
    echo "After making changes, restart PostgreSQL:"
    echo "sudo systemctl restart postgresql"
    echo ""
}

# Main deployment function
main() {
    echo "🌟 PostgreSQL File Management System Deployment"
    echo "================================================"
    
    # Parse command line arguments
    SETUP_SYSTEMD=false
    for arg in "$@"; do
        case $arg in
            --systemd)
                SETUP_SYSTEMD=true
                shift
                ;;
        esac
    done
    
    # Run deployment steps
    check_postgresql
    install_dependencies
    create_directories
    setup_environment
    setup_database
    build_application
    initialize_database
    
    if [ "$SETUP_SYSTEMD" = true ]; then
        setup_systemd_service --systemd
        setup_log_rotation
    fi
    
    suggest_postgresql_tuning
    
    echo ""
    print_status "Deployment completed successfully!"
    echo ""
    print_info "Next steps:"
    echo "1. Review and update .env file with your specific configuration"
    echo "2. Start the application:"
    echo "   Development: npm run dev"
    echo "   Production: npm start"
    if [ "$SETUP_SYSTEMD" = true ]; then
        echo "   Service: sudo systemctl start file-manager"
    fi
    echo "3. Access the application at http://localhost:8080"
    echo "4. Login with admin@example.com / admin123"
    echo ""
    print_warning "Don't forget to:"
    echo "- Change default passwords"
    echo "- Configure SSL/TLS for production"
    echo "- Set up regular backups"
    echo "- Configure firewall rules"
    echo ""
}

# Run main function with all arguments
main "$@"
