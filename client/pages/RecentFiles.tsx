import React, { useState, useEffect } from "react";
import { Layout } from "@/components/layout/Layout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  FiClock,
  FiFile,
  FiDownload,
  FiShare2,
  FiMoreVertical,
} from "react-icons/fi";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { format } from "date-fns";

interface RecentFile {
  id: string;
  name: string;
  type: string;
  size: number;
  modifiedAt: Date;
  accessedAt: Date;
}

export const RecentFiles: React.FC = () => {
  const [recentFiles, setRecentFiles] = useState<RecentFile[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    loadRecentFiles();
  }, []);

  const loadRecentFiles = async () => {
    try {
      const token = localStorage.getItem("authToken");
      if (!token) return;

      const response = await fetch("/api/files/recent", {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      if (response.ok) {
        const data = await response.json();
        const recentFilesData = data.files || [];
        setRecentFiles(
          recentFilesData
            .map((file: any) => ({
              id: file.id,
              name: file.name,
              type: file.type || "file",
              size: file.size || 0,
              modifiedAt: file.modifiedAt
                ? new Date(file.modifiedAt)
                : new Date(),
              accessedAt: file.accessedAt
                ? new Date(file.accessedAt)
                : new Date(),
            }))
            .filter(
              (file: any) =>
                file.modifiedAt instanceof Date &&
                !isNaN(file.modifiedAt.getTime()) &&
                file.accessedAt instanceof Date &&
                !isNaN(file.accessedAt.getTime()),
            ),
        );
      }
    } catch (error) {
      console.error("Failed to load recent files:", error);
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
      return "Invalid date";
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
                <div key={i} className="h-16 bg-muted rounded"></div>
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
              <FiClock className="h-8 w-8 mr-3 text-primary" />
              Recent Files
            </h1>
            <p className="text-muted-foreground mt-1">
              Files you've accessed recently
            </p>
          </div>
          <Badge variant="secondary" className="text-sm">
            {recentFiles.length} files
          </Badge>
        </div>

        {recentFiles.length === 0 ? (
          <Card className="text-center py-12">
            <CardContent>
              <FiClock className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
              <h3 className="text-lg font-semibold mb-2">No recent files</h3>
              <p className="text-muted-foreground">
                Files you access will appear here for quick reference.
              </p>
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-3">
            {recentFiles.map((file) => (
              <Card key={file.id} className="hover:shadow-md transition-shadow">
                <CardContent className="p-4">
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
                          <span>Accessed {formatDate(file.accessedAt)}</span>
                          <span>•</span>
                          <span>Modified {formatDate(file.modifiedAt)}</span>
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
                          <FiDownload className="h-4 w-4 mr-2" />
                          Download
                        </DropdownMenuItem>
                        <DropdownMenuItem>
                          <FiShare2 className="h-4 w-4 mr-2" />
                          Share
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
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

export default RecentFiles;
