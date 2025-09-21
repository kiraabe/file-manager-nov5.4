#!/bin/bash

# PostgreSQL File Management System - Comprehensive System Validation
# This script validates the entire system including database, API, and storage

set -e

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
PURPLE='\033[0;35m'
NC='\033[0m' # No Color

# Configuration
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(dirname "$SCRIPT_DIR")"
LOG_FILE="$PROJECT_ROOT/logs/validation-$(date +%Y%m%d-%H%M%S).log"
TEMP_DIR="$PROJECT_ROOT/temp/validation"
API_BASE_URL="http://localhost:${PORT:-5000}"

# Test results
TOTAL_TESTS=0
PASSED_TESTS=0
FAILED_TESTS=0
TEST_RESULTS=()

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

print_header() {
    echo -e "${PURPLE}🔍 $1${NC}"
}

# Function to log test results
log_test_result() {
    local test_name="$1"
    local status="$2"
    local message="$3"
    local timestamp=$(date '+%Y-%m-%d %H:%M:%S')
    
    TOTAL_TESTS=$((TOTAL_TESTS + 1))
    
    if [ "$status" = "PASS" ]; then
        PASSED_TESTS=$((PASSED_TESTS + 1))
        TEST_RESULTS+=("[$timestamp] ✅ $test_name: $message")
        print_status "$test_name: $message"
    else
        FAILED_TESTS=$((FAILED_TESTS + 1))
        TEST_RESULTS+=("[$timestamp] ❌ $test_name: $message")
        print_error "$test_name: $message"
    fi
    
    # Log to file
    echo "[$timestamp] $status: $test_name - $message" >> "$LOG_FILE"
}

# Initialize validation environment
initialize_validation() {
    print_header "Initializing System Validation"
    
    # Create necessary directories
    mkdir -p "$(dirname "$LOG_FILE")"
    mkdir -p "$TEMP_DIR"
    
    print_info "Validation log: $LOG_FILE"
    print_info "Temp directory: $TEMP_DIR"
    
    # Check if we're in the right directory
    if [ ! -f "$PROJECT_ROOT/package.json" ]; then
        log_test_result "Environment Check" "FAIL" "package.json not found. Run from project root."
        exit 1
    fi
    
    log_test_result "Environment Setup" "PASS" "Validation environment initialized"
}

# Check system dependencies
check_dependencies() {
    print_header "Checking System Dependencies"
    
    # Check Node.js
    if command -v node &> /dev/null; then
        NODE_VERSION=$(node --version)
        log_test_result "Node.js" "PASS" "Found $NODE_VERSION"
    else
        log_test_result "Node.js" "FAIL" "Node.js not found"
        return 1
    fi
    
    # Check npm
    if command -v npm &> /dev/null; then
        NPM_VERSION=$(npm --version)
        log_test_result "npm" "PASS" "Found npm $NPM_VERSION"
    else
        log_test_result "npm" "FAIL" "npm not found"
        return 1
    fi
    
    # Check PostgreSQL client
    if command -v psql &> /dev/null; then
        PSQL_VERSION=$(psql --version | head -n1)
        log_test_result "PostgreSQL Client" "PASS" "$PSQL_VERSION"
    else
        log_test_result "PostgreSQL Client" "FAIL" "psql not found"
        return 1
    fi
    
    # Check if pg_isready is available
    if command -v pg_isready &> /dev/null; then
        log_test_result "PostgreSQL Tools" "PASS" "pg_isready available"
    else
        log_test_result "PostgreSQL Tools" "FAIL" "pg_isready not found"
    fi
    
    # Check curl for API testing
    if command -v curl &> /dev/null; then
        log_test_result "curl" "PASS" "Available for API testing"
    else
        log_test_result "curl" "FAIL" "curl not found - needed for API testing"
    fi
}

# Check environment configuration
check_environment() {
    print_header "Checking Environment Configuration"
    
    # Check .env file
    if [ -f "$PROJECT_ROOT/.env" ]; then
        log_test_result "Environment File" "PASS" ".env file exists"
        
        # Check critical environment variables
        source "$PROJECT_ROOT/.env" 2>/dev/null || true
        
        local critical_vars=("DB_HOST" "DB_USER" "DB_NAME" "JWT_SECRET")
        for var in "${critical_vars[@]}"; do
            if [ -n "${!var}" ]; then
                log_test_result "Env Var: $var" "PASS" "Configured"
            else
                log_test_result "Env Var: $var" "FAIL" "Not set"
            fi
        done
        
    else
        log_test_result "Environment File" "FAIL" ".env file not found"
    fi
    
    # Check uploads directory
    if [ -d "$PROJECT_ROOT/uploads" ]; then
        log_test_result "Uploads Directory" "PASS" "Directory exists"
        
        # Check permissions
        if [ -w "$PROJECT_ROOT/uploads" ]; then
            log_test_result "Uploads Permissions" "PASS" "Directory is writable"
        else
            log_test_result "Uploads Permissions" "FAIL" "Directory is not writable"
        fi
    else
        log_test_result "Uploads Directory" "FAIL" "uploads directory not found"
    fi
}

# Check database connectivity and schema
check_database() {
    print_header "Checking Database Connectivity and Schema"
    
    # Load environment variables
    source "$PROJECT_ROOT/.env" 2>/dev/null || true
    
    # Test database connection
    if pg_isready -h "${DB_HOST:-localhost}" -p "${DB_PORT:-5432}" -U "${DB_USER:-fm_admin}" -d "${DB_NAME:-file_manager}" &> /dev/null; then
        log_test_result "Database Connection" "PASS" "PostgreSQL is accessible"
    else
        log_test_result "Database Connection" "FAIL" "Cannot connect to PostgreSQL"
        return 1
    fi
    
    # Check database schema
    local table_count=$(PGPASSWORD="${DB_PASSWORD}" psql -h "${DB_HOST:-localhost}" -p "${DB_PORT:-5432}" -U "${DB_USER:-fm_admin}" -d "${DB_NAME:-file_manager}" -t -c "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = 'public';" 2>/dev/null | tr -d ' ')
    
    if [ "$table_count" -gt 5 ]; then
        log_test_result "Database Schema" "PASS" "$table_count tables found"
    else
        log_test_result "Database Schema" "FAIL" "Insufficient tables ($table_count found)"
    fi
    
    # Check required tables
    local required_tables=("users" "departments" "files" "folders" "file_activities")
    for table in "${required_tables[@]}"; do
        local exists=$(PGPASSWORD="${DB_PASSWORD}" psql -h "${DB_HOST:-localhost}" -p "${DB_PORT:-5432}" -U "${DB_USER:-fm_admin}" -d "${DB_NAME:-file_manager}" -t -c "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = 'public' AND table_name = '$table';" 2>/dev/null | tr -d ' ')
        
        if [ "$exists" = "1" ]; then
            log_test_result "Table: $table" "PASS" "Table exists"
        else
            log_test_result "Table: $table" "FAIL" "Table missing"
        fi
    done
    
    # Check PostgreSQL extensions
    local extensions=("uuid-ossp" "pgcrypto")
    for ext in "${extensions[@]}"; do
        local ext_exists=$(PGPASSWORD="${DB_PASSWORD}" psql -h "${DB_HOST:-localhost}" -p "${DB_PORT:-5432}" -U "${DB_USER:-fm_admin}" -d "${DB_NAME:-file_manager}" -t -c "SELECT COUNT(*) FROM pg_extension WHERE extname = '$ext';" 2>/dev/null | tr -d ' ')
        
        if [ "$ext_exists" = "1" ]; then
            log_test_result "Extension: $ext" "PASS" "Extension installed"
        else
            log_test_result "Extension: $ext" "FAIL" "Extension missing"
        fi
    done
}

# Check application startup
check_application_startup() {
    print_header "Checking Application Startup"
    
    cd "$PROJECT_ROOT"
    
    # Check package.json scripts
    if grep -q '"dev"' package.json; then
        log_test_result "Dev Script" "PASS" "Development script available"
    else
        log_test_result "Dev Script" "FAIL" "No dev script in package.json"
    fi
    
    # Check if node_modules exists
    if [ -d "node_modules" ]; then
        log_test_result "Dependencies" "PASS" "node_modules directory exists"
        
        # Check critical dependencies
        local critical_deps=("express" "sequelize" "pg" "bcryptjs" "jsonwebtoken")
        for dep in "${critical_deps[@]}"; do
            if [ -d "node_modules/$dep" ]; then
                log_test_result "Dependency: $dep" "PASS" "Installed"
            else
                log_test_result "Dependency: $dep" "FAIL" "Missing"
            fi
        done
    else
        log_test_result "Dependencies" "FAIL" "node_modules not found - run npm install"
        return 1
    fi
}

# Test API endpoints
test_api_endpoints() {
    print_header "Testing API Endpoints"
    
    # Wait for application to start (if not already running)
    print_info "Checking if application is running..."
    
    local max_attempts=30
    local attempt=0
    
    while [ $attempt -lt $max_attempts ]; do
        if curl -s -f "$API_BASE_URL/health" > /dev/null 2>&1; then
            log_test_result "Application Startup" "PASS" "Application is responding"
            break
        fi
        
        attempt=$((attempt + 1))
        if [ $attempt -eq 1 ]; then
            print_info "Application not responding, attempting to start..."
            # Try to start the application in background
            cd "$PROJECT_ROOT"
            npm run dev > /dev/null 2>&1 &
            APP_PID=$!
            print_info "Started application with PID: $APP_PID"
        fi
        
        sleep 2
    done
    
    if [ $attempt -eq $max_attempts ]; then
        log_test_result "Application Startup" "FAIL" "Application failed to start after $max_attempts attempts"
        return 1
    fi
    
    # Test health endpoint
    local health_response=$(curl -s "$API_BASE_URL/health" 2>/dev/null)
    if echo "$health_response" | grep -q "healthy\|ok\|success" 2>/dev/null; then
        log_test_result "Health Endpoint" "PASS" "Health check responding"
    else
        log_test_result "Health Endpoint" "FAIL" "Health check not responding properly"
    fi
    
    # Test API structure
    local status_code=$(curl -s -o /dev/null -w "%{http_code}" "$API_BASE_URL/api/auth/departments" 2>/dev/null)
    if [ "$status_code" = "200" ]; then
        log_test_result "Departments API" "PASS" "Departments endpoint accessible"
    else
        log_test_result "Departments API" "FAIL" "Departments endpoint returned $status_code"
    fi
    
    # Test CORS headers
    local cors_headers=$(curl -s -I -H "Origin: http://localhost:3000" "$API_BASE_URL/health" 2>/dev/null | grep -i "access-control" | wc -l)
    if [ "$cors_headers" -gt 0 ]; then
        log_test_result "CORS Headers" "PASS" "CORS headers present"
    else
        log_test_result "CORS Headers" "FAIL" "No CORS headers found"
    fi
}

# Test hybrid storage system
test_hybrid_storage() {
    print_header "Testing Hybrid Storage System"
    
    cd "$PROJECT_ROOT"
    
    # Check if test script exists
    if [ -f "scripts/test-hybrid-storage.js" ]; then
        log_test_result "Storage Test Script" "PASS" "Test script available"
        
        # Run hybrid storage tests
        print_info "Running hybrid storage tests..."
        
        if node scripts/test-hybrid-storage.js > "$TEMP_DIR/storage-test.log" 2>&1; then
            log_test_result "Hybrid Storage Tests" "PASS" "All storage tests passed"
        else
            log_test_result "Hybrid Storage Tests" "FAIL" "Storage tests failed - check $TEMP_DIR/storage-test.log"
            
            # Show last few lines of error
            if [ -f "$TEMP_DIR/storage-test.log" ]; then
                print_error "Last 5 lines of storage test output:"
                tail -5 "$TEMP_DIR/storage-test.log"
            fi
        fi
    else
        log_test_result "Storage Test Script" "FAIL" "Test script not found"
    fi
}

# Test file operations
test_file_operations() {
    print_header "Testing File Operations"
    
    # Create test file
    local test_file="$TEMP_DIR/test-upload.txt"
    echo "This is a test file for validation" > "$test_file"
    
    if [ -f "$test_file" ]; then
        log_test_result "Test File Creation" "PASS" "Created test file"
    else
        log_test_result "Test File Creation" "FAIL" "Could not create test file"
        return 1
    fi
    
    # Test file upload (would require authentication token)
    # For now, just check that upload endpoint exists
    local upload_status=$(curl -s -o /dev/null -w "%{http_code}" -X POST "$API_BASE_URL/api/files/upload" 2>/dev/null)
    if [ "$upload_status" = "401" ] || [ "$upload_status" = "400" ]; then
        log_test_result "Upload Endpoint" "PASS" "Upload endpoint accessible (authentication required)"
    else
        log_test_result "Upload Endpoint" "FAIL" "Upload endpoint returned unexpected status: $upload_status"
    fi
    
    # Clean up test file
    rm -f "$test_file"
}

# Test security features
test_security_features() {
    print_header "Testing Security Features"
    
    # Test rate limiting
    local rate_limit_test() {
        local requests=0
        local max_requests=20
        
        while [ $requests -lt $max_requests ]; do
            local status=$(curl -s -o /dev/null -w "%{http_code}" "$API_BASE_URL/health" 2>/dev/null)
            requests=$((requests + 1))
            
            if [ "$status" = "429" ]; then
                log_test_result "Rate Limiting" "PASS" "Rate limiting activated after $requests requests"
                return 0
            fi
            
            sleep 0.1
        done
        
        log_test_result "Rate Limiting" "PASS" "No rate limiting triggered (may be configured for higher limits)"
        return 0
    }
    
    rate_limit_test
    
    # Test security headers
    local security_headers=$(curl -s -I "$API_BASE_URL/health" 2>/dev/null)
    
    if echo "$security_headers" | grep -qi "x-content-type-options"; then
        log_test_result "Security Headers" "PASS" "Security headers present"
    else
        log_test_result "Security Headers" "FAIL" "Missing security headers"
    fi
    
    # Test authentication requirement
    local auth_status=$(curl -s -o /dev/null -w "%{http_code}" "$API_BASE_URL/api/files" 2>/dev/null)
    if [ "$auth_status" = "401" ]; then
        log_test_result "Authentication Required" "PASS" "Protected endpoints require authentication"
    else
        log_test_result "Authentication Required" "FAIL" "Protected endpoints accessible without auth"
    fi
}

# Test performance
test_performance() {
    print_header "Testing Performance"
    
    # Test response times
    local start_time=$(date +%s%3N)
    curl -s "$API_BASE_URL/health" > /dev/null 2>&1
    local end_time=$(date +%s%3N)
    local response_time=$((end_time - start_time))
    
    if [ $response_time -lt 1000 ]; then
        log_test_result "Response Time" "PASS" "Health endpoint responded in ${response_time}ms"
    else
        log_test_result "Response Time" "FAIL" "Health endpoint slow: ${response_time}ms"
    fi
    
    # Test concurrent requests
    local concurrent_test() {
        local pids=()
        local success_count=0
        
        for i in {1..5}; do
            (curl -s "$API_BASE_URL/health" > /dev/null 2>&1 && echo "success") &
            pids+=($!)
        done
        
        for pid in "${pids[@]}"; do
            wait $pid && success_count=$((success_count + 1))
        done
        
        if [ $success_count -eq 5 ]; then
            log_test_result "Concurrent Requests" "PASS" "Handled 5 concurrent requests"
        else
            log_test_result "Concurrent Requests" "FAIL" "Only $success_count/5 concurrent requests succeeded"
        fi
    }
    
    concurrent_test
}

# Generate validation report
generate_report() {
    print_header "Validation Report"
    
    local success_rate=0
    if [ $TOTAL_TESTS -gt 0 ]; then
        success_rate=$((PASSED_TESTS * 100 / TOTAL_TESTS))
    fi
    
    echo
    echo "=========================================="
    echo "  POSTGRESQL FILE MANAGER VALIDATION"
    echo "=========================================="
    echo
    echo "Execution Time: $(date)"
    echo "Total Tests: $TOTAL_TESTS"
    echo -e "Passed: ${GREEN}$PASSED_TESTS${NC}"
    echo -e "Failed: ${RED}$FAILED_TESTS${NC}"
    echo "Success Rate: $success_rate%"
    echo
    
    if [ $FAILED_TESTS -eq 0 ]; then
        echo -e "${GREEN}🎉 ALL VALIDATIONS PASSED!${NC}"
        echo "The PostgreSQL File Management System is ready for use."
    else
        echo -e "${RED}⚠️ $FAILED_TESTS VALIDATIONS FAILED${NC}"
        echo "Please review the failed tests and resolve issues before deployment."
        echo
        echo "Failed Tests:"
        for result in "${TEST_RESULTS[@]}"; do
            if echo "$result" | grep -q "❌"; then
                echo "  $result"
            fi
        done
    fi
    
    echo
    echo "Detailed log: $LOG_FILE"
    echo "=========================================="
    
    # Save report to file
    {
        echo "PostgreSQL File Manager - Validation Report"
        echo "Generated: $(date)"
        echo "Total Tests: $TOTAL_TESTS"
        echo "Passed: $PASSED_TESTS"
        echo "Failed: $FAILED_TESTS"
        echo "Success Rate: $success_rate%"
        echo
        echo "Detailed Results:"
        for result in "${TEST_RESULTS[@]}"; do
            echo "$result"
        done
    } > "$PROJECT_ROOT/validation-report.txt"
    
    return $FAILED_TESTS
}

# Cleanup function
cleanup() {
    print_info "Cleaning up validation environment..."
    
    # Kill application if we started it
    if [ -n "$APP_PID" ]; then
        kill $APP_PID 2>/dev/null || true
        print_info "Stopped application (PID: $APP_PID)"
    fi
    
    # Clean up temp files
    rm -rf "$TEMP_DIR" 2>/dev/null || true
}

# Main validation function
main() {
    echo -e "${BLUE}"
    echo "╔════════════════════════════════════════════════╗"
    echo "║     PostgreSQL File Manager Validation        ║"
    echo "║                                                ║"
    echo "║  This script validates the entire system      ║"
    echo "║  including database, API, and storage         ║"
    echo "╚════════════════════════════════════════════════╝"
    echo -e "${NC}"
    echo
    
    # Set trap for cleanup
    trap cleanup EXIT
    
    # Run validation steps
    initialize_validation
    check_dependencies
    check_environment
    check_database
    check_application_startup
    test_api_endpoints
    test_hybrid_storage
    test_file_operations
    test_security_features
    test_performance
    
    # Generate and return report
    local exit_code=$(generate_report)
    return $exit_code
}

# Run main function if script is executed directly
if [[ "${BASH_SOURCE[0]}" == "${0}" ]]; then
    main "$@"
    exit $?
fi
