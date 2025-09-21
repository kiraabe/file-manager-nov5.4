import React, { useState } from "react";
import { useAuth } from "@/context/AuthContext";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { FiShield, FiMail, FiLock, FiArrowLeft } from "react-icons/fi";

const AdminLoginSimple: React.FC = () => {
  const { login } = useAuth();
  const [email, setEmail] = useState("admin@example.com");
  const [password, setPassword] = useState("admin123");
  const [isLoading, setIsLoading] = useState(false);
  const navigate = useNavigate();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);

    try {
      const result = await login(email, password, "dev-bypass");
      if (result.success) {
        // Check if user is admin
        if (result.user?.role === "admin") {
          toast.success("Admin login successful!");
          navigate("/admin");
        } else {
          toast.error("Access denied. Admin privileges required.");
          setEmail("");
          setPassword("");
        }
      } else {
        // Check if error is due to maintenance mode
        if (result.error?.includes("maintenance")) {
          toast.error("Regular users cannot access during maintenance mode.");
        } else {
          toast.error(result.error || "Login failed. Please try again.");
        }
      }
    } catch (error) {
      console.error("Login error:", error);
      toast.error("Unexpected error occurred. Please try again.");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-orange-50 via-background to-red-50 p-4">
      <div className="w-full max-w-md">
        <Card className="border-orange-200 shadow-lg">
          <CardHeader className="space-y-1 pb-4">
            <div className="flex items-center justify-center mb-2">
              <div className="bg-orange-100 p-3 rounded-full">
                <FiShield className="h-8 w-8 text-orange-600" />
              </div>
            </div>
            <CardTitle className="text-2xl font-bold text-center text-orange-800">
              Admin Access (Simple)
            </CardTitle>
            <p className="text-center text-sm text-orange-600">
              Development login - No reCAPTCHA required
            </p>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="bg-blue-50 border border-blue-200 rounded-lg p-3 mb-4">
              <div className="flex items-center">
                <FiShield className="h-4 w-4 text-blue-600 mr-2" />
                <span className="text-sm text-blue-700 font-medium">
                  Development Mode
                </span>
              </div>
              <p className="text-xs text-blue-600 mt-1">
                This is a simplified login for development and debugging.
              </p>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="email" className="text-sm font-medium">
                  Admin Email
                </Label>
                <div className="relative">
                  <FiMail className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                  <Input
                    id="email"
                    type="email"
                    placeholder="admin@example.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value.trim().toLowerCase())}
                    autoComplete="email"
                    className="pl-10"
                    required
                    disabled={isLoading}
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="password" className="text-sm font-medium">
                  Password
                </Label>
                <div className="relative">
                  <FiLock className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                  <Input
                    id="password"
                    type="password"
                    placeholder="Enter your password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value.trim())}
                    autoComplete="current-password"
                    className="pl-10"
                    required
                    disabled={isLoading}
                  />
                </div>
              </div>

              <Button
                type="submit"
                className="w-full bg-orange-600 hover:bg-orange-700"
                disabled={isLoading || !email || !password}
              >
                {isLoading ? (
                  <div className="flex items-center">
                    <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white mr-2"></div>
                    Authenticating...
                  </div>
                ) : (
                  <div className="flex items-center">
                    <FiShield className="mr-2 h-4 w-4" />
                    Admin Login
                  </div>
                )}
              </Button>
            </form>

            <div className="pt-4 border-t">
              <Button
                variant="ghost"
                className="w-full text-sm text-muted-foreground"
                onClick={() => navigate("/")}
              >
                <FiArrowLeft className="mr-2 h-4 w-4" />
                Back to maintenance page
              </Button>
            </div>

            <div className="text-center">
              <p className="text-xs text-muted-foreground">
                Default credentials: admin@example.com / admin123
              </p>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
};

export default AdminLoginSimple;
