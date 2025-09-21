import React from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { FiLock, FiInfo, FiShield, FiUser } from "react-icons/fi";

interface UploadNotAllowedDialogProps {
  isOpen: boolean;
  onClose: () => void;
  reason?: "permissions" | "storage" | "disabled" | "role_restricted";
  userRole?: string;
}

export const UploadNotAllowedDialog: React.FC<UploadNotAllowedDialogProps> = ({
  isOpen,
  onClose,
  reason = "permissions",
  userRole = "user",
}) => {
  const getDialogContent = () => {
    switch (reason) {
      case "storage":
        return {
          icon: <FiShield className="h-6 w-6 text-orange-500" />,
          title: "Storage Limit Reached",
          description:
            "You cannot upload files because your storage quota has been exceeded.",
          details: [
            "Your storage space is full",
            "Delete some files to free up space",
            "Contact your administrator to increase your storage limit",
          ],
          badgeText: "Storage Full",
          badgeVariant: "destructive" as const,
        };

      case "disabled":
        return {
          icon: <FiLock className="h-6 w-6 text-red-500" />,
          title: "Account Disabled",
          description:
            "Your account has been disabled and you cannot upload files.",
          details: [
            "Your account status is currently disabled",
            "Contact your administrator to reactivate your account",
            "You can still view existing files",
          ],
          badgeText: "Account Disabled",
          badgeVariant: "destructive" as const,
        };

      case "role_restricted":
        return {
          icon: <FiUser className="h-6 w-6 text-blue-500" />,
          title: "Role Restriction",
          description: `Your role (${userRole}) does not have file upload permissions.`,
          details: [
            `Current role: ${userRole}`,
            "File upload permission not granted to your role",
            "Contact your administrator to request upload permissions",
          ],
          badgeText: `${userRole} Role`,
          badgeVariant: "secondary" as const,
        };

      default: // permissions
        return {
          icon: <FiLock className="h-6 w-6 text-amber-500" />,
          title: "Upload Permission Required",
          description:
            "You don't have permission to upload files to this system.",
          details: [
            "File upload permission is required",
            "Your current permissions don't include file uploads",
            "Contact your administrator to request upload access",
          ],
          badgeText: "No Upload Permission",
          badgeVariant: "secondary" as const,
        };
    }
  };

  const content = getDialogContent();

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <div className="flex items-center gap-3 mb-2">
            {content.icon}
            <DialogTitle className="text-lg">{content.title}</DialogTitle>
          </div>
          <DialogDescription className="text-base">
            {content.description}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="flex justify-center">
            <Badge variant={content.badgeVariant} className="text-sm px-3 py-1">
              {content.badgeText}
            </Badge>
          </div>

          <div className="bg-muted/50 rounded-lg p-4">
            <div className="flex items-start gap-2 mb-3">
              <FiInfo className="h-4 w-4 text-muted-foreground mt-0.5 flex-shrink-0" />
              <span className="text-sm font-medium text-muted-foreground">
                What you can do:
              </span>
            </div>
            <ul className="space-y-2">
              {content.details.map((detail, index) => (
                <li
                  key={index}
                  className="text-sm text-muted-foreground flex items-start gap-2"
                >
                  <span className="w-1 h-1 bg-muted-foreground rounded-full mt-2 flex-shrink-0" />
                  {detail}
                </li>
              ))}
            </ul>
          </div>

          {reason === "storage" && (
            <div className="bg-orange-50 dark:bg-orange-950/20 border border-orange-200 dark:border-orange-800 rounded-lg p-3">
              <p className="text-sm text-orange-800 dark:text-orange-200">
                💡 <strong>Tip:</strong> Try deleting old or unused files to
                free up space for new uploads.
              </p>
            </div>
          )}

          {reason === "permissions" && (
            <div className="bg-blue-50 dark:bg-blue-950/20 border border-blue-200 dark:border-blue-800 rounded-lg p-3">
              <p className="text-sm text-blue-800 dark:text-blue-200">
                💡 <strong>Tip:</strong> Ask your administrator to grant you
                "files.upload" permission.
              </p>
            </div>
          )}
        </div>

        <DialogFooter>
          <Button onClick={onClose} className="w-full">
            I Understand
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
