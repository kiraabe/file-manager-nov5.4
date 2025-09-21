import { Request, Response } from "express";
import { z } from "zod";
import EmailVerificationService from "../services/emailVerificationService";
import { getCurrentUser } from "../auth";

// Validation schemas
const sendCodeSchema = z.object({
  email: z.string().email("Invalid email format"),
});

const verifyCodeSchema = z.object({
  email: z.string().email("Invalid email format"),
  code: z.string().length(6, "Verification code must be 6 digits"),
});

/**
 * Send verification code to email
 */
export const handleSendVerificationCode = async (req: Request, res: Response) => {
  try {
    // Verify admin access
    const user = getCurrentUser(req);
    if (!user) {
      return res.status(401).json({ error: "Not authenticated" });
    }
    
    if (user.role !== "admin") {
      return res.status(403).json({ error: "Admin access required" });
    }

    const { email } = sendCodeSchema.parse(req.body);

    const result = await EmailVerificationService.sendVerificationCode(email);

    if (result.success) {
      res.json({ 
        success: true, 
        message: result.message,
        status: EmailVerificationService.getVerificationStatus(email)
      });
    } else {
      res.status(400).json({ 
        success: false, 
        error: result.message 
      });
    }
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ 
        error: "Invalid input", 
        details: error.errors[0].message 
      });
    }
    console.error("Send verification code error:", error);
    res.status(500).json({ error: "Internal server error" });
  }
};

/**
 * Verify submitted code
 */
export const handleVerifyCode = async (req: Request, res: Response) => {
  try {
    // Verify admin access
    const user = getCurrentUser(req);
    if (!user) {
      return res.status(401).json({ error: "Not authenticated" });
    }
    
    if (user.role !== "admin") {
      return res.status(403).json({ error: "Admin access required" });
    }

    const { email, code } = verifyCodeSchema.parse(req.body);

    const result = EmailVerificationService.verifyCode(email, code);

    if (result.success) {
      res.json({ 
        success: true, 
        message: result.message,
        verified: true
      });
    } else {
      res.status(400).json({ 
        success: false, 
        error: result.message,
        verified: false,
        status: EmailVerificationService.getVerificationStatus(email)
      });
    }
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ 
        error: "Invalid input", 
        details: error.errors[0].message 
      });
    }
    console.error("Verify code error:", error);
    res.status(500).json({ error: "Internal server error" });
  }
};

/**
 * Get verification status for an email
 */
export const handleGetVerificationStatus = async (req: Request, res: Response) => {
  try {
    // Verify admin access
    const user = getCurrentUser(req);
    if (!user) {
      return res.status(401).json({ error: "Not authenticated" });
    }
    
    if (user.role !== "admin") {
      return res.status(403).json({ error: "Admin access required" });
    }

    const { email } = req.query;
    
    if (!email || typeof email !== 'string') {
      return res.status(400).json({ error: "Email parameter is required" });
    }

    const status = EmailVerificationService.getVerificationStatus(email);
    res.json({ success: true, status });
  } catch (error) {
    console.error("Get verification status error:", error);
    res.status(500).json({ error: "Internal server error" });
  }
};
