import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  ReactNode,
  useMemo,
  useCallback,
  useRef,
} from "react";
import axios from "axios";

interface User {
  id: string;
  name: string;
  email: string;
  department?: string;
  department_id?: string;
  Department?: {
    id: number;
    name: string;
    path: string;
  };
  role: "admin" | "user";
  bio?: string | null;
  created_at?: string;
  last_login_at?: string | null;
  force_password_change: boolean;
}

interface LoginResult {
  success: boolean;
  error?: string;
  user?: User;
  code?: string;
  disabled?: boolean;
  accountLocked?: boolean;
  lockoutDuration?: number;
  attemptsRemaining?: number;
  maintenance?: boolean;
  maintenanceMessage?: string;
  possibleMaintenance?: boolean;
}

interface AuthContextType {
  user: User | null;
  isLoading: boolean;
  login: (
    email: string,
    password: string,
    recaptchaToken: string,
    rememberMe?: boolean,
  ) => Promise<LoginResult>;
  logout: () => void;
  updateUser: (userData: User) => void;
  refreshAuth: () => Promise<void>;
  isAuthenticated: boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
};

interface AuthProviderProps {
  children: ReactNode;
}

export const AuthProvider: React.FC<AuthProviderProps> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(false); // Start as false to prevent loading issues
  const isAuthCheckInProgress = useRef(false);

  useEffect(() => {
    // Check if we have a valid token on app load
    const checkTokenValidity = () => {
      const token = localStorage.getItem("authToken");
      const sessionToken = sessionStorage.getItem("authToken");
      const isPersistent =
        localStorage.getItem("authTokenPersistent") === "true";
      const expirationStr = localStorage.getItem("authTokenExpiration");

      // If we have a session token, prefer it
      if (sessionToken) {
        return sessionToken;
      }

      // Check persistent token validity
      if (token && isPersistent && expirationStr) {
        const expiration = new Date(expirationStr);
        if (expiration > new Date()) {
          return token;
        } else {
          // Persistent token expired, clean up
          localStorage.removeItem("authToken");
          localStorage.removeItem("authTokenPersistent");
          localStorage.removeItem("authTokenExpiration");
          return null;
        }
      }

      // Check regular token (fallback for existing users)
      if (token && !isPersistent) {
        return token;
      }

      return null;
    };

    const validToken = checkTokenValidity();

    if (validToken) {
      // Set loading and add timeout
      setIsLoading(true);

      // Add timeout to prevent stuck loading
      const timeoutId = setTimeout(() => {
        console.warn("Auth check timeout, resetting loading state");
        setIsLoading(false);
        setUser(null);
        // Don't remove token on timeout in case it's just a network issue
        console.log("Keeping token for retry after network timeout");
      }, 3000); // Reduced to 3 second timeout

      // Add delay before auth check to let app initialize
      setTimeout(() => {
        // Try to validate existing token
        checkAuthStatus()
          .then(() => {
            clearTimeout(timeoutId);
            setIsLoading(false);
          })
          .catch((error) => {
            clearTimeout(timeoutId);

            // Don't clear tokens for network errors - keep them for retry
            if (
              error?.message?.includes("Failed to fetch") ||
              error?.name === "AbortError"
            ) {
              console.log(
                "Network error during auth check, keeping token for retry",
              );
              setIsLoading(false);
              return;
            }

            // Token is invalid, clear it
            localStorage.removeItem("authToken");
            setUser(null);
            setIsLoading(false);
          });
      }, 500); // Reduced delay to 500ms

      // Expose reset function globally for emergency use
      (window as any).resetAuthLoading = () => {
        clearTimeout(timeoutId);
        setIsLoading(false);
        console.log("Auth loading manually reset");
      };
    } else {
      // No token found, user needs to login
      setUser(null);
      setIsLoading(false);
    }
  }, []);

  const checkAuthStatus = async () => {
    // Prevent concurrent auth checks
    if (isAuthCheckInProgress.current) return;
    isAuthCheckInProgress.current = true;

    try {
      // Get the valid token using the same logic as initial check
      const getValidToken = () => {
        const sessionToken = sessionStorage.getItem("authToken");
        const localToken = localStorage.getItem("authToken");
        const isPersistent =
          localStorage.getItem("authTokenPersistent") === "true";
        const expirationStr = localStorage.getItem("authTokenExpiration");

        // Prefer session token
        if (sessionToken) return sessionToken;

        // Check persistent token validity
        if (localToken && isPersistent && expirationStr) {
          const expiration = new Date(expirationStr);
          if (expiration > new Date()) {
            return localToken;
          } else {
            // Clean up expired persistent token
            localStorage.removeItem("authToken");
            localStorage.removeItem("authTokenPersistent");
            localStorage.removeItem("authTokenExpiration");
            return null;
          }
        }

        // Fallback to local token for existing users
        return localToken;
      };

      const token = getValidToken();

      // Don't even try API call if no token
      if (!token) {
        return;
      }

      // Handle demo tokens (development only)
      if (process.env.NODE_ENV === "development") {
        if (token === "demo_token_user") {
          const demoUser: User = {
            id: "demo-user-1",
            name: "John Doe",
            email: "john@example.com",
            department: "IT Department",
            department_id: "dept-1",
            role: "user",
            bio: "Demo user account",
            created_at: new Date().toISOString(),
            last_login_at: new Date().toISOString(),
          };
          setUser(demoUser);
          return;
        }

        if (token === "demo_token_admin") {
          const demoAdmin: User = {
            id: "demo-admin-1",
            name: "Admin User",
            email: "admin@example.com",
            department: "Administration",
            department_id: "dept-admin",
            role: "admin",
            bio: "Demo admin account",
            created_at: new Date().toISOString(),
            last_login_at: new Date().toISOString(),
          };
          setUser(demoAdmin);
          return;
        }
      }

      // Try to get real user data with reasonable timeout
      let response;
      try {
        response = await fetch("/api/auth/me", {
          headers: { Authorization: `Bearer ${token}` },
          signal: AbortSignal.timeout(8000), // 8 second timeout for auth check
        });
      } catch (fetchError: any) {
        // Handle network errors gracefully
        if (fetchError.name === "AbortError") {
          console.log("Auth check timed out - keeping current state");
          return;
        }

        if (fetchError.message?.includes("Failed to fetch") ||
            fetchError.message?.includes("NetworkError") ||
            fetchError.name === "TypeError") {
          console.log("Network error during auth check, keeping current state:", fetchError.message);
          return;
        }

        throw fetchError;
      }

      if (response.ok) {
        const data = await response.json();
        if (data?.user) {
          setUser(data.user);
        }
      }
    } catch (error) {
      // Silent failure - keep using demo user if it's a demo token (dev only)
      const token = localStorage.getItem("authToken");
      if (
        process.env.NODE_ENV === "development" &&
        (token === "demo_token_user" || token === "demo_token_admin")
      ) {
        console.warn("Auth check failed, but keeping demo user");
      } else {
        console.warn("Auth check failed, clearing token");
        localStorage.removeItem("authToken");
        setUser(null);
      }
    } finally {
      isAuthCheckInProgress.current = false;
    }
  };

  const login = useCallback(
    async (
      email: string,
      password: string,
      recaptchaToken: string,
      rememberMe: boolean = false,
      signal?: AbortSignal,
    ): Promise<LoginResult> => {
      // Use provided signal or create default with timeout
      let controller: AbortController | null = null;
      let timeoutId: NodeJS.Timeout | null = null;

      try {
        console.log("Attempting login to:", "/api/auth/login");

        const requestSignal = signal || (() => {
          controller = new AbortController();
          timeoutId = setTimeout(() => {
            controller?.abort();
          }, 15000); // 15 second timeout
          return controller.signal;
        })();

        const response = await axios.post(
          "/api/auth/login",
          {
            email,
            password,
            recaptcha_token: recaptchaToken,
            remember_me: rememberMe,
          },
          {
            timeout: 15000, // 15 second timeout
            signal: requestSignal,
          },
        );

        // Clear the timeout if we created it
        if (timeoutId) {
          clearTimeout(timeoutId);
        }

        const { token, user: userData } = response.data;

        // Store token based on remember me preference
        if (rememberMe) {
          // For persistent login, store in localStorage with expiration info
          localStorage.setItem("authToken", token);
          localStorage.setItem("authTokenPersistent", "true");
          // Set expiration date (30 days from now)
          const expirationDate = new Date();
          expirationDate.setDate(expirationDate.getDate() + 30);
          localStorage.setItem(
            "authTokenExpiration",
            expirationDate.toISOString(),
          );
        } else {
          // For session login, store in sessionStorage and localStorage
          sessionStorage.setItem("authToken", token);
          localStorage.setItem("authToken", token);
          localStorage.removeItem("authTokenPersistent");
          localStorage.removeItem("authTokenExpiration");
        }

        setUser(userData);
        console.log(
          "Login successful for user:",
          userData.name,
          "Remember me:",
          rememberMe,
        );
        return { success: true, user: userData };
      } catch (error: any) {
        // Clear the timeout if we created it
        if (timeoutId) {
          clearTimeout(timeoutId);
        }

        console.error("Login failed:", error);

        // Handle specific error responses FIRST (prioritize over timeout handling)
        if (error.response) {
          const status = error.response.status;
          const data = error.response.data;

          console.error("Response status:", status);
          console.error("Response data:", JSON.stringify(data, null, 2));

          if (status === 401) {
            return {
              success: false,
              error:
                data?.error ||
                "Invalid email or password. Please check your credentials and try again.",
              accountLocked: data?.accountLocked,
              attemptsRemaining: data?.attemptsRemaining,
              lockoutDuration: data?.lockoutDuration,
            };
          } else if (status === 403) {
            return {
              success: false,
              error:
                data?.error ||
                "Access denied. Please contact the administrator.",
              code: data?.code,
              disabled: data?.disabled,
            };
          } else if (status === 400) {
            return {
              success: false,
              error: data?.error || "Invalid request. Please check your input.",
            };
          } else if (status === 503) {
            // Handle maintenance mode specifically
            return {
              success: false,
              error: data?.error || data?.message || "System is currently under maintenance. Please check back later.",
              maintenance: data?.maintenance || true,
              maintenanceMessage: data?.message
            };
          } else if (status >= 500) {
            return {
              success: false,
              error: data?.error || "Server error. Please try again later.",
            };
          } else {
            return {
              success: false,
              error: data?.error || "Login failed. Please try again.",
            };
          }
        }

        // Handle timeout or cancellation ONLY if no response was received
        else if (error.name === "AbortError" ||
            error.code === "ECONNABORTED" ||
            error.message?.includes("aborted") ||
            error.message?.includes("timeout")) {
          console.error("Login request timed out or was cancelled");

          // Check if this might be a maintenance mode timeout
          // In maintenance mode, non-admin users might timeout due to delayed 503 response
          console.log("Timeout occurred, checking for maintenance mode...");

          return {
            success: false,
            error: "Connection timeout. The system may be under maintenance. Please try again later.",
            possibleMaintenance: true
          };
        }

        // Handle network errors
        else if (
          error.code === "NETWORK_ERROR" ||
          error.message?.includes("Network Error")
        ) {
          return {
            success: false,
            error: "Network error. Please check your internet connection.",
          };
        }

        // Handle other errors
        else {
          // Demo mode fallback - check if it's a demo login (development only)
          if (process.env.NODE_ENV === "development") {
            if (email === "john@example.com" && password === "password123") {
              const demoUser: User = {
                id: "demo-user-1",
                name: "John Doe",
                email: "john@example.com",
                department: "IT Department",
                department_id: "dept-1",
                role: "user",
                bio: "Demo user account",
                created_at: new Date().toISOString(),
                last_login_at: new Date().toISOString(),
              };

              // Handle demo token storage with remember me preference
              if (rememberMe) {
                localStorage.setItem("authToken", "demo_token_user");
                localStorage.setItem("authTokenPersistent", "true");
                const expirationDate = new Date();
                expirationDate.setDate(expirationDate.getDate() + 30);
                localStorage.setItem(
                  "authTokenExpiration",
                  expirationDate.toISOString(),
                );
              } else {
                sessionStorage.setItem("authToken", "demo_token_user");
                localStorage.setItem("authToken", "demo_token_user");
              }

              setUser(demoUser);
              console.log(
                "Demo login successful for user:",
                demoUser.name,
                "Remember me:",
                rememberMe,
              );
              return { success: true, user: demoUser };
            }

            // Check for admin demo login
            if (email === "admin@example.com" && password === "admin123") {
              const demoAdmin: User = {
                id: "demo-admin-1",
                name: "Admin User",
                email: "admin@example.com",
                department: "Administration",
                department_id: "dept-admin",
                role: "admin",
                bio: "Demo admin account",
                created_at: new Date().toISOString(),
                last_login_at: new Date().toISOString(),
              };

              // Handle demo admin token storage with remember me preference
              if (rememberMe) {
                localStorage.setItem("authToken", "demo_token_admin");
                localStorage.setItem("authTokenPersistent", "true");
                const expirationDate = new Date();
                expirationDate.setDate(expirationDate.getDate() + 30);
                localStorage.setItem(
                  "authTokenExpiration",
                  expirationDate.toISOString(),
                );
              } else {
                sessionStorage.setItem("authToken", "demo_token_admin");
                localStorage.setItem("authToken", "demo_token_admin");
              }

              setUser(demoAdmin);
              console.log(
                "Demo login successful for admin:",
                demoAdmin.name,
                "Remember me:",
                rememberMe,
              );
              return { success: true, user: demoAdmin };
            }
          }

          return {
            success: false,
            error: "Unexpected error occurred. Please try again.",
          };
        }
      }
    },
    [],
  );

  const logout = useCallback(() => {
    // Clear all token-related storage
    localStorage.removeItem("authToken");
    localStorage.removeItem("authTokenPersistent");
    localStorage.removeItem("authTokenExpiration");
    sessionStorage.removeItem("authToken");
    setUser(null);
  }, []);

  const updateUser = useCallback((userData: User) => {
    setUser(userData);
  }, []);

  // Force reset loading state if it gets stuck
  const forceResetLoading = useCallback(() => {
    console.warn("Forcing loading state reset and clearing auth tokens");
    setIsLoading(false);
    setUser(null);
    // Clear all auth tokens that might be causing issues
    localStorage.removeItem("authToken");
    localStorage.removeItem("authTokenPersistent");
    localStorage.removeItem("authTokenExpiration");
    sessionStorage.removeItem("authToken");
    isAuthCheckInProgress.current = false;
  }, []);

  // Expose emergency reset via window for debugging
  useEffect(() => {
    if (typeof window !== "undefined") {
      (window as any).resetAuthLoading = forceResetLoading;
    }
    return () => {
      if (typeof window !== "undefined") {
        delete (window as any).resetAuthLoading;
      }
    };
  }, [forceResetLoading]);

  const refreshAuth = useCallback(async () => {
    await checkAuthStatus();
  }, []);

  const value = useMemo(
    () => ({
      user,
      isLoading,
      login,
      logout,
      updateUser,
      refreshAuth,
      isAuthenticated: !!user,
    }),
    [user, isLoading, login, logout, updateUser, refreshAuth],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};
