import React, { useState } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  FiCheckCircle,
  FiMail,
  FiUser,
  FiKey,
  FiCopy,
  FiCheck,
} from "react-icons/fi";

interface CreateUserSuccessNotificationProps {
  user: {
    id: string;
    name: string;
    email: string;
    department: string;
    role: string;
    email_sent: boolean;
    password?: string;
  };
  onClose: () => void;
}

export const CreateUserSuccessNotification: React.FC<
  CreateUserSuccessNotificationProps
> = ({ user, onClose }) => {
  const [copied, setCopied] = useState(false);

  const handleCopyPassword = async () => {
    if (user.password) {
      try {
        await navigator.clipboard.writeText(user.password);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      } catch (err) {
        console.error("Failed to copy password:", err);
      }
    }
  };

  return (
    <Card className="border-green-200 bg-green-50">
      <CardContent className="p-4">
        <div className="flex items-start space-x-3">
          <FiCheckCircle className="h-5 w-5 text-green-600 mt-0.5 flex-shrink-0" />
          <div className="flex-1 space-y-2">
            <div className="flex items-center justify-between">
              <h4 className="font-medium text-green-900">
                User Created Successfully!
              </h4>
              <button
                onClick={onClose}
                className="text-green-600 hover:text-green-800"
              >
                ×
              </button>
            </div>

            <div className="space-y-2 text-sm">
              <div className="flex items-center space-x-2">
                <FiUser className="h-4 w-4 text-green-600" />
                <span className="text-green-800">
                  <strong>{user.name}</strong> ({user.email})
                </span>
                <Badge
                  variant={user.role === "admin" ? "default" : "secondary"}
                  className="text-xs"
                >
                  {user.role}
                </Badge>
              </div>

              <div className="flex items-center space-x-2">
                <FiKey className="h-4 w-4 text-green-600" />
                <span className="text-green-800">
                  Department: <strong>{user.department}</strong>
                </span>
              </div>

              {/* Password Display - only show if password is available and email wasn't sent */}
              {user.password && !user.email_sent && (
                <div className="bg-blue-50 border border-blue-200 p-3 rounded-lg">
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center space-x-2">
                      <FiKey className="h-4 w-4 text-blue-600" />
                      <span className="font-medium text-blue-900">
                        Generated Password:
                      </span>
                    </div>
                    <Button
                      onClick={handleCopyPassword}
                      size="sm"
                      variant="outline"
                      className="h-6 text-xs"
                    >
                      {copied ? (
                        <>
                          <FiCheck className="h-3 w-3 mr-1" />
                          Copied!
                        </>
                      ) : (
                        <>
                          <FiCopy className="h-3 w-3 mr-1" />
                          Copy
                        </>
                      )}
                    </Button>
                  </div>
                  <div className="font-mono text-sm bg-white p-2 rounded border">
                    {user.password}
                  </div>
                  <p className="text-xs text-blue-700 mt-2">
                    💡 Share this password with the user. They should change it
                    on first login.
                  </p>
                </div>
              )}

              {user.email_sent ? (
                <div className="flex items-center space-x-2 bg-green-100 p-2 rounded">
                  <FiMail className="h-4 w-4 text-green-600" />
                  <span className="text-green-800">
                    ✅ Login credentials sent to <strong>{user.email}</strong>
                  </span>
                </div>
              ) : (
                <div className="flex items-center space-x-2 bg-yellow-100 p-2 rounded">
                  <FiMail className="h-4 w-4 text-yellow-600" />
                  <span className="text-yellow-800">
                    ⚠️ Email not sent - please share credentials manually
                  </span>
                </div>
              )}
            </div>

            <p className="text-xs text-green-700">
              The user can now log in with their email and the generated
              password. They should change their password on first login.
            </p>
          </div>
        </div>
      </CardContent>
    </Card>
  );
};
