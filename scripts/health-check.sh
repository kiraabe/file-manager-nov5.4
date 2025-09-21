#!/bin/bash

# PostgreSQL File Manager - Health Check Script
# This script performs comprehensive health checks for the application

set -e

# Configuration
APP_PORT=${PORT:-3000}
APP_HOST=${HOST:-localhost}
DB_HOST=${DB_HOST:-localhost}
DB_PORT=${DB_PORT:-5432}
DB_USER=${DB_USER:-fm_admin}
DB_NAME=${DB_NAME:-file_manager}
REDIS_HOST=${REDIS_HOST:-localhost}
REDIS_PORT=${REDIS_PORT:-6379}

# Health check timeout
TIMEOUT=10

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# Function to print colored output
print_ok() {
    echo -e "${GREEN}✅ $1${NC}"
}

print_warning() {
    echo -e "${YELLOW}⚠️  $1${NC}"
}

print_error() {
    echo -e "${RED}❌ $1${NC}"
}

# Check if command exists
command_exists() {
    command -v "$1" >/dev/null 2>&1
}

# Check HTTP endpoint
check_http() {
    local url=$1
    local expected_status=${2:-200}
    local timeout=${3:-$TIMEOUT}
    
    if command_exists curl; then
        response=$(curl -s -o /dev/null -w "%{http_code}" --max-time $timeout "$url" 2>/dev/null)
        if [ "$response" = "$expected_status" ]; then
            return 0
        else
            return 1
        fi
    elif command_exists wget; then
        wget -q --timeout=$timeout --tries=1 --spider "$url" >/dev/null 2>&1
        return $?
    else
        print_error "Neither curl nor wget available for HTTP checks"
        return 1
    fi
}

# Check PostgreSQL connection
check_postgres() {
    if command_exists pg_isready; then
        if pg_isready -h "$DB_HOST" -p "$DB_PORT" -U "$DB_USER" -d "$DB_NAME" -t $TIMEOUT >/dev/null 2>&1; then
            return 0
        else
            return 1
        fi
    else
        # Fallback using psql if pg_isready not available
        if command_exists psql; then
            PGPASSWORD="${DB_PASSWORD}" psql -h "$DB_HOST" -p "$DB_PORT" -U "$DB_USER" -d "$DB_NAME" -c "SELECT 1;" >/dev/null 2>&1
            return $?
        else
            print_error "PostgreSQL client tools not available"
            return 1
        fi
    fi
}

# Check Redis connection
check_redis() {
    if [ "$REDIS_ENABLED" = "true" ] || [ "$REDIS_ENABLED" = "1" ]; then
        if command_exists redis-cli; then
            redis-cli -h "$REDIS_HOST" -p "$REDIS_PORT" ping >/dev/null 2>&1
            return $?
        else
            # Fallback using nc (netcat)
            if command_exists nc; then
                echo "PING" | nc -w $TIMEOUT "$REDIS_HOST" "$REDIS_PORT" | grep -q "PONG"
                return $?
            else
                print_warning "Redis client tools not available for health check"
                return 0  # Don't fail if Redis is optional
            fi
        fi
    else
        return 0  # Redis is disabled, consider healthy
    fi
}

# Check disk space
check_disk_space() {
    local threshold=${DISK_SPACE_THRESHOLD:-85}
    local upload_dir=${UPLOAD_DIR:-./uploads}
    
    if [ -d "$upload_dir" ]; then
        local usage=$(df "$upload_dir" | tail -1 | awk '{print $5}' | sed 's/%//')
        if [ "$usage" -lt "$threshold" ]; then
            return 0
        else
            print_warning "Disk usage is at ${usage}% (threshold: ${threshold}%)"
            return 1
        fi
    else
        print_warning "Upload directory $upload_dir not found"
        return 1
    fi
}

# Check memory usage
check_memory() {
    local threshold=${MEMORY_THRESHOLD:-90}
    
    if command_exists free; then
        local usage=$(free | grep Mem | awk '{printf "%.0f", $3/$2 * 100.0}')
        if [ "$usage" -lt "$threshold" ]; then
            return 0
        else
            print_warning "Memory usage is at ${usage}% (threshold: ${threshold}%)"
            return 1
        fi
    else
        # Fallback for systems without 'free' command
        return 0
    fi
}

# Check application process
check_process() {
    if command_exists pgrep; then
        if pgrep -f "node.*server" >/dev/null 2>&1; then
            return 0
        else
            return 1
        fi
    elif command_exists ps; then
        if ps aux | grep -v grep | grep -q "node.*server"; then
            return 0
        else
            return 1
        fi
    else
        print_warning "Cannot check process status"
        return 0
    fi
}

# Main health check function
main_health_check() {
    local exit_code=0
    local checks_passed=0
    local total_checks=0
    
    echo "🏥 PostgreSQL File Manager Health Check"
    echo "======================================"
    
    # Application HTTP health check
    echo "Checking application HTTP endpoint..."
    total_checks=$((total_checks + 1))
    if check_http "http://$APP_HOST:$APP_PORT/health"; then
        print_ok "Application HTTP endpoint is responding"
        checks_passed=$((checks_passed + 1))
    else
        print_error "Application HTTP endpoint is not responding"
        exit_code=1
    fi
    
    # Database connection check
    echo "Checking PostgreSQL connection..."
    total_checks=$((total_checks + 1))
    if check_postgres; then
        print_ok "PostgreSQL is accessible"
        checks_passed=$((checks_passed + 1))
    else
        print_error "PostgreSQL is not accessible"
        exit_code=1
    fi
    
    # Redis connection check (if enabled)
    if [ "$REDIS_ENABLED" = "true" ] || [ "$REDIS_ENABLED" = "1" ]; then
        echo "Checking Redis connection..."
        total_checks=$((total_checks + 1))
        if check_redis; then
            print_ok "Redis is accessible"
            checks_passed=$((checks_passed + 1))
        else
            print_error "Redis is not accessible"
            exit_code=1
        fi
    fi
    
    # Process check
    echo "Checking application process..."
    total_checks=$((total_checks + 1))
    if check_process; then
        print_ok "Application process is running"
        checks_passed=$((checks_passed + 1))
    else
        print_error "Application process is not running"
        exit_code=1
    fi
    
    # Disk space check
    echo "Checking disk space..."
    total_checks=$((total_checks + 1))
    if check_disk_space; then
        print_ok "Disk space is adequate"
        checks_passed=$((checks_passed + 1))
    else
        print_warning "Disk space is running low"
        # Don't fail on disk space warning
        checks_passed=$((checks_passed + 1))
    fi
    
    # Memory check
    echo "Checking memory usage..."
    total_checks=$((total_checks + 1))
    if check_memory; then
        print_ok "Memory usage is normal"
        checks_passed=$((checks_passed + 1))
    else
        print_warning "Memory usage is high"
        # Don't fail on memory warning
        checks_passed=$((checks_passed + 1))
    fi
    
    # Summary
    echo
    echo "Health Check Summary:"
    echo "  Checks passed: $checks_passed/$total_checks"
    
    if [ $exit_code -eq 0 ]; then
        print_ok "Overall health: HEALTHY"
    else
        print_error "Overall health: UNHEALTHY"
    fi
    
    # Additional diagnostic information
    if [ "$VERBOSE" = "true" ] || [ "$1" = "--verbose" ]; then
        echo
        echo "Diagnostic Information:"
        echo "  Application URL: http://$APP_HOST:$APP_PORT"
        echo "  Database: $DB_USER@$DB_HOST:$DB_PORT/$DB_NAME"
        if [ "$REDIS_ENABLED" = "true" ]; then
            echo "  Redis: $REDIS_HOST:$REDIS_PORT"
        fi
        
        # Show uptime if available
        if command_exists uptime; then
            echo "  System uptime: $(uptime)"
        fi
        
        # Show load average if available
        if [ -f /proc/loadavg ]; then
            echo "  Load average: $(cat /proc/loadavg)"
        fi
    fi
    
    return $exit_code
}

# Simple health check for Docker/containers
simple_health_check() {
    # Just check if the application is responding
    if check_http "http://$APP_HOST:$APP_PORT/health"; then
        echo "healthy"
        exit 0
    else
        echo "unhealthy"
        exit 1
    fi
}

# Parse command line arguments
case "${1:-}" in
    --simple)
        simple_health_check
        ;;
    --verbose)
        VERBOSE=true
        main_health_check "$@"
        ;;
    --help)
        echo "Usage: $0 [OPTIONS]"
        echo ""
        echo "Options:"
        echo "  --simple    Simple health check (for containers)"
        echo "  --verbose   Verbose output with diagnostic information"
        echo "  --help      Show this help message"
        echo ""
        echo "Environment Variables:"
        echo "  APP_HOST                 Application host (default: localhost)"
        echo "  APP_PORT                 Application port (default: 3000)"
        echo "  DB_HOST                  Database host (default: localhost)"
        echo "  DB_PORT                  Database port (default: 5432)"
        echo "  DB_USER                  Database user (default: fm_admin)"
        echo "  DB_NAME                  Database name (default: file_manager)"
        echo "  REDIS_HOST              Redis host (default: localhost)"
        echo "  REDIS_PORT              Redis port (default: 6379)"
        echo "  REDIS_ENABLED           Enable Redis checks (default: false)"
        echo "  DISK_SPACE_THRESHOLD    Disk space warning threshold % (default: 85)"
        echo "  MEMORY_THRESHOLD        Memory usage warning threshold % (default: 90)"
        exit 0
        ;;
    *)
        main_health_check "$@"
        ;;
esac
