import React from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { FiAlertTriangle } from "react-icons/fi";

interface UnsupportedFileDialogProps {
  isOpen: boolean;
  onClose: () => void;
}

export const UnsupportedFileDialog: React.FC<UnsupportedFileDialogProps> = ({
  isOpen,
  onClose,
}) => {
  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center space-x-2 text-destructive">
            <FiAlertTriangle className="h-5 w-5" />
            <span>Unsupported File Type</span>
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-4">
          <p className="text-sm text-muted-foreground">
            Unsupported file type. Please upload only the allowed formats (PDF, DOC, DOCX, XLS, XLSX, PPT, PPTX, TXT, CSV, JSON, XML, DWG, DXF).
          </p>

          <div className="flex justify-center">
            <Button onClick={onClose} className="min-w-24">
              OK
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};
