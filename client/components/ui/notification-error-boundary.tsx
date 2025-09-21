import React, { Component, ErrorInfo, ReactNode } from 'react';

interface Props {
  children: ReactNode;
  fallback?: ReactNode;
}

interface State {
  hasError: boolean;
  error?: Error;
}

export class NotificationErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(error: Error): State {
    // Check if this is an AbortError that we can handle
    if (error.name === 'AbortError' || 
        error.message.includes('signal is aborted') ||
        error.message.includes('aborted') ||
        error.message.includes('The operation was aborted')) {
      console.log('[NotificationErrorBoundary] Caught AbortError, continuing normally');
      // Don't show error state for AbortErrors
      return { hasError: false };
    }
    
    // Update state so the next render will show the fallback UI
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    // Check if this is an AbortError
    if (error.name === 'AbortError' || 
        error.message.includes('signal is aborted') ||
        error.message.includes('aborted') ||
        error.message.includes('The operation was aborted')) {
      console.log('[NotificationErrorBoundary] AbortError caught and handled silently');
      return;
    }
    
    console.error('[NotificationErrorBoundary] Caught notification error:', error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      // Render fallback UI
      return this.props.fallback || (
        <div className="notification-error-fallback">
          {/* Silent fallback - don't show anything to user for notification errors */}
          {this.props.children}
        </div>
      );
    }

    return this.props.children;
  }
}

// Higher-order component for wrapping components with notification error boundary
export function withNotificationErrorBoundary<P extends object>(
  Component: React.ComponentType<P>,
  fallback?: ReactNode
) {
  return function WrappedComponent(props: P) {
    return (
      <NotificationErrorBoundary fallback={fallback}>
        <Component {...props} />
      </NotificationErrorBoundary>
    );
  };
}
