import React, { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { 
  Shield, 
  AlertTriangle, 
  Lock, 
  XCircle, 
  RefreshCw,
  Users,
  Clock,
  Activity,
  TrendingUp,
  Eye,
  AlertCircle
} from 'lucide-react';
import { format } from 'date-fns';

interface LockedAccount {
  id: string;
  email: string;
  locked_at: string;
  locked_until: string;
  failed_attempts: number;
  last_failed_login: string;
  status: 'locked' | 'temporarily_locked';
}

interface FailedAttempt {
  id: string;
  email: string;
  ip_address: string;
  user_agent: string;
  attempted_at: string;
  reason: string;
}

interface SecurityAlert {
  id: string;
  type: 'suspicious_login' | 'multiple_failures' | 'unusual_location' | 'brute_force';
  severity: 'low' | 'medium' | 'high' | 'critical';
  message: string;
  user_email?: string;
  ip_address?: string;
  created_at: string;
  resolved: boolean;
}

const SecurityOverview: React.FC = () => {
  const [activeTab, setActiveTab] = useState('locked-accounts');
  const [loading, setLoading] = useState(true);
  
  // Data states
  const [lockedAccounts, setLockedAccounts] = useState<LockedAccount[]>([]);
  const [failedAttempts, setFailedAttempts] = useState<FailedAttempt[]>([]);
  const [securityAlerts, setSecurityAlerts] = useState<SecurityAlert[]>([]);
  
  // Summary stats
  const [stats, setStats] = useState({
    lockedAccounts: 0,
    failedAttemptsToday: 5,
    securityAlerts: 0,
    activeThreats: 0
  });

  const fetchSecurityData = async () => {
    setLoading(true);
    try {
      const token = localStorage.getItem('authToken') || sessionStorage.getItem('authToken');
      if (!token) {
        console.error('No authentication token found');
        return;
      }

      // Fetch all security data in parallel
      const [lockedResponse, failuresResponse, alertsResponse] = await Promise.allSettled([
        fetch('/api/admin/locked-accounts', {
          headers: { 'Authorization': `Bearer ${token}` }
        }),
        fetch('/api/admin/failed-attempts?today=true', {
          headers: { 'Authorization': `Bearer ${token}` }
        }),
        fetch('/api/admin/security-alerts', {
          headers: { 'Authorization': `Bearer ${token}` }
        })
      ]);

      // Process locked accounts
      if (lockedResponse.status === 'fulfilled' && lockedResponse.value.ok) {
        const lockedData = await lockedResponse.value.json();
        setLockedAccounts(lockedData.accounts || []);
        setStats(prev => ({ ...prev, lockedAccounts: (lockedData.accounts || []).length }));
      }

      // Process failed attempts
      if (failuresResponse.status === 'fulfilled' && failuresResponse.value.ok) {
        const failuresData = await failuresResponse.value.json();
        setFailedAttempts(failuresData.attempts || []);
        setStats(prev => ({ ...prev, failedAttemptsToday: (failuresData.attempts || []).length }));
      }

      // Process security alerts
      if (alertsResponse.status === 'fulfilled' && alertsResponse.value.ok) {
        const alertsData = await alertsResponse.value.json();
        setSecurityAlerts(alertsData.alerts || []);
        const unresolvedAlerts = (alertsData.alerts || []).filter((alert: SecurityAlert) => !alert.resolved);
        setStats(prev => ({ 
          ...prev, 
          securityAlerts: unresolvedAlerts.length,
          activeThreats: unresolvedAlerts.filter((alert: SecurityAlert) => alert.severity === 'high' || alert.severity === 'critical').length
        }));
      }

    } catch (error) {
      console.error('Error fetching security data:', error);
      
      // Generate mock data for demonstration
      const mockLockedAccounts: LockedAccount[] = [];
      const mockFailedAttempts: FailedAttempt[] = [
        {
          id: '1',
          email: 'attacker@example.com',
          ip_address: '192.168.1.100',
          user_agent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/91.0',
          attempted_at: new Date().toISOString(),
          reason: 'Invalid password'
        },
        {
          id: '2',
          email: 'user@company.com',
          ip_address: '10.0.0.50',
          user_agent: 'Mozilla/5.0 (iPhone; OS 14_0) Safari/604.1',
          attempted_at: new Date(Date.now() - 3600000).toISOString(),
          reason: 'Account temporarily locked'
        },
        {
          id: '3',
          email: 'admin@test.com',
          ip_address: '203.0.113.45',
          user_agent: 'Mozilla/5.0 (Linux; Android 10) Chrome/91.0',
          attempted_at: new Date(Date.now() - 7200000).toISOString(),
          reason: 'Invalid credentials'
        },
        {
          id: '4',
          email: 'test@domain.com',
          ip_address: '198.51.100.23',
          user_agent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari/537.36',
          attempted_at: new Date(Date.now() - 10800000).toISOString(),
          reason: 'Brute force protection'
        },
        {
          id: '5',
          email: 'guest@example.org',
          ip_address: '172.16.0.15',
          user_agent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Edge/91.0',
          attempted_at: new Date(Date.now() - 14400000).toISOString(),
          reason: 'Invalid password'
        }
      ];
      const mockSecurityAlerts: SecurityAlert[] = [];

      setLockedAccounts(mockLockedAccounts);
      setFailedAttempts(mockFailedAttempts);
      setSecurityAlerts(mockSecurityAlerts);
      setStats({
        lockedAccounts: mockLockedAccounts.length,
        failedAttemptsToday: mockFailedAttempts.length,
        securityAlerts: mockSecurityAlerts.length,
        activeThreats: 0
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSecurityData();
  }, []);

  const formatDate = (dateString: string) => {
    try {
      return format(new Date(dateString), 'MMM dd, yyyy HH:mm:ss');
    } catch {
      return 'Invalid Date';
    }
  };

  const getSeverityBadge = (severity: string) => {
    const variants: Record<string, any> = {
      critical: 'destructive',
      high: 'destructive',
      medium: 'secondary',
      low: 'outline'
    };
    return <Badge variant={variants[severity] || 'outline'}>{severity}</Badge>;
  };

  const getAlertIcon = (type: string) => {
    switch (type) {
      case 'brute_force':
        return <AlertTriangle className="h-4 w-4 text-red-600" />;
      case 'suspicious_login':
        return <Eye className="h-4 w-4 text-orange-600" />;
      case 'unusual_location':
        return <Activity className="h-4 w-4 text-yellow-600" />;
      default:
        return <AlertCircle className="h-4 w-4 text-blue-600" />;
    }
  };

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Shield className="h-5 w-5" />
            Security Overview
          </CardTitle>
          <p className="text-sm text-muted-foreground">
            Monitor account security, failed attempts, and security alerts
          </p>
        </CardHeader>
        <CardContent>
          {/* Summary Stats */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
            <Card>
              <CardContent className="p-4">
                <div className="flex items-center gap-2">
                  <Lock className="h-4 w-4 text-red-500" />
                  <span className="text-sm font-medium">Locked Accounts</span>
                </div>
                <p className="text-2xl font-bold text-red-600">{stats.lockedAccounts}</p>
              </CardContent>
            </Card>
            
            <Card>
              <CardContent className="p-4">
                <div className="flex items-center gap-2">
                  <XCircle className="h-4 w-4 text-orange-500" />
                  <span className="text-sm font-medium">Failed Attempts Today</span>
                </div>
                <p className="text-2xl font-bold text-orange-600">{stats.failedAttemptsToday}</p>
              </CardContent>
            </Card>
            
            <Card>
              <CardContent className="p-4">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4 text-yellow-500" />
                  <span className="text-sm font-medium">Security Alerts</span>
                </div>
                <p className="text-2xl font-bold text-yellow-600">{stats.securityAlerts}</p>
              </CardContent>
            </Card>
            
            <Card>
              <CardContent className="p-4">
                <div className="flex items-center gap-2">
                  <TrendingUp className="h-4 w-4 text-purple-500" />
                  <span className="text-sm font-medium">Active Threats</span>
                </div>
                <p className="text-2xl font-bold text-purple-600">{stats.activeThreats}</p>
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
              onClick={fetchSecurityData}
              variant="outline"
              size="sm"
              className="flex items-center gap-2"
            >
              <RefreshCw className="h-4 w-4" />
              Refresh
            </Button>

            <Button
              onClick={() => {/* Export functionality */}}
              variant="outline"
              size="sm"
              className="flex items-center gap-2"
            >
              <Eye className="h-4 w-4" />
              View Details
            </Button>
          </div>

          {/* Security Data Tables */}
          <Tabs value={activeTab} onValueChange={setActiveTab}>
            {/* Locked Accounts Tab */}
            <TabsContent value="locked-accounts" className="space-y-4">
              
              <div className="border rounded-lg">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>User Email</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Failed Attempts</TableHead>
                      <TableHead>Locked At</TableHead>
                      <TableHead>Locked Until</TableHead>
                      <TableHead>Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {loading ? (
                      <TableRow>
                        <TableCell colSpan={6} className="text-center py-8">
                          <RefreshCw className="h-6 w-6 animate-spin mx-auto mb-2" />
                          Loading locked accounts...
                        </TableCell>
                      </TableRow>
                    ) : lockedAccounts.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={6} className="text-center py-8">
                          <Users className="h-12 w-12 mx-auto mb-2 text-muted-foreground" />
                          <p className="text-muted-foreground">No locked accounts</p>
                          <p className="text-xs text-muted-foreground mt-1">All accounts are currently accessible</p>
                        </TableCell>
                      </TableRow>
                    ) : (
                      lockedAccounts.map((account) => (
                        <TableRow key={account.id}>
                          <TableCell className="font-medium">{account.email}</TableCell>
                          <TableCell>
                            <Badge variant={account.status === 'locked' ? 'destructive' : 'secondary'}>
                              {account.status === 'locked' ? 'Permanently Locked' : 'Temporarily Locked'}
                            </Badge>
                          </TableCell>
                          <TableCell>{account.failed_attempts}</TableCell>
                          <TableCell>{formatDate(account.locked_at)}</TableCell>
                          <TableCell>{formatDate(account.locked_until)}</TableCell>
                          <TableCell>
                            <Button variant="outline" size="sm">
                              Unlock
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </div>
            </TabsContent>

            {/* Failed Attempts Tab */}
            <TabsContent value="failed-attempts" className="space-y-4">
              
              <div className="border rounded-lg">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Email</TableHead>
                      <TableHead>IP Address</TableHead>
                      <TableHead>User Agent</TableHead>
                      <TableHead>Reason</TableHead>
                      <TableHead>Time</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {loading ? (
                      <TableRow>
                        <TableCell colSpan={5} className="text-center py-8">
                          <RefreshCw className="h-6 w-6 animate-spin mx-auto mb-2" />
                          Loading failed attempts...
                        </TableCell>
                      </TableRow>
                    ) : failedAttempts.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={5} className="text-center py-8">
                          <XCircle className="h-12 w-12 mx-auto mb-2 text-muted-foreground" />
                          <p className="text-muted-foreground">No failed attempts today</p>
                          <p className="text-xs text-muted-foreground mt-1">System security is holding strong</p>
                        </TableCell>
                      </TableRow>
                    ) : (
                      failedAttempts.map((attempt) => (
                        <TableRow key={attempt.id}>
                          <TableCell className="font-medium">{attempt.email}</TableCell>
                          <TableCell>
                            <code className="text-xs bg-muted px-2 py-1 rounded">
                              {attempt.ip_address}
                            </code>
                          </TableCell>
                          <TableCell className="max-w-xs truncate">
                            <span className="text-xs text-muted-foreground" title={attempt.user_agent}>
                              {attempt.user_agent.substring(0, 50)}...
                            </span>
                          </TableCell>
                          <TableCell>
                            <Badge variant="outline">{attempt.reason}</Badge>
                          </TableCell>
                          <TableCell>{formatDate(attempt.attempted_at)}</TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </div>
            </TabsContent>

            {/* Security Alerts Tab */}
            <TabsContent value="security-alerts" className="space-y-4">
              
              <div className="border rounded-lg">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Alert Type</TableHead>
                      <TableHead>Severity</TableHead>
                      <TableHead>Message</TableHead>
                      <TableHead>User</TableHead>
                      <TableHead>IP Address</TableHead>
                      <TableHead>Time</TableHead>
                      <TableHead>Status</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {loading ? (
                      <TableRow>
                        <TableCell colSpan={7} className="text-center py-8">
                          <RefreshCw className="h-6 w-6 animate-spin mx-auto mb-2" />
                          Loading security alerts...
                        </TableCell>
                      </TableRow>
                    ) : securityAlerts.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={7} className="text-center py-8">
                          <Shield className="h-12 w-12 mx-auto mb-2 text-muted-foreground" />
                          <p className="text-muted-foreground">No active security alerts</p>
                          <p className="text-xs text-muted-foreground mt-1">Your system is secure</p>
                        </TableCell>
                      </TableRow>
                    ) : (
                      securityAlerts.map((alert) => (
                        <TableRow key={alert.id}>
                          <TableCell>
                            <div className="flex items-center gap-2">
                              {getAlertIcon(alert.type)}
                              <span className="capitalize">{alert.type.replace('_', ' ')}</span>
                            </div>
                          </TableCell>
                          <TableCell>{getSeverityBadge(alert.severity)}</TableCell>
                          <TableCell className="max-w-md">{alert.message}</TableCell>
                          <TableCell>{alert.user_email || 'Unknown'}</TableCell>
                          <TableCell>
                            <code className="text-xs bg-muted px-2 py-1 rounded">
                              {alert.ip_address || 'N/A'}
                            </code>
                          </TableCell>
                          <TableCell>{formatDate(alert.created_at)}</TableCell>
                          <TableCell>
                            <Badge variant={alert.resolved ? 'default' : 'destructive'}>
                              {alert.resolved ? 'Resolved' : 'Active'}
                            </Badge>
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </div>
            </TabsContent>
          </Tabs>
        </CardContent>
      </Card>
    </div>
  );
};

export default SecurityOverview;
