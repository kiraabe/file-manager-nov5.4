import React, { useState, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import {
  FiShield,
  FiAlertTriangle,
  FiCheck,
  FiRefreshCw,
  FiEye,
  FiLock,
} from "react-icons/fi";
import axios from "axios";
import { toast } from "sonner";
import { formatDateTime } from "@/utils/dateUtils";

interface SecuritySummary {
  total: number;
  secure: number;
  withIssues: number;
  commonIssues: string[];
}

interface PasswordPolicy {
  minLength: number;
  maxLength: number;
  requireUppercase: boolean;
  requireLowercase: boolean;
  requireNumbers: boolean;
  requireSpecialChars: boolean;
  maxPasswordAgeDays: number;
}

export const PasswordSecurityOverview: React.FC = () => {
  const [loading, setLoading] = useState(false);
  const [securitySummary, setSecuritySummary] =
    useState<SecuritySummary | null>(null);
  const [passwordPolicy, setPasswordPolicy] = useState<PasswordPolicy | null>(
    null,
  );
  const [lastCheck, setLastCheck] = useState<Date | null>(null);

  useEffect(() => {
    loadPasswordPolicy();
  }, []);

  const loadPasswordPolicy = async () => {
    try {
      const token = localStorage.getItem("authToken");
      const response = await axios.get("/api/security/password-policy", {
        headers: { Authorization: `Bearer ${token}` },
      });

      if (response.data.success) {
        setPasswordPolicy(response.data.policy);
      }
    } catch (error) {
      console.error("Error loading password policy:", error);
    }
  };

  const runSecurityCheck = async () => {
    try {
      setLoading(true);
      const token = localStorage.getItem("authToken");

      // First, get all users to check their security
      const usersResponse = await axios.get("/api/admin/users", {
        headers: { Authorization: `Bearer ${token}` },
      });

      if (usersResponse.data && Array.isArray(usersResponse.data)) {
        const userIds = usersResponse.data.map((user: any) => user.id);

        // Run bulk security check
        const securityResponse = await axios.post(
          "/api/admin/security/bulk-check",
          { userIds },
          {
            headers: { Authorization: `Bearer ${token}` },
          },
        );

        if (securityResponse.data.success) {
          setSecuritySummary(securityResponse.data.summary);
          setLastCheck(new Date());
          toast.success("Security check completed");
        }
      }
    } catch (error) {
      console.error("Error running security check:", error);
      toast.error("Failed to run security check");
    } finally {
      setLoading(false);
    }
  };

  const getSecurityScore = () => {
    if (!securitySummary || securitySummary.total === 0) return 0;
    return Math.round((securitySummary.secure / securitySummary.total) * 100);
  };

  const getScoreColor = (score: number) => {
    if (score >= 90) return "text-green-600";
    if (score >= 80) return "text-blue-600";
    if (score >= 60) return "text-yellow-600";
    return "text-red-600";
  };

  const getScoreBgColor = (score: number) => {
    if (score >= 90) return "bg-green-500";
    if (score >= 80) return "bg-blue-500";
    if (score >= 60) return "bg-yellow-500";
    return "bg-red-500";
  };

  const securityScore = getSecurityScore();

  return (
    <div className="space-y-6">
      {/* Security Overview */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle className="flex items-center">
              <FiShield className="h-5 w-5 mr-2" />
              Password Security Overview
            </CardTitle>
            <Button
              variant="outline"
              size="sm"
              onClick={runSecurityCheck}
              disabled={loading}
            >
              <FiRefreshCw
                className={`h-4 w-4 mr-2 ${loading ? "animate-spin" : ""}`}
              />
              {loading ? "Checking..." : "Run Check"}
            </Button>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          {securitySummary ? (
            <>
              <div className="text-center space-y-2">
                <div className="text-3xl font-bold">
                  <span className={getScoreColor(securityScore)}>
                    {securityScore}%
                  </span>
                </div>
                <p className="text-sm text-muted-foreground">
                  Overall Security Score
                </p>
                <Progress value={securityScore} className="w-full" />
              </div>

              <div className="grid grid-cols-3 gap-4 text-center">
                <div>
                  <div className="text-2xl font-bold text-green-600">
                    {securitySummary.secure}
                  </div>
                  <p className="text-xs text-muted-foreground">Secure</p>
                </div>
                <div>
                  <div className="text-2xl font-bold text-red-600">
                    {securitySummary.withIssues}
                  </div>
                  <p className="text-xs text-muted-foreground">With Issues</p>
                </div>
                <div>
                  <div className="text-2xl font-bold text-gray-600">
                    {securitySummary.total}
                  </div>
                  <p className="text-xs text-muted-foreground">Total Users</p>
                </div>
              </div>

              {securitySummary.commonIssues.length > 0 && (
                <div className="space-y-2">
                  <h4 className="font-medium text-sm">Common Issues:</h4>
                  <div className="space-y-1">
                    {securitySummary.commonIssues
                      .slice(0, 3)
                      .map((issue, index) => (
                        <div
                          key={index}
                          className="flex items-center text-sm text-red-600"
                        >
                          <FiAlertTriangle className="h-3 w-3 mr-2" />
                          {issue}
                        </div>
                      ))}
                  </div>
                </div>
              )}

              {lastCheck && (
                <p className="text-xs text-muted-foreground text-center">
                  Last checked: {formatDateTime(lastCheck)}
                </p>
              )}
            </>
          ) : (
            <div className="text-center text-muted-foreground">
              <FiEye className="h-8 w-8 mx-auto mb-2" />
              <p>Run a security check to see password security status</p>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Password Policy */}
      {passwordPolicy && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center">
              <FiLock className="h-5 w-5 mr-2" />
              Password Policy
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="grid grid-cols-2 gap-3 text-sm">
              <div className="flex items-center justify-between">
                <span>Minimum Length:</span>
                <Badge variant="outline">
                  {passwordPolicy.minLength} chars
                </Badge>
              </div>
              <div className="flex items-center justify-between">
                <span>Max Age:</span>
                <Badge variant="outline">
                  {passwordPolicy.maxPasswordAgeDays} days
                </Badge>
              </div>
            </div>

            <div className="space-y-2">
              <h4 className="font-medium text-sm">Requirements:</h4>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="flex items-center">
                  <FiCheck className="h-3 w-3 text-green-500 mr-2" />
                  Uppercase letters
                </div>
                <div className="flex items-center">
                  <FiCheck className="h-3 w-3 text-green-500 mr-2" />
                  Lowercase letters
                </div>
                <div className="flex items-center">
                  <FiCheck className="h-3 w-3 text-green-500 mr-2" />
                  Numbers
                </div>
                <div className="flex items-center">
                  <FiCheck className="h-3 w-3 text-green-500 mr-2" />
                  Special characters
                </div>
              </div>
            </div>

            <div className="pt-2 border-t">
              <p className="text-xs text-muted-foreground">
                All passwords are cryptographically secured and follow industry
                best practices.
              </p>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
};
