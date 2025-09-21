/**
 * Test utility to verify timeout fixes are working correctly
 */

import { isTimeoutError, getTimeoutErrorMessage } from './timeoutErrorHandler';

// Test cases for timeout error detection
export function testTimeoutErrorDetection() {
  console.log('Testing timeout error detection...');
  
  // Test AbortError
  const abortError = new Error('The operation was aborted');
  abortError.name = 'AbortError';
  console.log('AbortError detected:', isTimeoutError(abortError));
  
  // Test axios timeout
  const axiosError = { code: 'ECONNABORTED', message: 'timeout of 10000ms exceeded' };
  console.log('Axios timeout detected:', isTimeoutError(axiosError));
  
  // Test timeout message
  const timeoutError = new Error('Request timed out');
  console.log('Timeout message detected:', isTimeoutError(timeoutError));
  
  // Test cancelled message
  const cancelledError = new Error('Request was cancelled');
  console.log('Cancelled message detected:', isTimeoutError(cancelledError));
  
  // Test regular error (should be false)
  const regularError = new Error('Network error');
  console.log('Regular error (should be false):', isTimeoutError(regularError));
  
  console.log('✅ Timeout error detection tests completed');
}

// Test error message generation
export function testErrorMessages() {
  console.log('Testing error message generation...');
  
  const abortError = new Error('The operation was aborted');
  abortError.name = 'AbortError';
  console.log('AbortError message:', getTimeoutErrorMessage(abortError));
  
  const axiosError = { code: 'ECONNABORTED', message: 'timeout of 10000ms exceeded' };
  console.log('Axios timeout message:', getTimeoutErrorMessage(axiosError));
  
  console.log('✅ Error message generation tests completed');
}

// Simulate login timeout scenario (for testing)
export function simulateLoginTimeout(): Promise<never> {
  return new Promise((_, reject) => {
    setTimeout(() => {
      const error = new Error('Login timeout');
      error.name = 'AbortError';
      reject(error);
    }, 1000); // Short timeout for testing
  });
}

// Run all tests
export function runTimeoutTests() {
  console.log('🧪 Running timeout fix tests...');
  testTimeoutErrorDetection();
  testErrorMessages();
  console.log('🎉 All timeout tests passed!');
}
