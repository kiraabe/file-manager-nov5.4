import React, { useState } from "react";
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
import { Checkbox } from "@/components/ui/checkbox";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Label } from "@/components/ui/label";
import { ScrollArea } from "@/components/ui/scroll-area";
import { FiFile, FiFolder, FiAlertTriangle, FiInfo } from "react-icons/fi";
import { FileItem } from "@/context/FileClipboardContext";

export interface ConflictItem {
  item: FileItem;
  conflictName: string;
  operation: "copy" | "move";
}

export interface ConflictResolution {
  action: "rename" | "overwrite" | "skip";
  applyToAll: boolean;
}

interface ConflictResolutionDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  conflicts: ConflictItem[];
  onResolve: (resolutions: Map<string, ConflictResolution>) => void;
  onCancel: () => void;
}

export const ConflictResolutionDialog: React.FC<ConflictResolutionDialogProps> = ({
  open,
  onOpenChange,
  conflicts,
  onResolve,
  onCancel,
}) => {
  const [resolutions, setResolutions] = useState<Map<string, ConflictResolution>>(new Map());
  const [globalAction, setGlobalAction] = useState<"rename" | "overwrite" | "skip">("rename");
  const [applyToAll, setApplyToAll] = useState(false);

  const handleActionChange = (itemId: string, action: "rename" | "overwrite" | "skip") => {
    setResolutions(prev => {
      const newResolutions = new Map(prev);
      newResolutions.set(itemId, { action, applyToAll: false });
      return newResolutions;
    });
  };

  const handleApplyToAllChange = (checked: boolean) => {
    setApplyToAll(checked);
    if (checked) {
      // Apply global action to all items
      const newResolutions = new Map<string, ConflictResolution>();
      conflicts.forEach(conflict => {
        newResolutions.set(conflict.item.id, { action: globalAction, applyToAll: true });
      });
      setResolutions(newResolutions);
    }
  };

  const handleGlobalActionChange = (action: "rename" | "overwrite" | "skip") => {
    setGlobalAction(action);
    if (applyToAll) {
      // Update all resolutions with the new global action
      const newResolutions = new Map<string, ConflictResolution>();
      conflicts.forEach(conflict => {
        newResolutions.set(conflict.item.id, { action, applyToAll: true });
      });
      setResolutions(newResolutions);
    }
  };

  const handleResolve = () => {
    // If apply to all is checked, use global action for all
    const finalResolutions = new Map<string, ConflictResolution>();
    
    if (applyToAll) {
      conflicts.forEach(conflict => {
        finalResolutions.set(conflict.item.id, { action: globalAction, applyToAll: true });
      });
    } else {
      // Use individual resolutions, defaulting to rename for unset items
      conflicts.forEach(conflict => {
        const resolution = resolutions.get(conflict.item.id) || { action: "rename", applyToAll: false };
        finalResolutions.set(conflict.item.id, resolution);
      });
    }

    onResolve(finalResolutions);
  };

  const getActionDescription = (action: "rename" | "overwrite" | "skip") => {
    switch (action) {
      case "rename":
        return "Create a copy with a new name (e.g., 'Copy of file.txt')";
      case "overwrite":
        return "Replace the existing file with the new one";
      case "skip":
        return "Skip this file and leave the existing one unchanged";
    }
  };

  const getActionIcon = (action: "rename" | "overwrite" | "skip") => {
    switch (action) {
      case "rename":
        return <FiFile className="h-4 w-4 text-blue-500" />;
      case "overwrite":
        return <FiAlertTriangle className="h-4 w-4 text-orange-500" />;
      case "skip":
        return <FiInfo className="h-4 w-4 text-gray-500" />;
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FiAlertTriangle className="h-5 w-5 text-orange-500" />
            File Conflicts Detected
          </DialogTitle>
          <DialogDescription>
            {conflicts.length} item{conflicts.length === 1 ? "" : "s"} already exist{conflicts.length === 1 ? "s" : ""} in the destination. 
            Choose how to resolve each conflict.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {/* Apply to All Option */}
          {conflicts.length > 1 && (
            <div className="p-4 bg-muted/50 rounded-lg space-y-3">
              <div className="flex items-center space-x-2">
                <Checkbox
                  id="apply-to-all"
                  checked={applyToAll}
                  onCheckedChange={handleApplyToAllChange}
                />
                <Label htmlFor="apply-to-all" className="font-medium">
                  Apply same action to all conflicts
                </Label>
              </div>

              {applyToAll && (
                <RadioGroup value={globalAction} onValueChange={handleGlobalActionChange}>
                  <div className="flex items-center space-x-2">
                    <RadioGroupItem value="rename" id="global-rename" />
                    <Label htmlFor="global-rename" className="flex items-center gap-2">
                      {getActionIcon("rename")}
                      Rename all conflicting items
                    </Label>
                  </div>
                  <div className="flex items-center space-x-2">
                    <RadioGroupItem value="overwrite" id="global-overwrite" />
                    <Label htmlFor="global-overwrite" className="flex items-center gap-2">
                      {getActionIcon("overwrite")}
                      Overwrite all existing items
                    </Label>
                  </div>
                  <div className="flex items-center space-x-2">
                    <RadioGroupItem value="skip" id="global-skip" />
                    <Label htmlFor="global-skip" className="flex items-center gap-2">
                      {getActionIcon("skip")}
                      Skip all conflicting items
                    </Label>
                  </div>
                </RadioGroup>
              )}
            </div>
          )}

          {/* Individual Conflict Resolution */}
          {!applyToAll && (
            <ScrollArea className="max-h-64">
              <div className="space-y-3">
                {conflicts.map((conflict) => {
                  const currentResolution = resolutions.get(conflict.item.id)?.action || "rename";
                  
                  return (
                    <div key={conflict.item.id} className="p-3 border rounded-lg space-y-3">
                      <div className="flex items-center gap-3">
                        {conflict.item.type === "folder" ? (
                          <FiFolder className="h-5 w-5 text-blue-500" />
                        ) : (
                          <FiFile className="h-5 w-5 text-gray-500" />
                        )}
                        <div className="flex-1">
                          <div className="font-medium">{conflict.item.name}</div>
                          <div className="text-sm text-muted-foreground">
                            Conflicts with: <span className="font-medium">{conflict.conflictName}</span>
                          </div>
                        </div>
                        <Badge variant="outline" className="text-xs">
                          {conflict.operation === "copy" ? "Copy" : "Move"}
                        </Badge>
                      </div>

                      <RadioGroup 
                        value={currentResolution} 
                        onValueChange={(value) => handleActionChange(conflict.item.id, value as "rename" | "overwrite" | "skip")}
                      >
                        <div className="flex items-center space-x-2">
                          <RadioGroupItem value="rename" id={`${conflict.item.id}-rename`} />
                          <Label htmlFor={`${conflict.item.id}-rename`} className="flex items-center gap-2 text-sm">
                            {getActionIcon("rename")}
                            Rename
                          </Label>
                        </div>
                        <div className="flex items-center space-x-2">
                          <RadioGroupItem value="overwrite" id={`${conflict.item.id}-overwrite`} />
                          <Label htmlFor={`${conflict.item.id}-overwrite`} className="flex items-center gap-2 text-sm">
                            {getActionIcon("overwrite")}
                            Overwrite
                          </Label>
                        </div>
                        <div className="flex items-center space-x-2">
                          <RadioGroupItem value="skip" id={`${conflict.item.id}-skip`} />
                          <Label htmlFor={`${conflict.item.id}-skip`} className="flex items-center gap-2 text-sm">
                            {getActionIcon("skip")}
                            Skip
                          </Label>
                        </div>
                      </RadioGroup>
                    </div>
                  );
                })}
              </div>
            </ScrollArea>
          )}

          {/* Action Description */}
          <div className="p-3 bg-blue-50 dark:bg-blue-950/20 rounded-lg">
            <div className="text-sm">
              <strong>Selected action:</strong> {getActionDescription(applyToAll ? globalAction : "varies")}
            </div>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onCancel}>
            Cancel
          </Button>
          <Button onClick={handleResolve}>
            Apply Resolution{conflicts.length > 1 ? "s" : ""}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default ConflictResolutionDialog;
