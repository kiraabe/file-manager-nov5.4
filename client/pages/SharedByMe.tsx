import React, { useState, useEffect } from "react";
import { Layout } from "@/components/layout/Layout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  FiUsers,
  FiFile,
  FiShare2,
  FiMoreVertical,
  FiEye,
  FiX,
} from "react-icons/fi";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { format } from "date-fns";

interface SharedFile {
  id: string;
  name: string;
  type: string;
  size: number;
  sharedAt: Date;
  sharedWith: {
    id: string;
    name: string;
    email: string;
  }[];
  permissions: "view" | "edit";
}

export const SharedByMe: React.FC = () => {
  const [sharedFiles, setSharedFiles] = useState<SharedFile[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    loadSharedFiles();
  }, []);

  const loadSharedFiles = async () => {
    try {
      const token = localStorage.getItem("authToken");
      if (!token) return;

      const response = await fetch("/api/files/shared", {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      if (response.ok) {
        const data = await response.json();
        // Use the sharedByMe data from the response
        const sharedByMeFiles = data.sharedByMe || [];
        setSharedFiles(
          sharedByMeFiles
            .map((file: any) => ({
              id: file.id,
              name: file.name,
              type: file.type,
              size: file.size,
              sharedAt: file.modifiedAt
                ? new Date(file.modifiedAt)
                : new Date(),
              sharedWith: file.sharedWithUsers
                ? file.sharedWithUsers.map(
                    (userName: string, index: number) => ({
                      id: `user-${index}`,
                      name: userName,
                      email: `${userName.toLowerCase().replace(" ", ".")}@company.com`,
                    }),
                  )
                : [],
              permissions: "view" as const,
            }))
            .filter(
              (file: any) =>
                file.sharedAt instanceof Date &&
                !isNaN(file.sharedAt.getTime()),
            ),
        );
      }
    } catch (error) {
      console.error("Failed to load shared files:", error);
    } finally {
      setIsLoading(false);
    }
  };

  const formatFileSize = (bytes: number) => {
    if (bytes === 0) return "0 Bytes";
    const k = 1024;
    const sizes = ["Bytes", "KB", "MB", "GB"];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + " " + sizes[i];
  };

  const formatDate = (date: Date) => {
    try {
      if (!date || !(date instanceof Date) || isNaN(date.getTime())) {
        return "Unknown date";
      }
      return format(date, "MMM d, yyyy");
    } catch (error) {
      console.warn("Date formatting error:", error);
      return "Unknown date";
    }
  };

  const handleRevokeAccess = async (fileId: string, userId: string) => {
    try {
      const token = localStorage.getItem("authToken");
      const response = await fetch(`/api/files/${fileId}/share`, {
        method: "DELETE",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ userId }),
      });

      if (response.ok) {
        loadSharedFiles(); // Refresh the list
      }
    } catch (error) {
      console.error("Failed to revoke access:", error);
    }
  };

  if (isLoading) {
    return (
      <Layout>
        <div className="p-6">
          <div className="animate-pulse space-y-4">
            <div className="h-8 bg-muted rounded w-1/4"></div>
            <div className="space-y-3">
              {[1, 2, 3, 4, 5].map((i) => (
                <div key={i} className="h-20 bg-muted rounded"></div>
              ))}
            </div>
          </div>
        </div>
      </Layout>
    );
  }

  return (
    <Layout>
      <div className="p-6 space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold flex items-center">
              <FiUsers className="h-8 w-8 mr-3 text-primary" />
              Sent
            </h1>
            <p className="text-muted-foreground mt-1">
              Files you've shared with others
            </p>
          </div>
          <Badge variant="secondary" className="text-sm">
            {sharedFiles.length} files
          </Badge>
        </div>

        {sharedFiles.length === 0 ? (
          <Card className="text-center py-12">
            <CardContent>
              <FiShare2 className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
              <h3 className="text-lg font-semibold mb-2">No shared files</h3>
              <p className="text-muted-foreground">
                When you share files with others, they'll appear here.
              </p>
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-4">
            {sharedFiles.map((file) => (
              <Card key={file.id} className="hover:shadow-md transition-shadow">
                <CardContent className="p-6">
                  <div className="space-y-4">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center space-x-4">
                        <div className="p-2 rounded-lg bg-primary/10">
                          <FiFile className="h-5 w-5 text-primary" />
                        </div>
                        <div>
                          <h3 className="font-medium">{file.name}</h3>
                          <div className="flex items-center space-x-4 text-sm text-muted-foreground">
                            <span>{formatFileSize(file.size)}</span>
                            <span>•</span>
                            <span>Shared {formatDate(file.sharedAt)}</span>
                            <span>•</span>
                            <Badge variant="outline" className="text-xs">
                              {file.permissions}
                            </Badge>
                          </div>
                        </div>
                      </div>
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="sm">
                            <FiMoreVertical className="h-4 w-4" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem>
                            <FiEye className="h-4 w-4 mr-2" />
                            View File
                          </DropdownMenuItem>
                          <DropdownMenuItem>
                            <FiShare2 className="h-4 w-4 mr-2" />
                            Manage Sharing
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>

                    <div>
                      <h4 className="text-sm font-medium mb-3">Shared with:</h4>
                      <div className="space-y-2">
                        {file.sharedWith.map((user) => (
                          <div
                            key={user.id}
                            className="flex items-center justify-between p-2 rounded-lg bg-muted/50"
                          >
                            <div className="flex items-center space-x-3">
                              <Avatar className="h-8 w-8">
                                <AvatarFallback className="text-xs">
                                  {user.name.charAt(0).toUpperCase()}
                                </AvatarFallback>
                              </Avatar>
                              <div>
                                <p className="text-sm font-medium">
                                  {user.name}
                                </p>
                                <p className="text-xs text-muted-foreground">
                                  {user.email}
                                </p>
                              </div>
                            </div>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() =>
                                handleRevokeAccess(file.id, user.id)
                              }
                              className="text-destructive hover:text-destructive"
                            >
                              <FiX className="h-4 w-4" />
                            </Button>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>
    </Layout>
  );
};

export default SharedByMe;
