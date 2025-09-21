import React from "react";
import { Layout } from "@/components/layout/Layout";
import { EnhancedFileManager } from "@/components/file-manager/EnhancedFileManager";
import { useAuth } from "@/context/AuthContext";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  FiCopy,
  FiScissors,
  FiMove,
  FiMousePointer,
  FiSmartphone,
  FiRotateCcw,
} from "react-icons/fi";

export const EnhancedDashboard: React.FC = () => {
  const { user } = useAuth();

  return (
    <Layout>
      <div className="container mx-auto px-4 py-6 space-y-6">
        {/* Welcome Header */}
        <div className="flex flex-col gap-4">
          <div>
            <h1 className="text-3xl font-bold">
              Welcome back, {user?.name || "User"}!
            </h1>
            <p className="text-muted-foreground">
              Manage your files with enhanced copy, paste, and drag & drop
              functionality.
            </p>
          </div>

          {/* Feature highlights */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-sm flex items-center gap-2">
                  <FiCopy className="h-4 w-4 text-blue-600" />
                  Copy & Paste
                </CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-xs text-muted-foreground">
                  Right-click to copy files and folders, then paste them
                  anywhere
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-sm flex items-center gap-2">
                  <FiMove className="h-4 w-4 text-green-600" />
                  Drag & Drop
                </CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-xs text-muted-foreground">
                  Drag files between folders with visual feedback and animations
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-sm flex items-center gap-2">
                  <FiSmartphone className="h-4 w-4 text-purple-600" />
                  Touch Support
                </CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-xs text-muted-foreground">
                  Long press and swipe gestures for mobile devices
                </p>
              </CardContent>
            </Card>
          </div>
        </div>

        {/* Instructions */}
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">How to Use</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
              <div className="space-y-3">
                <div className="flex items-start gap-3">
                  <Badge variant="outline" className="mt-0.5">
                    <FiMousePointer className="h-3 w-3 mr-1" />
                    Desktop
                  </Badge>
                  <div>
                    <p className="font-medium">Right-click context menu</p>
                    <p className="text-muted-foreground text-xs">
                      Copy, cut, paste, and move files
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <Badge variant="outline" className="mt-0.5">
                    <FiMove className="h-3 w-3 mr-1" />
                    Drag
                  </Badge>
                  <div>
                    <p className="font-medium">Drag & drop to move</p>
                    <p className="text-muted-foreground text-xs">
                      Drag files onto folders or breadcrumb navigation
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <Badge variant="outline" className="mt-0.5">
                    <FiRotateCcw className="h-3 w-3 mr-1" />
                    Undo
                  </Badge>
                  <div>
                    <p className="font-medium">Undo last action</p>
                    <p className="text-muted-foreground text-xs">
                      Revert recent copy, move, or paste operations
                    </p>
                  </div>
                </div>
              </div>

              <div className="space-y-3">
                <div className="flex items-start gap-3">
                  <Badge variant="outline" className="mt-0.5">
                    <FiSmartphone className="h-3 w-3 mr-1" />
                    Mobile
                  </Badge>
                  <div>
                    <p className="font-medium">Long press for context menu</p>
                    <p className="text-muted-foreground text-xs">
                      Tap and hold to access file operations
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <Badge variant="outline" className="mt-0.5">
                    <FiScissors className="h-3 w-3 mr-1" />
                    Swipe
                  </Badge>
                  <div>
                    <p className="font-medium">Swipe for quick actions</p>
                    <p className="text-muted-foreground text-xs">
                      Swipe left to move, swipe right to share
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <Badge variant="outline" className="mt-0.5">
                    <FiCopy className="h-3 w-3 mr-1" />
                    Visual
                  </Badge>
                  <div>
                    <p className="font-medium">Real-time feedback</p>
                    <p className="text-muted-foreground text-xs">
                      Status bar shows clipboard contents and operations
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Enhanced File Manager */}
        <Card className="flex-1">
          <CardHeader>
            <CardTitle>File Manager</CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <div className="h-[600px]">
              <EnhancedFileManager
                onSelectionChange={(items) => {
                  console.log("Selected items:", items);
                }}
              />
            </div>
          </CardContent>
        </Card>
      </div>
    </Layout>
  );
};

export default EnhancedDashboard;
