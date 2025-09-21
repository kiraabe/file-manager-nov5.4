import React, { useState, useRef } from "react";
import { useAuth } from "@/context/AuthContext";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { FiShield, FiMail, FiLock, FiArrowLeft } from "react-icons/fi";
import ReCAPTCHA from "react-google-recaptcha";

const AdminLogin: React.FC = () => {
  console.log("AdminLogin component rendering");

  // Simple render test
  console.log("AdminLogin: Starting render process");

  // Add error boundary for auth context
  let login, user;
  try {
    const authContext = useAuth();
    login = authContext.login;
    user = authContext.user;
  } catch (error) {
    console.error("Error accessing auth context:", error);
    return (
      <div style={{ padding: "20px", color: "red" }}>
        <h1>Authentication Error</h1>
        <p>Could not access authentication context. Please refresh the page.</p>
      </div>
    );
  }

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [recaptchaToken, setRecaptchaToken] = useState<string | null>(null);
  const recaptchaRef = useRef<ReCAPTCHA>(null);
  const navigate = useNavigate();

  // reCAPTCHA handlers
  const handleRecaptchaChange = (token: string | null) => {
    setRecaptchaToken(token);
  };

  const handleRecaptchaExpired = () => {
    setRecaptchaToken(null);
    toast.warning("reCAPTCHA expired. Please verify again.");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);

    try {
      // Check if reCAPTCHA is completed
      if (!recaptchaToken) {
        toast.error("Please complete the reCAPTCHA verification");
        setIsLoading(false);
        return;
      }

      const result = await login(email, password, recaptchaToken);
      if (result.success) {
        // Check if user is admin
        if (result.user?.role === "admin") {
          toast.success("Admin login successful!");
          navigate("/admin");
        } else {
          toast.error("Access denied. Admin privileges required.");
          setEmail("");
          setPassword("");
          // Reset reCAPTCHA
          setRecaptchaToken(null);
          recaptchaRef.current?.reset();
        }
      } else {
        // Check if error is due to maintenance mode
        if (result.error?.includes("maintenance")) {
          toast.error("Regular users cannot access during maintenance mode.");
        } else {
          toast.error(result.error || "Login failed. Please try again.");
        }
        // Reset reCAPTCHA on login failure
        setRecaptchaToken(null);
        recaptchaRef.current?.reset();
      }
    } catch (error) {
      console.error("Admin login error:", error);

      // Instead of showing error, redirect back to maintenance page
      toast.info("Redirecting back to maintenance page...");

      // Reset form
      setEmail("");
      setPassword("");
      setRecaptchaToken(null);
      recaptchaRef.current?.reset();

      // Redirect to maintenance page after a short delay
      setTimeout(() => {
        navigate("/");
      }, 1500);
    } finally {
      setIsLoading(false);
    }
  };

  if (!login) {
    console.error("Login function not available");
    return (
      <div style={{ padding: "20px", color: "red", minHeight: "100vh" }}>
        <h1>Authentication Error</h1>
        <p>Login function not available. Please refresh the page.</p>
      </div>
    );
  }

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
              Admin Access
            </CardTitle>
            <p className="text-center text-sm text-orange-600">
              System is under maintenance. Admin access only.
            </p>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="bg-orange-50 border border-orange-200 rounded-lg p-3 mb-4">
              <div className="flex items-center">
                <FiShield className="h-4 w-4 text-orange-600 mr-2" />
                <span className="text-sm text-orange-700 font-medium">
                  Maintenance Mode Active
                </span>
              </div>
              <p className="text-xs text-orange-600 mt-1">
                Only administrators can access the system during maintenance.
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

              {/* Google reCAPTCHA */}
              <div className="flex items-center justify-center">
                <ReCAPTCHA
                  ref={recaptchaRef}
                  sitekey="6LeIxAcTAAAAAJcZVRqyHh71UMIEGNQ_MXjiZKhI"
                  onChange={handleRecaptchaChange}
                  onExpired={handleRecaptchaExpired}
                  theme="light"
                />
              </div>

              <Button
                type="submit"
                className="w-full bg-orange-600 hover:bg-orange-700"
                disabled={isLoading || !email || !password || !recaptchaToken}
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
                Having issues? Contact your system administrator.
              </p>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
};

export default AdminLogin;
