import { Request, Response } from "express";
import {
  generateSecurePassword,
  validatePasswordStrength,
  generatePasswordOptions,
  PASSWORD_CONFIG,
} from "../utils/passwordSecurity";
import UserSecurityService from "../services/userSecurityService";

/**
 * Generate secure password options
 */
export const generatePasswordOptionsEndpoint = async (
  req: Request,
  res: Response,
) => {
  try {
    const { count = 3, length = 14 } = req.query;

    const options = [];
    const numOptions = Math.min(parseInt(count as string, 10) || 3, 10); // Max 10 options

    for (let i = 0; i < numOptions; i++) {
      const password = generateSecurePassword(
        parseInt(length as string, 10) || 14,
        {
          excludeAmbiguous: true,
        },
      );
      const strength = validatePasswordStrength(password);

      options.push({
        password,
        strength: strength.score,
        isValid: strength.isValid,
        description: `${password.length} characters, ${strength.score}% strength`,
      });
    }

    // Sort by strength (highest first)
    options.sort((a, b) => b.strength - a.strength);

    res.json({
      success: true,
      options,
      recommendations: [
        "Choose a password with at least 80% strength",
        "Use the generated passwords for maximum security",
        "Never reuse passwords across different accounts",
      ],
    });
  } catch (error) {
    console.error("Error generating password options:", error);
    res.status(500).json({
      success: false,
      error: "Failed to generate password options",
    });
  }
};

/**
 * Validate password strength
 */
export const validatePasswordEndpoint = async (req: Request, res: Response) => {
  try {
    const { password } = req.body;

    if (!password) {
      return res.status(400).json({
        success: false,
        error: "Password is required",
      });
    }

    const validation = validatePasswordStrength(password);

    res.json({
      success: true,
      validation: {
        isValid: validation.isValid,
        score: validation.score,
        strength: getStrengthLabel(validation.score),
        errors: validation.errors,
        suggestions: validation.suggestions,
      },
      requirements: {
        minLength: PASSWORD_CONFIG.MIN_LENGTH,
        requireUppercase: PASSWORD_CONFIG.REQUIRE_UPPERCASE,
        requireLowercase: PASSWORD_CONFIG.REQUIRE_LOWERCASE,
        requireNumbers: PASSWORD_CONFIG.REQUIRE_NUMBERS,
        requireSpecialChars: PASSWORD_CONFIG.REQUIRE_SPECIAL_CHARS,
      },
    });
  } catch (error) {
    console.error("Error validating password:", error);
    res.status(500).json({
      success: false,
      error: "Failed to validate password",
    });
  }
};

/**
 * Get password security policy
 */
export const getPasswordPolicy = async (req: Request, res: Response) => {
  try {
    res.json({
      success: true,
      policy: {
        minLength: PASSWORD_CONFIG.MIN_LENGTH,
        maxLength: PASSWORD_CONFIG.MAX_LENGTH,
        requireUppercase: PASSWORD_CONFIG.REQUIRE_UPPERCASE,
        requireLowercase: PASSWORD_CONFIG.REQUIRE_LOWERCASE,
        requireNumbers: PASSWORD_CONFIG.REQUIRE_NUMBERS,
        requireSpecialChars: PASSWORD_CONFIG.REQUIRE_SPECIAL_CHARS,
        preventCommonPasswords: PASSWORD_CONFIG.PREVENT_COMMON_PASSWORDS,
        passwordHistoryCount: PASSWORD_CONFIG.PASSWORD_HISTORY_COUNT,
        minPasswordAgeHours: PASSWORD_CONFIG.MIN_PASSWORD_AGE_HOURS,
        maxPasswordAgeDays: PASSWORD_CONFIG.MAX_PASSWORD_AGE_DAYS,
        lockoutAttempts: PASSWORD_CONFIG.LOCKOUT_ATTEMPTS,
        lockoutDurationMinutes: PASSWORD_CONFIG.LOCKOUT_DURATION_MINUTES,
      },
      examples: ["MySecure2024!@#", "Ch@llenging9Pass", "Str0ng&Complex!"],
      tips: [
        "Use a mix of uppercase, lowercase, numbers, and special characters",
        "Avoid dictionary words, personal information, and common patterns",
        "Consider using passphrases with special characters",
        "Use a password manager for unique passwords",
        "Never share passwords or write them down in plain text",
      ],
    });
  } catch (error) {
    console.error("Error getting password policy:", error);
    res.status(500).json({
      success: false,
      error: "Failed to get password policy",
    });
  }
};

/**
 * Check user security status
 */
export const getUserSecurityStatus = async (req: Request, res: Response) => {
  try {
    const { userId } = req.params;
    const requestingUser = (req as any).user;

    // Check if user can access this information
    if (requestingUser.role !== "admin" && requestingUser.id !== userId) {
      return res.status(403).json({
        success: false,
        error: "Access denied",
      });
    }

    const securityStatus =
      await UserSecurityService.validateUserSecurity(userId);

    res.json({
      success: true,
      security: securityStatus,
      recommendations: [
        ...securityStatus.recommendations,
        ...(securityStatus.issues.length > 0
          ? ["Address security issues immediately"]
          : ["Your account security is up to date"]),
      ],
    });
  } catch (error) {
    console.error("Error getting user security status:", error);
    res.status(500).json({
      success: false,
      error: "Failed to get security status",
    });
  }
};

/**
 * Generate password options for user creation/reset
 */
export const getPasswordOptionsForUser = async (
  req: Request,
  res: Response,
) => {
  try {
    const requestingUser = (req as any).user;

    // Only admins can access this
    if (requestingUser.role !== "admin") {
      return res.status(403).json({
        success: false,
        error: "Admin access required",
      });
    }

    const options = UserSecurityService.generatePasswordOptions();

    res.json({
      success: true,
      options,
      policy: {
        minLength: PASSWORD_CONFIG.MIN_LENGTH,
        recommendedLength: 14,
        maxLength: PASSWORD_CONFIG.MAX_LENGTH,
      },
      tips: [
        "Higher strength scores provide better security",
        "All generated passwords meet security requirements",
        "Consider the user's technical expertise when choosing",
      ],
    });
  } catch (error) {
    console.error("Error generating password options for user:", error);
    res.status(500).json({
      success: false,
      error: "Failed to generate password options",
    });
  }
};

/**
 * Bulk password security check for users
 */
export const bulkSecurityCheck = async (req: Request, res: Response) => {
  try {
    const requestingUser = (req as any).user;

    // Only admins can access this
    if (requestingUser.role !== "admin") {
      return res.status(403).json({
        success: false,
        error: "Admin access required",
      });
    }

    const { userIds } = req.body;

    if (!Array.isArray(userIds) || userIds.length === 0) {
      return res.status(400).json({
        success: false,
        error: "User IDs array is required",
      });
    }

    // Limit to 50 users max for performance
    const limitedUserIds = userIds.slice(0, 50);

    const results = await Promise.all(
      limitedUserIds.map(async (userId) => {
        try {
          const securityStatus =
            await UserSecurityService.validateUserSecurity(userId);
          return {
            userId,
            ...securityStatus,
          };
        } catch (error) {
          return {
            userId,
            isValid: false,
            issues: ["Failed to check security status"],
            recommendations: [],
          };
        }
      }),
    );

    const summary = {
      total: results.length,
      secure: results.filter((r) => r.isValid).length,
      withIssues: results.filter((r) => !r.isValid).length,
      commonIssues: getCommonIssues(results),
    };

    res.json({
      success: true,
      results,
      summary,
    });
  } catch (error) {
    console.error("Error in bulk security check:", error);
    res.status(500).json({
      success: false,
      error: "Failed to perform bulk security check",
    });
  }
};

// Helper functions
function getStrengthLabel(score: number): string {
  if (score >= 90) return "Excellent";
  if (score >= 80) return "Strong";
  if (score >= 60) return "Good";
  if (score >= 40) return "Fair";
  if (score >= 20) return "Weak";
  return "Very Weak";
}

function getCommonIssues(results: Array<{ issues: string[] }>): string[] {
  const issueCounts = new Map<string, number>();

  results.forEach((result) => {
    result.issues.forEach((issue) => {
      issueCounts.set(issue, (issueCounts.get(issue) || 0) + 1);
    });
  });

  return Array.from(issueCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([issue]) => issue);
}

export default {
  generatePasswordOptionsEndpoint,
  validatePasswordEndpoint,
  getPasswordPolicy,
  getUserSecurityStatus,
  getPasswordOptionsForUser,
  bulkSecurityCheck,
};
