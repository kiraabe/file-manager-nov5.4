import React from "react";
import { useNavigate } from "react-router-dom";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { FiTool, FiX } from "react-icons/fi";

interface MaintenanceNotificationDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  message?: string;
}

export const MaintenanceNotificationDialog: React.FC<
  MaintenanceNotificationDialogProps
> = ({
  open,
  onOpenChange,
  message = "System is currently under maintenance. Please check back later.",
}) => {
  const navigate = useNavigate();
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md bg-gradient-to-br from-orange-50 to-red-50 border-orange-200">
        <DialogHeader>
          <div className="flex items-center justify-center mb-2">
            <div className="bg-orange-100 p-3 rounded-full">
              <FiTool className="h-8 w-8 text-orange-600" />
            </div>
          </div>
          <DialogTitle className="text-center text-orange-800 text-xl">
            System Under Maintenance
          </DialogTitle>
          <DialogDescription className="text-center text-orange-700">
            {message}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="bg-orange-100 border border-orange-200 rounded-lg p-4">
            <div className="flex items-center text-orange-800 mb-2">
              <FiTool className="h-4 w-4 mr-2" />
              <span className="font-medium">Maintenance in Progress</span>
            </div>
            <p className="text-sm text-orange-700">
              We apologize for any inconvenience and appreciate your patience.
              Please try again later when maintenance is complete.
            </p>
          </div>

          <div className="flex justify-center pt-2">
            <Button
              onClick={() => onOpenChange(false)}
              className="bg-orange-600 hover:bg-orange-700 text-white"
            >
              <FiX className="h-4 w-4 mr-2" />
              Close
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};
