import React from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  FiCheckCircle,
  FiUser,
  FiMail,
  FiHome,
  FiShield,
} from "react-icons/fi";

interface EditUserSuccessNotificationProps {
  user: {
    id: string;
    name: string;
    email: string;
    department: string;
    role: string;
    status: string;
  };
  changes: string[];
  onClose: () => void;
}

export const EditUserSuccessNotification: React.FC<
  EditUserSuccessNotificationProps
> = ({ user, changes, onClose }) => {
  return (
    <Card className="border-blue-200 bg-blue-50">
      <CardContent className="p-4">
        <div className="flex items-start space-x-3">
          <FiCheckCircle className="h-5 w-5 text-blue-600 mt-0.5 flex-shrink-0" />
          <div className="flex-1 space-y-2">
            <div className="flex items-center justify-between">
              <h4 className="font-medium text-blue-900">
                User Updated Successfully!
              </h4>
              <button
                onClick={onClose}
                className="text-blue-600 hover:text-blue-800"
              >
                ×
              </button>
            </div>

            <div className="space-y-2 text-sm">
              <div className="flex items-center space-x-2">
                <FiUser className="h-4 w-4 text-blue-600" />
                <span className="text-blue-800">
                  <strong>{user.name}</strong> ({user.email})
                </span>
                <Badge
                  variant={user.role === "admin" ? "default" : "secondary"}
                  className="text-xs"
                >
                  {user.role}
                </Badge>
                <Badge
                  variant={user.status === "active" ? "default" : "destructive"}
                  className="text-xs"
                >
                  {user.status}
                </Badge>
              </div>

              <div className="flex items-center space-x-2">
                <FiHome className="h-4 w-4 text-blue-600" />
                <span className="text-blue-800">
                  Department: <strong>{user.department}</strong>
                </span>
              </div>

              {changes.length > 0 && (
                <div className="bg-blue-100 p-2 rounded">
                  <p className="text-blue-800 font-medium text-xs mb-1">
                    Changes made:
                  </p>
                  <ul className="text-blue-700 text-xs space-y-0.5">
                    {changes.map((change, index) => (
                      <li key={index}>• {change}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            <p className="text-xs text-blue-700">
              All changes have been saved and are now active.
            </p>
          </div>
        </div>
      </CardContent>
    </Card>
  );
};
