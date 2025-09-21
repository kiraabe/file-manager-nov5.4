#!/usr/bin/env node

/**
 * PostgreSQL File Manager - Hybrid Storage System Test Suite
 * This script comprehensively tests the hybrid storage functionality
 */

const fs = require('fs').promises;
const path = require('path');
const crypto = require('crypto');
const { performance } = require('perf_hooks');

// Import our modules
const { sequelize, initializeDatabase } = require('../config/database');
const { initializeModels } = require('../server/models');
const HybridFileStorage = require('../server/services/hybridFileStorage');

// Test configuration
const TEST_CONFIG = {
  SMALL_FILE_SIZE: 1024 * 50,        // 50KB - should go to database
  MEDIUM_FILE_SIZE: 1024 * 1024 * 5,  // 5MB - should go to database
  LARGE_FILE_SIZE: 1024 * 1024 * 150, // 150MB - should go to filesystem
  TEST_USER_ID: null,
  TEST_DEPARTMENT_ID: null,
  TEMP_FILES: [],
  PERFORMANCE_THRESHOLD: {
    SMALL_FILE_UPLOAD: 1000,   // 1 second
    MEDIUM_FILE_UPLOAD: 5000,  // 5 seconds
    LARGE_FILE_UPLOAD: 30000,  // 30 seconds
    FILE_RETRIEVAL: 2000       // 2 seconds
  }
};

// Colors for console output
const colors = {
  green: '\x1b[32m',
  red: '\x1b[31m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  reset: '\x1b[0m'
};

class HybridStorageValidator {
  constructor() {
    this.fileStorage = null;
    this.testResults = [];
    this.startTime = Date.now();
  }

  log(message, type = 'info') {
    const timestamp = new Date().toISOString();
    const color = colors[type] || colors.reset;
    console.log(`${color}[${timestamp}] ${message}${colors.reset}`);
  }

  async initialize() {
    this.log('🚀 Initializing Hybrid Storage Test Suite', 'blue');
    
    try {
      // Initialize database connection
      await initializeDatabase();
      this.log('✅ Database initialized', 'green');
      
      // Initialize models
      const models = initializeModels(sequelize);
      this.log('✅ Models initialized', 'green');
      
      // Initialize file storage
      this.fileStorage = new HybridFileStorage();
      this.log('✅ Hybrid file storage initialized', 'green');
      
      // Create test user and department
      await this.createTestData();
      
      return true;
    } catch (error) {
      this.log(`❌ Initialization failed: ${error.message}`, 'red');
      return false;
    }
  }

  async createTestData() {
    try {
      // Create test department
      const [department] = await sequelize.models.Department.findOrCreate({
        where: { name: 'Test Department' },
        defaults: {
          department_type: 'main_office',
          level: 1,
          path: '/Test Department'
        }
      });
      TEST_CONFIG.TEST_DEPARTMENT_ID = department.id;
      
      // Create test user
      const [user] = await sequelize.models.User.findOrCreate({
        where: { email: 'test@hybridStorage.test' },
        defaults: {
          name: 'Test User',
          password: 'testpassword123',
          department_id: department.id,
          role: 'user',
          storage_limit: 1024 * 1024 * 1024 * 2 // 2GB for testing
        }
      });
      TEST_CONFIG.TEST_USER_ID = user.id;
      
      this.log(`✅ Test data created - User: ${user.id}, Department: ${department.id}`, 'green');
    } catch (error) {
      throw new Error(`Failed to create test data: ${error.message}`);
    }
  }

  async generateTestFile(size, name = null) {
    const fileName = name || `test-file-${size}-${Date.now()}.bin`;
    const filePath = path.join(__dirname, '..', 'temp', fileName);
    
    // Ensure temp directory exists
    await fs.mkdir(path.dirname(filePath), { recursive: true });
    
    // Generate random data
    const buffer = crypto.randomBytes(size);
    await fs.writeFile(filePath, buffer);
    
    TEST_CONFIG.TEMP_FILES.push(filePath);
    
    return {
      path: filePath,
      name: fileName,
      size,
      buffer,
      checksum: crypto.createHash('sha256').update(buffer).digest('hex')
    };
  }

  async testSmallFileStorage() {
    this.log('🧪 Testing small file storage (database)', 'blue');
    
    const testFile = await this.generateTestFile(TEST_CONFIG.SMALL_FILE_SIZE, 'small-test.txt');
    const startTime = performance.now();
    
    try {
      // Upload file
      const result = await this.fileStorage.storeFile(
        TEST_CONFIG.TEST_USER_ID,
        testFile.buffer,
        testFile.name,
        testFile.size,
        'text/plain',
        { description: 'Small file test' }
      );
      
      const uploadTime = performance.now() - startTime;
      
      // Validate storage method
      if (result.file.storage_type !== 'database') {
        throw new Error(`Expected database storage, got ${result.file.storage_type}`);
      }
      
      if (!result.file.lo_oid) {
        throw new Error('Database storage should have lo_oid');
      }
      
      // Test retrieval
      const retrievalStart = performance.now();
      const { stream, metadata } = await this.fileStorage.getFileStream(
        result.file.id,
        TEST_CONFIG.TEST_USER_ID
      );
      const retrievalTime = performance.now() - retrievalStart;
      
      // Validate retrieved data
      const chunks = [];
      for await (const chunk of stream) {
        chunks.push(chunk);
      }
      const retrievedBuffer = Buffer.concat(chunks);
      const retrievedChecksum = crypto.createHash('sha256').update(retrievedBuffer).digest('hex');
      
      if (retrievedChecksum !== testFile.checksum) {
        throw new Error('File integrity check failed - checksums do not match');
      }
      
      const testResult = {
        name: 'Small File Storage (Database)',
        passed: true,
        uploadTime,
        retrievalTime,
        fileSize: testFile.size,
        storageType: result.file.storage_type,
        performance: {
          uploadOk: uploadTime < TEST_CONFIG.PERFORMANCE_THRESHOLD.SMALL_FILE_UPLOAD,
          retrievalOk: retrievalTime < TEST_CONFIG.PERFORMANCE_THRESHOLD.FILE_RETRIEVAL
        }
      };
      
      this.testResults.push(testResult);
      this.log(`✅ Small file test passed - Upload: ${uploadTime.toFixed(2)}ms, Retrieval: ${retrievalTime.toFixed(2)}ms`, 'green');
      
      return result.file;
      
    } catch (error) {
      const testResult = {
        name: 'Small File Storage (Database)',
        passed: false,
        error: error.message,
        uploadTime: performance.now() - startTime
      };
      
      this.testResults.push(testResult);
      this.log(`❌ Small file test failed: ${error.message}`, 'red');
      throw error;
    }
  }

  async testMediumFileStorage() {
    this.log('🧪 Testing medium file storage (database)', 'blue');
    
    const testFile = await this.generateTestFile(TEST_CONFIG.MEDIUM_FILE_SIZE, 'medium-test.pdf');
    const startTime = performance.now();
    
    try {
      const result = await this.fileStorage.storeFile(
        TEST_CONFIG.TEST_USER_ID,
        testFile.buffer,
        testFile.name,
        testFile.size,
        'application/pdf',
        { description: 'Medium file test' }
      );
      
      const uploadTime = performance.now() - startTime;
      
      // Should still be database storage for files under threshold
      if (result.file.storage_type !== 'database') {
        throw new Error(`Expected database storage, got ${result.file.storage_type}`);
      }
      
      // Test retrieval
      const retrievalStart = performance.now();
      const { stream, metadata } = await this.fileStorage.getFileStream(
        result.file.id,
        TEST_CONFIG.TEST_USER_ID
      );
      const retrievalTime = performance.now() - retrievalStart;
      
      // Validate file size in metadata
      if (metadata.size !== testFile.size) {
        throw new Error(`Size mismatch: expected ${testFile.size}, got ${metadata.size}`);
      }
      
      const testResult = {
        name: 'Medium File Storage (Database)',
        passed: true,
        uploadTime,
        retrievalTime,
        fileSize: testFile.size,
        storageType: result.file.storage_type,
        performance: {
          uploadOk: uploadTime < TEST_CONFIG.PERFORMANCE_THRESHOLD.MEDIUM_FILE_UPLOAD,
          retrievalOk: retrievalTime < TEST_CONFIG.PERFORMANCE_THRESHOLD.FILE_RETRIEVAL
        }
      };
      
      this.testResults.push(testResult);
      this.log(`✅ Medium file test passed - Upload: ${uploadTime.toFixed(2)}ms, Retrieval: ${retrievalTime.toFixed(2)}ms`, 'green');
      
      return result.file;
      
    } catch (error) {
      const testResult = {
        name: 'Medium File Storage (Database)',
        passed: false,
        error: error.message,
        uploadTime: performance.now() - startTime
      };
      
      this.testResults.push(testResult);
      this.log(`❌ Medium file test failed: ${error.message}`, 'red');
      throw error;
    }
  }

  async testLargeFileStorage() {
    this.log('🧪 Testing large file storage (filesystem)', 'blue');
    
    const testFile = await this.generateTestFile(TEST_CONFIG.LARGE_FILE_SIZE, 'large-test.bin');
    const startTime = performance.now();
    
    try {
      const result = await this.fileStorage.storeFile(
        TEST_CONFIG.TEST_USER_ID,
        testFile.buffer,
        testFile.name,
        testFile.size,
        'application/octet-stream',
        { description: 'Large file test' }
      );
      
      const uploadTime = performance.now() - startTime;
      
      // Should be filesystem storage for large files
      if (result.file.storage_type !== 'filesystem') {
        throw new Error(`Expected filesystem storage, got ${result.file.storage_type}`);
      }
      
      if (!result.file.storage_path) {
        throw new Error('Filesystem storage should have storage_path');
      }
      
      // Verify file exists on filesystem
      try {
        await fs.access(result.file.storage_path);
      } catch (error) {
        throw new Error(`File not found on filesystem: ${result.file.storage_path}`);
      }
      
      // Test retrieval
      const retrievalStart = performance.now();
      const { stream, metadata } = await this.fileStorage.getFileStream(
        result.file.id,
        TEST_CONFIG.TEST_USER_ID
      );
      const retrievalTime = performance.now() - retrievalStart;
      
      // Test streaming (read first 1KB to verify)
      let bytesRead = 0;
      const firstChunk = await new Promise((resolve, reject) => {
        stream.once('data', (chunk) => {
          bytesRead = chunk.length;
          resolve(chunk);
        });
        stream.once('error', reject);
      });
      
      if (bytesRead === 0) {
        throw new Error('No data received from stream');
      }
      
      const testResult = {
        name: 'Large File Storage (Filesystem)',
        passed: true,
        uploadTime,
        retrievalTime,
        fileSize: testFile.size,
        storageType: result.file.storage_type,
        performance: {
          uploadOk: uploadTime < TEST_CONFIG.PERFORMANCE_THRESHOLD.LARGE_FILE_UPLOAD,
          retrievalOk: retrievalTime < TEST_CONFIG.PERFORMANCE_THRESHOLD.FILE_RETRIEVAL
        }
      };
      
      this.testResults.push(testResult);
      this.log(`✅ Large file test passed - Upload: ${uploadTime.toFixed(2)}ms, Retrieval: ${retrievalTime.toFixed(2)}ms`, 'green');
      
      return result.file;
      
    } catch (error) {
      const testResult = {
        name: 'Large File Storage (Filesystem)',
        passed: false,
        error: error.message,
        uploadTime: performance.now() - startTime
      };
      
      this.testResults.push(testResult);
      this.log(`❌ Large file test failed: ${error.message}`, 'red');
      throw error;
    }
  }

  async testDuplicateFileDetection() {
    this.log('🧪 Testing duplicate file detection', 'blue');
    
    const testFile = await this.generateTestFile(1024 * 10, 'duplicate-test.txt');
    
    try {
      // Upload file first time
      const result1 = await this.fileStorage.storeFile(
        TEST_CONFIG.TEST_USER_ID,
        testFile.buffer,
        testFile.name,
        testFile.size,
        'text/plain'
      );
      
      // Upload same file again
      const result2 = await this.fileStorage.storeFile(
        TEST_CONFIG.TEST_USER_ID,
        testFile.buffer,
        'duplicate-' + testFile.name,
        testFile.size,
        'text/plain'
      );
      
      if (!result2.wasDuplicate) {
        throw new Error('Duplicate detection failed - should have detected duplicate');
      }
      
      if (result1.file.checksum !== result2.file.checksum) {
        throw new Error('Checksums should match for duplicate files');
      }
      
      this.testResults.push({
        name: 'Duplicate File Detection',
        passed: true,
        details: 'Successfully detected duplicate file'
      });
      
      this.log('✅ Duplicate file detection test passed', 'green');
      
    } catch (error) {
      this.testResults.push({
        name: 'Duplicate File Detection',
        passed: false,
        error: error.message
      });
      
      this.log(`❌ Duplicate file detection test failed: ${error.message}`, 'red');
      throw error;
    }
  }

  async testFileOperations() {
    this.log('🧪 Testing file operations (move, copy, delete)', 'blue');
    
    const testFile = await this.generateTestFile(1024 * 5, 'operations-test.txt');
    
    try {
      // Upload test file
      const uploadResult = await this.fileStorage.storeFile(
        TEST_CONFIG.TEST_USER_ID,
        testFile.buffer,
        testFile.name,
        testFile.size,
        'text/plain'
      );
      
      const fileId = uploadResult.file.id;
      
      // Test copy operation
      const copyResult = await this.fileStorage.copyFile(
        fileId,
        TEST_CONFIG.TEST_USER_ID,
        null,
        'copied-' + testFile.name
      );
      
      if (!copyResult.file || copyResult.file.id === fileId) {
        throw new Error('File copy failed - should create new file');
      }
      
      // Test move operation
      await this.fileStorage.moveFile(
        fileId,
        TEST_CONFIG.TEST_USER_ID,
        null // Move to root
      );
      
      // Test delete operation
      const deleteResult = await this.fileStorage.deleteFile(
        fileId,
        TEST_CONFIG.TEST_USER_ID
      );
      
      if (!deleteResult.success) {
        throw new Error('File deletion failed');
      }
      
      // Verify file is deleted
      try {
        await this.fileStorage.getFileStream(fileId, TEST_CONFIG.TEST_USER_ID);
        throw new Error('File should not be accessible after deletion');
      } catch (error) {
        if (!error.message.includes('not found')) {
          throw error;
        }
        // Expected error - file not found
      }
      
      this.testResults.push({
        name: 'File Operations (Copy, Move, Delete)',
        passed: true,
        details: 'All file operations completed successfully'
      });
      
      this.log('✅ File operations test passed', 'green');
      
    } catch (error) {
      this.testResults.push({
        name: 'File Operations (Copy, Move, Delete)',
        passed: false,
        error: error.message
      });
      
      this.log(`❌ File operations test failed: ${error.message}`, 'red');
      throw error;
    }
  }

  async testStorageQuotas() {
    this.log('🧪 Testing storage quotas and limits', 'blue');
    
    try {
      // Get user storage stats
      const initialStats = await this.fileStorage.getUserStorageStats(TEST_CONFIG.TEST_USER_ID);
      
      // Upload a file that would exceed quota (simulate)
      const user = await sequelize.models.User.findByPk(TEST_CONFIG.TEST_USER_ID);
      const originalLimit = user.storage_limit;
      
      // Set very low limit for testing
      await user.update({ storage_limit: 1024 }); // 1KB limit
      
      const testFile = await this.generateTestFile(2048, 'quota-test.txt'); // 2KB file
      
      try {
        await this.fileStorage.storeFile(
          TEST_CONFIG.TEST_USER_ID,
          testFile.buffer,
          testFile.name,
          testFile.size,
          'text/plain'
        );
        
        throw new Error('Should have failed due to storage limit');
        
      } catch (error) {
        if (!error.message.includes('Storage limit exceeded')) {
          throw new Error('Expected storage limit error, got: ' + error.message);
        }
        // Expected error
      }
      
      // Restore original limit
      await user.update({ storage_limit: originalLimit });
      
      this.testResults.push({
        name: 'Storage Quotas and Limits',
        passed: true,
        details: 'Storage quota enforcement working correctly'
      });
      
      this.log('✅ Storage quotas test passed', 'green');
      
    } catch (error) {
      this.testResults.push({
        name: 'Storage Quotas and Limits',
        passed: false,
        error: error.message
      });
      
      this.log(`❌ Storage quotas test failed: ${error.message}`, 'red');
      throw error;
    }
  }

  async testConcurrentOperations() {
    this.log('🧪 Testing concurrent file operations', 'blue');
    
    try {
      const concurrentUploads = [];
      const numConcurrent = 5;
      
      // Create multiple test files
      for (let i = 0; i < numConcurrent; i++) {
        const testFile = await this.generateTestFile(1024 * 2, `concurrent-${i}.txt`);
        
        const uploadPromise = this.fileStorage.storeFile(
          TEST_CONFIG.TEST_USER_ID,
          testFile.buffer,
          testFile.name,
          testFile.size,
          'text/plain'
        );
        
        concurrentUploads.push(uploadPromise);
      }
      
      // Wait for all uploads to complete
      const results = await Promise.all(concurrentUploads);
      
      // Verify all uploads succeeded
      for (const result of results) {
        if (!result.file || !result.file.id) {
          throw new Error('Concurrent upload failed');
        }
      }
      
      this.testResults.push({
        name: 'Concurrent Operations',
        passed: true,
        details: `Successfully handled ${numConcurrent} concurrent uploads`
      });
      
      this.log(`✅ Concurrent operations test passed (${numConcurrent} files)`, 'green');
      
    } catch (error) {
      this.testResults.push({
        name: 'Concurrent Operations',
        passed: false,
        error: error.message
      });
      
      this.log(`❌ Concurrent operations test failed: ${error.message}`, 'red');
      throw error;
    }
  }

  async testErrorHandling() {
    this.log('🧪 Testing error handling and edge cases', 'blue');
    
    try {
      // Test invalid user ID
      try {
        const testFile = await this.generateTestFile(1024, 'error-test.txt');
        await this.fileStorage.storeFile(
          'invalid-user-id',
          testFile.buffer,
          testFile.name,
          testFile.size,
          'text/plain'
        );
        throw new Error('Should have failed with invalid user ID');
      } catch (error) {
        if (!error.message.includes('User not found') && !error.message.includes('invalid input syntax for type uuid')) {
          throw new Error('Expected user validation error, got: ' + error.message);
        }
      }
      
      // Test file access with wrong user
      const testFile = await this.generateTestFile(1024, 'access-test.txt');
      const uploadResult = await this.fileStorage.storeFile(
        TEST_CONFIG.TEST_USER_ID,
        testFile.buffer,
        testFile.name,
        testFile.size,
        'text/plain'
      );
      
      // Create another user for testing
      const [anotherUser] = await sequelize.models.User.findOrCreate({
        where: { email: 'another@test.com' },
        defaults: {
          name: 'Another User',
          password: 'password123',
          department_id: TEST_CONFIG.TEST_DEPARTMENT_ID,
          role: 'user'
        }
      });
      
      try {
        await this.fileStorage.getFileStream(uploadResult.file.id, anotherUser.id);
        throw new Error('Should have failed with access denied');
      } catch (error) {
        if (!error.message.includes('Access denied') && !error.message.includes('not found')) {
          throw new Error('Expected access denied error, got: ' + error.message);
        }
      }
      
      this.testResults.push({
        name: 'Error Handling and Edge Cases',
        passed: true,
        details: 'Error handling working correctly for invalid operations'
      });
      
      this.log('✅ Error handling test passed', 'green');
      
    } catch (error) {
      this.testResults.push({
        name: 'Error Handling and Edge Cases',
        passed: false,
        error: error.message
      });
      
      this.log(`❌ Error handling test failed: ${error.message}`, 'red');
      throw error;
    }
  }

  async cleanup() {
    this.log('🧹 Cleaning up test data...', 'blue');
    
    try {
      // Delete test files from filesystem
      for (const filePath of TEST_CONFIG.TEMP_FILES) {
        try {
          await fs.unlink(filePath);
        } catch (error) {
          // Ignore if file doesn't exist
        }
      }
      
      // Clean up database test data
      await sequelize.query('DELETE FROM file_activities WHERE user_id = ?', {
        replacements: [TEST_CONFIG.TEST_USER_ID]
      });
      
      await sequelize.query('DELETE FROM files WHERE user_id = ?', {
        replacements: [TEST_CONFIG.TEST_USER_ID]
      });
      
      await sequelize.models.User.destroy({
        where: { 
          email: { [sequelize.Sequelize.Op.in]: ['test@hybridStorage.test', 'another@test.com'] }
        }
      });
      
      await sequelize.models.Department.destroy({
        where: { name: 'Test Department' }
      });
      
      this.log('✅ Cleanup completed', 'green');
      
    } catch (error) {
      this.log(`⚠️ Cleanup warning: ${error.message}`, 'yellow');
    }
  }

  generateReport() {
    const totalTests = this.testResults.length;
    const passedTests = this.testResults.filter(t => t.passed).length;
    const failedTests = totalTests - passedTests;
    const totalTime = Date.now() - this.startTime;
    
    console.log('\n' + '='.repeat(80));
    console.log('📊 HYBRID STORAGE TEST REPORT');
    console.log('='.repeat(80));
    console.log(`\nExecution Time: ${totalTime}ms`);
    console.log(`Total Tests: ${totalTests}`);
    console.log(`${colors.green}Passed: ${passedTests}${colors.reset}`);
    console.log(`${colors.red}Failed: ${failedTests}${colors.reset}`);
    console.log(`Success Rate: ${((passedTests / totalTests) * 100).toFixed(1)}%\n`);
    
    console.log('Detailed Results:');
    console.log('-'.repeat(80));
    
    this.testResults.forEach((result, index) => {
      const status = result.passed ? `${colors.green}✅ PASS${colors.reset}` : `${colors.red}❌ FAIL${colors.reset}`;
      console.log(`${index + 1}. ${result.name}: ${status}`);
      
      if (result.uploadTime) {
        console.log(`   Upload Time: ${result.uploadTime.toFixed(2)}ms`);
      }
      
      if (result.retrievalTime) {
        console.log(`   Retrieval Time: ${result.retrievalTime.toFixed(2)}ms`);
      }
      
      if (result.fileSize) {
        console.log(`   File Size: ${(result.fileSize / 1024).toFixed(2)}KB`);
      }
      
      if (result.storageType) {
        console.log(`   Storage Type: ${result.storageType}`);
      }
      
      if (result.performance) {
        const perfStatus = result.performance.uploadOk && result.performance.retrievalOk ? 
          `${colors.green}Good${colors.reset}` : `${colors.yellow}Slow${colors.reset}`;
        console.log(`   Performance: ${perfStatus}`);
      }
      
      if (result.error) {
        console.log(`   ${colors.red}Error: ${result.error}${colors.reset}`);
      }
      
      if (result.details) {
        console.log(`   Details: ${result.details}`);
      }
      
      console.log('');
    });
    
    console.log('='.repeat(80));
    
    if (failedTests === 0) {
      console.log(`${colors.green}🎉 ALL TESTS PASSED! Hybrid storage system is working correctly.${colors.reset}`);
    } else {
      console.log(`${colors.red}⚠️ ${failedTests} TESTS FAILED. Please review the errors above.${colors.reset}`);
    }
    
    console.log('='.repeat(80));
    
    return failedTests === 0;
  }

  async runAllTests() {
    this.log('🧪 Starting Hybrid Storage System Validation', 'blue');
    
    try {
      // Initialize system
      const initialized = await this.initialize();
      if (!initialized) {
        return false;
      }
      
      // Run all tests
      await this.testSmallFileStorage();
      await this.testMediumFileStorage();
      await this.testLargeFileStorage();
      await this.testDuplicateFileDetection();
      await this.testFileOperations();
      await this.testStorageQuotas();
      await this.testConcurrentOperations();
      await this.testErrorHandling();
      
      return true;
      
    } catch (error) {
      this.log(`❌ Test suite failed: ${error.message}`, 'red');
      return false;
    } finally {
      await this.cleanup();
      await sequelize.close();
    }
  }
}

// Main execution
async function main() {
  const validator = new HybridStorageValidator();
  
  try {
    const success = await validator.runAllTests();
    const reportSuccess = validator.generateReport();
    
    process.exit(success && reportSuccess ? 0 : 1);
    
  } catch (error) {
    console.error(`${colors.red}❌ Test execution failed: ${error.message}${colors.reset}`);
    process.exit(1);
  }
}

// Run if called directly
if (require.main === module) {
  main();
}

module.exports = HybridStorageValidator;
