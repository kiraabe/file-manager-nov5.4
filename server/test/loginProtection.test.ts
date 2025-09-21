/**
 * Login Protection System Test Suite
 * 
 * This test suite validates the secure login protection functionality
 * to ensure proper lockout behavior and admin exemptions.
 */

import { LoginProtectionService } from '../middleware/loginProtection';
import { getLoginProtectionConfig } from '../config/loginProtection';

// Mock user objects for testing
const createMockUser = (role: 'admin' | 'user', failedAttempts = 0) => ({
  id: 'test-user-id',
  email: 'test@example.com',
  role,
  failed_login_attempts: failedAttempts,
  locked_until: null,
  locked_at: null,
  last_failed_login: null,
  update: jest.fn().mockResolvedValue(undefined),
  save: jest.fn().mockResolvedValue(undefined)
});

describe('Login Protection System', () => {
  
  describe('Configuration', () => {
    test('should have valid default configuration', () => {
      const config = getLoginProtectionConfig();
      
      expect(config.maxFailedAttempts).toBeGreaterThan(0);
      expect(config.lockoutDurationMinutes).toBeGreaterThan(0);
      expect(config.adminExemptFromLockout).toBe(true);
    });
  });

  describe('Account Lockout Detection', () => {
    test('should detect unlocked account', () => {
      const user = createMockUser('user');
      const isLocked = LoginProtectionService.isAccountLocked(user);
      
      expect(isLocked).toBe(false);
    });

    test('should detect locked account', () => {
      const user = createMockUser('user');
      user.locked_until = new Date(Date.now() + 10 * 60 * 1000); // 10 minutes from now
      
      const isLocked = LoginProtectionService.isAccountLocked(user);
      
      expect(isLocked).toBe(true);
    });

    test('should detect expired lockout', () => {
      const user = createMockUser('user');
      user.locked_until = new Date(Date.now() - 10 * 60 * 1000); // 10 minutes ago
      
      const isLocked = LoginProtectionService.isAccountLocked(user);
      
      expect(isLocked).toBe(false);
    });
  });

  describe('Admin Exemption', () => {
    test('should exempt admin users from lockout', () => {
      const adminUser = createMockUser('admin');
      const isExempt = LoginProtectionService.isExemptFromLockout(adminUser);
      
      expect(isExempt).toBe(true);
    });

    test('should not exempt regular users from lockout', () => {
      const regularUser = createMockUser('user');
      const isExempt = LoginProtectionService.isExemptFromLockout(regularUser);
      
      expect(isExempt).toBe(false);
    });
  });

  describe('Failed Attempts Tracking', () => {
    test('should calculate remaining attempts correctly', () => {
      const user = createMockUser('user', 2); // 2 failed attempts
      const config = { maxFailedAttempts: 5, lockoutDurationMinutes: 15, adminExempt: true };
      
      const remaining = LoginProtectionService.getRemainingAttempts(user, config);
      
      expect(remaining).toBe(3); // 5 - 2 = 3
    });

    test('should show infinite attempts for admin users', () => {
      const adminUser = createMockUser('admin', 10); // Many failed attempts
      const lockoutInfo = LoginProtectionService.getLockoutInfo(adminUser);
      
      expect(lockoutInfo.attemptsRemaining).toBe(Infinity);
      expect(lockoutInfo.isExempt).toBe(true);
      expect(lockoutInfo.isLocked).toBe(false);
    });

    test('should increment failed attempts for regular users', async () => {
      const user = createMockUser('user', 2);
      const config = { maxFailedAttempts: 5, lockoutDurationMinutes: 15, adminExempt: true };
      
      const result = await LoginProtectionService.incrementFailedAttempts(user, config);
      
      expect(result.newAttemptCount).toBe(3);
      expect(result.isLocked).toBe(false);
      expect(result.attemptsRemaining).toBe(2);
      expect(user.update).toHaveBeenCalledWith({
        failed_login_attempts: 3,
        last_failed_login: expect.any(Date)
      });
    });

    test('should lock account when max attempts reached', async () => {
      const user = createMockUser('user', 4); // 4 failed attempts
      const config = { maxFailedAttempts: 5, lockoutDurationMinutes: 15, adminExempt: true };
      
      const result = await LoginProtectionService.incrementFailedAttempts(user, config);
      
      expect(result.newAttemptCount).toBe(5);
      expect(result.isLocked).toBe(true);
      expect(result.attemptsRemaining).toBe(0);
      expect(result.lockoutExpiration).toBeInstanceOf(Date);
      expect(user.update).toHaveBeenCalledWith({
        failed_login_attempts: 5,
        last_failed_login: expect.any(Date),
        locked_at: expect.any(Date),
        locked_until: expect.any(Date)
      });
    });

    test('should not lock admin accounts regardless of attempts', async () => {
      const adminUser = createMockUser('admin', 10); // Many failed attempts
      const config = { maxFailedAttempts: 5, lockoutDurationMinutes: 15, adminExempt: true };
      
      const result = await LoginProtectionService.incrementFailedAttempts(adminUser, config);
      
      expect(result.newAttemptCount).toBe(11);
      expect(result.isLocked).toBe(false);
      expect(result.attemptsRemaining).toBe(Infinity);
      expect(adminUser.update).toHaveBeenCalledWith({
        failed_login_attempts: 11,
        last_failed_login: expect.any(Date)
      });
    });
  });

  describe('Account Reset and Unlock', () => {
    test('should reset failed attempts on successful login', async () => {
      const user = createMockUser('user', 3);
      user.locked_until = new Date(Date.now() + 10 * 60 * 1000);
      
      await LoginProtectionService.resetFailedAttempts(user);
      
      expect(user.update).toHaveBeenCalledWith({
        failed_login_attempts: 0,
        last_failed_login: null,
        locked_at: null,
        locked_until: null
      });
    });
  });

  describe('Lockout Duration Calculation', () => {
    test('should calculate correct lockout expiration', () => {
      const config = { maxFailedAttempts: 5, lockoutDurationMinutes: 15, adminExempt: true };
      const before = Date.now();
      
      const expiration = LoginProtectionService.calculateLockoutExpiration(config);
      
      const after = Date.now();
      const expectedMin = before + (15 * 60 * 1000);
      const expectedMax = after + (15 * 60 * 1000);
      
      expect(expiration.getTime()).toBeGreaterThanOrEqual(expectedMin);
      expect(expiration.getTime()).toBeLessThanOrEqual(expectedMax);
    });
  });

  describe('Complete Lockout Info', () => {
    test('should provide complete lockout information for locked user', () => {
      const user = createMockUser('user', 5);
      user.locked_until = new Date(Date.now() + 10 * 60 * 1000); // 10 minutes from now
      
      const info = LoginProtectionService.getLockoutInfo(user);
      
      expect(info.isLocked).toBe(true);
      expect(info.attemptsRemaining).toBe(0);
      expect(info.lockoutExpiration).toBeInstanceOf(Date);
      expect(info.lockoutDurationMs).toBeGreaterThan(0);
      expect(info.isExempt).toBe(false);
    });

    test('should provide complete lockout information for admin user', () => {
      const adminUser = createMockUser('admin', 10);
      adminUser.locked_until = new Date(Date.now() + 10 * 60 * 1000); // This should be ignored
      
      const info = LoginProtectionService.getLockoutInfo(adminUser);
      
      expect(info.isLocked).toBe(false); // Admin is not locked regardless
      expect(info.attemptsRemaining).toBe(Infinity);
      expect(info.isExempt).toBe(true);
    });
  });

  describe('Edge Cases', () => {
    test('should handle user with null failed_login_attempts', () => {
      const user = createMockUser('user');
      user.failed_login_attempts = null;
      
      const remaining = LoginProtectionService.getRemainingAttempts(user);
      
      expect(remaining).toBe(5); // Should default to max attempts
    });

    test('should handle user with undefined locked_until', () => {
      const user = createMockUser('user');
      user.locked_until = undefined;
      
      const isLocked = LoginProtectionService.isAccountLocked(user);
      
      expect(isLocked).toBe(false);
    });

    test('should handle negative lockout duration gracefully', () => {
      const config = { maxFailedAttempts: 5, lockoutDurationMinutes: -1, adminExempt: true };
      
      const expiration = LoginProtectionService.calculateLockoutExpiration(config);
      
      // Should still create a date, even if it's in the past
      expect(expiration).toBeInstanceOf(Date);
    });
  });
});

// Integration test scenarios
describe('Login Protection Integration Scenarios', () => {
  
  describe('Typical Failed Login Flow', () => {
    test('should handle complete failed login to lockout scenario', async () => {
      const user = createMockUser('user', 0);
      const config = { maxFailedAttempts: 3, lockoutDurationMinutes: 15, adminExempt: true };

      // First failed attempt
      let result = await LoginProtectionService.incrementFailedAttempts(user, config);
      expect(result.newAttemptCount).toBe(1);
      expect(result.isLocked).toBe(false);
      expect(result.attemptsRemaining).toBe(2);

      // Update user object to simulate database state
      user.failed_login_attempts = result.newAttemptCount;

      // Second failed attempt
      result = await LoginProtectionService.incrementFailedAttempts(user, config);
      expect(result.newAttemptCount).toBe(2);
      expect(result.isLocked).toBe(false);
      expect(result.attemptsRemaining).toBe(1);

      // Update user object
      user.failed_login_attempts = result.newAttemptCount;

      // Third failed attempt - should lock
      result = await LoginProtectionService.incrementFailedAttempts(user, config);
      expect(result.newAttemptCount).toBe(3);
      expect(result.isLocked).toBe(true);
      expect(result.attemptsRemaining).toBe(0);
      expect(result.lockoutExpiration).toBeInstanceOf(Date);
    });
  });

  describe('Admin Protection Scenario', () => {
    test('should never lock admin account regardless of attempts', async () => {
      const adminUser = createMockUser('admin', 0);
      const config = { maxFailedAttempts: 2, lockoutDurationMinutes: 15, adminExempt: true };

      // Multiple failed attempts
      for (let i = 1; i <= 10; i++) {
        const result = await LoginProtectionService.incrementFailedAttempts(adminUser, config);
        expect(result.newAttemptCount).toBe(i);
        expect(result.isLocked).toBe(false);
        expect(result.attemptsRemaining).toBe(Infinity);
        
        adminUser.failed_login_attempts = result.newAttemptCount;
      }

      // Should still not be locked
      const lockoutInfo = LoginProtectionService.getLockoutInfo(adminUser);
      expect(lockoutInfo.isLocked).toBe(false);
      expect(lockoutInfo.isExempt).toBe(true);
    });
  });

  describe('Successful Login Reset Scenario', () => {
    test('should reset attempts after successful login', async () => {
      const user = createMockUser('user', 4);
      user.locked_until = new Date(Date.now() + 10 * 60 * 1000);
      user.locked_at = new Date();
      user.last_failed_login = new Date();

      // Simulate successful login
      await LoginProtectionService.resetFailedAttempts(user);

      expect(user.update).toHaveBeenCalledWith({
        failed_login_attempts: 0,
        last_failed_login: null,
        locked_at: null,
        locked_until: null
      });

      // Update mock user to reflect reset state
      user.failed_login_attempts = 0;
      user.locked_until = null;
      user.locked_at = null;
      user.last_failed_login = null;

      const lockoutInfo = LoginProtectionService.getLockoutInfo(user);
      expect(lockoutInfo.isLocked).toBe(false);
      expect(lockoutInfo.attemptsRemaining).toBe(5); // Back to max attempts
    });
  });
});

// Export for potential use in other test files
export {
  createMockUser,
  LoginProtectionService
};
