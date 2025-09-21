import React, {
  useState,
  useEffect,
  useRef,
  useMemo,
  useCallback,
  startTransition,
  lazy,
  Suspense,
} from "react";
import { useAuth } from "@/context/AuthContext";
import { useNavigate, Link, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { isTimeoutError, getTimeoutErrorMessage, TIMEOUT_CONFIG } from "@/utils/timeoutErrorHandler";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { FiFolder, FiMail, FiLock, FiShield } from "react-icons/fi";
import ReCAPTCHA from "react-google-recaptcha";

// Lazy load heavy components for better performance
const ForgotPasswordDialog = lazy(() =>
  import("@/components/auth/ForgotPasswordDialog").then((module) => ({
    default: module.ForgotPasswordDialog,
  })),
);

const MaintenanceNotificationDialog = lazy(() =>
  import("@/components/ui/MaintenanceNotificationDialog").then((module) => ({
    default: module.MaintenanceNotificationDialog,
  })),
);

// Modern state management with useReducer for complex state
interface LoginState {
  email: string;
  password: string;
  rememberMe: boolean;
  isLoading: boolean;
  showForgotPassword: boolean;
  showMaintenanceDialog: boolean;
  maintenanceMessage: string;
  recaptchaToken: string | null;
  errors: Record<string, string>;
}

type LoginAction =
  | { type: "SET_FIELD"; field: keyof LoginState; value: any }
  | { type: "SET_LOADING"; loading: boolean }
  | { type: "SET_ERROR"; field: string; error: string }
  | { type: "CLEAR_ERRORS" }
  | { type: "RESET_FORM" }
  | { type: "SHOW_MAINTENANCE"; message: string };

const initialState: LoginState = {
  email: "",
  password: "",
  rememberMe: false,
  isLoading: false,
  showForgotPassword: false,
  showMaintenanceDialog: false,
  maintenanceMessage: "",
  recaptchaToken: null,
  errors: {},
};

const loginReducer = (state: LoginState, action: LoginAction): LoginState => {
  switch (action.type) {
    case "SET_FIELD":
      return { ...state, [action.field]: action.value };
    case "SET_LOADING":
      return { ...state, isLoading: action.loading };
    case "SET_ERROR":
      return {
        ...state,
        errors: { ...state.errors, [action.field]: action.error },
      };
    case "CLEAR_ERRORS":
      return { ...state, errors: {} };
    case "RESET_FORM":
      return { ...initialState };
    case "SHOW_MAINTENANCE":
      return {
        ...state,
        showMaintenanceDialog: true,
        maintenanceMessage: action.message,
        isLoading: false,
      };
    default:
      return state;
  }
};

export const Login: React.FC = () => {
  const [state, dispatch] = React.useReducer(loginReducer, initialState);
  const recaptchaRef = useRef<ReCAPTCHA>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const { login } = useAuth();
  const navigate = useNavigate();

  // Memoize URL parameters to avoid recalculation on every render
  const [searchParams] = useSearchParams();
  const isAdminMode = useMemo(
    () => searchParams.get("admin") === "true",
    [searchParams],
  );

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
    };
  }, []);

  // Modern form validation with schema
  const validateForm = useCallback(() => {
    dispatch({ type: "CLEAR_ERRORS" });

    const errors: Record<string, string> = {};

    if (!state.email) {
      errors.email = "Email is required";
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(state.email)) {
      errors.email = "Invalid email format";
    }

    if (!state.password) {
      errors.password = "Password is required";
    } else if (state.password.length < 6) {
      errors.password = "Password must be at least 6 characters";
    }

    if (!state.recaptchaToken) {
      errors.recaptcha = "Please complete reCAPTCHA verification";
    }

    Object.entries(errors).forEach(([field, error]) => {
      dispatch({ type: "SET_ERROR", field, error });
    });

    return Object.keys(errors).length === 0;
  }, [state.email, state.password, state.recaptchaToken]);

  // Memoized reCAPTCHA handlers with error handling
  const handleRecaptchaChange = useCallback((token: string | null) => {
    dispatch({ type: "SET_FIELD", field: "recaptchaToken", value: token });
    if (token) {
      dispatch({ type: "SET_ERROR", field: "recaptcha", error: "" });
    }
  }, []);

  const handleRecaptchaExpired = useCallback(() => {
    dispatch({ type: "SET_FIELD", field: "recaptchaToken", value: null });
    toast.warning("reCAPTCHA expired. Please verify again.");
  }, []);

  const handleRecaptchaError = useCallback(() => {
    dispatch({ type: "SET_FIELD", field: "recaptchaToken", value: null });
    dispatch({
      type: "SET_ERROR",
      field: "recaptcha",
      error: "reCAPTCHA failed to load",
    });
    toast.error("reCAPTCHA failed to load. Please refresh the page.");
  }, []);

  // Memoized form submission handler
  const handleSubmit = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();

      // Early validation
      if (!validateForm()) {
        return;
      }

      // Start loading with transition for better UX
      startTransition(() => {
        dispatch({ type: "SET_LOADING", loading: true });
      });

      // Abort any previous requests
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
      abortControllerRef.current = new AbortController();

      // Set a timeout for the abort controller (20 seconds total)
      let timeoutId: NodeJS.Timeout | null = null;
      timeoutId = setTimeout(() => {
        if (abortControllerRef.current) {
          abortControllerRef.current.abort();
        }
      }, TIMEOUT_CONFIG.AUTH_LOGIN + 5000); // Extra 5s buffer

      try {
        // Test condition: maintenance demo
        if (state.email === "test@maintenance.com") {
          dispatch({
            type: "SHOW_MAINTENANCE",
            message:
              "System is currently under maintenance for scheduled updates. We apologize for any inconvenience and appreciate your patience.",
          });
          return;
        }

        // Attempt login with unified timeout management
        const result = await login(
          state.email,
          state.password,
          state.recaptchaToken!,
          false, // rememberMe defaults to false
          abortControllerRef.current?.signal,
        );

        if (result.success) {
          // Admin mode validation
          if (isAdminMode && result.user?.role !== "admin") {
            toast.error("Access denied. Admin privileges required.");
            dispatch({ type: "SET_FIELD", field: "email", value: "" });
            dispatch({ type: "SET_FIELD", field: "password", value: "" });
            return;
          }

          // Success feedback
          toast.success("Login successful!");

          // Navigate with transition for smoother UX
          startTransition(() => {
            if (result.user?.role === "admin") {
              navigate("/admin", { replace: true });
            } else {
              navigate("/", { replace: true });
            }
          });
        } else {
          // Handle specific error types
          if (result.error?.includes("maintenance")) {
            dispatch({
              type: "SHOW_MAINTENANCE",
              message:
                result.error ||
                "System is currently under maintenance. Please check back later.",
            });
          } else if (result.error?.includes("credentials")) {
            dispatch({
              type: "SET_ERROR",
              field: "password",
              error: "Invalid email or password",
            });
          } else if (result.error?.includes("disabled")) {
            dispatch({
              type: "SET_ERROR",
              field: "email",
              error: "Account is disabled. Contact administrator.",
            });
          } else {
            toast.error(result.error || "Login failed. Please try again.");
          }

          // Reset reCAPTCHA on failure
          dispatch({ type: "SET_FIELD", field: "recaptchaToken", value: null });
          recaptchaRef.current?.reset();
        }
      } catch (error: any) {
        console.error("Login error:", error);

        // Handle different error types
        if (error.name === "AbortError") {
          return; // User cancelled, don't show error
        } else if (error.message === "Login timeout") {
          toast.error(
            "Login request timed out. Please check your connection and try again.",
          );
        } else if (
          error?.response?.data?.maintenance ||
          error?.message?.includes("maintenance")
        ) {
          const message =
            error?.response?.data?.message ||
            "System is currently under maintenance. Please check back later.";
          dispatch({ type: "SHOW_MAINTENANCE", message });
        } else if (error?.code === "NETWORK_ERROR" || !navigator.onLine) {
          toast.error("Network error. Please check your internet connection.");
        } else {
          toast.error("Unexpected error occurred. Please try again.");
        }

        // Reset reCAPTCHA on error
        dispatch({ type: "SET_FIELD", field: "recaptchaToken", value: null });
        recaptchaRef.current?.reset();
      } finally {
        dispatch({ type: "SET_LOADING", loading: false });
        abortControllerRef.current = null;
        // Clear timeout if it exists
        if (timeoutId) {
          clearTimeout(timeoutId);
        }
      }
    },
    [
      state.email,
      state.password,
      state.recaptchaToken,
      isAdminMode,
      login,
      navigate,
      validateForm,
    ],
  );

  // Memoized styles to prevent recalculation
  const containerClassName = useMemo(
    () =>
      `min-h-screen flex items-center justify-center p-4 ${
        isAdminMode
          ? "bg-gradient-to-br from-orange-50 via-background to-red-50"
          : "bg-gradient-to-br from-primary/5 via-background to-accent/5"
      }`,
    [isAdminMode],
  );

  const cardClassName = useMemo(
    () => `border-0 shadow-2xl ${isAdminMode ? "border-orange-200" : ""}`,
    [isAdminMode],
  );

  const titleClassName = useMemo(
    () =>
      `text-2xl font-bold text-center ${isAdminMode ? "text-orange-800" : ""}`,
    [isAdminMode],
  );

  const subtitleClassName = useMemo(
    () =>
      `text-center ${
        isAdminMode ? "text-orange-600" : "text-muted-foreground"
      }`,
    [isAdminMode],
  );

  // Optimized image with loading optimization
  const logoElement = useMemo(
    () => (
      <img
        src="https://cdn.builder.io/api/v1/image/assets%2F616b42c7fd664d10b7d156780dc4ebd2%2Ff5373fef9ea44fc6a09da40250468370?format=webp&width=200"
        alt="Addis Ababa City Admin Logo"
        className="h-20 w-20 object-contain"
        loading="lazy"
        decoding="async"
        onError={(e) => {
          // Fallback to a placeholder if image fails to load
          (e.target as HTMLImageElement).style.display = "none";
        }}
      />
    ),
    [],
  );

  return (
    <div className={containerClassName}>
      <div className="w-full max-w-md">
        {/* Logo and Brand */}
        <div className="flex flex-col items-center mb-8">
          <div className="flex h-20 w-20 items-center justify-center mb-4">
            {logoElement}
          </div>
          <h1 className="text-2xl font-bold bg-gradient-to-r from-primary to-blue-600 bg-clip-text text-transparent text-center leading-tight">
            Addis Ababa City Admin
            <br />
            Landholding Registration and Information Agency
          </h1>
          <p className="text-muted-foreground text-center mt-3 text-sm">
            Digital Landholding Registration System
          </p>
        </div>

        <Card className={cardClassName}>
          <CardHeader className="space-y-1 pb-6">
            {isAdminMode && (
              <div className="flex items-center justify-center mb-2">
                <div className="bg-orange-100 p-3 rounded-full">
                  <FiShield className="h-8 w-8 text-orange-600" />
                </div>
              </div>
            )}
            <CardTitle className={titleClassName}>
              {isAdminMode ? "Admin Access" : "Welcome Back"}
            </CardTitle>
            <p className={subtitleClassName}>
              {isAdminMode
                ? "System is under maintenance. Admin access only."
                : "Sign in to your account to continue"}
            </p>
            {isAdminMode && (
              <div className="bg-orange-50 border border-orange-200 rounded-lg p-3 mt-4">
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
            )}
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="email">Email Address</Label>
                <div className="relative">
                  <FiMail className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input
                    id="email"
                    type="email"
                    placeholder="Enter your email"
                    value={state.email}
                    onChange={useCallback(
                      (e: React.ChangeEvent<HTMLInputElement>) => {
                        dispatch({
                          type: "SET_FIELD",
                          field: "email",
                          value: e.target.value,
                        });
                        if (state.errors.email) {
                          dispatch({
                            type: "SET_ERROR",
                            field: "email",
                            error: "",
                          });
                        }
                      },
                      [state.errors.email],
                    )}
                    required
                    className={`pl-10 ${state.errors.email ? "border-red-500" : ""}`}
                  />
                </div>
                {state.errors.email && (
                  <p className="text-sm text-red-500 mt-1">
                    {state.errors.email}
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <Label htmlFor="password">Password</Label>
                <div className="relative">
                  <FiLock className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input
                    id="password"
                    type="password"
                    placeholder="Enter your password"
                    value={state.password}
                    onChange={useCallback(
                      (e: React.ChangeEvent<HTMLInputElement>) => {
                        dispatch({
                          type: "SET_FIELD",
                          field: "password",
                          value: e.target.value,
                        });
                        if (state.errors.password) {
                          dispatch({
                            type: "SET_ERROR",
                            field: "password",
                            error: "",
                          });
                        }
                      },
                      [state.errors.password],
                    )}
                    required
                    className={`pl-10 ${state.errors.password ? "border-red-500" : ""}`}
                  />
                </div>
                {state.errors.password && (
                  <p className="text-sm text-red-500 mt-1">
                    {state.errors.password}
                  </p>
                )}
              </div>

              <div className="flex items-center justify-between">
                <div className="flex items-center space-x-2">
                  <Checkbox
                    id="remember"
                    checked={state.rememberMe}
                    onCheckedChange={useCallback(
                      (checked: boolean) =>
                        dispatch({
                          type: "SET_FIELD",
                          field: "rememberMe",
                          value: checked,
                        }),
                      [],
                    )}
                  />
                  <Label htmlFor="remember" className="text-sm">
                    Remember me
                  </Label>
                </div>
                <Button
                  type="button"
                  variant="link"
                  className="px-0 h-auto text-sm"
                  onClick={useCallback(
                    () =>
                      dispatch({
                        type: "SET_FIELD",
                        field: "showForgotPassword",
                        value: true,
                      }),
                    [],
                  )}
                >
                  Forgot password?
                </Button>
              </div>

              {/* Google reCAPTCHA */}
              <div className="flex items-center justify-center flex-col">
                <ReCAPTCHA
                  ref={recaptchaRef}
                  sitekey="6LeIxAcTAAAAAJcZVRqyHh71UMIEGNQ_MXjiZKhI"
                  onChange={handleRecaptchaChange}
                  onExpired={handleRecaptchaExpired}
                  onError={handleRecaptchaError}
                  theme="light"
                />
                {state.errors.recaptcha && (
                  <p className="text-sm text-red-500 mt-2">
                    {state.errors.recaptcha}
                  </p>
                )}
              </div>

              <Button
                type="submit"
                className="w-full"
                disabled={state.isLoading || !state.recaptchaToken}
              >
                {state.isLoading ? (
                  <>
                    <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white mr-2"></div>
                    Signing in...
                  </>
                ) : (
                  "Sign In"
                )}
              </Button>
            </form>

            <div className="mt-6 text-center">
              <p className="text-xs text-muted-foreground">
                Contact your administrator for account access
              </p>
            </div>
          </CardContent>
        </Card>

        <div className="mt-8 text-center">
          <p className="text-xs text-muted-foreground">
            © 2025 Addis Ababa City Admin Landholding Registration and
            Information Agency • All rights reserved
          </p>
        </div>

        <Suspense fallback={null}>
          <ForgotPasswordDialog
            open={state.showForgotPassword}
            onOpenChange={(open) =>
              dispatch({
                type: "SET_FIELD",
                field: "showForgotPassword",
                value: open,
              })
            }
          />
        </Suspense>

        <Suspense fallback={null}>
          <MaintenanceNotificationDialog
            open={state.showMaintenanceDialog}
            onOpenChange={(open) =>
              dispatch({
                type: "SET_FIELD",
                field: "showMaintenanceDialog",
                value: open,
              })
            }
            message={state.maintenanceMessage}
          />
        </Suspense>
      </div>
    </div>
  );
};

export default Login;
