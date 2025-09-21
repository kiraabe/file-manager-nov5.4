import React, { useState, useEffect } from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { FiUsers, FiArrowUp, FiArrowDown, FiArrowRight, FiInfo } from "react-icons/fi";
import { toast } from "sonner";

interface Department {
  id: number;
  name: string;
  level: number;
  department_type: 'main_office' | 'branch_office' | 'admin';
}

interface User {
  id: string;
  name: string;
  email: string;
  department: string;
  department_id: number;
}

interface HierarchicalFileShareProps {
  isOpen: boolean;
  onClose: () => void;
  fileId: string;
  fileName: string;
  currentUserDepartmentId: number;
}

export const HierarchicalFileShare: React.FC<HierarchicalFileShareProps> = ({
  isOpen,
  onClose,
  fileId,
  fileName,
  currentUserDepartmentId
}) => {
  const [eligibleUsers, setEligibleUsers] = useState<(User & { departmentName: string; departmentLevel: number; relationship: string })[]>([]);
  const [selectedUserId, setSelectedUserId] = useState<string>("");
  const [isLoading, setIsLoading] = useState(false);
  const [isDepartmentLoading, setIsDepartmentLoading] = useState(false);
  const [transmissionRules, setTransmissionRules] = useState<string[]>([]);
  const [currentDepartment, setCurrentDepartment] = useState<Department | null>(null);

  useEffect(() => {
    if (isOpen && currentUserDepartmentId) {
      loadCurrentDepartment();
      loadEligibleUsers();
      loadTransmissionRules();
    }
  }, [isOpen, currentUserDepartmentId]);

  const loadCurrentDepartment = async () => {
    console.log('🔍 Loading current department for user, ID:', currentUserDepartmentId);
    setIsDepartmentLoading(true);

    try {
      const token = localStorage.getItem('authToken');
      if (!token) {
        console.error('❌ No auth token available for department lookup');
        toast.error('Authentication required to load department information');
        return;
      }

      const response = await fetch(`/api/admin/departments`, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        }
      });

      if (response.ok) {
        const departments = await response.json();
        console.log('📋 All departments loaded:', departments.length);

        const current = departments.find((d: Department) => d.id === currentUserDepartmentId);
        if (current) {
          console.log('✅ Found user department:', current.name, 'Level:', current.level, 'Type:', current.department_type);
          setCurrentDepartment(current);
        } else {
          console.error('❌ User department not found in list, ID:', currentUserDepartmentId);
          toast.error('Your department information could not be found');
        }
      } else {
        console.error('❌ Failed to fetch departments, status:', response.status);
        toast.error('Failed to load department information');
      }
    } catch (error) {
      console.error('❌ Error loading current department:', error);
      toast.error('Error loading department information');
    } finally {
      setIsDepartmentLoading(false);
    }
  };

  const loadEligibleUsers = async () => {
    console.log('👥 Loading eligible users for user department ID:', currentUserDepartmentId);
    setIsLoading(true);

    try {
      const token = localStorage.getItem('authToken');

      // First get eligible departments
      const deptResponse = await fetch(`/api/admin/departments/${currentUserDepartmentId}/transmission-eligible`, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        }
      });

      if (!deptResponse.ok) {
        throw new Error('Failed to load eligible departments');
      }

      const eligibleDepartments = await deptResponse.json();
      console.log('✅ Eligible departments loaded:', eligibleDepartments.length);

      // Then get users from all eligible departments
      const allUsers = [];

      for (const dept of eligibleDepartments) {
        try {
          const usersResponse = await fetch(`/api/admin/users?department_id=${dept.id}`, {
            headers: {
              'Authorization': `Bearer ${token}`,
              'Content-Type': 'application/json'
            }
          });

          if (usersResponse.ok) {
            const data = await usersResponse.json();
            const users = data.users || [];

            // Add department info and relationship to each user
            const usersWithDeptInfo = users.map((user: User) => ({
              ...user,
              departmentName: dept.name,
              departmentLevel: dept.level,
              relationship: getDepartmentRelationship(dept)
            }));

            allUsers.push(...usersWithDeptInfo);
            console.log(`  - Loaded ${users.length} users from ${dept.name}`);
          }
        } catch (error) {
          console.warn(`Failed to load users from ${dept.name}:`, error);
        }
      }

      console.log(`✅ Total eligible users loaded: ${allUsers.length}`);
      setEligibleUsers(allUsers);

      if (allUsers.length === 0) {
        toast.info('No users available for file transmission from your current level');
      }

    } catch (error) {
      console.error('❌ Error loading eligible users:', error);
      toast.error('Error loading eligible users');
      setEligibleUsers([]);
    } finally {
      setIsLoading(false);
    }
  };

  const loadTransmissionRules = () => {
    const rules = [
      "📤 Immediate parent department (Level X - 1)",
      "👥 Sibling departments (Level X, same parent)",
      "📤 Direct children departments (Level X + 1)",
      "🏢 Level 1: Main Office ↔ Branch Office",
      "❌ No grandparents/grandchildren (2+ levels)"
    ];
    setTransmissionRules(rules);
  };



  const handleShare = async () => {
    if (!selectedUserId) {
      toast.error('Please select a user to share with');
      return;
    }

    setIsLoading(true);
    try {
      const token = localStorage.getItem('authToken');
      const response = await fetch(`/api/files/${fileId}/share`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          to_user_id: selectedUserId
        })
      });

      if (response.ok) {
        toast.success('File shared successfully');
        onClose();
      } else {
        const error = await response.json();
        toast.error(error.error || 'Failed to share file');
      }
    } catch (error) {
      console.error('Error sharing file:', error);
      toast.error('Error sharing file');
    } finally {
      setIsLoading(false);
    }
  };

  const getDepartmentRelationship = (dept: Department) => {
    if (!currentDepartment) return "Unknown";

    if (dept.level > currentDepartment.level) {
      return "Child Department";
    } else if (dept.level < currentDepartment.level) {
      return "Parent Department";
    } else if (dept.level === 1 && currentDepartment.level === 1 &&
               dept.department_type !== currentDepartment.department_type) {
      return "Cross-Office";
    } else {
      return "Sibling Department";
    }
  };

  const getUserIcon = (relationship: string) => {
    switch (relationship) {
      case "Parent Department":
        return <FiArrowUp className="h-4 w-4 text-blue-500" />;
      case "Child Department":
        return <FiArrowDown className="h-4 w-4 text-green-500" />;
      case "Cross-Office":
        return <FiArrowRight className="h-4 w-4 text-purple-500" />;
      case "Sibling Department":
        return <FiArrowRight className="h-4 w-4 text-orange-500" />;
      default:
        return <FiUsers className="h-4 w-4 text-gray-500" />;
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FiUsers className="h-5 w-5" />
            Share File: {fileName}
          </DialogTitle>
          <DialogDescription>
            Select a department and user based on your organization's file transmission rules.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-6">
          {/* Current User Department Info */}
          {isDepartmentLoading ? (
            <Card className="bg-muted/50">
              <CardContent className="pt-4">
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <div className="animate-spin h-4 w-4 border-2 border-current border-t-transparent rounded-full"></div>
                  <span>Detecting your department from account...</span>
                </div>
              </CardContent>
            </Card>
          ) : currentDepartment ? (
            <Card className="bg-blue-50 border-blue-200 dark:bg-blue-950/30 dark:border-blue-800">
              <CardContent className="pt-4">
                <div className="flex flex-col gap-2">
                  <div className="flex items-center gap-2 text-sm font-medium text-blue-900 dark:text-blue-100">
                    <FiUsers className="h-4 w-4" />
                    <span>Sending From (Your Account):</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-blue-800 dark:text-blue-200">{currentDepartment.name}</span>
                    <Badge variant="secondary" className="bg-blue-100 text-blue-800 border-blue-300">
                      Level {currentDepartment.level}
                    </Badge>
                    <Badge variant="outline" className="border-blue-300 text-blue-700">
                      {currentDepartment.department_type.replace('_', ' ').toUpperCase()}
                    </Badge>
                  </div>
                  <p className="text-xs text-blue-700 dark:text-blue-300">
                    Files can only be sent to departments within your hierarchy level (±1 level)
                  </p>
                </div>
              </CardContent>
            </Card>
          ) : (
            <Card className="bg-red-50 border-red-200 dark:bg-red-950/30 dark:border-red-800">
              <CardContent className="pt-4">
                <div className="flex items-center gap-2 text-sm text-red-700 dark:text-red-300">
                  <span>⚠️ Could not detect your department. Please try again.</span>
                </div>
              </CardContent>
            </Card>
          )}

          {/* Transmission Rules Info */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm flex items-center gap-2">
                <FiInfo className="h-4 w-4" />
                File Transmission Rules
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-0">
              <div className="space-y-2 text-sm text-muted-foreground">
                {transmissionRules.map((rule, index) => (
                  <div key={index} className="flex items-start gap-2">
                    <span className="text-xs">•</span>
                    <span>{rule}</span>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>

          {/* User Selection */}
          <div className="space-y-2">
            <Label htmlFor="user">Select User to Share With</Label>
            <Select value={selectedUserId} onValueChange={setSelectedUserId} disabled={isLoading}>
              <SelectTrigger>
                <SelectValue
                  placeholder={isLoading ? "Loading eligible users..." : "Choose a user based on hierarchy rules"}
                />
              </SelectTrigger>
              <SelectContent>
                {eligibleUsers.map((user) => (
                  <SelectItem key={user.id} value={user.id}>
                    <div className="flex items-center gap-3 py-1">
                      {getUserIcon(user.relationship)}
                      <div className="flex flex-col flex-1">
                        <div className="flex items-center gap-2">
                          <span className="font-medium">{user.name}</span>
                          <Badge variant="outline" className="text-xs">
                            {user.relationship}
                          </Badge>
                        </div>
                        <div className="flex items-center gap-2 text-xs text-muted-foreground">
                          <span>{user.email}</span>
                          <span>•</span>
                          <span>{user.departmentName} (Level {user.departmentLevel})</span>
                        </div>
                      </div>
                    </div>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            {!isLoading && eligibleUsers.length === 0 && (
              <p className="text-sm text-muted-foreground">
                No users available for file transmission from your hierarchy level
              </p>
            )}
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={isLoading}>
            Cancel
          </Button>
          <Button 
            onClick={handleShare} 
            disabled={!selectedUserId || isLoading}
          >
            {isLoading ? 'Sharing...' : 'Share File'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
