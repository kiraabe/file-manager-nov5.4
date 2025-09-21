import React, { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { FiSettings, FiCheckCircle, FiAlertTriangle, FiRefreshCw } from 'react-icons/fi';
import { toast } from 'sonner';

interface Department {
  id: number;
  name: string;
  parent_id: number | null;
  level: number;
  hierarchy: string;
  path: string;
}

interface SetupResult {
  success: boolean;
  message: string;
  departments: Department[];
  structure: {
    mainOfficeId: number;
    branchOfficeId: number;
    systemAdminId: number;
  };
}

export const DepartmentSetup: React.FC = () => {
  const [isLoading, setIsLoading] = useState(false);
  const [setupResult, setSetupResult] = useState<SetupResult | null>(null);
  const [error, setError] = useState<string>('');

  const handleSetupDepartments = async () => {
    setIsLoading(true);
    setError('');
    setSetupResult(null);

    try {
      const token = localStorage.getItem('authToken');
      const response = await fetch('/api/admin/setup-departments', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        }
      });

      const data = await response.json();

      if (response.ok && data.success) {
        setSetupResult(data);
        toast.success('Department structure created successfully!');
      } else {
        throw new Error(data.error || 'Failed to setup departments');
      }
    } catch (error: any) {
      setError(error.message);
      toast.error(`Setup failed: ${error.message}`);
    } finally {
      setIsLoading(false);
    }
  };

  const renderDepartmentTree = (departments: Department[]) => {
    return (
      <div className="space-y-2">
        {departments.map((dept) => {
          const indent = dept.level * 20;
          const getIcon = (level: number) => {
            switch (level) {
              case 0: return '📁';
              case 1: return '📂';
              case 2: return '📄';
              default: return '🔹';
            }
          };

          return (
            <div 
              key={dept.id} 
              className="flex items-center space-x-2 py-1"
              style={{ marginLeft: `${indent}px` }}
            >
              <span className="text-lg">{getIcon(dept.level)}</span>
              <Badge variant="outline" className="text-xs">
                {dept.id}
              </Badge>
              <span className="font-medium">{dept.name}</span>
              <span className="text-xs text-muted-foreground">
                {dept.path}
              </span>
            </div>
          );
        })}
      </div>
    );
  };

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center space-x-2">
            <FiSettings className="h-5 w-5" />
            <span>Landholding Department Setup</span>
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <Alert>
            <FiAlertTriangle className="h-4 w-4" />
            <AlertDescription>
              <strong>Warning:</strong> This will delete all existing departments and create a new landholding-specific structure. 
              This action cannot be undone. Make sure to backup any important data first.
            </AlertDescription>
          </Alert>

          <div className="space-y-4">
            <h3 className="font-semibold">New Structure Overview:</h3>
            <div className="bg-muted p-4 rounded-md text-sm space-y-1">
              <div>📁 <strong>Main Office</strong></div>
              <div className="ml-4">📂 Landholding Development Management Officer</div>
              <div className="ml-8">📄 Landholding Adjustment Team (ይዞታ ማስተካከል ቡድን)</div>
              <div className="ml-12">🔹 Landholding Professional Team A</div>
              <div className="ml-12">🔹 Landholding Professional Team B</div>
              
              <div className="pt-2">📁 <strong>Branch Office</strong></div>
              <div className="ml-4">📂 Branch Office Management</div>
              <div className="ml-8">📄 Landholding Verification Officer</div>
              <div className="ml-12">🔹 Branch Landholding Professional Team A</div>
              <div className="ml-12">🔹 Branch Landholding Professional Team B</div>
              
              <div className="pt-2">📁 <strong>System Administration</strong> (Independent)</div>
            </div>

            <h3 className="font-semibold">File Transmission Rules:</h3>
            <div className="bg-muted p-4 rounded-md text-sm space-y-1">
              <div>• <strong>One step up/down only:</strong> Child ↔ Parent</div>
              <div>• <strong>Sibling communication:</strong> Teams at same level can share</div>
              <div>• <strong>Cross-office communication:</strong> Main Office Management ↔ Branch Office Management</div>
              <div>• <strong>No multi-level jumps:</strong> Level 3 cannot directly send to Level 1</div>
            </div>

            <Button 
              onClick={handleSetupDepartments}
              disabled={isLoading}
              className="w-full"
            >
              {isLoading ? (
                <>
                  <FiRefreshCw className="h-4 w-4 mr-2 animate-spin" />
                  Setting up departments...
                </>
              ) : (
                <>
                  <FiSettings className="h-4 w-4 mr-2" />
                  Setup Landholding Department Structure
                </>
              )}
            </Button>
          </div>
        </CardContent>
      </Card>

      {error && (
        <Alert className="border-red-200 bg-red-50">
          <FiAlertTriangle className="h-4 w-4 text-red-600" />
          <AlertDescription className="text-red-800">
            <strong>Setup Failed:</strong> {error}
          </AlertDescription>
        </Alert>
      )}

      {setupResult && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center space-x-2 text-green-600">
              <FiCheckCircle className="h-5 w-5" />
              <span>Setup Complete!</span>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              <Alert className="border-green-200 bg-green-50">
                <FiCheckCircle className="h-4 w-4 text-green-600" />
                <AlertDescription className="text-green-800">
                  {setupResult.message}
                </AlertDescription>
              </Alert>

              <div>
                <h3 className="font-semibold mb-2">Created Department Structure:</h3>
                <div className="bg-gray-50 p-4 rounded-md max-h-60 overflow-y-auto">
                  {renderDepartmentTree(setupResult.departments)}
                </div>
              </div>

              <div className="grid grid-cols-3 gap-4">
                <div className="text-center p-3 bg-blue-50 rounded-md">
                  <div className="font-semibold text-blue-800">Main Office ID</div>
                  <div className="text-2xl font-bold text-blue-600">
                    {setupResult.structure.mainOfficeId}
                  </div>
                </div>
                <div className="text-center p-3 bg-green-50 rounded-md">
                  <div className="font-semibold text-green-800">Branch Office ID</div>
                  <div className="text-2xl font-bold text-green-600">
                    {setupResult.structure.branchOfficeId}
                  </div>
                </div>
                <div className="text-center p-3 bg-purple-50 rounded-md">
                  <div className="font-semibold text-purple-800">System Admin ID</div>
                  <div className="text-2xl font-bold text-purple-600">
                    {setupResult.structure.systemAdminId}
                  </div>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
};

export default DepartmentSetup;
