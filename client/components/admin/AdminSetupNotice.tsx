import React from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { FiInfo, FiServer, FiCode, FiExternalLink } from "react-icons/fi";

interface AdminSetupNoticeProps {
  title: string;
  description: string;
  features?: string[];
}

export const AdminSetupNotice: React.FC<AdminSetupNoticeProps> = ({
  title,
  description,
  features = [],
}) => {
  return (
    <Card className="border-dashed border-2 border-muted-foreground/25">
      <CardHeader>
        <div className="flex items-center space-x-2">
          <FiInfo className="h-5 w-5 text-blue-500" />
          <CardTitle className="text-lg">{title}</CardTitle>
          <Badge variant="outline" className="text-xs">
            Requires Server Setup
          </Badge>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <p className="text-muted-foreground">{description}</p>

        {features.length > 0 && (
          <div>
            <h4 className="font-medium mb-2">Available Features:</h4>
            <ul className="list-disc list-inside text-sm text-muted-foreground space-y-1">
              {features.map((feature, index) => (
                <li key={index}>{feature}</li>
              ))}
            </ul>
          </div>
        )}

        <div className="flex items-center space-x-4 pt-4 border-t">
          <div className="flex items-center space-x-2 text-sm text-muted-foreground">
            <FiServer className="h-4 w-4" />
            <span>Server-side APIs required</span>
          </div>
          <div className="flex items-center space-x-2 text-sm text-muted-foreground">
            <FiCode className="h-4 w-4" />
            <span>Frontend components ready</span>
          </div>
        </div>

        <div className="bg-blue-50 dark:bg-blue-950/20 border border-blue-200 dark:border-blue-800 rounded-lg p-3">
          <p className="text-sm text-blue-700 dark:text-blue-300">
            💡 <strong>Note:</strong> The admin dashboard UI is fully
            implemented and ready to use. To enable full functionality,
            implement the corresponding server-side API endpoints.
          </p>
        </div>
      </CardContent>
    </Card>
  );
};
