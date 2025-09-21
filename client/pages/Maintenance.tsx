import React, { useEffect, useState } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { FiTool, FiClock, FiRefreshCw, FiShield, FiArrowLeft } from "react-icons/fi";
import { checkMaintenanceMode } from "@/utils/maintenanceCheck";

const Maintenance: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const [message, setMessage] = useState("System is currently under maintenance. Please check back later.");
  const [isChecking, setIsChecking] = useState(false);
  const [retryCount, setRetryCount] = useState(0);

  // Get message from navigation state or URL params
  useEffect(() => {
    const urlParams = new URLSearchParams(location.search);
    const urlMessage = urlParams.get('message');
    const stateMessage = (location.state as any)?.message;
    
    if (stateMessage) {
      setMessage(stateMessage);
    } else if (urlMessage) {
      setMessage(decodeURIComponent(urlMessage));
    }
  }, [location]);

  // Auto-check maintenance status periodically
  useEffect(() => {
    const checkStatus = async () => {
      try {
        const status = await checkMaintenanceMode();
        if (!status.isMaintenanceMode) {
          // Maintenance mode is off, redirect back to login
          navigate("/login", { replace: true });
        }
      } catch (error) {
        // If check fails, assume maintenance is still active
        console.log("Maintenance check failed, assuming still in maintenance");
      }
    };

    // Initial check after 10 seconds
    const initialTimeout = setTimeout(checkStatus, 10000);
    
    // Then check every 30 seconds
    const interval = setInterval(checkStatus, 30000);

    return () => {
      clearTimeout(initialTimeout);
      clearInterval(interval);
    };
  }, [navigate]);

  const handleManualCheck = async () => {
    setIsChecking(true);
    setRetryCount(prev => prev + 1);

    try {
      const status = await checkMaintenanceMode();
      
      if (!status.isMaintenanceMode) {
        // Maintenance mode is off
        navigate("/login", { 
          replace: true,
          state: { message: "System is back online. You may now log in." }
        });
      } else {
        // Still in maintenance
        if (status.message && status.message !== message) {
          setMessage(status.message);
        }
      }
    } catch (error) {
      console.error("Failed to check maintenance status:", error);
    } finally {
      setIsChecking(false);
    }
  };

  const [isDisabling, setIsDisabling] = useState(false);

  const handleAdminAccess = () => {
    navigate("/admin-access");
  };

  const handleDisableMaintenance = async () => {
    if (!confirm("Disable maintenance mode now?")) return;
    setIsDisabling(true);
    try {
      const res = await fetch("/api/disable-maintenance", { method: "POST" });
      if (res.ok) {
        navigate("/login", { replace: true, state: { message: "Maintenance disabled. Please log in." } });
      } else {
        const data = await res.json().catch(() => ({} as any));
        alert(`Failed to disable maintenance${data?.message ? ": " + data.message : ""}`);
      }
    } catch (e) {
      alert("Request failed. Please try again.");
      console.error(e);
    } finally {
      setIsDisabling(false);
    }
  };

  const getCurrentTime = () => {
    return new Date().toLocaleString();
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-orange-50 via-background to-amber-50 p-4">
      <div className="w-full max-w-2xl">
        {/* Logo and Brand */}
        <div className="flex flex-col items-center mb-8">
          <div className="flex h-20 w-20 items-center justify-center mb-4">
            <img
              src="https://cdn.builder.io/api/v1/image/assets%2F616b42c7fd664d10b7d156780dc4ebd2%2Ff5373fef9ea44fc6a09da40250468370?format=webp&width=200"
              alt="Addis Ababa City Admin Logo"
              className="h-20 w-20 object-contain"
              loading="lazy"
              decoding="async"
              onError={(e) => {
                (e.target as HTMLImageElement).style.display = "none";
              }}
            />
          </div>
          <h1 className="text-2xl font-bold bg-gradient-to-r from-primary to-blue-600 bg-clip-text text-transparent text-center leading-tight">
            Addis Ababa City Admin
            <br />
            Landholding Registration and Information Agency
          </h1>
        </div>

        <Card className="border-0 shadow-2xl">
          <CardHeader className="text-center pb-6">
            <div className="flex items-center justify-center mb-4">
              <div className="bg-orange-100 p-4 rounded-full">
                <FiTool className="h-12 w-12 text-orange-600" />
              </div>
            </div>
            <CardTitle className="text-3xl font-bold text-orange-800 mb-2">
              System Under Maintenance
            </CardTitle>
            <div className="flex items-center justify-center mb-4">
              <Badge variant="outline" className="border-orange-300 text-orange-700 bg-orange-50">
                <FiClock className="h-3 w-3 mr-1" />
                Maintenance Active
              </Badge>
            </div>
          </CardHeader>
          
          <CardContent className="space-y-6">
            {/* Maintenance Message */}
            <div className="bg-orange-50 border border-orange-200 rounded-lg p-4">
              <p className="text-orange-800 text-center leading-relaxed">
                {message}
              </p>
            </div>

            {/* Status Information */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="bg-gray-50 rounded-lg p-4">
                <div className="flex items-center mb-2">
                  <FiClock className="h-4 w-4 text-gray-600 mr-2" />
                  <span className="text-sm font-medium text-gray-700">Last Checked</span>
                </div>
                <p className="text-sm text-gray-600">{getCurrentTime()}</p>
              </div>
              
              <div className="bg-gray-50 rounded-lg p-4">
                <div className="flex items-center mb-2">
                  <FiRefreshCw className="h-4 w-4 text-gray-600 mr-2" />
                  <span className="text-sm font-medium text-gray-700">Status Checks</span>
                </div>
                <p className="text-sm text-gray-600">{retryCount} manual checks performed</p>
              </div>
            </div>

            {/* Actions */}
            <div className="space-y-3">
              <Button
                onClick={handleManualCheck}
                disabled={isChecking}
                className="w-full bg-orange-600 hover:bg-orange-700"
                size="lg"
              >
                {isChecking ? (
                  <>
                    <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white mr-2" />
                    Checking Status...
                  </>
                ) : (
                  <>
                    <FiRefreshCw className="mr-2 h-4 w-4" />
                    Check If Back Online
                  </>
                )}
              </Button>

              <div className="flex flex-col sm:flex-row gap-3">
                <Button
                  variant="outline"
                  onClick={() => navigate("/")}
                  className="flex-1"
                >
                  <FiArrowLeft className="mr-2 h-4 w-4" />
                  Go to Home
                </Button>

                <Button
                  variant="outline"
                  onClick={handleAdminAccess}
                  className="flex-1 border-orange-300 text-orange-700 hover:bg-orange-50"
                >
                  <FiShield className="mr-2 h-4 w-4" />
                  Admin Access
                </Button>

                <Button
                  onClick={handleDisableMaintenance}
                  disabled={isDisabling}
                  className="flex-1 bg-orange-600 hover:bg-orange-700 text-white"
                >
                  {isDisabling ? "Disabling..." : "Disable Maintenance (Emergency)"}
                </Button>
              </div>
            </div>

            {/* Auto-refresh notice */}
            <div className="bg-blue-50 border border-blue-200 rounded-lg p-3">
              <div className="flex items-center">
                <FiRefreshCw className="h-4 w-4 text-blue-600 mr-2" />
                <span className="text-sm text-blue-700 font-medium">
                  Auto-checking every 30 seconds
                </span>
              </div>
              <p className="text-xs text-blue-600 mt-1">
                This page will automatically redirect you when the system comes back online.
              </p>
            </div>
          </CardContent>
        </Card>

        {/* Footer */}
        <div className="mt-8 text-center">
          <p className="text-xs text-muted-foreground">
            We apologize for any inconvenience and appreciate your patience.
          </p>
          <p className="text-xs text-muted-foreground mt-2">
            © 2025 Addis Ababa City Admin Landholding Registration and Information Agency
          </p>
        </div>
      </div>
    </div>
  );
};

export default Maintenance;
