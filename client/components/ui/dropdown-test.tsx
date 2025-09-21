import React, { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { FiUser, FiTestTube, FiCheckCircle } from 'react-icons/fi';

interface TestUser {
  id: string;
  name: string;
  email: string;
  departmentName: string;
  relationship: string;
}

interface DropdownTestProps {
  className?: string;
}

export const DropdownTest: React.FC<DropdownTestProps> = ({ className }) => {
  const [selectedUserId, setSelectedUserId] = useState<string>('');
  
  // Generate test data with long names to test text wrapping
  const testUsers: TestUser[] = [
    {
      id: '1',
      name: 'John Doe',
      email: 'john.doe@company.com',
      departmentName: 'Landholding Development Management Officer',
      relationship: 'Parent Department'
    },
    {
      id: '2', 
      name: 'Jane Smith With Very Long Name That Should Wrap',
      email: 'jane.smith.with.very.long.email@company-domain.com',
      departmentName: 'Engineering and Technical Development Coordination Department',
      relationship: 'Child Department'
    },
    {
      id: '3',
      name: 'Bob Johnson',
      email: 'bob@company.com',
      departmentName: 'HR',
      relationship: 'Sibling Department'
    },
    {
      id: '4',
      name: 'Alice Williams',
      email: 'alice.williams@company.com', 
      departmentName: 'Marketing and Communications Division',
      relationship: 'Cross-Office'
    },
    {
      id: '5',
      name: 'Charlie Brown With Another Very Long Name',
      email: 'charlie.brown.with.long.email@company-domain.com',
      departmentName: 'Administrative Support and Customer Relations Department',
      relationship: 'Parent Department'
    }
  ];

  const getRelationshipBadgeColor = (relationship: string) => {
    switch (relationship.toLowerCase()) {
      case 'parent department': return 'bg-blue-100 text-blue-800 border-blue-200';
      case 'child department': return 'bg-green-100 text-green-800 border-green-200';
      case 'sibling department': return 'bg-yellow-100 text-yellow-800 border-yellow-200';
      case 'cross-office': return 'bg-purple-100 text-purple-800 border-purple-200';
      default: return 'bg-gray-100 text-gray-800 border-gray-200';
    }
  };

  const getRelationshipDisplayName = (relationship: string) => {
    switch (relationship.toLowerCase()) {
      case 'parent department': return 'Parent Dept';
      case 'child department': return 'Child Dept';
      case 'sibling department': return 'Sibling Dept';
      case 'cross-office': return 'Cross-Office';
      default: return relationship;
    }
  };

  const selectedUser = testUsers.find(user => user.id === selectedUserId);

  return (
    <Card className={className}>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <FiTestTube className="h-5 w-5" />
          Dropdown Test - Share File Dialog User Selection
        </CardTitle>
      </CardHeader>
      
      <CardContent className="space-y-4">
        {/* Test Description */}
        <div className="p-3 bg-blue-50 rounded-lg">
          <p className="text-sm text-blue-800">
            <strong>Test:</strong> This tests the improved user selection dropdown with:
          </p>
          <ul className="text-xs text-blue-700 mt-1 ml-4 list-disc">
            <li>Proper text wrapping and truncation</li>
            <li>Non-overlapping department and role badges</li>
            <li>Clean scrollable list with proper spacing</li>
            <li>Improved z-index handling</li>
            <li>Better collision detection</li>
          </ul>
        </div>

        {/* User Selection Dropdown */}
        <div className="space-y-2">
          <label className="flex items-center gap-2 text-sm font-medium">
            <FiUser className="h-4 w-4" />
            Select User to Share With *
          </label>
          
          <Select value={selectedUserId} onValueChange={setSelectedUserId}>
            <SelectTrigger className="h-auto min-h-[2.5rem]">
              <SelectValue placeholder="Choose a user from your organization" />
            </SelectTrigger>
            <SelectContent
              className="select-content-improved max-h-[300px] w-full min-w-[400px] z-50"
              position="popper"
              align="start"
              sideOffset={4}
              avoidCollisions={true}
              collisionPadding={8}
            >
              <div className="max-h-[280px] overflow-y-auto scrollbar-thin">
                {testUsers.map((user) => (
                  <SelectItem
                    key={user.id}
                    value={user.id}
                    className="select-item-improved cursor-pointer hover:bg-accent focus:bg-accent p-3"
                  >
                    <div className="w-full py-2">
                      {/* User Info Row */}
                      <div className="flex items-start gap-3 mb-2">
                        <FiUser className="h-4 w-4 mt-0.5 text-muted-foreground flex-shrink-0" />
                        <div className="flex-1 min-w-0">
                          <div className="font-medium text-sm truncate" title={user.name}>
                            {user.name}
                          </div>
                          <div className="text-xs text-muted-foreground truncate" title={user.email}>
                            {user.email}
                          </div>
                        </div>
                      </div>
                      
                      {/* Department & Role Tags */}
                      <div className="flex flex-wrap gap-1 ml-7">
                        <Badge 
                          variant="outline" 
                          className="text-xs px-2 py-0.5 max-w-[150px] truncate"
                          title={user.departmentName}
                        >
                          {user.departmentName}
                        </Badge>
                        <Badge 
                          className={`text-xs px-2 py-0.5 max-w-[100px] truncate ${getRelationshipBadgeColor(user.relationship)}`}
                          title={`Relationship: ${user.relationship}`}
                        >
                          {getRelationshipDisplayName(user.relationship)}
                        </Badge>
                      </div>
                    </div>
                  </SelectItem>
                ))}
              </div>
            </SelectContent>
          </Select>
        </div>

        {/* Selected User Preview */}
        {selectedUser && (
          <div className="p-4 bg-green-50 rounded-lg border border-green-200">
            <div className="flex items-start gap-3">
              <FiCheckCircle className="h-5 w-5 text-green-600 mt-0.5 flex-shrink-0" />
              <div className="flex-1 min-w-0">
                <div className="font-medium text-green-900 truncate" title={selectedUser.name}>
                  {selectedUser.name}
                </div>
                <div className="text-green-700 text-sm truncate" title={selectedUser.email}>
                  {selectedUser.email}
                </div>
                <div className="flex flex-wrap gap-2 mt-2">
                  <Badge 
                    variant="outline" 
                    className="text-xs bg-white border-green-300 text-green-800"
                    title={selectedUser.departmentName}
                  >
                    {selectedUser.departmentName.length > 20 
                      ? `${selectedUser.departmentName.substring(0, 20)}...` 
                      : selectedUser.departmentName
                    }
                  </Badge>
                  <Badge 
                    className={`text-xs ${getRelationshipBadgeColor(selectedUser.relationship)}`}
                    title={`Relationship: ${selectedUser.relationship}`}
                  >
                    {getRelationshipDisplayName(selectedUser.relationship)}
                  </Badge>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Test Results */}
        <div className="p-3 bg-gray-50 rounded-lg">
          <p className="text-xs text-gray-600">
            <strong>Expected Results:</strong>
          </p>
          <ul className="text-xs text-gray-600 mt-1 ml-4 list-disc">
            <li>✅ Dropdown expands without overlapping other UI elements</li>
            <li>✅ Long department names are truncated with ellipsis and show full text on hover</li>
            <li>✅ User names and emails are truncated properly</li>
            <li>✅ Badges are wrapped cleanly to next line when needed</li>
            <li>✅ Scrollbar appears when needed and is styled properly</li>
            <li>✅ All text is readable and non-overlapping</li>
          </ul>
        </div>

        {/* Reset Button */}
        <Button
          variant="outline"
          onClick={() => setSelectedUserId('')}
          className="w-full"
        >
          Reset Selection
        </Button>
      </CardContent>
    </Card>
  );
};
