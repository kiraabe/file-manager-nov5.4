/**
 * Browser Detection Utilities
 * Provides accurate browser and device information for security audit logging
 */

import { UAParser } from 'ua-parser-js';

export interface BrowserInfo {
  userAgent: string;
  browser: string;
  browserVersion: string;
  os: string;
  osVersion: string;
  device: string;
  deviceType: string;
  isMobile: boolean;
  isTablet: boolean;
  isDesktop: boolean;
}

/**
 * Get comprehensive browser information
 */
export function getBrowserInfo(): BrowserInfo {
  const userAgent = navigator.userAgent;
  const parser = new UAParser(userAgent);
  const result = parser.getResult();

  return {
    userAgent,
    browser: result.browser.name || 'Unknown',
    browserVersion: result.browser.version || '',
    os: result.os.name || 'Unknown', 
    osVersion: result.os.version || '',
    device: result.device.model || 'Unknown',
    deviceType: result.device.type || 'desktop',
    isMobile: result.device.type === 'mobile',
    isTablet: result.device.type === 'tablet', 
    isDesktop: !result.device.type || result.device.type === 'desktop'
  };
}

/**
 * Get client IP address from external service (fallback)
 */
export async function getClientIP(): Promise<string> {
  try {
    const response = await fetch('https://api.ipify.org?format=json');
    const data = await response.json();
    return data.ip || 'unknown';
  } catch (error) {
    console.warn('Could not fetch IP address:', error);
    return 'unknown';
  }
}

/**
 * Get formatted browser string for display
 */
export function getFormattedBrowserString(): string {
  const info = getBrowserInfo();
  return `${info.browser} ${info.browserVersion} on ${info.os} ${info.osVersion}`;
}

/**
 * Check if browser supports modern security features
 */
export function checkSecurityFeatures() {
  return {
    webCrypto: typeof window.crypto !== 'undefined' && typeof window.crypto.subtle !== 'undefined',
    localStorage: typeof window.localStorage !== 'undefined',
    sessionStorage: typeof window.sessionStorage !== 'undefined',
    indexedDB: typeof window.indexedDB !== 'undefined',
    serviceWorker: 'serviceWorker' in navigator,
    geolocation: 'geolocation' in navigator,
    notifications: 'Notification' in window,
    camera: 'mediaDevices' in navigator,
    webGL: (() => {
      try {
        const canvas = document.createElement('canvas');
        return !!(canvas.getContext('webgl') || canvas.getContext('experimental-webgl'));
      } catch (e) {
        return false;
      }
    })(),
  };
}

/**
 * Get comprehensive device fingerprint for security
 */
export function getDeviceFingerprint() {
  const info = getBrowserInfo();
  const security = checkSecurityFeatures();
  
  return {
    ...info,
    security,
    screen: {
      width: screen.width,
      height: screen.height,
      colorDepth: screen.colorDepth,
      pixelRatio: window.devicePixelRatio || 1
    },
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    language: navigator.language,
    languages: navigator.languages,
    cookieEnabled: navigator.cookieEnabled,
    doNotTrack: navigator.doNotTrack,
    platform: navigator.platform,
    hardwareConcurrency: navigator.hardwareConcurrency || 0,
    maxTouchPoints: navigator.maxTouchPoints || 0
  };
}
