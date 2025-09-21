import React, { Component, ErrorInfo, ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { FiRefreshCw, FiAlertTriangle } from "react-icons/fi";

interface Props {
  children: ReactNode;
  fallback?: ReactNode;
}

interface State {
  hasError: boolean;
  error?: Error;
  errorInfo?: ErrorInfo;
  autoRefreshCount: number;
}

export class ErrorBoundary extends Component<Props, State> {
  private refreshTimeout?: NodeJS.Timeout;

  constructor(props: Props) {
    super(props);
    this.state = {
      hasError: false,
      autoRefreshCount: 0,
    };
  }

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      error,
      autoRefreshCount: 0,
    };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error("ErrorBoundary caught an error:", error, errorInfo);

    // Handle Suspense-related errors more gracefully
    if (
      error.message?.includes("suspended while responding to synchronous input")
    ) {
      console.warn("Suspense error detected, attempting recovery...");

      // Try to recover from Suspense error by resetting
      setTimeout(() => {
        this.setState({
          hasError: false,
          error: undefined,
          errorInfo: undefined,
        });
      }, 100);
      return;
    }

    this.setState({
      error,
      errorInfo,
    });

    // Auto-refresh after 5 seconds if this is the first error
    if (this.state.autoRefreshCount < 2) {
      this.refreshTimeout = setTimeout(() => {
        this.handleAutoRefresh();
      }, 5000);
    }
  }

  componentWillUnmount() {
    if (this.refreshTimeout) {
      clearTimeout(this.refreshTimeout);
    }
  }

  handleManualRefresh = () => {
    window.location.reload();
  };

  handleAutoRefresh = () => {
    this.setState((prevState) => ({
      autoRefreshCount: prevState.autoRefreshCount + 1,
    }));

    if (this.state.autoRefreshCount < 2) {
      window.location.reload();
    }
  };

  handleReset = () => {
    this.setState({
      hasError: false,
      error: undefined,
      errorInfo: undefined,
      autoRefreshCount: 0,
    });
  };

  render() {
    if (this.state.hasError) {
      if (this.props.fallback) {
        return this.props.fallback;
      }

      return (
        <div className="min-h-screen flex items-center justify-center p-4 bg-background">
          <Card className="w-full max-w-md">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-destructive">
                <FiAlertTriangle className="h-5 w-5" />
                Something went wrong
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <Alert>
                <AlertDescription>
                  The application encountered an unexpected error. This might be
                  caused by a temporary issue.
                </AlertDescription>
              </Alert>

              {this.state.autoRefreshCount < 2 && (
                <Alert>
                  <AlertDescription>
                    Auto-refreshing in 5 seconds... (Attempt{" "}
                    {this.state.autoRefreshCount + 1}/2)
                  </AlertDescription>
                </Alert>
              )}

              <div className="flex flex-col gap-2">
                <Button onClick={this.handleManualRefresh} className="w-full">
                  <FiRefreshCw className="h-4 w-4 mr-2" />
                  Refresh Page
                </Button>
                <Button
                  variant="outline"
                  onClick={this.handleReset}
                  className="w-full"
                >
                  Try Again
                </Button>
              </div>

              {process.env.NODE_ENV === "development" && this.state.error && (
                <details className="mt-4">
                  <summary className="cursor-pointer text-sm text-muted-foreground">
                    Technical Details (Dev Mode)
                  </summary>
                  <pre className="mt-2 text-xs bg-muted p-2 rounded overflow-auto">
                    {this.state.error.toString()}
                    {this.state.errorInfo?.componentStack}
                  </pre>
                </details>
              )}
            </CardContent>
          </Card>
        </div>
      );
    }

    return this.props.children;
  }
}
