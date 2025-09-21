import React, { useState, useEffect } from 'react';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Label } from '@/components/ui/label';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { FiBuilding, FiBriefcase, FiInfo } from 'react-icons/fi';

interface Department {
  id: string;
  name: string;
  parent_id?: string | null;
  path?: string;
}

interface DepartmentHierarchy {
  main_office: {
    root: Department;
    children: Department[];
  };
  branch_office: {
    root: Department;
    children: Department[];
  };
}

interface CascadingDepartmentSelectProps {
  value: string;
  onChange: (departmentId: string) => void;
  disabled?: boolean;
}

export function CascadingDepartmentSelect({ value, onChange, disabled }: CascadingDepartmentSelectProps) {
  const [departmentHierarchy, setDepartmentHierarchy] = useState<DepartmentHierarchy | null>(null);
  const [selectedBranchType, setSelectedBranchType] = useState<'main_office' | 'branch_office' | ''>('');
  const [availableSubDepartments, setAvailableSubDepartments] = useState<Department[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Fetch department hierarchy on component mount
  useEffect(() => {
    const fetchDepartmentHierarchy = async () => {
      try {
        setLoading(true);
        const response = await fetch('/api/admin/department-hierarchy');
        
        if (!response.ok) {
          throw new Error('Failed to fetch department hierarchy');
        }

        const data = await response.json();
        
        if (data.success && data.hierarchy) {
          setDepartmentHierarchy(data.hierarchy);
        } else {
          throw new Error('Invalid department hierarchy data');
        }
      } catch (err) {
        console.error('Error fetching department hierarchy:', err);
        setError('Failed to load department structure. Please refresh and try again.');
      } finally {
        setLoading(false);
      }
    };

    fetchDepartmentHierarchy();
  }, []);

  // Update available sub-departments when branch type changes
  useEffect(() => {
    if (!departmentHierarchy || !selectedBranchType) {
      setAvailableSubDepartments([]);
      return;
    }

    const branchData = departmentHierarchy[selectedBranchType];
    if (branchData && branchData.children) {
      // Flatten the hierarchical structure for easy selection
      const flattenDepartments = (depts: Department[]): Department[] => {
        const result: Department[] = [];
        
        const traverse = (dept: Department, level: number = 0) => {
          // Add current department with indentation indicator
          result.push({
            ...dept,
            name: '  '.repeat(level) + dept.name // Add indentation based on level
          });
          
          // Add children if they exist
          if ((dept as any).children && Array.isArray((dept as any).children)) {
            (dept as any).children.forEach((child: Department) => traverse(child, level + 1));
          }
        };

        depts.forEach(dept => traverse(dept));
        return result;
      };

      const flatDepartments = flattenDepartments(branchData.children);
      setAvailableSubDepartments([branchData.root, ...flatDepartments]);
    }
  }, [selectedBranchType, departmentHierarchy]);

  // Update selections when value changes externally
  useEffect(() => {
    if (value && departmentHierarchy) {
      // Find which branch this department belongs to
      const findBranchType = (deptId: string): 'main_office' | 'branch_office' | null => {
        // Check main office
        if (departmentHierarchy.main_office.root.id === deptId) {
          return 'main_office';
        }
        
        const mainOfficeDepts = flattenDepartmentArray(departmentHierarchy.main_office.children);
        if (mainOfficeDepts.some(d => d.id === deptId)) {
          return 'main_office';
        }

        // Check branch office
        if (departmentHierarchy.branch_office.root.id === deptId) {
          return 'branch_office';
        }
        
        const branchOfficeDepts = flattenDepartmentArray(departmentHierarchy.branch_office.children);
        if (branchOfficeDepts.some(d => d.id === deptId)) {
          return 'branch_office';
        }

        return null;
      };

      const branchType = findBranchType(value);
      if (branchType && branchType !== selectedBranchType) {
        setSelectedBranchType(branchType);
      }
    }
  }, [value, departmentHierarchy, selectedBranchType]);

  const flattenDepartmentArray = (depts: Department[]): Department[] => {
    const result: Department[] = [];
    
    const traverse = (dept: Department) => {
      result.push(dept);
      if ((dept as any).children && Array.isArray((dept as any).children)) {
        (dept as any).children.forEach(traverse);
      }
    };

    depts.forEach(traverse);
    return result;
  };

  const handleBranchTypeChange = (branchType: 'main_office' | 'branch_office') => {
    setSelectedBranchType(branchType);
    // Clear department selection when branch type changes
    onChange('');
  };

  const handleDepartmentChange = (departmentId: string) => {
    onChange(departmentId);
  };

  if (loading) {
    return (
      <div className="space-y-2">
        <Label>Department</Label>
        <Select disabled>
          <SelectTrigger>
            <SelectValue placeholder="Loading departments..." />
          </SelectTrigger>
        </Select>
      </div>
    );
  }

  if (error) {
    return (
      <div className="space-y-2">
        <Label>Department</Label>
        <Alert variant="destructive">
          <FiInfo className="h-4 w-4" />
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Step 1: Select Branch Type */}
      <div className="space-y-2">
        <Label>Office Type</Label>
        <Select 
          value={selectedBranchType} 
          onValueChange={handleBranchTypeChange}
          disabled={disabled}
        >
          <SelectTrigger>
            <SelectValue placeholder="Select office type" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="main_office">
              <div className="flex items-center space-x-2">
                <FiBuilding className="h-4 w-4" />
                <span>Main Office</span>
              </div>
            </SelectItem>
            <SelectItem value="branch_office">
              <div className="flex items-center space-x-2">
                <FiBriefcase className="h-4 w-4" />
                <span>Branch Office</span>
              </div>
            </SelectItem>
          </SelectContent>
        </Select>
      </div>

      {/* Step 2: Select Specific Department */}
      {selectedBranchType && (
        <div className="space-y-2">
          <Label>Department</Label>
          <Select 
            value={value} 
            onValueChange={handleDepartmentChange}
            disabled={disabled || !selectedBranchType}
          >
            <SelectTrigger>
              <SelectValue placeholder="Select department" />
            </SelectTrigger>
            <SelectContent>
              {availableSubDepartments.map((dept) => (
                <SelectItem key={dept.id} value={dept.id}>
                  {dept.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      )}

      {/* Information about department hierarchy */}
      {selectedBranchType && (
        <Alert>
          <FiInfo className="h-4 w-4" />
          <AlertDescription className="text-xs">
            {selectedBranchType === 'main_office' 
              ? 'Main Office hierarchy: Development Management → Adjustment Team → Professional Teams'
              : 'Branch Office hierarchy: Management → Verification Officer → Professional Teams'
            }
          </AlertDescription>
        </Alert>
      )}
    </div>
  );
}
