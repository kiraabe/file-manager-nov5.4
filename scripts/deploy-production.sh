#!/bin/bash

# PostgreSQL File Management System - Production Deployment Script
# This script handles production deployment with security and optimization

set -e

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Configuration
APP_NAME="postgresql-file-manager"
APP_USER="filemanager"
APP_DIR="/opt/postgresql-file-manager"
BACKUP_DIR="/opt/backups"
LOG_DIR="/var/log/postgresql-file-manager"
SYSTEMD_SERVICE_FILE="/etc/systemd/system/postgresql-file-manager.service"

# Function to print colored output
print_status() {
    echo -e "${GREEN}✅ $1${NC}"
}

print_warning() {
    echo -e "${YELLOW}⚠️  $1${NC}"
}

print_error() {
    echo -e "${RED}❌ $1${NC}"
}

print_info() {
    echo -e "${BLUE}ℹ️  $1${NC}"
}

# Check if running as root
check_root() {
    if [[ $EUID -ne 0 ]]; then
        print_error "This script must be run as root for production deployment"
        print_info "Use: sudo $0"
        exit 1
    fi
}

# Create application user
create_app_user() {
    print_info "Creating application user..."
    
    if id "$APP_USER" &>/dev/null; then
        print_info "User $APP_USER already exists"
    else
        useradd --system --home $APP_DIR --shell /bin/false $APP_USER
        print_status "Created user: $APP_USER"
    fi
}

# Setup directory structure
setup_directories() {
    print_info "Setting up directory structure..."
    
    directories=(
        "$APP_DIR"
        "$APP_DIR/uploads"
        "$APP_DIR/uploads/temp"
        "$APP_DIR/uploads/thumbnails"
        "$BACKUP_DIR"
        "$LOG_DIR"
        "/etc/postgresql-file-manager"
    )
    
    for dir in "${directories[@]}"; do
        if [ ! -d "$dir" ]; then
            mkdir -p "$dir"
            print_status "Created directory: $dir"
        fi
    done
    
    # Set ownership and permissions
    chown -R $APP_USER:$APP_USER "$APP_DIR"
    chown -R $APP_USER:$APP_USER "$BACKUP_DIR"
    chown -R $APP_USER:$APP_USER "$LOG_DIR"
    
    chmod 755 "$APP_DIR"
    chmod 750 "$APP_DIR/uploads"
    chmod 750 "$BACKUP_DIR"
    chmod 750 "$LOG_DIR"
    
    print_status "Directory permissions set"
}

# Install system dependencies
install_system_dependencies() {
    print_info "Installing system dependencies..."
    
    # Update package list
    apt-get update
    
    # Install required packages
    packages=(
        "postgresql-client"
        "nginx"
        "certbot"
        "python3-certbot-nginx"
        "ufw"
        "fail2ban"
        "logrotate"
        "curl"
        "wget"
        "git"
        "htop"
        "unzip"
    )
    
    for package in "${packages[@]}"; do
        if ! dpkg -l | grep -q "^ii  $package "; then
            apt-get install -y "$package"
            print_status "Installed: $package"
        else
            print_info "Already installed: $package"
        fi
    done
}

# Install Node.js using NodeSource repository
install_nodejs() {
    print_info "Installing Node.js..."
    
    NODE_VERSION="18"
    
    if command -v node &> /dev/null; then
        CURRENT_VERSION=$(node --version | cut -d'v' -f2 | cut -d'.' -f1)
        if [ "$CURRENT_VERSION" -ge "$NODE_VERSION" ]; then
            print_info "Node.js version $CURRENT_VERSION is already installed"
            return
        fi
    fi
    
    # Install NodeSource repository
    curl -fsSL https://deb.nodesource.com/setup_${NODE_VERSION}.x | bash -
    apt-get install -y nodejs
    
    # Install PM2 globally
    npm install -g pm2
    pm2 startup systemd -u $APP_USER --hp $APP_DIR
    
    print_status "Node.js and PM2 installed"
}

# Deploy application code
deploy_application() {
    print_info "Deploying application code..."
    
    # Backup current deployment if exists
    if [ -d "$APP_DIR/current" ]; then
        BACKUP_NAME="backup-$(date +%Y%m%d-%H%M%S)"
        mv "$APP_DIR/current" "$APP_DIR/$BACKUP_NAME"
        print_status "Backed up current deployment to: $BACKUP_NAME"
    fi
    
    # Copy application files
    mkdir -p "$APP_DIR/current"
    
    # Copy from current directory (assuming script is run from project root)
    cp -r . "$APP_DIR/current/"
    
    # Remove unnecessary files
    rm -rf "$APP_DIR/current/.git"
    rm -rf "$APP_DIR/current/node_modules"
    rm -f "$APP_DIR/current/.env"
    
    # Set ownership
    chown -R $APP_USER:$APP_USER "$APP_DIR/current"
    
    print_status "Application code deployed"
}

# Install application dependencies
install_app_dependencies() {
    print_info "Installing application dependencies..."
    
    cd "$APP_DIR/current"
    
    # Install production dependencies
    sudo -u $APP_USER npm ci --only=production
    
    print_status "Application dependencies installed"
}

# Setup production environment
setup_production_env() {
    print_info "Setting up production environment..."
    
    ENV_FILE="/etc/postgresql-file-manager/production.env"
    
    # Create production environment file
    cat > "$ENV_FILE" << EOF
# Production Environment Configuration
NODE_ENV=production
PORT=3000

# Database Configuration
DB_HOST=localhost
DB_PORT=5432
DB_USER=fm_admin
DB_PASSWORD=CHANGE_THIS_PASSWORD
DB_NAME=file_manager

# Security
JWT_SECRET=$(openssl rand -hex 32)
REFRESH_TOKEN_SECRET=$(openssl rand -hex 32)
SESSION_SECRET=$(openssl rand -hex 24)

# File Storage
UPLOAD_DIR=$APP_DIR/uploads
TEMP_DIR=$APP_DIR/uploads/temp
THUMBNAIL_DIR=$APP_DIR/uploads/thumbnails
BACKUP_DIR=$BACKUP_DIR
MAX_FILE_SIZE=1073741824
DEFAULT_USER_STORAGE_LIMIT=10737418240

# Rate Limiting
RATE_LIMIT_WINDOW_MS=900000
RATE_LIMIT_MAX_REQUESTS=100

# SSL
SSL_ENABLED=true

# Logging
LOG_LEVEL=warn
LOG_FILE=$LOG_DIR/app.log

# Backup
BACKUP_ENABLED=true
BACKUP_SCHEDULE=0 2 * * *
BACKUP_RETENTION_DAYS=30

# Features
FEATURE_FILE_VERSIONING=true
FEATURE_FILE_SHARING=true
FEATURE_PUBLIC_LINKS=true
FEATURE_BULK_OPERATIONS=true

# Performance
CLUSTER_MODE=true
PM2_INSTANCES=max
PM2_MAX_MEMORY_RESTART=1000M
EOF
    
    # Set secure permissions
    chmod 600 "$ENV_FILE"
    chown $APP_USER:$APP_USER "$ENV_FILE"
    
    # Create symlink in application directory
    sudo -u $APP_USER ln -sf "$ENV_FILE" "$APP_DIR/current/.env"
    
    print_status "Production environment configured"
    print_warning "Please update database credentials in: $ENV_FILE"
}

# Setup systemd service
setup_systemd_service() {
    print_info "Setting up systemd service..."
    
    cat > "$SYSTEMD_SERVICE_FILE" << EOF
[Unit]
Description=PostgreSQL File Manager
After=network.target postgresql.service
Wants=postgresql.service

[Service]
Type=forking
User=$APP_USER
WorkingDirectory=$APP_DIR/current
ExecStart=/usr/bin/pm2 start ecosystem.config.js --env production
ExecReload=/usr/bin/pm2 reload ecosystem.config.js --env production
ExecStop=/usr/bin/pm2 kill
PrivateTmp=true
NoNewPrivileges=true
ProtectSystem=strict
ProtectHome=true
ReadWritePaths=$APP_DIR $BACKUP_DIR $LOG_DIR /tmp

[Install]
WantedBy=multi-user.target
EOF
    
    # Create PM2 ecosystem file
    cat > "$APP_DIR/current/ecosystem.config.js" << EOF
module.exports = {
  apps: [{
    name: 'postgresql-file-manager',
    script: 'server/index.js',
    instances: process.env.PM2_INSTANCES || 'max',
    exec_mode: 'cluster',
    env: {
      NODE_ENV: 'development'
    },
    env_production: {
      NODE_ENV: 'production',
      PORT: 3000
    },
    max_memory_restart: '1000M',
    error_file: '$LOG_DIR/pm2-error.log',
    out_file: '$LOG_DIR/pm2-out.log',
    log_file: '$LOG_DIR/pm2-combined.log',
    time: true,
    autorestart: true,
    watch: false,
    max_restarts: 10,
    min_uptime: '10s'
  }]
};
EOF
    
    chown $APP_USER:$APP_USER "$APP_DIR/current/ecosystem.config.js"
    
    # Enable and start service
    systemctl daemon-reload
    systemctl enable postgresql-file-manager
    
    print_status "Systemd service configured"
}

# Setup Nginx reverse proxy
setup_nginx() {
    print_info "Setting up Nginx reverse proxy..."
    
    DOMAIN=${1:-localhost}
    
    cat > "/etc/nginx/sites-available/postgresql-file-manager" << EOF
# Rate limiting zones
limit_req_zone \$binary_remote_addr zone=login:10m rate=5r/m;
limit_req_zone \$binary_remote_addr zone=api:10m rate=60r/m;
limit_req_zone \$binary_remote_addr zone=upload:10m rate=10r/m;

# Upstream backend
upstream postgresql_file_manager {
    server 127.0.0.1:3000;
    keepalive 32;
}

server {
    listen 80;
    server_name $DOMAIN;
    
    # Security headers
    add_header X-Frame-Options DENY;
    add_header X-Content-Type-Options nosniff;
    add_header X-XSS-Protection "1; mode=block";
    add_header Referrer-Policy strict-origin-when-cross-origin;
    
    # File upload size
    client_max_body_size 1G;
    client_body_timeout 60s;
    client_header_timeout 60s;
    
    # Rate limiting for authentication endpoints
    location /api/auth {
        limit_req zone=login burst=10 nodelay;
        proxy_pass http://postgresql_file_manager;
        include proxy_params;
    }
    
    # Rate limiting for file upload endpoints
    location /api/files/upload {
        limit_req zone=upload burst=5 nodelay;
        proxy_pass http://postgresql_file_manager;
        include proxy_params;
        proxy_read_timeout 300s;
        proxy_send_timeout 300s;
    }
    
    # Rate limiting for API endpoints
    location /api/ {
        limit_req zone=api burst=20 nodelay;
        proxy_pass http://postgresql_file_manager;
        include proxy_params;
    }
    
    # Main application
    location / {
        proxy_pass http://postgresql_file_manager;
        include proxy_params;
    }
    
    # Health check endpoint (no rate limiting)
    location /health {
        proxy_pass http://postgresql_file_manager;
        include proxy_params;
        access_log off;
    }
    
    # Static files (if served by Nginx)
    location /static/ {
        root $APP_DIR/current/public;
        expires 1y;
        add_header Cache-Control "public, immutable";
        gzip_static on;
    }
    
    # Logs
    access_log $LOG_DIR/nginx-access.log;
    error_log $LOG_DIR/nginx-error.log;
}
EOF
    
    # Create proxy params if not exists
    if [ ! -f "/etc/nginx/proxy_params" ]; then
        cat > "/etc/nginx/proxy_params" << EOF
proxy_set_header Host \$http_host;
proxy_set_header X-Real-IP \$remote_addr;
proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
proxy_set_header X-Forwarded-Proto \$scheme;
proxy_buffering off;
EOF
    fi
    
    # Enable site
    ln -sf "/etc/nginx/sites-available/postgresql-file-manager" "/etc/nginx/sites-enabled/"
    
    # Remove default site if exists
    rm -f "/etc/nginx/sites-enabled/default"
    
    # Test Nginx configuration
    nginx -t
    
    print_status "Nginx configured"
}

# Setup SSL with Let's Encrypt
setup_ssl() {
    local DOMAIN=$1
    
    if [ -z "$DOMAIN" ] || [ "$DOMAIN" = "localhost" ]; then
        print_warning "Skipping SSL setup (no valid domain provided)"
        return
    fi
    
    print_info "Setting up SSL with Let's Encrypt for domain: $DOMAIN"
    
    # Obtain SSL certificate
    certbot --nginx -d "$DOMAIN" --non-interactive --agree-tos --email "admin@$DOMAIN"
    
    if [ $? -eq 0 ]; then
        print_status "SSL certificate obtained and configured"
        
        # Setup auto-renewal
        echo "0 12 * * * /usr/bin/certbot renew --quiet" | crontab -
        print_status "SSL auto-renewal configured"
    else
        print_warning "SSL certificate setup failed"
    fi
}

# Setup firewall
setup_firewall() {
    print_info "Setting up firewall..."
    
    # Reset UFW to defaults
    ufw --force reset
    
    # Default policies
    ufw default deny incoming
    ufw default allow outgoing
    
    # Allow SSH
    ufw allow ssh
    
    # Allow HTTP and HTTPS
    ufw allow 80/tcp
    ufw allow 443/tcp
    
    # Allow PostgreSQL (only from localhost by default)
    ufw allow from 127.0.0.1 to any port 5432
    
    # Enable firewall
    ufw --force enable
    
    print_status "Firewall configured"
}

# Setup fail2ban
setup_fail2ban() {
    print_info "Setting up fail2ban..."
    
    # Create jail for the application
    cat > "/etc/fail2ban/jail.local" << EOF
[DEFAULT]
bantime = 3600
findtime = 600
maxretry = 5

[sshd]
enabled = true

[nginx-http-auth]
enabled = true

[nginx-limit-req]
enabled = true
filter = nginx-limit-req
logpath = $LOG_DIR/nginx-error.log
maxretry = 10

[postgresql-file-manager]
enabled = true
filter = postgresql-file-manager
logpath = $LOG_DIR/app.log
maxretry = 5
bantime = 1800
EOF
    
    # Create filter for the application
    cat > "/etc/fail2ban/filter.d/postgresql-file-manager.conf" << EOF
[Definition]
failregex = ^.*Failed login attempt.*IP: <HOST>.*$
            ^.*Rate limit exceeded.*IP: <HOST>.*$
            ^.*Suspicious activity.*IP: <HOST>.*$
ignoreregex =
EOF
    
    # Restart fail2ban
    systemctl enable fail2ban
    systemctl restart fail2ban
    
    print_status "Fail2ban configured"
}

# Setup log rotation
setup_log_rotation() {
    print_info "Setting up log rotation..."
    
    cat > "/etc/logrotate.d/postgresql-file-manager" << EOF
$LOG_DIR/*.log {
    daily
    missingok
    rotate 30
    compress
    delaycompress
    notifempty
    create 644 $APP_USER $APP_USER
    postrotate
        systemctl reload nginx > /dev/null 2>&1 || true
        sudo -u $APP_USER pm2 reloadLogs > /dev/null 2>&1 || true
    endscript
}
EOF
    
    print_status "Log rotation configured"
}

# Setup monitoring
setup_monitoring() {
    print_info "Setting up basic monitoring..."
    
    # Create monitoring script
    cat > "/usr/local/bin/filemanager-monitor.sh" << EOF
#!/bin/bash

# Basic monitoring script for PostgreSQL File Manager

LOG_FILE="$LOG_DIR/monitor.log"
APP_URL="http://localhost:3000/health"

# Check if application is responding
if curl -f -s "\$APP_URL" > /dev/null; then
    echo "\$(date): Application is healthy" >> "\$LOG_FILE"
else
    echo "\$(date): Application health check failed" >> "\$LOG_FILE"
    systemctl restart postgresql-file-manager
fi

# Check disk space
DISK_USAGE=\$(df $APP_DIR | tail -1 | awk '{print \$5}' | sed 's/%//')
if [ "\$DISK_USAGE" -gt 85 ]; then
    echo "\$(date): Warning - Disk usage is at \${DISK_USAGE}%" >> "\$LOG_FILE"
fi

# Check PostgreSQL connection
if sudo -u $APP_USER pg_isready -h localhost > /dev/null 2>&1; then
    echo "\$(date): PostgreSQL is accessible" >> "\$LOG_FILE"
else
    echo "\$(date): PostgreSQL connection failed" >> "\$LOG_FILE"
fi
EOF
    
    chmod +x "/usr/local/bin/filemanager-monitor.sh"
    
    # Add to crontab
    echo "*/5 * * * * /usr/local/bin/filemanager-monitor.sh" | crontab -
    
    print_status "Basic monitoring configured"
}

# Start services
start_services() {
    print_info "Starting services..."
    
    # Start and enable PostgreSQL if not running
    systemctl enable postgresql
    systemctl start postgresql
    
    # Start Nginx
    systemctl enable nginx
    systemctl restart nginx
    
    # Start the application
    systemctl start postgresql-file-manager
    
    # Check service status
    sleep 5
    
    if systemctl is-active --quiet postgresql-file-manager; then
        print_status "Application service is running"
    else
        print_error "Application service failed to start"
        systemctl status postgresql-file-manager
        exit 1
    fi
    
    if systemctl is-active --quiet nginx; then
        print_status "Nginx is running"
    else
        print_error "Nginx failed to start"
        systemctl status nginx
        exit 1
    fi
}

# Main deployment function
main() {
    local DOMAIN=$1
    
    echo -e "${BLUE}🚀 PostgreSQL File Manager - Production Deployment${NC}"
    echo "=================================================="
    echo
    
    print_info "Starting production deployment..."
    
    # Check prerequisites
    check_root
    
    # Install system dependencies
    install_system_dependencies
    install_nodejs
    
    # Setup application
    create_app_user
    setup_directories
    deploy_application
    install_app_dependencies
    setup_production_env
    
    # Setup services
    setup_systemd_service
    setup_nginx "$DOMAIN"
    
    # Setup security
    setup_firewall
    setup_fail2ban
    
    # Setup maintenance
    setup_log_rotation
    setup_monitoring
    
    # Start everything
    start_services
    
    # Setup SSL if domain provided
    if [ -n "$DOMAIN" ] && [ "$DOMAIN" != "localhost" ]; then
        setup_ssl "$DOMAIN"
        systemctl reload nginx
    fi
    
    echo
    print_status "Deployment completed successfully!"
    echo
    print_info "Application Details:"
    echo "  - Application Directory: $APP_DIR/current"
    echo "  - Environment Config: /etc/postgresql-file-manager/production.env"
    echo "  - Log Directory: $LOG_DIR"
    echo "  - Backup Directory: $BACKUP_DIR"
    echo "  - Service: postgresql-file-manager"
    echo
    print_info "Useful Commands:"
    echo "  - Check status: systemctl status postgresql-file-manager"
    echo "  - View logs: journalctl -u postgresql-file-manager -f"
    echo "  - PM2 status: sudo -u $APP_USER pm2 status"
    echo "  - Nginx config test: nginx -t"
    echo
    print_warning "Important Next Steps:"
    echo "1. Update database credentials in: /etc/postgresql-file-manager/production.env"
    echo "2. Run database setup: cd $APP_DIR/current && sudo -u $APP_USER node scripts/db-migrate.js"
    echo "3. Create admin user: cd $APP_DIR/current && sudo -u $APP_USER node scripts/create-admin.js"
    echo "4. Test the application: curl http://$DOMAIN/health"
    
    if [ -n "$DOMAIN" ] && [ "$DOMAIN" != "localhost" ]; then
        echo "5. Access your application: https://$DOMAIN"
    else
        echo "5. Access your application: http://localhost"
    fi
}

# Run main function with domain parameter
main "$1"
