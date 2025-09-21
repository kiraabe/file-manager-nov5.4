import React, { memo } from "react";
import { useAutoRefresh } from "@/context/AutoRefreshContext";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  FiRefreshCw,
  FiWifi,
  FiWifiOff,
  FiClock,
  FiCheck,
  FiAlertCircle,
  FiRotateCcw,
} from "react-icons/fi";
import { refreshWholePage } from "@/utils/pageRefresh";
import { cn } from "@/lib/utils";

interface RefreshIndicatorProps {
  className?: string;
  showLastUpdate?: boolean;
  showErrors?: boolean;
  compact?: boolean;
}

const RefreshIndicator: React.FC<RefreshIndicatorProps> = memo(
  ({
    className,
    showLastUpdate = true,
    showErrors = true,
    compact = false,
  }) => {
    const {
      state,
      config,
      refreshAll,
      isRefreshing,
      getLastRefresh,
      clearErrors,
    } = useAutoRefresh();

    const lastRefresh = getLastRefresh();
    const hasErrors = state.errors.size > 0;
    const isCurrentlyRefreshing = isRefreshing();

    const getTimeAgo = (date: Date | null) => {
      if (!date) return "Never";

      const now = new Date();
      const diffMs = now.getTime() - date.getTime();
      const diffMinutes = Math.floor(diffMs / (1000 * 60));

      if (diffMinutes < 1) return "Now";
      if (diffMinutes < 60) return `${diffMinutes}m ago`;

      const diffHours = Math.floor(diffMinutes / 60);
      if (diffHours < 24) return `${diffHours}h ago`;

      const diffDays = Math.floor(diffHours / 24);
      return `${diffDays}d ago`;
    };

    const getStatusIcon = () => {
      if (isCurrentlyRefreshing) {
        return <FiRefreshCw className="h-4 w-4 animate-spin" />;
      }

      if (hasErrors) {
        return <FiAlertCircle className="h-4 w-4 text-red-500" />;
      }

      if (config.enabled) {
        return <FiWifi className="h-4 w-4 text-green-500" />;
      }

      return <FiWifiOff className="h-4 w-4 text-gray-400" />;
    };

    const getStatusText = () => {
      if (isCurrentlyRefreshing) return "Refreshing...";
      if (hasErrors) return "Refresh failed";
      if (config.enabled) return "Auto-refresh enabled";
      return "Auto-refresh disabled";
    };

    const getStatusColor = () => {
      if (isCurrentlyRefreshing) return "blue";
      if (hasErrors) return "red";
      if (config.enabled) return "green";
      return "gray";
    };

    const handleManualRefresh = () => {
      refreshAll({ force: true, silent: false });
    };

    const handleClearErrors = () => {
      clearErrors();
    };

    const handlePageRefresh = () => {
      refreshWholePage();
    };

    if (compact) {
      return (
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="ghost"
              size="sm"
              className={cn(
                "h-8 w-8 p-0 hover:bg-muted",
                isCurrentlyRefreshing && "cursor-not-allowed",
                className,
              )}
              onClick={handleManualRefresh}
              disabled={isCurrentlyRefreshing}
            >
              {getStatusIcon()}
            </Button>
          </TooltipTrigger>
          <TooltipContent>
            <div className="text-center">
              <p className="font-medium">{getStatusText()}</p>
              {showLastUpdate && lastRefresh && (
                <p className="text-xs text-muted-foreground">
                  Last: {getTimeAgo(lastRefresh)}
                </p>
              )}
              {!isCurrentlyRefreshing && (
                <p className="text-xs text-muted-foreground">
                  Click to refresh
                </p>
              )}
            </div>
          </TooltipContent>
        </Tooltip>
      );
    }

    return (
      <div className={cn("flex items-center gap-2", className)}>
        {/* Status Badge */}
        <Badge
          variant={hasErrors ? "destructive" : "secondary"}
          className={cn(
            "flex items-center gap-1 text-xs",
            isCurrentlyRefreshing && "animate-pulse",
          )}
        >
          {getStatusIcon()}
          {getStatusText()}
        </Badge>

        {/* Last Update */}
        {showLastUpdate && lastRefresh && (
          <div className="flex items-center gap-1 text-xs text-muted-foreground">
            <FiClock className="h-3 w-3" />
            <span>{getTimeAgo(lastRefresh)}</span>
          </div>
        )}

        {/* Error Display */}
        {showErrors && hasErrors && (
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="ghost"
                size="sm"
                className="h-6 px-2 text-xs text-red-600 hover:text-red-700"
                onClick={handleClearErrors}
              >
                {state.errors.size} error{state.errors.size !== 1 ? "s" : ""}
              </Button>
            </TooltipTrigger>
            <TooltipContent>
              <div className="max-w-xs">
                <p className="font-medium mb-1">Refresh Errors:</p>
                {Array.from(state.errors.entries()).map(([domain, error]) => (
                  <p key={domain} className="text-xs">
                    <span className="font-medium">{domain}:</span> {error}
                  </p>
                ))}
                <p className="text-xs text-muted-foreground mt-1">
                  Click to clear errors
                </p>
              </div>
            </TooltipContent>
          </Tooltip>
        )}

        {/* Manual Refresh Button */}
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="ghost"
              size="sm"
              className={cn(
                "h-6 w-6 p-0",
                isCurrentlyRefreshing && "cursor-not-allowed",
              )}
              onClick={handleManualRefresh}
              disabled={isCurrentlyRefreshing}
            >
              <FiRefreshCw
                className={cn(
                  "h-3 w-3",
                  isCurrentlyRefreshing && "animate-spin",
                )}
              />
            </Button>
          </TooltipTrigger>
          <TooltipContent>
            <p>{isCurrentlyRefreshing ? "Refreshing..." : "Manual refresh"}</p>
          </TooltipContent>
        </Tooltip>

        {/* Page Refresh Button */}
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="ghost"
              size="sm"
              className="h-6 w-6 p-0 text-orange-600 hover:text-orange-700"
              onClick={handlePageRefresh}
            >
              <FiRotateCcw className="h-3 w-3" />
            </Button>
          </TooltipTrigger>
          <TooltipContent>
            <p>Refresh entire page</p>
          </TooltipContent>
        </Tooltip>

        {/* Config Info */}
        {config.enabled && (
          <div className="text-xs text-muted-foreground">
            Auto: {Math.round(config.intervalMs / 1000)}s
          </div>
        )}
      </div>
    );
  },
);

RefreshIndicator.displayName = "RefreshIndicator";

export { RefreshIndicator };
