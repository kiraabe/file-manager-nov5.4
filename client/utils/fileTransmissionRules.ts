// File transmission rules for the landholding department structure

export interface Department {
  id: number;
  name: string;
  parent_id: number | null;
  path: string;
  level?: number;
}

export interface User {
  id: string;
  name: string;
  email: string;
  department_id: number;
  department?: Department;
}

/**
 * Calculate the depth/level of a department in the hierarchy
 */
export const calculateDepartmentLevel = (dept: Department, allDepartments: Department[]): number => {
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

/**
 * Find the root department (Main Office, Branch Office, or System Administration)
 */
export const findRootDepartment = (dept: Department, allDepartments: Department[]): Department | null => {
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

/**
 * Check if two departments are siblings (same parent)
 */
export const areSiblings = (dept1: Department, dept2: Department): boolean => {
  return dept1.parent_id !== null && dept1.parent_id === dept2.parent_id;
};

/**
 * Check if dept1 is a direct parent of dept2
 */
export const isDirectParent = (dept1: Department, dept2: Department): boolean => {
  return dept2.parent_id === dept1.id;
};

/**
 * Check if dept1 is a direct child of dept2
 */
export const isDirectChild = (dept1: Department, dept2: Department): boolean => {
  return dept1.parent_id === dept2.id;
};

/**
 * Check if departments can communicate according to landholding rules:
 * - One step up/down only (parent ↔ child)
 * - Siblings can communicate
 * - Cross-office communication between level 1 departments only
 */
export const canDepartmentsCommunicate = (
  fromDept: Department,
  toDept: Department,
  allDepartments: Department[]
): boolean => {
  // Same department
  if (fromDept.id === toDept.id) {
    return false; // Cannot send to self
  }

  // Direct parent-child relationship
  if (isDirectParent(fromDept, toDept) || isDirectChild(fromDept, toDept)) {
    return true;
  }

  // Sibling relationship
  if (areSiblings(fromDept, toDept)) {
    return true;
  }

  // Special rule: Cross-office communication between level 1 departments
  // (Main Office Management ↔ Branch Office Management)
  const fromRoot = findRootDepartment(fromDept, allDepartments);
  const toRoot = findRootDepartment(toDept, allDepartments);
  
  if (fromRoot && toRoot && fromRoot.id !== toRoot.id) {
    // Different root departments
    const fromLevel = calculateDepartmentLevel(fromDept, allDepartments);
    const toLevel = calculateDepartmentLevel(toDept, allDepartments);
    
    // Both must be level 1 (direct children of root)
    if (fromLevel === 1 && toLevel === 1) {
      // Must be Main Office ↔ Branch Office (not System Admin)
      const isValidCrossOffice = (
        (fromRoot.name === 'Main Office' && toRoot.name === 'Branch Office') ||
        (fromRoot.name === 'Branch Office' && toRoot.name === 'Main Office')
      );
      return isValidCrossOffice;
    }
  }

  return false;
};

/**
 * Get all users that the current user can send files to
 */
export const getAllowedRecipients = (
  currentUser: User,
  allUsers: User[],
  allDepartments: Department[]
): User[] => {
  const currentUserDept = allDepartments.find(d => d.id === currentUser.department_id);
  if (!currentUserDept) {
    return []; // No department found
  }

  return allUsers.filter(user => {
    // Don't include self
    if (user.id === currentUser.id) {
      return false;
    }

    const userDept = allDepartments.find(d => d.id === user.department_id);
    if (!userDept) {
      return false;
    }

    return canDepartmentsCommunicate(currentUserDept, userDept, allDepartments);
  });
};

/**
 * Get transmission rule explanation for UI
 */
export const getTransmissionRuleExplanation = (
  fromDept: Department,
  toDept: Department,
  allDepartments: Department[]
): string => {
  if (fromDept.id === toDept.id) {
    return "Cannot send to your own department";
  }

  if (isDirectParent(fromDept, toDept)) {
    return "Sending to direct subordinate department";
  }

  if (isDirectChild(fromDept, toDept)) {
    return "Sending to direct parent department";
  }

  if (areSiblings(fromDept, toDept)) {
    return "Sending to sibling department";
  }

  const fromRoot = findRootDepartment(fromDept, allDepartments);
  const toRoot = findRootDepartment(toDept, allDepartments);
  
  if (fromRoot && toRoot && fromRoot.id !== toRoot.id) {
    const fromLevel = calculateDepartmentLevel(fromDept, allDepartments);
    const toLevel = calculateDepartmentLevel(toDept, allDepartments);
    
    if (fromLevel === 1 && toLevel === 1) {
      return "Cross-office communication (management level)";
    }
  }

  return "Transmission not allowed - violates department hierarchy rules";
};

/**
 * Validate if a transmission is allowed and return detailed result
 */
export interface TransmissionValidation {
  allowed: boolean;
  reason: string;
  ruleType: 'parent-child' | 'sibling' | 'cross-office' | 'forbidden';
}

export const validateTransmission = (
  fromUser: User,
  toUser: User,
  allDepartments: Department[]
): TransmissionValidation => {
  const fromDept = allDepartments.find(d => d.id === fromUser.department_id);
  const toDept = allDepartments.find(d => d.id === toUser.department_id);

  if (!fromDept || !toDept) {
    return {
      allowed: false,
      reason: "Department information not found",
      ruleType: 'forbidden'
    };
  }

  if (fromDept.id === toDept.id) {
    return {
      allowed: false,
      reason: "Cannot send files within the same department",
      ruleType: 'forbidden'
    };
  }

  const canCommunicate = canDepartmentsCommunicate(fromDept, toDept, allDepartments);
  
  if (!canCommunicate) {
    return {
      allowed: false,
      reason: "File transmission not allowed between these departments",
      ruleType: 'forbidden'
    };
  }

  // Determine the type of allowed communication
  if (isDirectParent(fromDept, toDept) || isDirectChild(fromDept, toDept)) {
    return {
      allowed: true,
      reason: "Direct parent-child department relationship",
      ruleType: 'parent-child'
    };
  }

  if (areSiblings(fromDept, toDept)) {
    return {
      allowed: true,
      reason: "Sibling departments at the same hierarchy level",
      ruleType: 'sibling'
    };
  }

  // Must be cross-office if we reach here
  return {
    allowed: true,
    reason: "Cross-office communication between management levels",
    ruleType: 'cross-office'
  };
};
