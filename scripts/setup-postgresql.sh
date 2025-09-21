#!/bin/bash

# PostgreSQL File Management System - Setup Script
# This script sets up PostgreSQL database and initial configuration

set -e

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Default values
DB_NAME=${DB_NAME:-file_manager}
DB_USER=${DB_USER:-fm_admin}
DB_PASSWORD=${DB_PASSWORD:-securepassword123}
DB_HOST=${DB_HOST:-localhost}
DB_PORT=${DB_PORT:-5432}

echo -e "${BLUE}🐘 PostgreSQL File Management System Setup${NC}"
echo "==========================================="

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

# Check if PostgreSQL is installed
check_postgresql() {
    print_info "Checking PostgreSQL installation..."
    
    if command -v psql &> /dev/null; then
        print_status "PostgreSQL client found"
        psql --version
    else
        print_error "PostgreSQL client not found. Please install PostgreSQL first."
        exit 1
    fi
    
    if command -v pg_isready &> /dev/null; then
        print_status "PostgreSQL utilities found"
    else
        print_error "PostgreSQL utilities not found. Please install postgresql-client-common."
        exit 1
    fi
}

# Check if PostgreSQL server is running
check_postgresql_server() {
    print_info "Checking PostgreSQL server..."
    
    if pg_isready -h $DB_HOST -p $DB_PORT &> /dev/null; then
        print_status "PostgreSQL server is running on $DB_HOST:$DB_PORT"
    else
        print_error "PostgreSQL server is not running or not accessible on $DB_HOST:$DB_PORT"
        print_info "Please start PostgreSQL server first:"
        echo "  sudo systemctl start postgresql"
        echo "  # or"
        echo "  sudo service postgresql start"
        exit 1
    fi
}

# Create database and user
setup_database() {
    print_info "Setting up database and user..."
    
    # Check if running as postgres user or with sudo access
    if [[ $EUID -eq 0 ]] || [[ $(whoami) == "postgres" ]]; then
        PSQL_CMD="psql"
    else
        PSQL_CMD="sudo -u postgres psql"
    fi
    
    # Create database
    print_info "Creating database: $DB_NAME"
    $PSQL_CMD -c "CREATE DATABASE $DB_NAME;" 2>/dev/null || {
        print_warning "Database $DB_NAME might already exist"
    }
    
    # Create user
    print_info "Creating user: $DB_USER"
    $PSQL_CMD -c "CREATE USER $DB_USER WITH PASSWORD '$DB_PASSWORD';" 2>/dev/null || {
        print_warning "User $DB_USER might already exist"
        $PSQL_CMD -c "ALTER USER $DB_USER WITH PASSWORD '$DB_PASSWORD';"
    }
    
    # Grant privileges
    print_info "Granting privileges to $DB_USER on $DB_NAME"
    $PSQL_CMD -c "GRANT ALL PRIVILEGES ON DATABASE $DB_NAME TO $DB_USER;"
    $PSQL_CMD -c "ALTER USER $DB_USER CREATEDB;" # Allow user to create test databases
    
    print_status "Database setup completed"
}

# Install required extensions
setup_extensions() {
    print_info "Installing required PostgreSQL extensions..."
    
    PGPASSWORD=$DB_PASSWORD psql -h $DB_HOST -p $DB_PORT -U $DB_USER -d $DB_NAME << EOF
-- Install required extensions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Check installed extensions
SELECT extname, extversion FROM pg_extension WHERE extname IN ('uuid-ossp', 'pgcrypto');
EOF
    
    if [ $? -eq 0 ]; then
        print_status "Extensions installed successfully"
    else
        print_error "Failed to install extensions"
        exit 1
    fi
}

# Run database schema
setup_schema() {
    print_info "Setting up database schema..."
    
    if [ -f "database/postgresql-schema.sql" ]; then
        PGPASSWORD=$DB_PASSWORD psql -h $DB_HOST -p $DB_PORT -U $DB_USER -d $DB_NAME -f database/postgresql-schema.sql
        
        if [ $? -eq 0 ]; then
            print_status "Database schema created successfully"
        else
            print_error "Failed to create database schema"
            exit 1
        fi
    else
        print_error "Schema file not found: database/postgresql-schema.sql"
        print_info "Please make sure you're running this script from the project root directory"
        exit 1
    fi
}

# Create necessary directories
setup_directories() {
    print_info "Creating application directories..."
    
    directories=(
        "uploads"
        "uploads/temp"
        "uploads/thumbnails"
        "backups"
        "logs"
    )
    
    for dir in "${directories[@]}"; do
        if [ ! -d "$dir" ]; then
            mkdir -p "$dir"
            print_status "Created directory: $dir"
        else
            print_info "Directory already exists: $dir"
        fi
    done
    
    # Set proper permissions
    chmod 755 uploads
    chmod 755 uploads/temp
    chmod 755 uploads/thumbnails
    chmod 755 backups
    chmod 755 logs
    
    print_status "Directory setup completed"
}

# Install Node.js dependencies
install_dependencies() {
    print_info "Installing Node.js dependencies..."
    
    if [ -f "package.json" ]; then
        if command -v npm &> /dev/null; then
            npm install
            print_status "Dependencies installed successfully"
        elif command -v yarn &> /dev/null; then
            yarn install
            print_status "Dependencies installed successfully (yarn)"
        else
            print_error "Neither npm nor yarn found. Please install Node.js and npm/yarn first."
            exit 1
        fi
    else
        print_error "package.json not found. Please run this script from the project root directory."
        exit 1
    fi
}

# Create environment file
create_env_file() {
    print_info "Setting up environment configuration..."
    
    if [ ! -f ".env" ]; then
        if [ -f ".env.example" ]; then
            cp .env.example .env
            
            # Update database configuration in .env
            if [[ "$OSTYPE" == "darwin"* ]]; then
                # macOS
                sed -i '' "s/DB_HOST=.*/DB_HOST=$DB_HOST/" .env
                sed -i '' "s/DB_PORT=.*/DB_PORT=$DB_PORT/" .env
                sed -i '' "s/DB_USER=.*/DB_USER=$DB_USER/" .env
                sed -i '' "s/DB_PASSWORD=.*/DB_PASSWORD=$DB_PASSWORD/" .env
                sed -i '' "s/DB_NAME=.*/DB_NAME=$DB_NAME/" .env
            else
                # Linux
                sed -i "s/DB_HOST=.*/DB_HOST=$DB_HOST/" .env
                sed -i "s/DB_PORT=.*/DB_PORT=$DB_PORT/" .env
                sed -i "s/DB_USER=.*/DB_USER=$DB_USER/" .env
                sed -i "s/DB_PASSWORD=.*/DB_PASSWORD=$DB_PASSWORD/" .env
                sed -i "s/DB_NAME=.*/DB_NAME=$DB_NAME/" .env
            fi
            
            print_status "Environment file created from template"
            print_warning "Please review and update .env file with your specific configuration"
        else
            print_error ".env.example not found. Cannot create environment file."
            exit 1
        fi
    else
        print_info ".env file already exists"
    fi
}

# Test database connection
test_connection() {
    print_info "Testing database connection..."
    
    PGPASSWORD=$DB_PASSWORD psql -h $DB_HOST -p $DB_PORT -U $DB_USER -d $DB_NAME -c "SELECT version();" > /dev/null 2>&1
    
    if [ $? -eq 0 ]; then
        print_status "Database connection successful"
        
        # Get PostgreSQL version
        PG_VERSION=$(PGPASSWORD=$DB_PASSWORD psql -h $DB_HOST -p $DB_PORT -U $DB_USER -d $DB_NAME -t -c "SELECT version();" | head -n1 | awk '{print $2}')
        print_info "PostgreSQL version: $PG_VERSION"
        
        # Check table count
        TABLE_COUNT=$(PGPASSWORD=$DB_PASSWORD psql -h $DB_HOST -p $DB_PORT -U $DB_USER -d $DB_NAME -t -c "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = 'public';" | tr -d ' ')
        print_info "Tables created: $TABLE_COUNT"
        
    else
        print_error "Database connection failed"
        exit 1
    fi
}

# Generate JWT secret if not set
generate_secrets() {
    print_info "Checking JWT secrets..."
    
    if [ -f ".env" ]; then
        # Check if JWT_SECRET is set to default value
        if grep -q "JWT_SECRET=your_super_secret_jwt_key_change_in_production" .env; then
            JWT_SECRET=$(openssl rand -hex 32)
            REFRESH_TOKEN_SECRET=$(openssl rand -hex 32)
            SESSION_SECRET=$(openssl rand -hex 24)
            
            if [[ "$OSTYPE" == "darwin"* ]]; then
                sed -i '' "s/JWT_SECRET=.*/JWT_SECRET=$JWT_SECRET/" .env
                sed -i '' "s/REFRESH_TOKEN_SECRET=.*/REFRESH_TOKEN_SECRET=$REFRESH_TOKEN_SECRET/" .env
                sed -i '' "s/SESSION_SECRET=.*/SESSION_SECRET=$SESSION_SECRET/" .env
            else
                sed -i "s/JWT_SECRET=.*/JWT_SECRET=$JWT_SECRET/" .env
                sed -i "s/REFRESH_TOKEN_SECRET=.*/REFRESH_TOKEN_SECRET=$REFRESH_TOKEN_SECRET/" .env
                sed -i "s/SESSION_SECRET=.*/SESSION_SECRET=$SESSION_SECRET/" .env
            fi
            
            print_status "Generated secure JWT and session secrets"
        else
            print_info "JWT secrets already configured"
        fi
    fi
}

# Main setup function
main() {
    echo
    print_info "Starting PostgreSQL File Management System setup..."
    echo
    
    # Parse command line arguments
    while [[ $# -gt 0 ]]; do
        case $1 in
            --db-name)
                DB_NAME="$2"
                shift 2
                ;;
            --db-user)
                DB_USER="$2"
                shift 2
                ;;
            --db-password)
                DB_PASSWORD="$2"
                shift 2
                ;;
            --db-host)
                DB_HOST="$2"
                shift 2
                ;;
            --db-port)
                DB_PORT="$2"
                shift 2
                ;;
            --skip-db)
                SKIP_DB=true
                shift
                ;;
            --help)
                echo "Usage: $0 [options]"
                echo "Options:"
                echo "  --db-name NAME      Database name (default: file_manager)"
                echo "  --db-user USER      Database user (default: fm_admin)"
                echo "  --db-password PASS  Database password (default: securepassword123)"
                echo "  --db-host HOST      Database host (default: localhost)"
                echo "  --db-port PORT      Database port (default: 5432)"
                echo "  --skip-db           Skip database setup"
                echo "  --help              Show this help message"
                exit 0
                ;;
            *)
                print_error "Unknown option: $1"
                exit 1
                ;;
        esac
    done
    
    # Run setup steps
    check_postgresql
    
    if [ "$SKIP_DB" != "true" ]; then
        check_postgresql_server
        setup_database
        setup_extensions
        setup_schema
        test_connection
    else
        print_warning "Skipping database setup as requested"
    fi
    
    setup_directories
    create_env_file
    generate_secrets
    install_dependencies
    
    echo
    print_status "Setup completed successfully!"
    echo
    print_info "Next steps:"
    echo "1. Review and update the .env file with your specific configuration"
    echo "2. Start the application with: npm run dev"
    echo "3. Access the application at: http://localhost:5000"
    echo
    print_info "Database connection details:"
    echo "  Host: $DB_HOST"
    echo "  Port: $DB_PORT"
    echo "  Database: $DB_NAME"
    echo "  User: $DB_USER"
    echo
    print_warning "Important: Change the default passwords in production!"
}

# Run main function
main "$@"
