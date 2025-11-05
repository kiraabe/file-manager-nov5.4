// JSX Runtime Polyfill - MUST be first import
import "./utils/jsxRuntimePolyfill";

// ResizeObserver error handling - Import early to setup global handlers
import "./utils/resizeObserverHandler";

// Chart.js optimizations - Import early to patch Chart.js ResizeObserver usage
import "./utils/chartOptimizations";

import "./global.css";
import "./utils/immediatePageFix"; // Run immediate fix for stuck states
import "./utils/comprehensiveDialogFix"; // Load comprehensive dialog fix utilities

// Explicit React imports for JSX runtime compatibility
import React, { startTransition } from "react";
import { createRoot } from "react-dom/client";

// Ensure JSX runtime is available in production
if (typeof globalThis !== "undefined" && !globalThis.React) {
  globalThis.React = React;
}
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { ErrorBoundary } from "@/components/ui/ErrorBoundary";
import { ConnectionHealthChecker } from "@/utils/connectionHealth";
import {
  setupDialogMonitoring,
  isPageStuck,
  cleanupStuckDialogs,
} from "@/utils/dialogCleanup";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

// Enhanced global error handler for unhandled errors
window.addEventListener("unhandledrejection", (event) => {
  if (event.reason instanceof Error) {
    // Handle AbortErrors
    if (
      event.reason.name === "AbortError" ||
      event.reason.message.includes("signal is aborted") ||
      event.reason.message.includes("aborted") ||
      event.reason.message.includes("The operation was aborted")
    ) {
      event.preventDefault();
      console.log(
        "[Global] Silently handled AbortError:",
        event.reason.message,
      );
      return;
    }

    // Handle Failed to fetch errors
    if (
      event.reason.message.includes("Failed to fetch") ||
      event.reason.message.includes("fetch") ||
      (event.reason.name === "TypeError" &&
        event.reason.message.includes("fetch")) ||
      event.reason.name === "NetworkError"
    ) {
      event.preventDefault();
      console.log(
        "[Global] Silently handled fetch error:",
        event.reason.message,
      );
      return;
    }
  }
});

// Enhanced global error handler for general errors
window.addEventListener("error", (event) => {
  if (event.error instanceof Error) {
    // Handle AbortErrors
    if (
      event.error.name === "AbortError" ||
      event.error.message.includes("signal is aborted") ||
      event.error.message.includes("aborted") ||
      event.error.message.includes("The operation was aborted")
    ) {
      event.preventDefault();
      console.log(
        "[Global] Silently handled global AbortError:",
        event.error.message,
      );
      return;
    }

    // Handle Failed to fetch errors
    if (
      event.error.message.includes("Failed to fetch") ||
      event.error.message.includes("fetch") ||
      (event.error.name === "TypeError" &&
        event.error.message.includes("fetch")) ||
      event.error.name === "NetworkError"
    ) {
      event.preventDefault();
      console.log(
        "[Global] Silently handled global fetch error:",
        event.error.message,
      );
      return;
    }
  }
});

import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";

// Mobile Blocker
import { MobileBlocker } from "./components/MobileBlocker";

// Context Providers
import { AuthProvider, useAuth } from "./context/AuthContext";
import { ThemeProvider } from "./context/ThemeContext";
import { NotificationProvider } from "./context/NotificationContext";
import { StorageProvider } from "./context/StorageContext";
import { AdminDataProvider } from "./context/AdminDataContext";

// Lazy load pages for better performance
const Dashboard = React.lazy(() => import("./pages/DashboardWithClipboard"));
const EnhancedDashboard = React.lazy(() => import("./pages/EnhancedDashboard"));
const AdminDashboard = React.lazy(() => import("./pages/AdminDashboard"));
const ModernLogin = React.lazy(() => import("./pages/ModernLogin"));
const AdminLogin = React.lazy(() => import("./pages/AdminLogin"));
const Register = React.lazy(() => import("./pages/Register"));
const VerifiedRegister = React.lazy(() => import("./pages/VerifiedRegister"));
const Profile = React.lazy(() => import("./pages/Profile"));
const Settings = React.lazy(() => import("./pages/Settings"));
const SharedFiles = React.lazy(() => import("./pages/SharedFiles"));
const RecentFiles = React.lazy(() => import("./pages/RecentFiles"));
const SentFiles = React.lazy(() => import("./pages/SentFiles"));
const NotFound = React.lazy(() => import("./pages/NotFound"));

// Permission-based route protection
import PermissionProtectedRoute from "./components/auth/ProtectedRoute";
import { PasswordChangeController } from "./components/auth/PasswordChangeController";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 5 * 60 * 1000, // 5 minutes
      gcTime: 10 * 60 * 1000, // 10 minutes (formerly cacheTime)
      retry: (failureCount, error: any) => {
        // Don't retry on 401/403 errors
        if (error?.status === 401 || error?.status === 403) {
          return false;
        }
        return failureCount < 3;
      },
      refetchOnWindowFocus: false, // Prevent unnecessary refetches
    },
  },
});

// Memoized Protected Route Component
const ProtectedRoute: React.FC<{ children: React.ReactNode }> = React.memo(
  ({ children }) => {
    const { isAuthenticated, isLoading } = useAuth();

    // Force reset after 3 seconds if stuck
    React.useEffect(() => {
      if (isLoading) {
        const forceReset = setTimeout(() => {
          console.warn("Force resetting loading state from ProtectedRoute");
          if (
            typeof window !== "undefined" &&
            (window as any).resetAuthLoading
          ) {
            (window as any).resetAuthLoading();
          }
        }, 3000);
        return () => clearTimeout(forceReset);
      }
    }, [isLoading]);

    const handleLoadingClick = React.useCallback(() => {
      console.warn("Manual loading reset triggered");
      if (typeof window !== "undefined" && (window as any).resetAuthLoading) {
        (window as any).resetAuthLoading();
      }
    }, []);

    if (isLoading) {
      return (
        <div className="min-h-screen flex items-center justify-center flex-col space-y-4">
          <div className="animate-spin rounded-full h-32 w-32 border-b-2 border-primary"></div>
          <p className="text-muted-foreground">Loading...</p>
          <button
            onClick={handleLoadingClick}
            className="px-4 py-2 bg-primary text-primary-foreground rounded-md hover:bg-primary/90 transition-colors"
          >
            Click here if stuck
          </button>
        </div>
      );
    }

    return isAuthenticated ? (
      <PasswordChangeController>{children}</PasswordChangeController>
    ) : (
      <Navigate to="/login" />
    );
  },
);

// Memoized Public Route Component (redirect to dashboard if authenticated)
const PublicRoute: React.FC<{ children: React.ReactNode }> = React.memo(
  ({ children }) => {
    const { isAuthenticated, isLoading, user } = useAuth();

    // Force reset after 3 seconds if stuck
    React.useEffect(() => {
      if (isLoading) {
        const forceReset = setTimeout(() => {
          console.warn("Force resetting loading state from PublicRoute");
          if (
            typeof window !== "undefined" &&
            (window as any).resetAuthLoading
          ) {
            (window as any).resetAuthLoading();
          }
        }, 3000);
        return () => clearTimeout(forceReset);
      }
    }, [isLoading]);

    const handleLoadingClick = React.useCallback(() => {
      console.warn("Manual loading reset triggered");
      if (typeof window !== "undefined" && (window as any).resetAuthLoading) {
        (window as any).resetAuthLoading();
      }
    }, []);

    if (isLoading) {
      return (
        <div className="min-h-screen flex items-center justify-center flex-col space-y-4">
          <div className="animate-spin rounded-full h-32 w-32 border-b-2 border-primary"></div>
          <p className="text-muted-foreground">Loading...</p>
          <button
            onClick={handleLoadingClick}
            className="px-4 py-2 bg-primary text-primary-foreground rounded-md hover:bg-primary/90 transition-colors"
          >
            Click here if stuck
          </button>
        </div>
      );
    }

    // Role-based redirect for authenticated users
    if (isAuthenticated) {
      return user?.role === "admin" ? (
        <Navigate to="/admin" />
      ) : (
        <Navigate to="/" />
      );
    }

    return <>{children}</>;
  },
);

// Loading fallback component
const LoadingFallback = () => (
  <div className="min-h-screen flex items-center justify-center">
    <div className="animate-spin rounded-full h-32 w-32 border-b-2 border-primary"></div>
  </div>
);

const AppRoutes = () => (
  <Routes>
    {/* Public Routes */}
    <Route
      path="/login"
      element={
        <PublicRoute>
          <React.Suspense fallback={<LoadingFallback />}>
            <ModernLogin />
          </React.Suspense>
        </PublicRoute>
      }
    />

    <Route
      path="/register"
      element={
        <PublicRoute>
          <React.Suspense fallback={<LoadingFallback />}>
            <Register />
          </React.Suspense>
        </PublicRoute>
      }
    />

    <Route
      path="/verified-register"
      element={
        <PublicRoute>
          <React.Suspense fallback={<LoadingFallback />}>
            <VerifiedRegister />
          </React.Suspense>
        </PublicRoute>
      }
    />

    <Route
      path="/admin-access"
      element={
        <PublicRoute>
          <React.Suspense fallback={<LoadingFallback />}>
            <AdminLogin />
          </React.Suspense>
        </PublicRoute>
      }
    />

    <Route
      path="/admin-login"
      element={
        <PublicRoute>
          <React.Suspense fallback={<LoadingFallback />}>
            <AdminLogin />
          </React.Suspense>
        </PublicRoute>
      }
    />

    {/* Protected Routes */}
    <Route
      path="/"
      element={
        <ProtectedRoute>
          <React.Suspense fallback={<LoadingFallback />}>
            <Dashboard />
          </React.Suspense>
        </ProtectedRoute>
      }
    />
    <Route
      path="/dashboard"
      element={
        <ProtectedRoute>
          <React.Suspense fallback={<LoadingFallback />}>
            <Dashboard />
          </React.Suspense>
        </ProtectedRoute>
      }
    />
    <Route
      path="/enhanced"
      element={
        <ProtectedRoute>
          <React.Suspense fallback={<LoadingFallback />}>
            <EnhancedDashboard />
          </React.Suspense>
        </ProtectedRoute>
      }
    />
    <Route
      path="/folder/:folderId"
      element={
        <ProtectedRoute>
          <React.Suspense fallback={<LoadingFallback />}>
            <Dashboard />
          </React.Suspense>
        </ProtectedRoute>
      }
    />
    <Route
      path="/profile"
      element={
        <ProtectedRoute>
          <React.Suspense fallback={<LoadingFallback />}>
            <Profile />
          </React.Suspense>
        </ProtectedRoute>
      }
    />
    <Route
      path="/settings"
      element={
        <ProtectedRoute>
          <React.Suspense fallback={<LoadingFallback />}>
            <Settings />
          </React.Suspense>
        </ProtectedRoute>
      }
    />
    <Route
      path="/shared"
      element={
        <ProtectedRoute>
          <React.Suspense fallback={<LoadingFallback />}>
            <SharedFiles />
          </React.Suspense>
        </ProtectedRoute>
      }
    />
    <Route
      path="/recent"
      element={
        <ProtectedRoute>
          <React.Suspense fallback={<LoadingFallback />}>
            <RecentFiles />
          </React.Suspense>
        </ProtectedRoute>
      }
    />
    <Route
      path="/shared-by-me"
      element={
        <ProtectedRoute>
          <React.Suspense fallback={<LoadingFallback />}>
            <SentFiles />
          </React.Suspense>
        </ProtectedRoute>
      }
    />
    <Route
      path="/admin"
      element={
        <PermissionProtectedRoute
          adminOnly={true}
          requiredPermission="system.analytics"
        >
          <React.Suspense fallback={<LoadingFallback />}>
            <AdminDashboard />
          </React.Suspense>
        </PermissionProtectedRoute>
      }
    />

    {/* Catch all route */}
    <Route
      path="*"
      element={
        <React.Suspense fallback={<LoadingFallback />}>
          <NotFound />
        </React.Suspense>
      }
    />
  </Routes>
);

const App = () => (
  <MobileBlocker>
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <ThemeProvider>
          <AuthProvider>
            <AdminDataProvider>
              <NotificationProvider>
                <StorageProvider>
                  <TooltipProvider>
                    <Sonner />
                    <BrowserRouter>
                      <React.Suspense fallback={<LoadingFallback />}>
                        <AppRoutes />
                      </React.Suspense>
                    </BrowserRouter>
                  </TooltipProvider>
                </StorageProvider>
              </NotificationProvider>
            </AdminDataProvider>
          </AuthProvider>
        </ThemeProvider>
      </QueryClientProvider>
    </ErrorBoundary>
  </MobileBlocker>
);

// Additional error handlers for Suspense and other errors
window.addEventListener("unhandledrejection", (event) => {
  // Check if this is an AbortError (already handled above)
  if (
    event.reason instanceof Error &&
    (event.reason.name === "AbortError" ||
      event.reason.message.includes("signal is aborted") ||
      event.reason.message.includes("aborted") ||
      event.reason.message.includes("The operation was aborted"))
  ) {
    // Already handled by the enhanced handler above
    return;
  }

  console.warn("Unhandled promise rejection:", event.reason);
  // Don't prevent default for Suspense-related errors
  if (
    event.reason?.message?.includes(
      "suspended while responding to synchronous input",
    )
  ) {
    event.preventDefault();
  }
});

window.addEventListener("error", (event) => {
  // Check if this is an AbortError (already handled above)
  if (
    event.error instanceof Error &&
    (event.error.name === "AbortError" ||
      event.error.message.includes("signal is aborted") ||
      event.error.message.includes("aborted") ||
      event.error.message.includes("The operation was aborted"))
  ) {
    // Already handled by the enhanced handler above
    return;
  }

  if (
    event.error?.message?.includes(
      "suspended while responding to synchronous input",
    )
  ) {
    console.warn("Suspense error caught, attempting recovery");
    event.preventDefault();
  }
});

// Start dialog monitoring to prevent stuck states
setupDialogMonitoring();

// Immediate fix for current stuck state if any
setTimeout(() => {
  if (isPageStuck()) {
    console.warn("Detected stuck page state on startup, fixing...");
    cleanupStuckDialogs({ verbose: true });
  }
}, 1000);

// Render the app first
createRoot(document.getElementById("root")!).render(<App />);

// Start connection health monitoring after app is rendered and server has time to initialize
setTimeout(() => {
  ConnectionHealthChecker.startHealthMonitoring();
}, 3000);
