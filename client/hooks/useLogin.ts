import { useReducer, useRef, useCallback, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "@/context/AuthContext";
import { toast } from "sonner";
import { isTimeoutError, getTimeoutErrorMessage, TIMEOUT_CONFIG } from "@/utils/timeoutErrorHandler";
import { checkMaintenanceMode, isLikelyMaintenanceError, getMaintenanceErrorMessage } from "@/utils/maintenanceCheck";

// State management types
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
  attempts: number;
  lastAttempt: number | null;
  accountLocked: boolean;
  attemptsRemaining?: number;
  lockoutDuration?: number;
}

type LoginAction =
  | { type: "SET_FIELD"; field: keyof LoginState; value: any }
  | { type: "SET_LOADING"; loading: boolean }
  | { type: "SET_ERROR"; field: string; error: string }
  | { type: "CLEAR_ERRORS" }
  | { type: "RESET_FORM" }
  | { type: "SHOW_MAINTENANCE"; message: string }
  | { type: "INCREMENT_ATTEMPTS" }
  | { type: "RESET_ATTEMPTS" };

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
  attempts: 0,
  lastAttempt: null,
  accountLocked: false,
  attemptsRemaining: undefined,
  lockoutDuration: undefined,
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
      return { ...initialState, attempts: state.attempts };
    case "SHOW_MAINTENANCE":
      return {
        ...state,
        showMaintenanceDialog: true,
        maintenanceMessage: action.message,
        isLoading: false,
      };
    case "INCREMENT_ATTEMPTS":
      return {
        ...state,
        attempts: state.attempts + 1,
        lastAttempt: Date.now(),
      };
    case "RESET_ATTEMPTS":
      return { ...state, attempts: 0, lastAttempt: null };
    default:
      return state;
  }
};

export function useLogin(isAdminMode: boolean = false) {
  const [state, dispatch] = useReducer(loginReducer, initialState);
  const abortControllerRef = useRef<AbortController | null>(null);
  const { login } = useAuth();
  const navigate = useNavigate();

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
    };
  }, []);

  // Rate limiting - block if too many attempts
  const isRateLimited = useCallback(() => {
    const MAX_ATTEMPTS = 5;
    const RATE_LIMIT_WINDOW = 15 * 60 * 1000; // 15 minutes

    if (state.attempts >= MAX_ATTEMPTS) {
      const timeSinceLastAttempt = state.lastAttempt
        ? Date.now() - state.lastAttempt
        : 0;
      if (timeSinceLastAttempt < RATE_LIMIT_WINDOW) {
        const remainingTime = Math.ceil(
          (RATE_LIMIT_WINDOW - timeSinceLastAttempt) / 1000 / 60,
        );
        toast.error(
          `Too many login attempts. Please try again in ${remainingTime} minutes.`,
        );
        return true;
      } else {
        dispatch({ type: "RESET_ATTEMPTS" });
      }
    }
    return false;
  }, [state.attempts, state.lastAttempt]);

  // Form validation with advanced patterns
  const validateForm = useCallback(() => {
    dispatch({ type: "CLEAR_ERRORS" });

    // Normalize email (trim and lowercase)
    const normalizedEmail = state.email.trim().toLowerCase();

    // Email validation
    if (!normalizedEmail) {
      toast.error("Email is required");
      return false;
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      toast.error("Invalid email format");
      return false;
    } else if (normalizedEmail.length > 254) {
      toast.error("Email is too long");
      return false;
    }

    // Password validation (trim password to remove accidental spaces)
    const trimmedPassword = state.password.trim();
    if (!trimmedPassword) {
      toast.error("Password is required");
      return false;
    } else if (trimmedPassword.length < 6) {
      toast.error("Password must be at least 6 characters");
      return false;
    } else if (trimmedPassword.length > 128) {
      toast.error("Password is too long");
      return false;
    }

    // reCAPTCHA validation
    if (!state.recaptchaToken) {
      toast.error("Please complete reCAPTCHA verification");
      return false;
    }

    // Check for suspicious patterns
    if (state.email && state.password) {
      const suspiciousPatterns = [
        /script/i,
        /select.*from/i,
        /union.*select/i,
        /<script/i,
        /javascript:/i,
      ];

      const isSuspicious = suspiciousPatterns.some(
        (pattern) => pattern.test(state.email) || pattern.test(state.password),
      );

      if (isSuspicious) {
        toast.error("Invalid input detected");
        return false;
      }
    }

    return true;
  }, [state.email, state.password, state.recaptchaToken]);

  // Advanced form submission with comprehensive error handling
  const handleSubmit = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();

      // Rate limiting check
      if (isRateLimited()) {
        return;
      }

      // Form validation
      if (!validateForm()) {
        return;
      }

      // Start loading
      dispatch({ type: "SET_LOADING", loading: true });
      dispatch({ type: "INCREMENT_ATTEMPTS" });

      // Abort any previous requests
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
      abortControllerRef.current = new AbortController();

      // Set a timeout for the abort controller (20 seconds total)
      const timeoutId: NodeJS.Timeout = setTimeout(() => {
        if (abortControllerRef.current) {
          abortControllerRef.current.abort();
        }
      }, TIMEOUT_CONFIG.AUTH_LOGIN + 5000); // Extra 5s buffer

      try {
        // Test scenarios for different error cases

        // Maintenance mode demo - multiple test emails for different scenarios
        if (state.email === "test@maintenance.com" ||
            state.email === "maintenance@test.com" ||
            state.email === "demo@maintenance.com") {
          dispatch({
            type: "SHOW_MAINTENANCE",
            message:
              "🔧 System is currently under maintenance for scheduled updates. We apologize for any inconvenience and appreciate your patience. Estimated completion time: 2 hours.",
          });
          return;
        }

        // Connection timeout simulation
        if (state.email === "test@timeout.com" || state.email === "timeout@test.com") {
          // Simulate a timeout error
          throw new Error("POSSIBLE_MAINTENANCE");
        }

        // Account lockout simulation
        if (state.email === "test@locked.com" || state.email === "locked@test.com") {
          toast.error("🔒 Account temporarily locked due to multiple failed attempts. Please try again in 15 minutes or contact your administrator.", {
            duration: 8000
          });
          dispatch({
            type: "SET_FIELD",
            field: "accountLocked",
            value: true,
          });
          dispatch({
            type: "SET_FIELD",
            field: "lockoutDuration",
            value: 15 * 60 * 1000, // 15 minutes
          });
          return;
        }

        // Attempts remaining warning simulation
        if (state.email === "test@attempts.com" || state.email === "attempts@test.com") {
          const attemptsRemaining = 2;
          dispatch({
            type: "SET_FIELD",
            field: "attemptsRemaining",
            value: attemptsRemaining,
          });
          const warningMessage = `⚠️ Invalid credentials. ${attemptsRemaining} attempt${attemptsRemaining !== 1 ? "s" : ""} remaining before account lockout.`;
          toast.error(warningMessage, { duration: 6000 });
          return;
        }

        // Attempt login with timeout using normalized credentials
        const normalizedEmail = state.email.trim().toLowerCase();
        const trimmedPassword = state.password.trim();

        // Debug information (development only)
        if (process.env.NODE_ENV === "development") {
          console.log("[Login Debug] Credentials being sent:", {
            originalEmail: state.email,
            normalizedEmail: normalizedEmail,
            passwordLength: trimmedPassword.length,
            passwordChanged: trimmedPassword !== state.password,
            recaptchaPresent: !!state.recaptchaToken
          });
        }

        // Pass the abort controller signal to login for unified timeout management
        const result = await login(
          normalizedEmail,
          trimmedPassword,
          state.recaptchaToken!,
          state.rememberMe,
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
          dispatch({ type: "RESET_ATTEMPTS" });

          // Navigate
          if (result.user?.role === "admin") {
            navigate("/admin", { replace: true });
          } else {
            navigate("/", { replace: true });
          }
        } else {
          // Handle specific error types with proper priority

          // 1. Handle explicit maintenance mode (503 responses or maintenance flags)
          if (result.maintenance || result.maintenanceMessage || result.error?.toLowerCase().includes("under maintenance")) {
            dispatch({
              type: "SHOW_MAINTENANCE",
              message:
                result.maintenanceMessage ||
                result.error ||
                "System is currently under maintenance. Please check back later.",
            });
          }

          // 2. Handle account lockout (423 status or accountLocked flag)
          else if (result.accountLocked || result.status === 423) {
            // Handle account lockout with enhanced feedback
            dispatch({
              type: "SET_FIELD",
              field: "accountLocked",
              value: true,
            });
            dispatch({
              type: "SET_FIELD",
              field: "lockoutDuration",
              value: result.lockoutDuration,
            });

            const minutes = result.remainingMinutes ||
              (result.lockoutDuration ? Math.ceil(result.lockoutDuration / 60000) : 15);

            const lockoutMessage = result.message ||
              `🔒 Account temporarily locked due to multiple failed attempts. Please try again in ${minutes} minutes or contact your administrator.`;

            toast.error(lockoutMessage, {
              duration: 10000,
              action: {
                label: "Contact Admin",
                onClick: () => {
                  // Could open a support dialog or mailto link
                  window.open("mailto:admin@example.com?subject=Account Locked - Assistance Needed", "_blank");
                }
              }
            });
          }

          // 3. Handle remaining attempts warning
          else if (result.attemptsRemaining !== undefined || result.warning) {
            dispatch({
              type: "SET_FIELD",
              field: "attemptsRemaining",
              value: result.attemptsRemaining,
            });

            const warningMessage = result.warning ||
              `⚠️ Invalid credentials. ${result.attemptsRemaining} attempt${result.attemptsRemaining !== 1 ? "s" : ""} remaining before account lockout.`;

            toast.error(warningMessage, {
              duration: 8000,
              action: {
                label: "Reset Password",
                onClick: () => {
                  dispatch({ type: "SET_FIELD", field: "showForgotPassword", value: true });
                }
              }
            });
          }

          // 4. Handle credential errors (401 responses)
          else if (result.error?.toLowerCase().includes("credentials") ||
                   result.error?.toLowerCase().includes("invalid email") ||
                   result.error?.toLowerCase().includes("invalid password") ||
                   result.error?.toLowerCase().includes("invalid") ||
                   result.error?.toLowerCase().includes("authentication failed")) {
            toast.error("❌ Invalid email or password. Please check your credentials and try again.", {
              duration: 5000,
              action: {
                label: "Reset Password",
                onClick: () => {
                  dispatch({ type: "SET_FIELD", field: "showForgotPassword", value: true });
                }
              }
            });
          }

          // 5. Handle account disabled
          else if (result.error?.toLowerCase().includes("disabled") || result.disabled) {
            toast.error("Account is disabled. Contact administrator.");
          }

          // 6. Handle possible maintenance (timeouts without clear response)
          else if (result.possibleMaintenance) {
            // For possible maintenance, we should check the server status first
            toast.error("Connection timeout. Checking system status...", { duration: 3000 });

            // Trigger the maintenance check that's already in the catch block below
            throw new Error("POSSIBLE_MAINTENANCE");
          }

          // 7. Handle other errors
          else {
            toast.error(result.error || "Login failed. Please try again.");
          }
        }
      } catch (error: any) {
        console.error("Login error:", error);

        // Handle different error types
        if (error.message === "POSSIBLE_MAINTENANCE" || isTimeoutError(error) || isLikelyMaintenanceError(error)) {
          if (error.name === "AbortError" && error.message !== "POSSIBLE_MAINTENANCE") {
            return; // User cancelled, don't show error
          }

          // For timeouts or likely maintenance errors, check if system is in maintenance mode
          console.log("Login timeout/error occurred - checking if maintenance mode is active");

          try {
            const maintenanceStatus = await checkMaintenanceMode();

            if (maintenanceStatus.isMaintenanceMode) {
              // System is in maintenance mode - show maintenance dialog
              dispatch({
                type: "SHOW_MAINTENANCE",
                message: maintenanceStatus.message || "System is currently under maintenance. Please check back later."
              });
            } else {
              // Not maintenance mode - show timeout error
              const errorMessage = error.message === "POSSIBLE_MAINTENANCE" ?
                "Connection timeout. Please check your internet connection and try again." :
                getMaintenanceErrorMessage(error);

              toast.error(errorMessage, {
                duration: 8000,
                action: {
                  label: "Retry",
                  onClick: () => window.location.reload()
                }
              });
            }
          } catch (checkError) {
            // Fallback if maintenance check fails
            console.error("Failed to check maintenance status:", checkError);
            const errorMessage = error.message === "POSSIBLE_MAINTENANCE" ?
              "Connection timeout. Please check your internet connection and try again." :
              "Connection timed out. The system may be under maintenance. Please try again later.";

            toast.error(errorMessage, {
              duration: 8000,
              action: {
                label: "Retry",
                onClick: () => window.location.reload()
              }
            });
          }
        }

        // Handle direct maintenance responses (503 status)
        else if (
          error?.response?.data?.maintenance ||
          error?.response?.status === 503 ||
          error?.message?.toLowerCase().includes("maintenance")
        ) {
          const message =
            error?.response?.data?.message ||
            error?.response?.data?.error ||
            "System is currently under maintenance. Please check back later.";
          dispatch({ type: "SHOW_MAINTENANCE", message });
        }

        // Handle network errors
        else if (error?.code === "NETWORK_ERROR" || !navigator.onLine) {
          toast.error("Network error. Please check your internet connection and try again.", {
            duration: 6000,
            action: {
              label: "Retry",
              onClick: () => {
                window.location.reload();
              }
            }
          });
        }

        // Handle other unexpected errors
        else {
          toast.error("Unexpected error occurred. Please try again.");
        }
      } finally {
        dispatch({ type: "SET_LOADING", loading: false });
        abortControllerRef.current = null;
        // Clear timeout
        clearTimeout(timeoutId);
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
      isRateLimited,
    ],
  );

  return {
    state,
    dispatch,
    handleSubmit,
    validateForm,
    isRateLimited: state.attempts >= 5,
  };
}
