import { Request, Response } from "express";
import { User } from "../db/connection";
import { getCurrentUser } from "../auth";

/**
 * Check if a user with the given email already exists
 */
export const checkUserExists = async (req: Request, res: Response) => {
  try {
    const currentUser = await getCurrentUser(req);
    if (!currentUser) {
      return res.status(401).json({ error: "Authentication required" });
    }

    // Only admins can check user existence for user creation
    if (currentUser.role !== 'admin' && currentUser.role !== 'super_admin') {
      return res.status(403).json({ error: "Admin access required" });
    }

    const { email } = req.body;

    if (!email) {
      return res.status(400).json({ error: "Email is required" });
    }

    // Check if user exists
    const existingUser = await User.findOne({
      where: { email: email.toLowerCase().trim() }
    });

    res.json({
      exists: !!existingUser,
      email: email.toLowerCase().trim()
    });

  } catch (error) {
    console.error("Error checking user existence:", error);
    res.status(500).json({ error: "Failed to check user existence" });
  }
};
