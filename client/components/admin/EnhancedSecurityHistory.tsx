import React, { useState, useEffect, useRef } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { 
  Calendar, 
  RefreshCw, 
  Search, 
  Monitor, 
  Smartphone, 
  Tablet, 
  Globe, 
  AlertTriangle, 
  CheckCircle, 
  XCircle,
  Download,
  Eye,
  Shield,
  Activity,
  Users,
  Lock
} from 'lucide-react';
import { format } from 'date-fns';
import { UAParser } from 'ua-parser-js';

interface LoginEvent {
  id: string;
  user_id?: string;
  email: string;
  event_type: 'successful_login' | 'failed_login' | 'logout';
  ip_address: string;
  user_agent: string;
  browser: string;
  os: string;
  device_type: string;
  device_fingerprint: string;
  severity: string;
  created_at: string | null;
  source: 'login';
}

interface SecurityEvent {
  id: string;
  timestamp: string;
  event_type: 'login' | 'logout' | 'permission_change' | 'data_access' | 'system_config' | 'failed_auth' | 'suspicious_activity' | 'account_lockout' | 'account_unlocked';
  severity: 'low' | 'medium' | 'high' | 'critical';
  event_action: string;
  user_id?: string;
  user_name?: string;
  user_email?: string;
  target_type?: 'user' | 'file' | 'folder' | 'system' | 'role' | 'department';
  target_id?: string;
  target_name?: string;
  ip_address?: string;
  user_agent?: string;
  session_id?: string;
  location?: string;
  description: string;
  metadata?: any;
  risk_score: number;
  requires_review: boolean;
  reviewed_by?: string;
  reviewed_at?: string;
  notes?: string;
  source: 'audit';
}

type UnifiedEvent = LoginEvent | SecurityEvent;

interface UnifiedHistoryData {
  events: UnifiedEvent[];
  currentPage: number;
  totalPages: number;
  totalItems: number;
}

const EnhancedSecurityHistory: React.FC = () => {
  const [events, setEvents] = useState<UnifiedEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalItems, setTotalItems] = useState(0);
  const [activeView, setActiveView] = useState<'all' | 'login' | 'audit'>('all');

  // Filters
  const [emailFilter, setEmailFilter] = useState('');
  const [eventTypeFilter, setEventTypeFilter] = useState('all');
  const [severityFilter, setSeverityFilter] = useState('all');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  // Dialog state
  const [selectedEvent, setSelectedEvent] = useState<UnifiedEvent | null>(null);
  const [showEventDialog, setShowEventDialog] = useState(false);

  // Request management
  const [isRequestInProgress, setIsRequestInProgress] = useState(false);
  const abortControllerRef = useRef<AbortController | null>(null);

  const fetchUnifiedHistory = async (page: number = 1) => {
    if (isRequestInProgress) {
      console.log('Request already in progress, skipping');
      return;
    }

    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }

    const controller = new AbortController();
    abortControllerRef.current = controller;

    setLoading(true);
    setIsRequestInProgress(true);

    try {
      const token = localStorage.getItem('authToken') || sessionStorage.getItem('authToken');
      if (!token) {
        console.error('No authentication token found');
        setEvents([]);
        return;
      }

      // Fetch both login history and security audit data
      const promises: Promise<any>[] = [];

      if (activeView === 'all' || activeView === 'login') {
        const loginParams = new URLSearchParams({
          page: page.toString(),
          limit: '50',
          email: emailFilter,
          eventType: eventTypeFilter,
          ...(fromDate && { from: fromDate }),
          ...(toDate && { to: toDate }),
        });

        promises.push(
          fetch(`/api/admin/login-history?${loginParams}`, {
            headers: { 'Authorization': `Bearer ${token}` },
            signal: controller.signal
          }).then(res => res.json()).then(data => ({
            source: 'login',
            data: data.loginHistory || []
          }))
        );
      }

      if (activeView === 'all' || activeView === 'audit') {
        const auditParams = new URLSearchParams({
          page: page.toString(),
          limit: '50',
          email: emailFilter,
          event_type: eventTypeFilter !== 'all' ? eventTypeFilter : '',
          severity: severityFilter !== 'all' ? severityFilter : '',
          ...(fromDate && { start_date: fromDate }),
          ...(toDate && { end_date: toDate }),
        });

        promises.push(
          fetch(`/api/admin/security-audit-logs?${auditParams}`, {
            headers: { 'Authorization': `Bearer ${token}` },
            signal: controller.signal
          }).then(res => res.json()).then(data => ({
            source: 'audit',
            data: data.logs || []
          }))
        );
      }

      const results = await Promise.allSettled(promises);
      const allEvents: UnifiedEvent[] = [];

      results.forEach((result) => {
        if (result.status === 'fulfilled' && result.value.data) {
          if (result.value.source === 'login') {
            const loginEvents = result.value.data.map((event: any) => ({
              ...event,
              source: 'login' as const,
              event_type: event.event_type,
              created_at: event.created_at,
              timestamp: event.created_at
            }));
            allEvents.push(...loginEvents);
          } else if (result.value.source === 'audit') {
            const auditEvents = result.value.data.map((event: any) => ({
              ...event,
              source: 'audit' as const,
              timestamp: event.created_at || event.timestamp,
              user_email: event.email || event.user_email,
              event_action: event.event_action || formatEventAction(event.event_type),
              user_name: event.user_name || extractUserName(event.email || event.user_email || ''),
              risk_score: typeof event.risk_score === 'number' ? event.risk_score : mapSeverityToRiskScore(event.severity || 'low'),
              requires_review: event.requires_review !== undefined ? event.requires_review : (event.severity === 'high' || event.severity === 'critical'),
              severity: event.severity || 'low',
              description: event.description || event.details || formatEventAction(event.event_type || ''),
              ip_address: event.ip_address || 'unknown',
              user_agent: event.user_agent || 'unknown'
            }));
            console.log('Processed audit events:', auditEvents.length, 'events with risk scores:', auditEvents.map(e => e.risk_score));
            allEvents.push(...auditEvents);
          }
        }
      });

      // Sort by timestamp (most recent first)
      allEvents.sort((a, b) => {
        const timeA = new Date(a.source === 'login' ? (a.created_at || new Date().toISOString()) : (a.timestamp || new Date().toISOString())).getTime();
        const timeB = new Date(b.source === 'login' ? (b.created_at || new Date().toISOString()) : (b.timestamp || new Date().toISOString())).getTime();
        return timeB - timeA;
      });

      setEvents(allEvents);
      setTotalItems(allEvents.length);
      setTotalPages(Math.ceil(allEvents.length / 20));
      setCurrentPage(page);

    } catch (error: any) {
      if (error.name !== 'AbortError') {
        console.error('Error fetching unified history:', error);
        setEvents([]);
      }
    } finally {
      setLoading(false);
      setIsRequestInProgress(false);
      if (abortControllerRef.current === controller) {
        abortControllerRef.current = null;
      }
    }
  };

  useEffect(() => {
    const timeoutId = setTimeout(() => {
      fetchUnifiedHistory(1);
    }, 300);

    return () => clearTimeout(timeoutId);
  }, [emailFilter, eventTypeFilter, severityFilter, fromDate, toDate, activeView]);

  const handlePageChange = (page: number) => {
    setCurrentPage(page);
    fetchUnifiedHistory(page);
  };

  const exportToCSV = () => {
    const headers = [
      'Source',
      'Event Type',
      'Severity',
      'User Email',
      'IP Address',
      'Timestamp',
      'Description'
    ];

    const csvData = events.map(event => {
      const isLogin = event.source === 'login';
      const timestamp = isLogin ? event.created_at : (event as SecurityEvent).timestamp;

      return [
        event.source.toUpperCase(),
        isLogin ? event.event_type : (event as SecurityEvent).event_type,
        isLogin ? event.severity : (event as SecurityEvent).severity,
        isLogin ? event.email : (event as SecurityEvent).user_email || '',
        event.ip_address || '',
        formatDate(timestamp),
        isLogin ? `${event.event_type} event` : (event as SecurityEvent).description
      ];
    });

    const csv = [headers, ...csvData]
      .map(row => row.map(field => `"${String(field || '').replace(/"/g, '""')}"`).join(','))
      .join('\n');

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `enhanced-security-history-${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);
  };

  const getEventIcon = (event: UnifiedEvent) => {
    if (event.source === 'login') {
      switch (event.event_type) {
        case 'successful_login':
          return <CheckCircle className="h-4 w-4 text-green-500" />;
        case 'failed_login':
          return <XCircle className="h-4 w-4 text-red-500" />;
        case 'logout':
          return <Globe className="h-4 w-4 text-blue-500" />;
        default:
          return <AlertTriangle className="h-4 w-4 text-yellow-500" />;
      }
    } else {
      const secEvent = event as SecurityEvent;
      switch (secEvent.event_type) {
        case 'login':
          return <Users className="h-4 w-4 text-green-600" />;
        case 'failed_auth':
          return <Shield className="h-4 w-4 text-red-600" />;
        case 'suspicious_activity':
          return <AlertTriangle className="h-4 w-4 text-red-700" />;
        case 'account_lockout':
          return <Lock className="h-4 w-4 text-red-800" />;
        default:
          return <Activity className="h-4 w-4 text-blue-600" />;
      }
    }
  };

  const getEventBadge = (event: UnifiedEvent) => {
    const severity = event.source === 'login' ? event.severity : (event as SecurityEvent).severity;
    const eventType = event.source === 'login' ? event.event_type : (event as SecurityEvent).event_type;
    
    const getVariant = () => {
      if (severity === 'critical') return 'destructive';
      if (severity === 'high') return 'destructive';
      if (severity === 'medium') return 'secondary';
      if (eventType === 'successful_login' || eventType === 'login') return 'default';
      if (eventType === 'failed_login' || eventType === 'failed_auth') return 'destructive';
      return 'outline';
    };

    return (
      <Badge variant={getVariant()}>
        {event.source === 'login' ? event.event_type.replace('_', ' ') : (event as SecurityEvent).event_type.replace('_', ' ')}
      </Badge>
    );
  };

  const getDeviceIcon = (deviceType: string) => {
    switch (deviceType?.toLowerCase()) {
      case 'mobile':
        return <Smartphone className="h-4 w-4" />;
      case 'tablet':
        return <Tablet className="h-4 w-4" />;
      default:
        return <Monitor className="h-4 w-4" />;
    }
  };

  const formatDate = (dateString: string | null | undefined) => {
    if (!dateString) return 'Unknown';
    try {
      const date = new Date(dateString);
      if (isNaN(date.getTime())) return 'Invalid Date';
      return format(date, 'MMM dd, yyyy HH:mm:ss');
    } catch (error) {
      return 'Invalid Date';
    }
  };

  const parseBrowserInfo = (userAgent: string) => {
    if (!userAgent || userAgent === 'unknown') {
      return { browser: 'Unknown', os: 'Unknown', device: 'Unknown' };
    }

    const parser = new UAParser(userAgent);
    const result = parser.getResult();

    return {
      browser: `${result.browser.name || 'Unknown'} ${result.browser.version || ''}`.trim(),
      os: `${result.os.name || 'Unknown'} ${result.os.version || ''}`.trim(),
      device: result.device.type || 'Desktop'
    };
  };

  const formatEventAction = (eventType: string): string => {
    const actions: { [key: string]: string } = {
      failed_login: "Failed login attempt",
      successful_login: "Successful login",
      account_locked: "Account locked",
      account_unlocked: "Account unlocked",
      suspicious_activity: "Suspicious activity detected",
    };
    return actions[eventType] || "User action";
  };

  const extractUserName = (email: string): string => {
    if (!email) return "Unknown User";
    const name = email.split("@")[0];
    return name.charAt(0).toUpperCase() + name.slice(1).replace(/[._]/g, " ");
  };

  const mapSeverityToRiskScore = (severity: string): number => {
    const scores: { [key: string]: number } = {
      low: 25,
      medium: 50,
      high: 75,
      critical: 90,
    };
    return scores[severity] || 50;
  };

  const viewEventDetails = (event: UnifiedEvent) => {
    setSelectedEvent(event);
    setShowEventDialog(true);
  };

  const closeEventDialog = () => {
    setShowEventDialog(false);
    setTimeout(() => setSelectedEvent(null), 150);
  };

  // Calculate summary statistics
  const loginEvents = events.filter(e => e.source === 'login');
  const auditEvents = events.filter(e => e.source === 'audit');
  const successfulLogins = loginEvents.filter(e => e.event_type === 'successful_login').length;
  const failedLogins = loginEvents.filter(e => e.event_type === 'failed_login').length;
  const highRiskEvents = events.filter(e => {
    if (e.source === 'audit') {
      return (e as SecurityEvent).severity === 'high' || (e as SecurityEvent).severity === 'critical';
    }
    return e.severity === 'high' || e.severity === 'critical';
  }).length;
  const uniqueIPs = new Set(events.map(e => e.ip_address).filter(Boolean)).size;

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Shield className="h-5 w-5" />
            Enhanced Security History
          </CardTitle>
          <p className="text-sm text-muted-foreground">
            Unified view of login tracking and security audit events with advanced browser fingerprinting
          </p>
        </CardHeader>
        <CardContent>
          {/* Summary Stats */}
          <div className="grid grid-cols-1 md:grid-cols-5 gap-4 mb-6">
            <Card>
              <CardContent className="p-4">
                <div className="flex items-center gap-2">
                  <Activity className="h-4 w-4 text-blue-500" />
                  <span className="text-sm font-medium">Total Events</span>
                </div>
                <p className="text-2xl font-bold">{totalItems}</p>
              </CardContent>
            </Card>
            
            <Card>
              <CardContent className="p-4">
                <div className="flex items-center gap-2">
                  <CheckCircle className="h-4 w-4 text-green-500" />
                  <span className="text-sm font-medium">Successful Logins</span>
                </div>
                <p className="text-2xl font-bold text-green-600">{successfulLogins}</p>
              </CardContent>
            </Card>
            
            <Card>
              <CardContent className="p-4">
                <div className="flex items-center gap-2">
                  <XCircle className="h-4 w-4 text-red-500" />
                  <span className="text-sm font-medium">Failed Logins</span>
                </div>
                <p className="text-2xl font-bold text-red-600">{failedLogins}</p>
              </CardContent>
            </Card>
            
            <Card>
              <CardContent className="p-4">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4 text-orange-500" />
                  <span className="text-sm font-medium">High Risk Events</span>
                </div>
                <p className="text-2xl font-bold text-orange-600">{highRiskEvents}</p>
              </CardContent>
            </Card>
            
            <Card>
              <CardContent className="p-4">
                <div className="flex items-center gap-2">
                  <Globe className="h-4 w-4 text-blue-500" />
                  <span className="text-sm font-medium">Unique IPs</span>
                </div>
                <p className="text-2xl font-bold text-blue-600">{uniqueIPs}</p>
              </CardContent>
            </Card>
          </div>

          {/* View Tabs */}
          <Tabs value={activeView} onValueChange={(value) => setActiveView(value as any)} className="mb-6">
            <TabsList>
              <TabsTrigger value="all">All Events</TabsTrigger>
              <TabsTrigger value="login">Login History</TabsTrigger>
              <TabsTrigger value="audit">Security Audit</TabsTrigger>
            </TabsList>
          </Tabs>

          {/* Filters */}
          <div className="flex flex-wrap gap-4 mb-6">
            <div className="flex items-center gap-2">
              <Search className="h-4 w-4" />
              <Input
                placeholder="Filter by email..."
                value={emailFilter}
                onChange={(e) => setEmailFilter(e.target.value)}
                className="w-48"
              />
            </div>
            
            <Select value={eventTypeFilter} onValueChange={setEventTypeFilter}>
              <SelectTrigger className="w-48">
                <SelectValue placeholder="Event type" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Events</SelectItem>
                <SelectItem value="successful_login">Successful Logins</SelectItem>
                <SelectItem value="failed_login">Failed Logins</SelectItem>
                <SelectItem value="logout">Logouts</SelectItem>
                <SelectItem value="suspicious_activity">Suspicious Activity</SelectItem>
              </SelectContent>
            </Select>

            <Select value={severityFilter} onValueChange={setSeverityFilter}>
              <SelectTrigger className="w-48">
                <SelectValue placeholder="Severity" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Severities</SelectItem>
                <SelectItem value="critical">Critical</SelectItem>
                <SelectItem value="high">High</SelectItem>
                <SelectItem value="medium">Medium</SelectItem>
                <SelectItem value="low">Low</SelectItem>
              </SelectContent>
            </Select>

            <div className="flex items-center gap-2">
              <Calendar className="h-4 w-4" />
              <Input
                type="date"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
                className="w-40"
              />
              <span className="text-sm text-muted-foreground">to</span>
              <Input
                type="date"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
                className="w-40"
              />
            </div>

            <Button
              onClick={() => fetchUnifiedHistory(1)}
              variant="outline"
              size="sm"
              className="flex items-center gap-2"
            >
              <RefreshCw className="h-4 w-4" />
              Refresh
            </Button>

            <Button
              onClick={exportToCSV}
              variant="outline"
              size="sm"
              className="flex items-center gap-2"
            >
              <Download className="h-4 w-4" />
              Export CSV
            </Button>
          </div>

          {/* Events Table */}
          <div className="border rounded-lg">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Source</TableHead>
                  <TableHead>Event</TableHead>
                  <TableHead>User</TableHead>
                  <TableHead>IP Address</TableHead>
                  <TableHead>Timestamp</TableHead>
                  <TableHead>Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableRow>
                    <TableCell colSpan={5} className="text-center py-8">
                      <RefreshCw className="h-6 w-6 animate-spin mx-auto mb-2" />
                      Loading security history...
                    </TableCell>
                  </TableRow>
                ) : events.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} className="text-center py-8">
                      <Shield className="h-12 w-12 mx-auto mb-2 text-muted-foreground" />
                      <p className="text-muted-foreground">No security events found</p>
                    </TableCell>
                  </TableRow>
                ) : (
                  events.slice((currentPage - 1) * 20, currentPage * 20).map((event) => {
                    const browserInfo = parseBrowserInfo(event.user_agent || '');
                    const isLogin = event.source === 'login';
                    const timestamp = isLogin ? event.created_at : (event as SecurityEvent).timestamp;
                    const userEmail = isLogin ? event.email : (event as SecurityEvent).user_email;
                    
                    return (
                      <TableRow key={`${event.source}-${event.id}`}>
                        <TableCell>
                          <Badge variant="outline" className="text-xs">
                            {event.source.toUpperCase()}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center gap-2">
                            {getEventIcon(event)}
                            {getEventBadge(event)}
                          </div>
                        </TableCell>
                        <TableCell>
                          <div>
                            <p className="font-medium">{userEmail || 'Unknown'}</p>
                            {!isLogin && (event as SecurityEvent).device_fingerprint && (
                              <p className="text-xs text-muted-foreground">
                                ID: {(event as SecurityEvent).device_fingerprint?.substring(0, 8)}...
                              </p>
                            )}
                          </div>
                        </TableCell>
                        <TableCell>
                          <code className="text-xs bg-muted px-2 py-1 rounded">
                            {event.ip_address || 'unknown'}
                          </code>
                        </TableCell>
                        <TableCell>
                          <div className="text-sm">
                            {formatDate(timestamp)}
                          </div>
                        </TableCell>
                        <TableCell>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => viewEventDetails(event)}
                          >
                            <Eye className="h-4 w-4" />
                          </Button>
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </div>

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="flex items-center justify-between mt-6">
              <p className="text-sm text-muted-foreground">
                Showing page {currentPage} of {totalPages} ({totalItems} total events)
              </p>
              <div className="flex gap-2">
                <Button
                  onClick={() => handlePageChange(currentPage - 1)}
                  disabled={currentPage <= 1}
                  variant="outline"
                  size="sm"
                >
                  Previous
                </Button>
                <Button
                  onClick={() => handlePageChange(currentPage + 1)}
                  disabled={currentPage >= totalPages}
                  variant="outline"
                  size="sm"
                >
                  Next
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Event Details Dialog */}
      <Dialog open={showEventDialog} onOpenChange={closeEventDialog}>
        <DialogContent className="max-w-4xl">
          <DialogHeader>
            <DialogTitle>Security Event Details</DialogTitle>
          </DialogHeader>
          {selectedEvent && (
            <div className="space-y-6">
              <div className="grid grid-cols-2 gap-6">
                <div className="space-y-4">
                  <div>
                    <h3 className="text-sm font-medium mb-2">Event Information</h3>
                    <div className="space-y-2">
                      <div className="flex justify-between">
                        <span className="text-sm text-muted-foreground">Source:</span>
                        <Badge variant="outline">{selectedEvent.source.toUpperCase()}</Badge>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-sm text-muted-foreground">Type:</span>
                        <span className="text-sm">
                          {selectedEvent.source === 'login' 
                            ? selectedEvent.event_type 
                            : (selectedEvent as SecurityEvent).event_type}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-sm text-muted-foreground">Severity:</span>
                        <Badge variant="outline">
                          {selectedEvent.source === 'login' 
                            ? selectedEvent.severity 
                            : (selectedEvent as SecurityEvent).severity}
                        </Badge>
                      </div>
                    </div>
                  </div>

                  <div>
                    <h3 className="text-sm font-medium mb-2">User Information</h3>
                    <div className="space-y-2">
                      <div className="flex justify-between">
                        <span className="text-sm text-muted-foreground">Email:</span>
                        <span className="text-sm">
                          {selectedEvent.source === 'login' 
                            ? selectedEvent.email 
                            : (selectedEvent as SecurityEvent).user_email || 'Unknown'}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-sm text-muted-foreground">IP Address:</span>
                        <code className="text-sm">{selectedEvent.ip_address || 'unknown'}</code>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="space-y-4">
                  <div>
                    <h3 className="text-sm font-medium mb-2">Technical Details</h3>
                    <div className="space-y-2">
                      <div className="flex justify-between">
                        <span className="text-sm text-muted-foreground">Browser:</span>
                        <span className="text-sm">
                          {parseBrowserInfo(selectedEvent.user_agent || '').browser}
                        </span>
                      </div>
                    </div>
                  </div>

                </div>
              </div>

              {selectedEvent.source === 'audit' && (selectedEvent as SecurityEvent).description && (
                <div>
                  <h3 className="text-sm font-medium mb-2">Description</h3>
                  <p className="text-sm bg-muted p-3 rounded-md">
                    {(selectedEvent as SecurityEvent).description}
                  </p>
                </div>
              )}

              {selectedEvent.user_agent && (
                <div>
                  <h3 className="text-sm font-medium mb-2">User Agent</h3>
                  <code className="text-xs bg-muted p-3 rounded-md block break-all">
                    {selectedEvent.user_agent}
                  </code>
                </div>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default EnhancedSecurityHistory;
