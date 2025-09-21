import React, {
  useRef,
  useMemo,
  useCallback,
  lazy,
  Suspense,
  memo,
} from "react";
import { useSearchParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { FiMail, FiLock, FiShield, FiEye, FiEyeOff, FiClock } from "react-icons/fi";
import ReCAPTCHA from "react-google-recaptcha";
import { useLogin } from "@/hooks/useLogin";
import { LoginErrorBoundary } from "@/components/auth/LoginErrorBoundary";
import { useCountdown } from "@/hooks/useCountdown";
import { toast } from "sonner";

// Lazy load heavy components for better performance
const SecurePasswordResetDialog = lazy(() =>
  import("@/components/auth/SecurePasswordResetDialog").then((module) => ({
    default: module.SecurePasswordResetDialog,
  })),
);

const MaintenanceNotificationDialog = lazy(() =>
  import("@/components/ui/MaintenanceNotificationDialog").then((module) => ({
    default: module.MaintenanceNotificationDialog,
  })),
);

// Memoized loading spinner component
const LoadingSpinner = memo(() => (
  <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white mr-2" />
));

LoadingSpinner.displayName = "LoadingSpinner";

// Memoized logo component with optimized loading
const LogoComponent = memo(() => (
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
));

LogoComponent.displayName = "LogoComponent";

// Main Login component
const ModernLoginComponent: React.FC = () => {
  const [searchParams] = useSearchParams();
  const isAdminMode = useMemo(
    () => searchParams.get("admin") === "true",
    [searchParams],
  );

  const { state, dispatch, handleSubmit } = useLogin(isAdminMode);
  const [showPassword, setShowPassword] = React.useState(false);
  const recaptchaRef = useRef<ReCAPTCHA>(null);

  // Countdown timer for account lockout
  const { minutes, seconds, isActive: countdownActive, reset } = useCountdown({
    initialTime: state.lockoutDuration || 0,
    onComplete: () => {
      dispatch({ type: "SET_FIELD", field: "accountLocked", value: false });
      dispatch({ type: "SET_FIELD", field: "lockoutDuration", value: undefined });
      toast.success("Account lockout has expired. You may try logging in again.");
    },
    active: state.accountLocked && !!state.lockoutDuration
  });

  // Reset countdown when lockout duration changes
  React.useEffect(() => {
    if (state.lockoutDuration && state.accountLocked) {
      reset(state.lockoutDuration);
    }
  }, [state.lockoutDuration, state.accountLocked, reset]);

  // Memoized style classes to prevent recalculation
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

  // Memoized reCAPTCHA handlers
  const handleRecaptchaChange = useCallback(
    (token: string | null) => {
      dispatch({ type: "SET_FIELD", field: "recaptchaToken", value: token });
    },
    [dispatch],
  );

  const handleRecaptchaExpired = useCallback(() => {
    dispatch({ type: "SET_FIELD", field: "recaptchaToken", value: null });
    toast.warning("reCAPTCHA expired. Please verify again.");
  }, [dispatch]);

  const handleRecaptchaError = useCallback(() => {
    dispatch({ type: "SET_FIELD", field: "recaptchaToken", value: null });
    toast.error("reCAPTCHA failed to load. Please refresh the page or try again.");
    console.warn("reCAPTCHA failed to load - this might be due to network issues or adblockers");
  }, [dispatch]);

  // Add a bypass for development/testing when reCAPTCHA fails
  const [recaptchaBypass, setRecaptchaBypass] = React.useState(false);

  const handleRecaptchaBypass = useCallback(() => {
    if (process.env.NODE_ENV === 'development') {
      setRecaptchaBypass(true);
      dispatch({ type: "SET_FIELD", field: "recaptchaToken", value: "bypass-token" });
      toast.success("Development bypass enabled");
    }
  }, [dispatch]);

  // Memoized input handlers
  const handleEmailChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      dispatch({ type: "SET_FIELD", field: "email", value: e.target.value });
    },
    [dispatch],
  );

  const handlePasswordChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      dispatch({ type: "SET_FIELD", field: "password", value: e.target.value });
    },
    [dispatch],
  );

  const handleRememberMeChange = useCallback(
    (checked: boolean) => {
      dispatch({ type: "SET_FIELD", field: "rememberMe", value: checked });
    },
    [dispatch],
  );

  const handleForgotPasswordClick = useCallback(() => {
    dispatch({ type: "SET_FIELD", field: "showForgotPassword", value: true });
  }, [dispatch]);

  const handleDisableMaintenance = useCallback(async () => {
    try {
      const res = await fetch('/api/disable-maintenance', { method: 'POST' });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        toast.success('Maintenance mode disabled');
        // Optionally refresh the page to clear any cached state
        window.location.reload();
      } else {
        toast.error(data?.error || 'Failed to disable maintenance');
      }
    } catch (e) {
      toast.error('Network error disabling maintenance');
    }
  }, []);

  return (
    <div className={containerClassName}>
      <div className="w-full max-w-md">
        {/* Logo and Brand */}
        <div className="flex flex-col items-center mb-8">
          <div className="flex h-20 w-20 items-center justify-center mb-4">
            <LogoComponent />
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
                <div className="flex items-center justify-between">
                  <div className="flex items-center">
                    <FiShield className="h-4 w-4 text-orange-600 mr-2" />
                    <span className="text-sm text-orange-700 font-medium">
                      Maintenance Mode Active
                    </span>
                  </div>
                  <Button size="sm" variant="outline" onClick={handleDisableMaintenance}>
                    Disable
                  </Button>
                </div>
                <p className="text-xs text-orange-600 mt-1">
                  Only administrators can access the system during maintenance. Admin accounts are exempt from automatic lockout policies to ensure continuous system accessibility.
                </p>
              </div>
            )}
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-4">
              {/* Account lockout warning (not applicable in admin mode) */}
              {!isAdminMode && state.accountLocked && (
                <div className="bg-red-50 border border-red-200 rounded-lg p-3 mb-4">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center">
                      <FiClock className="h-4 w-4 text-red-600 mr-2" />
                      <span className="text-sm text-red-700 font-medium">
                        Account Temporarily Locked
                      </span>
                    </div>
                    {countdownActive && (
                      <div className="text-sm font-mono text-red-700 bg-red-100 px-2 py-1 rounded">
                        {minutes.toString().padStart(2, '0')}:{seconds.toString().padStart(2, '0')}
                      </div>
                    )}
                  </div>
                  <p className="text-xs text-red-600 mt-1">
                    {countdownActive
                      ? `Too many failed login attempts. Try again in ${minutes} minute${minutes !== 1 ? 's' : ''} and ${seconds} second${seconds !== 1 ? 's' : ''}.`
                      : "Too many failed login attempts. Please try again later or contact your administrator."
                    }
                  </p>
                </div>
              )}

              {/* Failed attempts warning (not shown in admin mode since admin accounts are lockout-exempt) */}
              {!isAdminMode && state.attemptsRemaining !== undefined && state.attemptsRemaining > 0 && (
                <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-3 mb-4">
                  <div className="flex items-center">
                    <FiShield className="h-4 w-4 text-yellow-600 mr-2" />
                    <span className="text-sm text-yellow-700 font-medium">
                      Warning: {state.attemptsRemaining} attempt{state.attemptsRemaining !== 1 ? 's' : ''} remaining
                    </span>
                  </div>
                  <p className="text-xs text-yellow-600 mt-1">
                    Your account will be temporarily locked after {state.attemptsRemaining} more failed attempt{state.attemptsRemaining !== 1 ? 's' : ''}.
                  </p>
                </div>
              )}

              {/* Email Field */}
              <div className="space-y-2">
                <Label htmlFor="email">Email Address</Label>
                <div className="relative">
                  <FiMail className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input
                    id="email"
                    type="email"
                    placeholder="Enter your email"
                    value={state.email}
                    onChange={handleEmailChange}
                    autoComplete="email"
                    required
                    className="pl-10"
                    disabled={state.isLoading || (!isAdminMode && state.accountLocked)}
                  />
                </div>
              </div>

              {/* Password Field */}
              <div className="space-y-2">
                <Label htmlFor="password">Password</Label>
                <div className="relative">
                  <FiLock className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input
                    id="password"
                    type={showPassword ? "text" : "password"}
                    placeholder="Enter your password"
                    value={state.password}
                    onChange={handlePasswordChange}
                    autoComplete="current-password"
                    required
                    className="pl-10 pr-10"
                    disabled={state.isLoading || (!isAdminMode && state.accountLocked)}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 transform -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
                    disabled={state.isLoading || (!isAdminMode && state.accountLocked)}
                    aria-label={
                      showPassword ? "Hide password" : "Show password"
                    }
                  >
                    {showPassword ? (
                      <FiEyeOff className="h-4 w-4" />
                    ) : (
                      <FiEye className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </div>

              {/* Remember Me and Forgot Password */}
              <div className="flex items-center justify-between">
                <div className="flex items-center space-x-2">
                  <Checkbox
                    id="remember"
                    checked={state.rememberMe}
                    onCheckedChange={handleRememberMeChange}
                    disabled={state.isLoading}
                  />
                  <Label htmlFor="remember" className="text-sm">
                    Remember me
                  </Label>
                </div>
                <Button
                  type="button"
                  variant="link"
                  className="px-0 h-auto text-sm"
                  onClick={handleForgotPasswordClick}
                  disabled={state.isLoading}
                >
                  Forgot password?
                </Button>
              </div>

              {/* reCAPTCHA */}
              <div className="flex items-center justify-center flex-col space-y-2">
                <label className="text-sm font-medium text-gray-700">Security Verification</label>
                <div className="border border-gray-200 rounded-lg p-3 bg-gray-50">
                  {!recaptchaBypass ? (
                    <ReCAPTCHA
                      ref={recaptchaRef}
                      sitekey="6LeIxAcTAAAAAJcZVRqyHh71UMIEGNQ_MXjiZKhI"
                      onChange={handleRecaptchaChange}
                      onExpired={handleRecaptchaExpired}
                      onError={handleRecaptchaError}
                      theme="light"
                    />
                  ) : (
                    <div className="flex items-center justify-center p-4 bg-green-50 border border-green-200 rounded">
                      <span className="text-green-700 text-sm">✓ Development bypass active</span>
                    </div>
                  )}
                </div>
              </div>

              {/* Submit Button */}
              <Button
                type="submit"
                className="w-full"
                disabled={state.isLoading || (!state.recaptchaToken && !recaptchaBypass) || (!isAdminMode && state.accountLocked)}
              >
                {state.isLoading ? (
                  <>
                    <LoadingSpinner />
                    Signing in...
                  </>
                ) : (!isAdminMode && state.accountLocked) ? (
                  "Account Locked"
                ) : (
                  "Sign In"
                )}
              </Button>
            </form>

            <div className="mt-6 text-center">
              <p className="text-xs text-muted-foreground">
                Contact your administrator to create an account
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

        {/* Lazy-loaded dialogs */}
        <Suspense fallback={null}>
          <SecurePasswordResetDialog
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

// Export wrapped with error boundary
export const ModernLogin: React.FC = () => (
  <LoginErrorBoundary>
    <ModernLoginComponent />
  </LoginErrorBoundary>
);

export default ModernLogin;
