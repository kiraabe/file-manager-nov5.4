import React, { useState, useEffect, useRef } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Calendar, RefreshCw, Search, Monitor, Smartphone, Tablet, Globe, AlertTriangle, CheckCircle, XCircle } from 'lucide-react';
import { format } from 'date-fns';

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
}

interface LoginHistoryData {
  loginHistory: LoginEvent[];
  currentPage: number;
  totalPages: number;
  totalItems: number;
}

const LoginHistoryViewer: React.FC = () => {
  const [loginHistory, setLoginHistory] = useState<LoginEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalItems, setTotalItems] = useState(0);

  // Filters
  const [emailFilter, setEmailFilter] = useState('');
  const [eventTypeFilter, setEventTypeFilter] = useState('all');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  // Request management
  const [isRequestInProgress, setIsRequestInProgress] = useState(false);
  const abortControllerRef = useRef<AbortController | null>(null);

  const fetchLoginHistory = async (page: number = 1) => {
    // Prevent concurrent requests
    if (isRequestInProgress) {
      console.log('Request already in progress, skipping');
      return;
    }

    // Abort any previous requests
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }

    const controller = new AbortController();
    abortControllerRef.current = controller;

    setLoading(true);
    setIsRequestInProgress(true);

    try {
      const params = new URLSearchParams({
        page: page.toString(),
        limit: '20',
        email: emailFilter,
        eventType: eventTypeFilter,
        ...(fromDate && { from: fromDate }),
        ...(toDate && { to: toDate }),
      });

      const token = localStorage.getItem('authToken') || sessionStorage.getItem('authToken');
      if (!token) {
        console.error('No authentication token found');
        setLoginHistory([]);
        setCurrentPage(1);
        setTotalPages(1);
        setTotalItems(0);
        return;
      }

      console.log('Fetching login history with params:', params.toString());

      // Use XMLHttpRequest instead of fetch to avoid body stream issues
      const makeXHRRequest = (): Promise<{ok: boolean, status: number, statusText: string, bodyContent: string}> => {
        return new Promise((resolve, reject) => {
          const xhr = new XMLHttpRequest();
          const url = `/api/admin/login-history?${params}`;

          xhr.open('GET', url, true);
          xhr.setRequestHeader('Authorization', `Bearer ${token}`);
          xhr.setRequestHeader('Content-Type', 'application/json');

          // Handle abort signal
          const abortHandler = () => {
            xhr.abort();
            reject(new Error('Request aborted'));
          };

          if (controller.signal) {
            controller.signal.addEventListener('abort', abortHandler);
          }

          xhr.onreadystatechange = () => {
            if (xhr.readyState === XMLHttpRequest.DONE) {
              // Clean up abort listener
              if (controller.signal) {
                controller.signal.removeEventListener('abort', abortHandler);
              }

              resolve({
                ok: xhr.status >= 200 && xhr.status < 300,
                status: xhr.status,
                statusText: xhr.statusText,
                bodyContent: xhr.responseText || ''
              });
            }
          };

          xhr.onerror = () => {
            if (controller.signal) {
              controller.signal.removeEventListener('abort', abortHandler);
            }
            reject(new Error(`XHR Error: ${xhr.statusText}`));
          };

          xhr.ontimeout = () => {
            if (controller.signal) {
              controller.signal.removeEventListener('abort', abortHandler);
            }
            reject(new Error('Request timeout'));
          };

          // Set timeout
          xhr.timeout = 10000; // 10 seconds

          xhr.send();
        });
      };

      let responseInfo;
      try {
        console.log('Making XHR request to avoid body stream issues');
        responseInfo = await makeXHRRequest();
      } catch (xhrError) {
        console.error('XHR request failed:', xhrError);
        setLoginHistory([]);
        return;
      }

      console.log('XHR Response received:', {
        ok: responseInfo.ok,
        status: responseInfo.status,
        statusText: responseInfo.statusText,
        bodyLength: responseInfo.bodyContent.length,
        bodyPreview: responseInfo.bodyContent.substring(0, 200) + '...'
      });

      let responseData;
      try {
        if (responseInfo.ok) {
          // Try to parse the response body as JSON
          if (responseInfo.bodyContent.trim().length > 0) {
            if (responseInfo.bodyContent.trim().startsWith('{') || responseInfo.bodyContent.trim().startsWith('[')) {
              responseData = JSON.parse(responseInfo.bodyContent);
              console.log('Successfully parsed JSON response:', {
                loginHistoryCount: responseData.loginHistory?.length || 0,
                currentPage: responseData.currentPage,
                totalItems: responseData.totalItems
              });
            } else {
              console.warn('Response is not JSON format:', responseInfo.bodyContent.substring(0, 100));
              responseData = { loginHistory: [], currentPage: 1, totalPages: 1, totalItems: 0 };
            }
          } else {
            console.warn('Empty response body received');
            responseData = { loginHistory: [], currentPage: 1, totalPages: 1, totalItems: 0 };
          }
        } else {
          console.error(`HTTP Error ${responseInfo.status} ${responseInfo.statusText}:`, responseInfo.bodyContent);
          setLoginHistory([]);
          return;
        }
      } catch (parseError) {
        console.error('Error parsing response JSON:', parseError);
        console.error('Raw response body:', responseInfo.bodyContent);
        setLoginHistory([]);
        return;
      }

      if (response.ok) {
        try {
          // responseData should be an object if JSON parsing succeeded
          if (typeof responseData === 'object' && responseData !== null) {
            // Validate and sanitize the data
            const sanitizedLoginHistory = (responseData.loginHistory || []).map(event => ({
              ...event,
              created_at: event.created_at || null,
              ip_address: event.ip_address || 'unknown',
              user_agent: event.user_agent || 'unknown',
              browser: event.browser || 'unknown',
              os: event.os || 'unknown',
              device_type: event.device_type || 'unknown',
              device_fingerprint: event.device_fingerprint || 'unknown',
            }));

            setLoginHistory(sanitizedLoginHistory);
            setCurrentPage(responseData.currentPage || 1);
            setTotalPages(responseData.totalPages || 1);
            setTotalItems(responseData.totalItems || 0);
          } else {
            console.error('Response data is not an object:', responseData);
            setLoginHistory([]);
          }
        } catch (processError) {
          console.error('Failed to process login history response:', processError);
          console.error('Response data was:', responseData);
          setLoginHistory([]);
        }
      } else {
        console.error('Failed to fetch login history:', response.status, responseData);
        setLoginHistory([]);
      }
    } catch (error: any) {
      console.error('Error fetching login history:', error);

      // Handle specific error types
      if (error.name === 'AbortError') {
        console.log('Login history request was aborted');
        return; // Don't update state for aborted requests
      }

      if (error.name === 'TypeError' && error.message.includes('body stream')) {
        console.error('Body stream error detected, retrying...');
        // Could implement retry logic here if needed
      }

      setLoginHistory([]);
      setCurrentPage(1);
      setTotalPages(1);
      setTotalItems(0);
    } finally {
      setLoading(false);
      setIsRequestInProgress(false);
      if (abortControllerRef.current === controller) {
        abortControllerRef.current = null;
      }
    }
  };

  useEffect(() => {
    // Debounce the fetch to prevent rapid requests when filters change
    const timeoutId = setTimeout(() => {
      fetchLoginHistory(1);
    }, 300);

    return () => clearTimeout(timeoutId);
  }, [emailFilter, eventTypeFilter, fromDate, toDate]);

  const handlePageChange = (page: number) => {
    setCurrentPage(page);
    fetchLoginHistory(page);
  };

  const getEventIcon = (eventType: string) => {
    switch (eventType) {
      case 'successful_login':
        return <CheckCircle className="h-4 w-4 text-green-500" />;
      case 'failed_login':
        return <XCircle className="h-4 w-4 text-red-500" />;
      case 'logout':
        return <Globe className="h-4 w-4 text-blue-500" />;
      default:
        return <AlertTriangle className="h-4 w-4 text-yellow-500" />;
    }
  };

  const getEventBadge = (eventType: string, severity: string) => {
    const getVariant = () => {
      switch (eventType) {
        case 'successful_login':
          return 'default';
        case 'failed_login':
          return severity === 'high' || severity === 'critical' ? 'destructive' : 'secondary';
        case 'logout':
          return 'outline';
        default:
          return 'secondary';
      }
    };

    return (
      <Badge variant={getVariant()}>
        {eventType.replace('_', ' ')}
      </Badge>
    );
  };

  const getDeviceIcon = (deviceType: string) => {
    switch (deviceType) {
      case 'mobile':
        return <Smartphone className="h-4 w-4" />;
      case 'tablet':
        return <Tablet className="h-4 w-4" />;
      default:
        return <Monitor className="h-4 w-4" />;
    }
  };

  const formatDate = (dateString: string | null | undefined) => {
    if (!dateString) {
      return 'Unknown';
    }

    try {
      const date = new Date(dateString);
      if (isNaN(date.getTime())) {
        return 'Invalid Date';
      }
      return format(date, 'MMM dd, yyyy HH:mm:ss');
    } catch (error) {
      console.warn('Error formatting date:', dateString, error);
      return 'Invalid Date';
    }
  };

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Globe className="h-5 w-5" />
            Enhanced Login History
          </CardTitle>
          <p className="text-sm text-muted-foreground">
            Detailed login tracking with browser fingerprinting and IP analysis
          </p>
        </CardHeader>
        <CardContent>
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
              onClick={() => fetchLoginHistory(1)}
              variant="outline"
              size="sm"
              className="flex items-center gap-2"
            >
              <RefreshCw className="h-4 w-4" />
              Refresh
            </Button>
          </div>

          {/* Summary Stats */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
            <Card>
              <CardContent className="p-4">
                <div className="flex items-center gap-2">
                  <CheckCircle className="h-4 w-4 text-green-500" />
                  <span className="text-sm font-medium">Total Events</span>
                </div>
                <p className="text-2xl font-bold">{totalItems}</p>
              </CardContent>
            </Card>
            
            <Card>
              <CardContent className="p-4">
                <div className="flex items-center gap-2">
                  <CheckCircle className="h-4 w-4 text-green-500" />
                  <span className="text-sm font-medium">Successful</span>
                </div>
                <p className="text-2xl font-bold text-green-600">
                  {loginHistory.filter(e => e.event_type === 'successful_login').length}
                </p>
              </CardContent>
            </Card>
            
            <Card>
              <CardContent className="p-4">
                <div className="flex items-center gap-2">
                  <XCircle className="h-4 w-4 text-red-500" />
                  <span className="text-sm font-medium">Failed</span>
                </div>
                <p className="text-2xl font-bold text-red-600">
                  {loginHistory.filter(e => e.event_type === 'failed_login').length}
                </p>
              </CardContent>
            </Card>
            
            <Card>
              <CardContent className="p-4">
                <div className="flex items-center gap-2">
                  <Globe className="h-4 w-4 text-blue-500" />
                  <span className="text-sm font-medium">Unique IPs</span>
                </div>
                <p className="text-2xl font-bold text-blue-600">
                  {new Set(loginHistory.map(e => e.ip_address)).size}
                </p>
              </CardContent>
            </Card>
          </div>

          {/* Login History Table */}
          <div className="border rounded-lg">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Event</TableHead>
                  <TableHead>User</TableHead>
                  <TableHead>IP Address</TableHead>
                  <TableHead>Browser & Device</TableHead>
                  <TableHead>Operating System</TableHead>
                  <TableHead>Time</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableRow>
                    <TableCell colSpan={6} className="text-center py-8">
                      <RefreshCw className="h-6 w-6 animate-spin mx-auto mb-2" />
                      Loading login history...
                    </TableCell>
                  </TableRow>
                ) : loginHistory.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} className="text-center py-8">
                      <Globe className="h-12 w-12 mx-auto mb-2 text-muted-foreground" />
                      <p className="text-muted-foreground">No login events found</p>
                    </TableCell>
                  </TableRow>
                ) : (
                  loginHistory.map((event) => {
                    try {
                      return (
                        <TableRow key={event.id || Math.random()}>
                          <TableCell>
                            <div className="flex items-center gap-2">
                              {getEventIcon(event.event_type)}
                              {getEventBadge(event.event_type, event.severity)}
                            </div>
                          </TableCell>
                          <TableCell>
                            <div>
                              <p className="font-medium">{event.email || 'Unknown'}</p>
                              {event.device_fingerprint && event.device_fingerprint !== 'unknown' && (
                                <p className="text-xs text-muted-foreground">
                                  ID: {event.device_fingerprint.substring(0, 8)}...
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
                            <div className="flex items-center gap-2">
                              {getDeviceIcon(event.device_type)}
                              <div>
                                <p className="text-sm font-medium">{event.browser || 'Unknown'}</p>
                                <p className="text-xs text-muted-foreground capitalize">
                                  {event.device_type || 'unknown'}
                                </p>
                              </div>
                            </div>
                          </TableCell>
                          <TableCell>
                            <p className="text-sm">{event.os || 'Unknown'}</p>
                          </TableCell>
                          <TableCell>
                            <p className="text-sm">{formatDate(event.created_at)}</p>
                          </TableCell>
                        </TableRow>
                      );
                    } catch (rowError) {
                      console.error('Error rendering login history row:', rowError, event);
                      return (
                        <TableRow key={event.id || Math.random()}>
                          <TableCell colSpan={6} className="text-center text-red-500">
                            Error displaying this record
                          </TableCell>
                        </TableRow>
                      );
                    }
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
    </div>
  );
};

export default LoginHistoryViewer;
