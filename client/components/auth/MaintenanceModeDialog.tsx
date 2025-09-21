import React, { useEffect, useState, useCallback } from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { 
  FiTool, 
  FiClock, 
  FiMail, 
  FiPhone, 
  FiExternalLink, 
  FiRefreshCw,
  FiAlertTriangle,
  FiShield,
  FiInfo,
  FiActivity
} from 'react-icons/fi';
import { MaintenanceModeError } from '@shared/error-types';

interface MaintenanceModeDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  error: MaintenanceModeError;
  onCheckStatus?: () => void;
  onContactSupport?: () => void;
}

export const MaintenanceModeDialog: React.FC<MaintenanceModeDialogProps> = ({
  open,
  onOpenChange,
  error,
  onCheckStatus,
  onContactSupport
}) => {
  const [timeRemaining, setTimeRemaining] = useState<string>('');
  const [isCheckingStatus, setIsCheckingStatus] = useState(false);

  // Calculate time remaining until estimated completion
  useEffect(() => {
    if (!error.estimatedCompletion) return;

    const updateTimeRemaining = () => {
      const now = Date.now();
      const remaining = error.estimatedCompletion! - now;
      
      if (remaining <= 0) {
        setTimeRemaining('Maintenance should be completed');
        return;
      }

      const hours = Math.floor(remaining / (1000 * 60 * 60));
      const minutes = Math.floor((remaining % (1000 * 60 * 60)) / (1000 * 60));
      
      if (hours > 0) {
        setTimeRemaining(`${hours}h ${minutes}m remaining`);
      } else {
        setTimeRemaining(`${minutes}m remaining`);
      }
    };

    updateTimeRemaining();
    const interval = setInterval(updateTimeRemaining, 60000); // Update every minute

    return () => clearInterval(interval);
  }, [error.estimatedCompletion]);

  const handleCheckStatus = useCallback(async () => {
    if (!onCheckStatus) return;
    
    setIsCheckingStatus(true);
    try {
      await onCheckStatus();
    } finally {
      setIsCheckingStatus(false);
    }
  }, [onCheckStatus]);

  const getMaintenanceIcon = () => {
    switch (error.maintenanceType) {
      case 'emergency':
        return <FiAlertTriangle className="h-8 w-8 text-red-600" />;
      case 'security':
        return <FiShield className="h-8 w-8 text-orange-600" />;
      default:
        return <FiTool className="h-8 w-8 text-blue-600" />;
    }
  };

  const getMaintenanceTypeColor = () => {
    switch (error.maintenanceType) {
      case 'emergency':
        return 'bg-red-100 text-red-800 border-red-200';
      case 'security':
        return 'bg-orange-100 text-orange-800 border-orange-200';
      default:
        return 'bg-blue-100 text-blue-800 border-blue-200';
    }
  };

  const getMaintenanceTypeLabel = () => {
    switch (error.maintenanceType) {
      case 'emergency':
        return 'Emergency Maintenance';
      case 'security':
        return 'Security Update';
      default:
        return 'Scheduled Maintenance';
    }
  };

  const formatTimestamp = (timestamp: number) => {
    return new Intl.DateTimeFormat('en-ET', {
      dateStyle: 'medium',
      timeStyle: 'short',
      timeZone: 'Africa/Addis_Ababa'
    }).format(new Date(timestamp));
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent 
        className="sm:max-w-lg bg-gradient-to-br from-gray-50 to-blue-50 border-2 border-blue-200"
        aria-describedby="maintenance-description"
      >
        <DialogHeader>
          {/* Maintenance Icon and Type */}
          <div className="flex flex-col items-center mb-4">
            <div className="bg-white p-4 rounded-full shadow-lg mb-3">
              {getMaintenanceIcon()}
            </div>
            <Badge 
              variant="outline" 
              className={`${getMaintenanceTypeColor()} border-2 px-3 py-1 text-sm font-medium`}
            >
              {getMaintenanceTypeLabel()}
            </Badge>
          </div>

          <DialogTitle className="text-center text-xl font-bold text-gray-900">
            System Under Maintenance
          </DialogTitle>
          
          <DialogDescription 
            id="maintenance-description"
            className="text-center text-gray-700 text-base leading-relaxed"
          >
            {error.userMessage}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-6 mt-6">
          {/* Estimated Completion Time */}
          {error.estimatedCompletion && (
            <div className="bg-white border border-gray-200 rounded-lg p-4">
              <div className="flex items-center mb-2">
                <FiClock className="h-4 w-4 text-blue-600 mr-2" />
                <span className="font-medium text-gray-900">Estimated Completion</span>
              </div>
              <div className="ml-6 space-y-1">
                <p className="text-gray-700">
                  {formatTimestamp(error.estimatedCompletion)}
                </p>
                {timeRemaining && (
                  <p className="text-sm text-blue-600 font-medium">
                    {timeRemaining}
                  </p>
                )}
              </div>
            </div>
          )}

          {/* Affected Services */}
          {error.affectedServices.length > 0 && (
            <div className="bg-white border border-gray-200 rounded-lg p-4">
              <div className="flex items-center mb-2">
                <FiActivity className="h-4 w-4 text-orange-600 mr-2" />
                <span className="font-medium text-gray-900">Affected Services</span>
              </div>
              <div className="ml-6">
                <ul className="text-sm text-gray-700 space-y-1">
                  {error.affectedServices.map((service, index) => (
                    <li key={index} className="flex items-center">
                      <span className="w-1.5 h-1.5 bg-orange-400 rounded-full mr-2" />
                      {service.charAt(0).toUpperCase() + service.slice(1).replace('_', ' ')}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          )}

          <Separator />

          {/* Support Contact Information */}
          <div className="bg-white border border-gray-200 rounded-lg p-4">
            <div className="flex items-center mb-3">
              <FiInfo className="h-4 w-4 text-green-600 mr-2" />
              <span className="font-medium text-gray-900">Need Assistance?</span>
            </div>
            
            <div className="ml-6 space-y-3">
              {/* Email Support */}
              <div className="flex items-center group">
                <FiMail className="h-4 w-4 text-gray-500 mr-3" />
                <div>
                  <p className="text-sm font-medium text-gray-900">Email Support</p>
                  <a 
                    href={`mailto:${error.supportContact.email}`}
                    className="text-sm text-blue-600 hover:text-blue-800 hover:underline transition-colors"
                    aria-label={`Send email to ${error.supportContact.email}`}
                  >
                    {error.supportContact.email}
                  </a>
                </div>
              </div>

              {/* Phone Support */}
              {error.supportContact.phone && (
                <div className="flex items-center">
                  <FiPhone className="h-4 w-4 text-gray-500 mr-3" />
                  <div>
                    <p className="text-sm font-medium text-gray-900">Phone Support</p>
                    <a 
                      href={`tel:${error.supportContact.phone}`}
                      className="text-sm text-blue-600 hover:text-blue-800 hover:underline transition-colors"
                      aria-label={`Call ${error.supportContact.phone}`}
                    >
                      {error.supportContact.phone}
                    </a>
                  </div>
                </div>
              )}

              {/* Status Page */}
              {error.supportContact.status_page && (
                <div className="flex items-center">
                  <FiExternalLink className="h-4 w-4 text-gray-500 mr-3" />
                  <div>
                    <p className="text-sm font-medium text-gray-900">Status Page</p>
                    <a 
                      href={error.supportContact.status_page}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-sm text-blue-600 hover:text-blue-800 hover:underline transition-colors inline-flex items-center"
                      aria-label="Open status page in new window"
                    >
                      Check System Status
                      <FiExternalLink className="h-3 w-3 ml-1" />
                    </a>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Updates Information */}
          {error.updates && (
            <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
              <div className="flex items-center mb-2">
                <FiRefreshCw className="h-4 w-4 text-blue-600 mr-2" />
                <span className="font-medium text-blue-900">Latest Updates</span>
              </div>
              <div className="ml-6">
                <p className="text-sm text-blue-800 mb-2">
                  Last updated: {formatTimestamp(error.updates.lastUpdate)}
                </p>
                <a 
                  href={error.updates.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-sm text-blue-600 hover:text-blue-800 hover:underline inline-flex items-center"
                  aria-label="View latest updates in new window"
                >
                  View Latest Updates
                  <FiExternalLink className="h-3 w-3 ml-1" />
                </a>
              </div>
            </div>
          )}

          {/* Action Buttons */}
          <div className="flex flex-col sm:flex-row gap-3 pt-4">
            {onCheckStatus && (
              <Button
                onClick={handleCheckStatus}
                disabled={isCheckingStatus}
                className="flex-1 bg-blue-600 hover:bg-blue-700 text-white"
                aria-label="Check if maintenance is complete"
              >
                {isCheckingStatus ? (
                  <>
                    <FiRefreshCw className="h-4 w-4 mr-2 animate-spin" />
                    Checking Status...
                  </>
                ) : (
                  <>
                    <FiRefreshCw className="h-4 w-4 mr-2" />
                    Check Status
                  </>
                )}
              </Button>
            )}
            
            {onContactSupport && (
              <Button
                onClick={onContactSupport}
                variant="outline"
                className="flex-1 border-gray-300 text-gray-700 hover:bg-gray-50"
                aria-label="Contact support for assistance"
              >
                <FiMail className="h-4 w-4 mr-2" />
                Contact Support
              </Button>
            )}
            
            <Button
              onClick={() => onOpenChange(false)}
              variant="ghost"
              className="text-gray-600 hover:bg-gray-100"
              aria-label="Close maintenance notification"
            >
              Close
            </Button>
          </div>

          {/* Important Notice */}
          <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-3">
            <div className="flex items-start">
              <FiAlertTriangle className="h-4 w-4 text-yellow-600 mt-0.5 mr-2 flex-shrink-0" />
              <div className="text-sm text-yellow-800">
                <p className="font-medium mb-1">Important Notice</p>
                <p>
                  During maintenance, the login system is completely disabled. 
                  Please do not attempt to login until maintenance is complete to avoid potential account lockouts.
                </p>
              </div>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};

// Hook for managing maintenance mode state
export const useMaintenanceModeHandler = () => {
  const [isOpen, setIsOpen] = useState(false);
  const [maintenanceError, setMaintenanceError] = useState<MaintenanceModeError | null>(null);

  const showMaintenanceDialog = useCallback((error: MaintenanceModeError) => {
    setMaintenanceError(error);
    setIsOpen(true);
  }, []);

  const hideMaintenanceDialog = useCallback(() => {
    setIsOpen(false);
    // Don't clear the error immediately to allow for smooth closing animation
    setTimeout(() => setMaintenanceError(null), 300);
  }, []);

  const checkMaintenanceStatus = useCallback(async () => {
    try {
      // Ping the server to check if maintenance is over
      const response = await fetch('/api/ping', {
        method: 'GET',
        cache: 'no-cache',
        headers: {
          'Cache-Control': 'no-cache',
          'Pragma': 'no-cache'
        }
      });

      if (response.ok) {
        // Maintenance is over, hide dialog and potentially reload page
        hideMaintenanceDialog();
        
        // Optionally reload the page after a short delay
        setTimeout(() => {
          window.location.reload();
        }, 1000);
      } else if (response.status === 503) {
        // Still in maintenance mode
        console.log('System is still under maintenance');
      }
    } catch (error) {
      console.warn('Failed to check maintenance status:', error);
    }
  }, [hideMaintenanceDialog]);

  const contactSupport = useCallback(() => {
    if (maintenanceError?.supportContact.email) {
      const subject = encodeURIComponent('Support Request - System Maintenance');
      const body = encodeURIComponent(`
Dear Support Team,

I am unable to access the system due to ongoing maintenance. 

Maintenance Type: ${maintenanceError.maintenanceType}
Error Code: ${maintenanceError.code || 'N/A'}
Timestamp: ${new Date(maintenanceError.timestamp).toISOString()}

Please provide an update on when I can expect the system to be available.

Thank you for your assistance.
      `.trim());
      
      window.open(`mailto:${maintenanceError.supportContact.email}?subject=${subject}&body=${body}`);
    }
  }, [maintenanceError]);

  return {
    isOpen,
    maintenanceError,
    showMaintenanceDialog,
    hideMaintenanceDialog,
    checkMaintenanceStatus,
    contactSupport,
  };
};

// Component for displaying maintenance status in the UI
export const MaintenanceStatusBanner: React.FC<{
  error: MaintenanceModeError;
  onViewDetails: () => void;
}> = ({ error, onViewDetails }) => {
  return (
    <div className="bg-yellow-50 border-l-4 border-yellow-400 p-4 mb-6">
      <div className="flex">
        <div className="flex-shrink-0">
          <FiAlertTriangle className="h-5 w-5 text-yellow-400" />
        </div>
        <div className="ml-3 flex-1">
          <p className="text-sm text-yellow-700">
            <span className="font-medium">System Maintenance Active:</span>{' '}
            {error.maintenanceType === 'emergency' 
              ? 'Emergency maintenance is currently in progress.'
              : 'Scheduled maintenance is currently in progress.'
            }
          </p>
          <div className="mt-2">
            <button
              onClick={onViewDetails}
              className="text-sm text-yellow-800 hover:text-yellow-900 underline font-medium"
            >
              View Details →
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
