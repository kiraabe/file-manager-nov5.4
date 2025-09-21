import React, { useState, useEffect } from 'react';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { FiBriefcase } from "react-icons/fi";

interface Department {
  id: number;
  name: string;
  parent_id?: number | null;
  level: number;
  department_type: 'main_office' | 'branch_office' | 'admin';
  children?: Department[];
}

interface HierarchicalDepartmentSelectProps {
  value: string;
  onChange: (value: string) => void;
  required?: boolean;
  className?: string;
  placeholder?: string;
  showAdminDepartments?: boolean;
}

export const HierarchicalDepartmentSelect: React.FC<HierarchicalDepartmentSelectProps> = ({
  value,
  onChange,
  required = false,
  className = "",
  placeholder = "Select department",
  showAdminDepartments = false
}) => {
  const [topLevelDepartments, setTopLevelDepartments] = useState<Department[]>([]);
  const [selectedTopLevel, setSelectedTopLevel] = useState<string>("");
  const [subDepartments, setSubDepartments] = useState<Department[]>([]);
  const [allDepartments, setAllDepartments] = useState<Department[]>([]);
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    loadDepartments();
  }, []);

  const loadDepartments = async () => {
    setIsLoading(true);
    try {
      const token = localStorage.getItem('authToken');

      // Fetch departments with the new landholding structure
      let response = await fetch('/api/admin/department-hierarchy', {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        }
      });

      // If admin endpoint fails, fall back to hierarchical endpoint
      if (!response.ok && response.status === 403) {
        response = await fetch('/api/admin/departments/hierarchical', {
          headers: {
            'Authorization': `Bearer ${token}`,
            'Content-Type': 'application/json'
          }
        });
      }

      // Final fallback to auth endpoint for basic departments
      if (!response.ok && response.status === 403) {
        response = await fetch('/api/auth/departments');
      }

      if (response.ok) {
        const data = await response.json();

        // For the new landholding structure, we only want root level departments for initial selection
        const rootDepartments = [];
        let allDeptsList = [];

        // Handle the new hierarchical response format from /api/admin/department-hierarchy
        if (data.success && data.hierarchy) {
          // Extract from hierarchical structure
          const hierarchy = data.hierarchy;

          if (hierarchy.main_office && hierarchy.main_office.root) {
            rootDepartments.push(hierarchy.main_office.root);
            allDeptsList.push(hierarchy.main_office.root);
            // Flatten children and add to allDeptsList
            if (hierarchy.main_office.children) {
              const flattenChildren = (children: any[]): any[] => {
                let result: any[] = [];
                children.forEach(child => {
                  result.push(child);
                  if (child.children) {
                    result = result.concat(flattenChildren(child.children));
                  }
                });
                return result;
              };
              allDeptsList = allDeptsList.concat(flattenChildren(hierarchy.main_office.children));
            }
          }

          if (hierarchy.branch_office && hierarchy.branch_office.root) {
            rootDepartments.push(hierarchy.branch_office.root);
            allDeptsList.push(hierarchy.branch_office.root);
            // Flatten children and add to allDeptsList
            if (hierarchy.branch_office.children) {
              const flattenChildren = (children: any[]): any[] => {
                let result: any[] = [];
                children.forEach(child => {
                  result.push(child);
                  if (child.children) {
                    result = result.concat(flattenChildren(child.children));
                  }
                });
                return result;
              };
              allDeptsList = allDeptsList.concat(flattenChildren(hierarchy.branch_office.children));
            }
          }

          // Use flatList if available as fallback
          if (data.flatList && Array.isArray(data.flatList)) {
            allDeptsList = data.flatList;
          }
        } else if (Array.isArray(data)) {
          // Handle flat array response
          allDeptsList = data;
          const rootDepts = data.filter(dept => dept.parent_id === null);

          // Separate Main Office and Branch Office from System Admin
          const mainOffice = rootDepts.find(dept => dept.name === 'Main Office');
          const branchOffice = rootDepts.find(dept => dept.name === 'Branch Office');
          const systemAdmin = rootDepts.find(dept => dept.name === 'System Administration');

          if (mainOffice) rootDepartments.push(mainOffice);
          if (branchOffice) rootDepartments.push(branchOffice);

          // Only show System Administration if explicitly requested
          if (showAdminDepartments && systemAdmin) {
            rootDepartments.push(systemAdmin);
          }
        } else if (data.main_office || data.branch_office || data.admin) {
          // Handle legacy hierarchical response format
          if (data.main_office && data.main_office.length > 0) {
            rootDepartments.push(...data.main_office.filter(dept => dept.parent_id === null));
            allDeptsList = allDeptsList.concat(data.main_office);
          }
          if (data.branch_office && data.branch_office.length > 0) {
            rootDepartments.push(...data.branch_office.filter(dept => dept.parent_id === null));
            allDeptsList = allDeptsList.concat(data.branch_office);
          }
          if (showAdminDepartments && data.admin && data.admin.length > 0) {
            rootDepartments.push(...data.admin.filter(dept => dept.parent_id === null));
            allDeptsList = allDeptsList.concat(data.admin);
          }
        }

        setTopLevelDepartments(rootDepartments);

        // Store all departments for sub-department lookup
        setAllDepartments(allDeptsList);

        // If there's a value, determine which top-level department it belongs to
        if (value) {
          const selectedDept = allDeptsList.find(d => d.id.toString() === value);
          if (selectedDept) {
            const topLevelDept = findTopLevelParent(selectedDept, rootDepartments, allDeptsList);
            if (topLevelDept) {
              setSelectedTopLevel(topLevelDept.id.toString());
              updateSubDepartments(topLevelDept, allDeptsList);
            }
          }
        }
      }
    } catch (error) {
      console.error('Failed to load departments:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const findTopLevelParent = (dept: Department, topLevels: Department[], allDepts: Department[]): Department | null => {
    // If the department is top-level
    if (topLevels.find(tl => tl.id === dept.id)) {
      return dept;
    }

    // Find which top-level department this department belongs to by traversing parent chain
    let currentDept = dept;
    while (currentDept.parent_id !== null) {
      const parent = allDepts.find(d => d.id === currentDept.parent_id);
      if (!parent) break;
      currentDept = parent;
    }

    // Check if we reached a top-level department
    return topLevels.find(tl => tl.id === currentDept.id) || null;
  };

  const updateSubDepartments = (topLevelDept: Department, allDepts?: Department[]) => {
    const departments = allDepts || allDepartments;

    // Find all departments that are direct or indirect children of the selected top-level department
    const subDepts = departments.filter(dept => {
      if (dept.id === topLevelDept.id) return false; // Exclude the top-level itself

      // Check if this department is a descendant of topLevelDept
      let currentDept = dept;
      while (currentDept.parent_id !== null) {
        if (currentDept.parent_id === topLevelDept.id) {
          return true; // Direct child
        }
        const parent = departments.find(d => d.id === currentDept.parent_id);
        if (!parent) break;
        currentDept = parent;

        // If we've reached the top level and it matches, this is a descendant
        if (currentDept.id === topLevelDept.id) {
          return true;
        }
      }
      return false;
    });

    setSubDepartments(subDepts);
  };

  const handleTopLevelChange = (topLevelId: string) => {
    setSelectedTopLevel(topLevelId);
    const selectedDept = topLevelDepartments.find(d => d.id.toString() === topLevelId);
    if (selectedDept) {
      updateSubDepartments(selectedDept);
      // Reset the final selection since office type changed
      onChange("");
    }
  };

  const getDepartmentDisplayName = (dept: Department) => {
    // Calculate the depth by traversing the parent chain
    let depth = 0;
    let currentDept = dept;
    const checkedIds = new Set(); // Prevent infinite loops

    while (currentDept.parent_id !== null && !checkedIds.has(currentDept.id)) {
      checkedIds.add(currentDept.id);
      const parent = allDepartments.find(d => d.id === currentDept.parent_id);
      if (!parent) break;
      currentDept = parent;
      depth++;
    }

    // Adjust depth for sub-departments (don't count the root office level)
    const displayDepth = Math.max(0, depth - 1);
    const indent = "  ".repeat(displayDepth);
    return `${indent}${dept.name}`;
  };

  return (
    <div className="space-y-4">
      {/* Top-level department selection */}
      <div className="space-y-2">
        <Label htmlFor="top-level-department">Office Type</Label>
        <div className="relative">
          <FiBriefcase className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground z-10" />
          <Select
            value={selectedTopLevel}
            onValueChange={handleTopLevelChange}
            disabled={isLoading}
          >
            <SelectTrigger className={`pl-10 ${className}`}>
              <SelectValue placeholder={isLoading ? "Loading..." : "Select office type"} />
            </SelectTrigger>
            <SelectContent>
              {topLevelDepartments.map((dept) => (
                <SelectItem key={dept.id} value={dept.id.toString()}>
                  {dept.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Sub-department selection */}
      {selectedTopLevel && (
        <div className="space-y-2">
          <Label htmlFor="department">Department</Label>
          <div className="relative">
            <FiBriefcase className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground z-10" />
            <Select
              value={value}
              onValueChange={onChange}
              required={required}
              disabled={isLoading}
            >
              <SelectTrigger className={`pl-10 ${className}`}>
                <SelectValue placeholder={subDepartments.length > 0 ? placeholder : "No departments available"} />
              </SelectTrigger>
              <SelectContent>
                {subDepartments.length > 0 ? (
                  subDepartments.map((dept) => (
                    <SelectItem key={dept.id} value={dept.id.toString()}>
                      {getDepartmentDisplayName(dept)}
                    </SelectItem>
                  ))
                ) : (
                  <SelectItem value="" disabled>
                    No departments available for this office type
                  </SelectItem>
                )}
              </SelectContent>
            </Select>
          </div>
        </div>
      )}
    </div>
  );
};
