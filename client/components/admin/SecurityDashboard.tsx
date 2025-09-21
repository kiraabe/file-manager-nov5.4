import React, { useState, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import {
  FiShield,
  FiLock,
  FiUnlock,
  FiAlertTriangle,
  FiEye,
  FiRefreshCw,
  FiSearch,
  FiClock,
  FiUser,
} from "react-icons/fi";
import { toast } from "sonner";
import axios from "axios";

// Interface for geolocation data
interface GeolocationData {
  country: string;
  city: string;
  loading?: boolean;
  error?: string;
}

// Interface for browser info
interface BrowserInfo {
  name: string;
  version: string;
}

interface LockedAccount {
  id: string;
  name: string;
  email: string;
  department: string;
  failed_attempts: number;
  locked_at: string;
  locked_until: string;
  last_failed_login: string;
  time_remaining_ms: number;
  time_remaining_minutes: number;
  can_auto_unlock: boolean;
  should_auto_unlock?: boolean;
  lock_status?: 'expired' | 'active' | 'ready_to_unlock';
}

interface FailedAttempt {
  id: string;
  email: string;
  ip_address: string;
  user_agent: string;
  timestamp?: string;
  created_at?: string;
  attempts_count: number;
  details?: string;
  location?: { country?: string; city?: string; region?: string; timezone?: string } | null;
}

interface SecurityAlert {
  id: string;
  event_type: string;
  email: string;
  details: string;
  severity: string;
  ip_address: string;
  timestamp?: string;
  created_at?: string;
}

interface SecurityStats {
  total_locked_accounts: number;
  failed_attempts_today: number;
  security_alerts_today: number;
  most_targeted_accounts: Array<{
    email: string;
    attempts: number;
  }>;
  failed_attempts_list?: FailedAttempt[];
  security_alerts_list?: SecurityAlert[];
  suspicious_ips?: string[];
}

export const SecurityDashboard: React.FC = () => {
  const [activeTab, setActiveTab] = useState('locked-accounts');
  const [lockedAccounts, setLockedAccounts] = useState<LockedAccount[]>([]);
  const [failedAttempts, setFailedAttempts] = useState<FailedAttempt[]>([]);
  const [securityAlerts, setSecurityAlerts] = useState<SecurityAlert[]>([]);
  const [securityStats, setSecurityStats] = useState<SecurityStats>({
    total_locked_accounts: 0,
    failed_attempts_today: 0,
    security_alerts_today: 0,
    most_targeted_accounts: [],
    failed_attempts_list: [],
    security_alerts_list: [],
    suspicious_ips: [],
  });

  const [loading, setLoading] = useState(true);
  const [unlockingUser, setUnlockingUser] = useState<string | null>(null);
  const [geolocationCache, setGeolocationCache] = useState<Record<string, GeolocationData>>({});

  useEffect(() => {
    loadSecurityData();

    // Auto-refresh every 30 seconds
    const interval = setInterval(loadSecurityData, 30000);
    return () => clearInterval(interval);
  }, []);

  const loadSecurityData = async () => {
    try {
      setLoading(true);
      await Promise.all([
        loadLockedAccounts(),
        loadFailedAttempts(),
        loadSecurityAlerts(),
      ]);
    } catch (error) {
      console.error("Failed to load security data:", error);
      toast.error("Failed to load security data");
    } finally {
      setLoading(false);
    }
  };

  const loadLockedAccounts = async () => {
    try {
      const token = localStorage.getItem("authToken");

      // Try enhanced security metrics first
      try {
        const enhancedResponse = await axios.get("/api/admin/enhanced-security-metrics", {
          headers: { Authorization: `Bearer ${token}` },
        });

        const data = enhancedResponse.data;
        const accounts = data.locked_accounts || [];

        // Check for expired locks and offer to auto-unlock
        const expiredAccounts = accounts.filter((account: any) =>
          account.should_auto_unlock || account.lock_status === 'expired'
        );

        if (expiredAccounts.length > 0) {
          console.log(`Found ${expiredAccounts.length} accounts with expired locks`);
          // Optionally auto-unlock expired accounts silently
          // or just display them differently (which we already do)
        }

        setLockedAccounts(accounts);

        // Use Redis-powered metrics for better accuracy
        const enhancedStats = {
          total_locked_accounts: data.lockedAccountsCount || accounts.length,
          failed_attempts_today: data.failedAttemptsToday || 0,
          security_alerts_today: data.lockedAccountsCount || 0,
          most_targeted_accounts: accounts
            .filter((account: any) => account.failed_attempts > 0)
            .sort((a: any, b: any) => b.failed_attempts - a.failed_attempts)
            .slice(0, 5)
            .map((account: any) => ({
              email: account.email,
              attempts: account.failed_attempts,
            })),
          redis_enabled: data.redis_enabled || false,
          suspicious_ips: data.suspiciousIPs || [],
        };

        setSecurityStats(enhancedStats);

        // Set failed attempts and security alerts from enhanced data
        if (data.failed_attempts_list) {
          console.log('🔍 Enhanced security metrics failed attempts:', {
            endpoint: '/api/admin/enhanced-security-metrics',
            failed_attempts_count: data.failed_attempts_list.length,
            first_attempt: data.failed_attempts_list[0],
            failed_attempts_list: data.failed_attempts_list
          });
          setFailedAttempts(data.failed_attempts_list);
        }
        if (data.security_alerts_list) {
          setSecurityAlerts(data.security_alerts_list);
        }

        // Show Redis status if available
        if (data.redis_enabled) {
          console.log("✅ Enhanced security metrics with Redis active");
        } else {
          console.warn("⚠️ Redis not available, using database fallback");
        }

        return;
      } catch (enhancedError) {
        console.warn("Enhanced metrics not available, falling back to basic metrics:", enhancedError);
      }

      // Fallback to basic locked accounts endpoint
      const response = await axios.get("/api/admin/security/locked-accounts", {
        headers: { Authorization: `Bearer ${token}` },
      });

      const accounts = response.data.locked_accounts || [];

      // Check for expired locks in fallback data too
      const expiredAccounts = accounts.filter((account: any) =>
        account.should_auto_unlock || account.lock_status === 'expired'
      );

      if (expiredAccounts.length > 0) {
        console.log(`Found ${expiredAccounts.length} accounts with expired locks`);
      }

      setLockedAccounts(accounts);
      // Recalculate stats after locked accounts are updated
      calculateSecurityStats(accounts);
    } catch (error: any) {
      console.error("Failed to load security data:", error);
      if (error.response?.status !== 404) {
        toast.error("Failed to load security data");
      }
    }
  };

  const loadFailedAttempts = async () => {
    try {
      const token = localStorage.getItem("authToken");
      const today = new Date().toISOString().split('T')[0];

      const response = await axios.get(`/api/admin/security/failed-attempts?date=${today}`, {
        headers: { Authorization: `Bearer ${token}` },
      });

      const attempts = response.data.failed_attempts || [];

      // Debug: Log the complete API response
      console.log('🔍 Complete failed attempts API response:', {
        endpoint: `/api/admin/security/failed-attempts?date=${today}`,
        status: response.status,
        data: response.data,
        attempts_count: attempts.length
      });

      // Debug: Log individual attempt details
      attempts.forEach((attempt, index) => {
        console.log(`🔍 Attempt ${index + 1}:`, {
          id: attempt.id,
          email: attempt.email,
          timestamp: attempt.timestamp,
          timestamp_type: typeof attempt.timestamp,
          raw_attempt: attempt
        });
      });

      setFailedAttempts(attempts);
    } catch (error: any) {
      console.error("Failed to load failed attempts:", error);
      // Don't show error toast for 404s or minor failures
      if (error.response?.status !== 404) {
        console.warn("Failed attempts data not available");
      }
    }
  };

  const loadSecurityAlerts = async () => {
    try {
      const token = localStorage.getItem("authToken");
      const today = new Date().toISOString().split('T')[0];

      const response = await axios.get(`/api/admin/security/alerts?date=${today}`, {
        headers: { Authorization: `Bearer ${token}` },
      });

      const alerts = response.data.security_alerts || [];
      setSecurityAlerts(alerts);
    } catch (error: any) {
      console.error("Failed to load security alerts:", error);
      // Don't show error toast for 404s or minor failures
      if (error.response?.status !== 404) {
        console.warn("Security alerts data not available");
      }
    }
  };

  const calculateSecurityStats = (accounts = lockedAccounts) => {
    // Calculate stats based on locked accounts data
    const today = new Date().toDateString();

    // Count accounts locked today
    const accountsLockedToday = accounts.filter((account) => {
      if (!account.locked_at) return false;
      try {
        return new Date(account.locked_at).toDateString() === today;
      } catch {
        return false;
      }
    }).length;

    // Calculate most targeted accounts from locked accounts
    const mostTargeted = accounts
      .filter((account) => account.failed_attempts > 0)
      .sort((a, b) => b.failed_attempts - a.failed_attempts)
      .slice(0, 5)
      .map((account) => ({
        email: account.email,
        attempts: account.failed_attempts,
      }));

    const stats = {
      total_locked_accounts: accounts.length,
      failed_attempts_today: accountsLockedToday,
      security_alerts_today: accountsLockedToday,
      most_targeted_accounts: mostTargeted,
    };

    setSecurityStats(stats);
  };

  const unlockAccount = async (user: LockedAccount) => {
    try {
      setUnlockingUser(user.id);
      const token = localStorage.getItem("authToken");

      // Try enhanced unlock endpoint first
      try {
        await axios.post(
          `/api/admin/enhanced-unlock-account/${user.id}`,
          {},
          { headers: { Authorization: `Bearer ${token}` } },
        );
      } catch (enhancedError) {
        // Fallback to basic unlock endpoint
        await axios.post(
          `/api/admin/security/unlock-account/${user.id}`,
          {},
          { headers: { Authorization: `Bearer ${token}` } },
        );
      }

      toast.success(`Account unlocked successfully for ${user.name}. Redis counters reset.`);
      await loadLockedAccounts();
    } catch (error: any) {
      console.error("Failed to unlock account:", error);
      toast.error(error.response?.data?.error || "Failed to unlock account");
    } finally {
      setUnlockingUser(null);
    }
  };

  const resetFailedAttempts = async (user: LockedAccount) => {
    try {
      const token = localStorage.getItem("authToken");

      await axios.post(
        `/api/admin/security/reset-attempts/${user.id}`,
        {},
        { headers: { Authorization: `Bearer ${token}` } },
      );

      toast.success(`Failed attempts reset for ${user.name}`);
      await loadLockedAccounts();
    } catch (error: any) {
      console.error("Failed to reset attempts:", error);
      toast.error(error.response?.data?.error || "Failed to reset attempts");
    }
  };

  const formatTimeRemaining = (account: LockedAccount) => {
    const minutes = account.time_remaining_minutes;

    // Handle accounts that should auto-unlock
    if (account.should_auto_unlock) {
      return "Lock expired - Can unlock";
    }

    // Handle expired locks
    if (account.lock_status === 'expired') {
      return "Lock expired - Can unlock";
    }

    // Handle invalid or NaN values
    if (isNaN(minutes) || minutes === null || minutes === undefined) {
      return "Can unlock now";
    }

    if (minutes <= 0) return "Can unlock now";
    if (minutes < 60) return `${Math.floor(minutes)}m remaining`;

    const hours = Math.floor(minutes / 60);
    const mins = Math.floor(minutes % 60);
    return `${hours}h ${mins}m remaining`;
  };

  const getRelativeTime = (dateString: string | null | undefined) => {
    if (!dateString) return "";

    try {
      const date = new Date(dateString);
      const now = new Date();
      const diffMs = now.getTime() - date.getTime();
      const diffMins = Math.floor(diffMs / (1000 * 60));
      const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
      const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));

      if (diffMins < 1) return "Now";
      if (diffMins < 60) return `${diffMins}m ago`;
      if (diffHours < 24) return `${diffHours}h ago`;
      if (diffDays < 7) return `${diffDays}d ago`;
      return "";
    } catch {
      return "";
    }
  };

  // Parse user agent to extract browser name and version only
  const parseBrowserInfo = (userAgent: string): BrowserInfo => {
    if (!userAgent || userAgent === 'unknown') {
      return { name: 'Unknown', version: '' };
    }

    // Chrome
    const chromeMatch = userAgent.match(/Chrome\/(\d+\.\d+)/);
    if (chromeMatch && !userAgent.includes('Edg')) {
      return { name: 'Chrome', version: chromeMatch[1] };
    }

    // Firefox
    const firefoxMatch = userAgent.match(/Firefox\/(\d+\.\d+)/);
    if (firefoxMatch) {
      return { name: 'Firefox', version: firefoxMatch[1] };
    }

    // Safari (but not Chrome)
    const safariMatch = userAgent.match(/Version\/(\d+\.\d+).*Safari/);
    if (safariMatch && !userAgent.includes('Chrome')) {
      return { name: 'Safari', version: safariMatch[1] };
    }

    // Edge
    const edgeMatch = userAgent.match(/Edg\/(\d+\.\d+)/);
    if (edgeMatch) {
      return { name: 'Edge', version: edgeMatch[1] };
    }

    // Opera
    const operaMatch = userAgent.match(/OPR\/(\d+\.\d+)/);
    if (operaMatch) {
      return { name: 'Opera', version: operaMatch[1] };
    }

    // curl or other tools
    const curlMatch = userAgent.match(/curl\/(\d+\.\d+)/);
    if (curlMatch) {
      return { name: 'curl', version: curlMatch[1] };
    }

    // Default fallback
    return { name: 'Unknown', version: '' };
  };

  // Get geolocation for IP address using backend API
  const getGeolocation = async (ipAddress: string): Promise<GeolocationData> => {
    if (geolocationCache[ipAddress]) {
      return geolocationCache[ipAddress];
    }

    // Set loading state
    const loadingData = { country: 'Loading...', city: 'Loading...', loading: true };
    setGeolocationCache(prev => ({ ...prev, [ipAddress]: loadingData }));

    try {
      const token = localStorage.getItem("authToken") || sessionStorage.getItem("authToken");
      if (!token) {
        throw new Error('No authentication token found');
      }

      // Use backend geolocation endpoint
      const response = await fetch(`/api/geolocation/${ipAddress}`, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        }
      });

      if (!response.ok) {
        throw new Error(`Geolocation API error: ${response.status}`);
      }

      const data = await response.json();

      const geoData: GeolocationData = {
        country: data.country || 'Unknown',
        city: data.city || 'Unknown'
      };

      setGeolocationCache(prev => ({ ...prev, [ipAddress]: geoData }));
      return geoData;
    } catch (error) {
      console.error('Geolocation lookup failed:', error);
      const errorData = { country: 'Unknown', city: 'Unknown', error: 'Failed to lookup' };
      setGeolocationCache(prev => ({ ...prev, [ipAddress]: errorData }));
      return errorData;
    }
  };

  // Bulk geolocation lookup for better performance
  const getBulkGeolocation = async (ipAddresses: string[]) => {
    // Filter out IPs we already have cached
    const uncachedIPs = ipAddresses.filter(ip => !geolocationCache[ip]);

    if (uncachedIPs.length === 0) {
      return;
    }

    try {
      const token = localStorage.getItem("authToken") || sessionStorage.getItem("authToken");
      if (!token) {
        throw new Error('No authentication token found');
      }

      // Set loading states for all uncached IPs
      const loadingData = { country: 'Loading...', city: 'Loading...', loading: true };
      setGeolocationCache(prev => {
        const newCache = { ...prev };
        uncachedIPs.forEach(ip => {
          newCache[ip] = loadingData;
        });
        return newCache;
      });

      const response = await fetch('/api/geolocation/bulk', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ ips: uncachedIPs })
      });

      if (!response.ok) {
        // If bulk endpoint fails, fall back to individual lookups
        console.warn(`Bulk geolocation API error: ${response.status}, falling back to individual lookups`);

        // Use individual geolocation for each IP
        for (const ip of uncachedIPs) {
          getGeolocation(ip).catch(err => {
            console.warn(`Individual geolocation failed for ${ip}:`, err);
          });
        }
        return;
      }

      const results = await response.json();

      setGeolocationCache(prev => {
        const newCache = { ...prev };
        Object.entries(results).forEach(([ip, data]: [string, any]) => {
          newCache[ip] = {
            country: data.country || 'Unknown',
            city: data.city || 'Unknown'
          };
        });
        return newCache;
      });

    } catch (error) {
      console.error('Bulk geolocation lookup failed:', error);

      // Set error state for all uncached IPs and fall back to individual lookups
      const errorData = { country: 'Unknown', city: 'Unknown', error: 'Failed to lookup' };
      setGeolocationCache(prev => {
        const newCache = { ...prev };
        uncachedIPs.forEach(ip => {
          newCache[ip] = errorData;
        });
        return newCache;
      });

      // Try individual lookups as fallback
      uncachedIPs.forEach(ip => {
        getGeolocation(ip).catch(err => {
          console.warn(`Fallback individual geolocation failed for ${ip}:`, err);
        });
      });
    }
  };

  // Initialize geolocation for all failed attempts using bulk lookup
  useEffect(() => {
    const uniqueIPs = [...new Set(failedAttempts
      .filter(attempt => attempt && attempt.ip_address)
      .map(attempt => attempt.ip_address)
      .filter(Boolean))];
    if (uniqueIPs.length > 0) {
      getBulkGeolocation(uniqueIPs);
    }
  }, [failedAttempts]);

  const formatDate = (dateString: string | null | undefined) => {
    console.log('🔍 formatDate called with:', {
      value: dateString,
      type: typeof dateString,
      is_null: dateString === null,
      is_undefined: dateString === undefined,
      is_empty_string: dateString === "",
      is_string_null: dateString === "null",
      is_string_undefined: dateString === "undefined"
    });

    if (
      !dateString ||
      dateString === "" ||
      dateString === "null" ||
      dateString === "undefined"
    ) {
      console.log('❌ formatDate returning "Unknown" due to invalid input');
      return "Unknown";
    }

    try {
      // Handle different date formats
      let date: Date;

      if (typeof dateString === "string") {
        // If it's a timestamp in milliseconds (string of numbers)
        if (/^\d+$/.test(dateString)) {
          date = new Date(parseInt(dateString));
        }
        // If it's a Unix timestamp (10 digits)
        else if (/^\d{10}$/.test(dateString)) {
          date = new Date(parseInt(dateString) * 1000);
        }
        // Standard date string
        else {
          date = new Date(dateString);
        }
      } else {
        date = new Date(dateString as any);
      }

      if (isNaN(date.getTime())) {
        return "Unknown time";
      }

      return date.toLocaleString(undefined, {
        year: "numeric",
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      });
    } catch (error) {
      console.error("Date formatting error:", error, "for value:", dateString);
      return "Date Error";
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <FiShield className="h-5 w-5" />
            Security Dashboard
          </CardTitle>
          <p className="text-sm text-muted-foreground">
            Monitor account security, failed attempts, and security alerts
          </p>
        </CardHeader>
        <CardContent>
          {/* Security Stats */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
            <Card>
              <CardContent className="p-6">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm font-medium text-muted-foreground">
                      Locked Accounts
                    </p>
                    <p className="text-2xl font-bold text-red-600">
                      {securityStats.total_locked_accounts}
                    </p>
                  </div>
                  <FiLock className="h-8 w-8 text-red-600" />
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-6">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm font-medium text-muted-foreground">
                      Failed Attempts Today
                    </p>
                    <p className="text-2xl font-bold text-orange-600">
                      {securityStats.failed_attempts_today}
                    </p>
                  </div>
                  <FiAlertTriangle className="h-8 w-8 text-orange-600" />
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-6">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm font-medium text-muted-foreground">
                      Security Alerts
                    </p>
                    <p className="text-2xl font-bold text-red-600">
                      {securityStats.security_alerts_today}
                    </p>
                  </div>
                  <FiShield className="h-8 w-8 text-red-600" />
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-6">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm font-medium text-muted-foreground">
                      System Status
                    </p>
                    <p className="text-2xl font-bold text-green-600">Secure</p>
                  </div>
                  <FiShield className="h-8 w-8 text-green-600" />
                </div>
              </CardContent>
            </Card>
          </div>

          {/* View Tabs */}
          <Tabs value={activeTab} onValueChange={setActiveTab} className="mb-6">
            <TabsList>
              <TabsTrigger value="locked-accounts">Locked Accounts</TabsTrigger>
              <TabsTrigger value="failed-attempts">Failed Attempts</TabsTrigger>
              <TabsTrigger value="security-alerts">Security Alerts</TabsTrigger>
            </TabsList>
          </Tabs>

          {/* Filters */}
          <div className="flex flex-wrap gap-4 mb-6">
            <Button
              onClick={loadSecurityData}
              variant="outline"
              size="sm"
              className="flex items-center gap-2"
            >
              <FiRefreshCw className="h-4 w-4" />
              Refresh
            </Button>
          </div>

          {/* Tab Content */}
          <Tabs value={activeTab} onValueChange={setActiveTab}>
            {/* Locked Accounts Tab */}
            <TabsContent value="locked-accounts">
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center">
                    <FiLock className="h-5 w-5 mr-2" />
                    Locked Accounts ({lockedAccounts.length})
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  {lockedAccounts.length === 0 ? (
                    <div className="text-center py-8">
                      <FiUnlock className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
                      <p className="text-muted-foreground">No locked accounts</p>
                    </div>
                  ) : (
                    <div className="space-y-4">
                      {lockedAccounts.map((account) => (
                        <div
                          key={account.id}
                          className="flex items-center justify-between p-4 border rounded-lg"
                        >
                          <div className="flex-1">
                            <div className="flex items-center space-x-2">
                              <FiUser className="h-4 w-4" />
                              <span className="font-medium">{account.name}</span>
                              <span className="text-muted-foreground">
                                ({account.email})
                              </span>
                              {(account.should_auto_unlock || account.lock_status === 'expired') && (
                                <Badge variant="outline" className="text-orange-600 border-orange-300 bg-orange-50">
                                  Lock Expired
                                </Badge>
                              )}
                            </div>
                            <div className="text-sm text-muted-foreground mt-1">
                              <span>Department: {account.department}</span>
                              <span className="mx-2">•</span>
                              <span>Failed attempts: {account.failed_attempts}</span>
                              <span className="mx-2">•</span>
                              <span>Locked: {formatDate(account.locked_at)}</span>
                            </div>
                            <div className="flex items-center mt-2">
                              <FiClock className="h-4 w-4 mr-1" />
                              <span className={`text-sm ${
                                account.should_auto_unlock || account.lock_status === 'expired'
                                  ? 'text-orange-600 font-medium'
                                  : account.time_remaining_minutes <= 0
                                  ? 'text-green-600 font-medium'
                                  : ''
                              }`}>
                                {formatTimeRemaining(account)}
                              </span>
                            </div>
                          </div>
                          <div className="flex space-x-2">
                            <AlertDialog>
                              <AlertDialogTrigger asChild>
                                <Button variant="outline" size="sm">
                                  <FiUnlock className="h-4 w-4 mr-1" />
                                  Unlock
                                </Button>
                              </AlertDialogTrigger>
                              <AlertDialogContent>
                                <AlertDialogHeader>
                                  <AlertDialogTitle>Unlock Account</AlertDialogTitle>
                                  <AlertDialogDescription>
                                    Are you sure you want to unlock the account for{" "}
                                    {account.name} ({account.email})? This will
                                    immediately restore their access to the system.
                                  </AlertDialogDescription>
                                </AlertDialogHeader>
                                <AlertDialogFooter>
                                  <AlertDialogCancel>Cancel</AlertDialogCancel>
                                  <AlertDialogAction
                                    onClick={() => unlockAccount(account)}
                                    disabled={unlockingUser === account.id}
                                  >
                                    {unlockingUser === account.id
                                      ? "Unlocking..."
                                      : "Unlock Account"}
                                  </AlertDialogAction>
                                </AlertDialogFooter>
                              </AlertDialogContent>
                            </AlertDialog>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            </TabsContent>

            {/* Failed Attempts Tab */}
            <TabsContent value="failed-attempts">
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center">
                    <FiAlertTriangle className="h-5 w-5 mr-2 text-orange-600" />
                    Failed Attempts Today ({failedAttempts.length})
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  {failedAttempts.length === 0 ? (
                    <div className="text-center py-8">
                      <FiShield className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
                      <p className="text-muted-foreground">No failed attempts today</p>
                    </div>
                  ) : (
                    <div className="space-y-4">
                      {failedAttempts.filter(attempt => attempt && attempt.id).map((attempt) => {
                        const browserInfo = parseBrowserInfo(attempt.user_agent || '');
                        const geoData = attempt.location ? { country: attempt.location.country || 'Unknown', city: attempt.location.city || 'Unknown' } : (geolocationCache[attempt.ip_address || ''] || { country: 'Unknown', city: 'Unknown' });

                        return (
                          <div
                            key={attempt.id}
                            className="flex items-center justify-between p-4 border rounded-lg bg-orange-50 border-orange-200"
                          >
                            <div className="flex-1">
                              <div className="flex items-center space-x-2">
                                <FiUser className="h-4 w-4" />
                                <span className="font-medium">{attempt.email || 'Unknown'}</span>
                                <Badge variant="outline" className="text-orange-600">
                                  {attempt.attempts_count || 0} attempts
                                </Badge>
                              </div>

                              {/* Enhanced Browser Info */}
                              <div className="text-sm mt-2">
                                <div className="flex items-center space-x-4">
                                  <div className="flex items-center space-x-1">
                                    <span className="font-medium text-blue-600">Browser:</span>
                                    <span className="bg-blue-100 px-2 py-1 rounded text-blue-800">
                                      {browserInfo.name} {browserInfo.version}
                                    </span>
                                  </div>

                                  <div className="flex items-center space-x-1">
                                    <span className="font-medium text-green-600">Location:</span>
                                    <span className="bg-green-100 px-2 py-1 rounded text-green-800">
                                      {geoData.loading ? (
                                        <span className="animate-pulse">Loading...</span>
                                      ) : (
                                        `${geoData.city}, ${geoData.country}`
                                      )}
                                    </span>
                                  </div>
                                </div>
                              </div>

                              <div className="text-sm text-muted-foreground mt-2">
                                <span>IP: <code className="bg-gray-200 px-1 rounded">{attempt.ip_address || 'Unknown'}</code></span>
                                <span className="mx-2">•</span>
                                <span>Time: {formatDate(attempt.timestamp || attempt.created_at)}</span>
                              </div>

                            </div>
                            <div className="flex items-center space-x-2">
                              <span className="text-sm font-medium text-orange-600">
                                {getRelativeTime(attempt.timestamp || attempt.created_at)}
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </CardContent>
              </Card>
            </TabsContent>

            {/* Security Alerts Tab */}
            <TabsContent value="security-alerts">
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center">
                    <FiShield className="h-5 w-5 mr-2 text-red-600" />
                    Security Alerts ({securityAlerts.length})
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  {securityAlerts.length === 0 ? (
                    <div className="text-center py-8">
                      <FiShield className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
                      <p className="text-muted-foreground">No security alerts today</p>
                    </div>
                  ) : (
                    <div className="space-y-4">
                      {securityAlerts.filter(alert => alert && alert.id).map((alert) => (
                        <div
                          key={alert.id}
                          className={`flex items-center justify-between p-4 border rounded-lg ${
                            alert.severity === 'high'
                              ? 'bg-red-50 border-red-200'
                              : alert.severity === 'medium'
                              ? 'bg-yellow-50 border-yellow-200'
                              : 'bg-blue-50 border-blue-200'
                          }`}
                        >
                          <div className="flex-1">
                            <div className="flex items-center space-x-2">
                              <FiAlertTriangle className="h-4 w-4" />
                              <span className="font-medium">{(alert.event_type || 'unknown').replace('_', ' ').toUpperCase()}</span>
                              <Badge
                                variant="outline"
                                className={
                                  alert.severity === 'high'
                                    ? 'text-red-600 border-red-300'
                                    : alert.severity === 'medium'
                                    ? 'text-yellow-600 border-yellow-300'
                                    : 'text-blue-600 border-blue-300'
                                }
                              >
                                {alert.severity}
                              </Badge>
                            </div>
                            <div className="text-sm text-muted-foreground mt-1">
                              <span>User: {alert.email || 'Unknown'}</span>
                              <span className="mx-2">•</span>
                              <span>IP: {alert.ip_address || 'Unknown'}</span>
                              <span className="mx-2">•</span>
                              <span>Time: {formatDate(alert.timestamp || alert.created_at)}</span>
                            </div>
                            <div className="text-sm mt-2">
                              {alert.details || 'No details available'}
                            </div>
                          </div>
                          <div className="flex items-center space-x-2">
                            <span className="text-sm font-medium">
                              {getRelativeTime(alert.timestamp || alert.created_at)}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            </TabsContent>
          </Tabs>
        </CardContent>
      </Card>
    </div>
  );
};
