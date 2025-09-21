import { Request, Response } from "express";
import { Op } from "sequelize";
import { User, File, Folder, SharedFile, FileActivity, Department } from "../db/connection";
import { getCurrentUser } from "../auth";

// Helper function to calculate department level in hierarchy
const calculateDepartmentLevel = (dept: any, allDepartments: any[]): number => {
  let level = 0;
  let currentDept = dept;
  const visited = new Set<number>();

  while (currentDept.parent_id !== null && !visited.has(currentDept.id)) {
    visited.add(currentDept.id);
    const parent = allDepartments.find(d => d.id === currentDept.parent_id);
    if (!parent) break;
    currentDept = parent;
    level++;
  }

  return level;
};

// Helper function to determine relationship between departments
const getDepartmentRelationship = (targetDept: any, currentDept: any, allDepartments: any[]): string => {
  if (targetDept.parent_id === currentDept.id) {
    return "Child Department";
  }

  if (currentDept.parent_id === targetDept.id) {
    return "Parent Department";
  }

  if (targetDept.parent_id === currentDept.parent_id && targetDept.parent_id !== null) {
    return "Sibling Department";
  }

  // Check for cross-office communication
  const currentRoot = findRootDepartment(currentDept, allDepartments);
  const targetRoot = findRootDepartment(targetDept, allDepartments);

  if (currentRoot && targetRoot && currentRoot.id !== targetRoot.id) {
    if ((currentRoot.name === 'Main Office' && targetRoot.name === 'Branch Office') ||
        (currentRoot.name === 'Branch Office' && targetRoot.name === 'Main Office')) {
      return "Cross-Office";
    }
  }

  return "Other";
};

// Helper function to find root department
const findRootDepartment = (dept: any, allDepartments: any[]): any => {
  let currentDept = dept;
  const visited = new Set<number>();

  while (currentDept.parent_id !== null && !visited.has(currentDept.id)) {
    visited.add(currentDept.id);
    const parent = allDepartments.find(d => d.id === currentDept.parent_id);
    if (!parent) break;
    currentDept = parent;
  }

  return currentDept;
};

export const handleSearchUsers = async (req: Request, res: Response) => {
  try {
    const user = getCurrentUser(req);
    if (!user) {
      return res.status(401).json({ error: "Not authenticated" });
    }

    const { q } = req.query;
    const searchTerm = (q as string)?.toLowerCase().trim();

    if (!searchTerm || searchTerm.length < 1) {
      return res.status(400).json({ error: "Please enter a search term" });
    }

    const users = await User.findAll({
      where: {
        id: {
          [Op.ne]: user.id, // Exclude current user
        },
        [Op.or]: [
          {
            name: {
              [Op.like]: `%${searchTerm}%`,
            },
          },
          {
            email: {
              [Op.like]: `%${searchTerm}%`,
            },
          },
        ],
      },
      include: [{ association: "Department" }],
      limit: 10,
    });

    const userResults = users.map((u) => ({
      id: u.id,
      name: u.name,
      email: u.email,
      department: (u as any).Department?.name || "Unknown",
      role: u.role,
    }));

    res.json({ users: userResults });
  } catch (error) {
    console.error("Search users error:", error);
    res.status(500).json({ error: "Internal server error" });
  }
};

export const handleGetDashboardStats = async (req: Request, res: Response) => {
  try {
    const user = getCurrentUser(req);
    if (!user) {
      return res.status(401).json({ error: "Not authenticated" });
    }

    const totalFiles = await File.count({ where: { user_id: user.id } });
    const totalFolders = await Folder.count({ where: { user_id: user.id } });

    const files = await File.findAll({ where: { user_id: user.id } });
    const totalStorage = files.reduce((acc, file) => acc + file.size, 0);

    const sevenDaysAgo = new Date();
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
    const recentFiles = await File.count({
      where: {
        user_id: user.id,
        created_at: { [Op.gte]: sevenDaysAgo },
      },
    });

    const sharedByMeCount = await SharedFile.count({
      where: { from_user_id: user.id },
    });
    const sharedWithMeCount = await SharedFile.count({
      where: { to_user_id: user.id },
    });

    const recentActivities = await FileActivity.findAll({
      where: { user_id: user.id },
      include: [{ association: "file" }],
      order: [["created_at", "DESC"]],
      limit: 10,
    });

    const stats = {
      totalFiles,
      totalFolders,
      totalStorage,
      recentFiles,
      sharedByMeCount,
      sharedWithMeCount,
      recentActivities: recentActivities.map((activity) => ({
        id: activity.id,
        action: activity.action,
        fileName: (activity as any).file?.name || "Unknown",
        created_at: activity.created_at,
      })),
      storageLimit: 10 * 1024 * 1024 * 1024, // 10GB
    };

    res.json({ stats });
  } catch (error) {
    console.error("Get dashboard stats error:", error);
    res.status(500).json({ error: "Internal server error" });
  }
};

export const handleGetRecentFiles = async (req: Request, res: Response) => {
  try {
    const user = getCurrentUser(req);
    if (!user) {
      return res.status(401).json({ error: "Not authenticated" });
    }

    const { limit = 10 } = req.query;

    const files = await File.findAll({
      where: { user_id: user.id },
      include: [{ association: "folder" }],
      order: [["created_at", "DESC"]],
      limit: parseInt(limit as string),
    });

    const filesWithDetails = await Promise.all(
      files.map(async (file) => {
        const sharedCount = await SharedFile.count({
          where: { file_id: file.id },
        });

        return {
          id: file.id,
          name: file.name,
          type: "file" as const,
          size: file.size,
          modifiedAt: file.updated_at,
          sharedCount,
          folderName: (file as any).folder?.name || null,
        };
      }),
    );

    res.json({ files: filesWithDetails });
  } catch (error) {
    console.error("Get recent files error:", error);
    res.status(500).json({ error: "Internal server error" });
  }
};

export const handleGetEligibleUsersForSharing = async (req: Request, res: Response) => {
  try {
    const user = getCurrentUser(req);
    if (!user) {
      return res.status(401).json({ error: "Not authenticated" });
    }

    // Get all departments to build hierarchy map
    const allDepartments = await Department.findAll();

    // Get current user's department
    const currentDept = allDepartments.find(d => d.id === user.department_id);

    if (!currentDept) {
      return res.status(404).json({ error: "Your department not found" });
    }

    const eligibleDepartments = [];

    // Find parent department
    const parentDept = allDepartments.find(d => d.id === currentDept.parent_id);
    if (parentDept) {
      eligibleDepartments.push(parentDept);
    }

    // Find child departments
    const childDepts = allDepartments.filter(d => d.parent_id === currentDept.id);
    eligibleDepartments.push(...childDepts);

    // Find sibling departments (same parent)
    if (currentDept.parent_id) {
      const siblings = allDepartments.filter(d =>
        d.parent_id === currentDept.parent_id && d.id !== currentDept.id
      );
      eligibleDepartments.push(...siblings);
    } else {
      // For root departments (Main Office, Branch Office), check for cross-office communication
      const rootDepartments = allDepartments.filter(d => d.parent_id === null);

      // Allow Main Office ↔ Branch Office communication
      const otherRootDepts = rootDepartments.filter(d => {
        if (d.id === currentDept.id) return false;

        // Allow communication between Main Office and Branch Office
        if ((currentDept.name === 'Main Office' && d.name === 'Branch Office') ||
            (currentDept.name === 'Branch Office' && d.name === 'Main Office')) {
          return true;
        }

        return false;
      });

      eligibleDepartments.push(...otherRootDepts);
    }

    // Get users from all eligible departments
    const allUsers = [];

    for (const dept of eligibleDepartments) {
      const users = await User.findAll({
        where: {
          department_id: dept.id,
          id: { [Op.ne]: user.id }, // Exclude current user
        },
        attributes: ['id', 'name', 'email', 'role', 'department_id']
      });

      // Add department info to each user
      const usersWithDeptInfo = users.map(u => ({
        id: u.id,
        name: u.name,
        email: u.email,
        department: dept.name,
        department_id: dept.id,
        departmentName: dept.name,
        departmentLevel: calculateDepartmentLevel(dept, allDepartments),
        relationship: getDepartmentRelationship(dept, currentDept, allDepartments)
      }));

      allUsers.push(...usersWithDeptInfo);
    }

    res.json({
      currentDepartment: {
        id: currentDept.id,
        name: currentDept.name,
        level: calculateDepartmentLevel(currentDept, allDepartments),
        path: currentDept.path
      },
      eligibleUsers: allUsers
    });

  } catch (error) {
    console.error("Error getting eligible users for sharing:", error);
    res.status(500).json({ error: "Internal server error" });
  }
};
