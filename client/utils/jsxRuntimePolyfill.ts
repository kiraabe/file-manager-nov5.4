/**
 * Comprehensive JSX Runtime Polyfill for Production Builds
 * Ensures JSX runtime helpers are available even if build configuration issues occur
 * This must be the first import to ensure JSX helpers are available before any JSX code
 */

import React from 'react';

// Ensure this runs immediately, before any JSX code
(function initializeJSXRuntime() {
  const globalScope = typeof globalThis !== 'undefined' ? globalThis :
                      typeof window !== 'undefined' ? window :
                      typeof global !== 'undefined' ? global : {};

  // Helper function to create JSX elements with proper error handling
  function createJSXElement(type: any, props: any, key?: any, isStaticChildren?: boolean, source?: any, self?: any) {
    try {
      // Handle props properly
      const finalProps = props || {};
      if (key !== undefined && key !== null) {
        finalProps.key = key;
      }

      // Extract children for proper handling
      const { children, ...restProps } = finalProps;

      if (children !== undefined) {
        if (Array.isArray(children)) {
          return React.createElement(type, restProps, ...children);
        } else {
          return React.createElement(type, restProps, children);
        }
      } else {
        return React.createElement(type, restProps);
      }
    } catch (error) {
      console.error('JSX Runtime Error:', error, 'Type:', type, 'Props:', props);
      // Fallback to basic createElement
      return React.createElement('div', { style: { color: 'red' } }, 'JSX Error: ' + String(error));
    }
  }

  // Development JSX helper polyfill (_jsxDEV)
  if (!globalScope._jsxDEV) {
    globalScope._jsxDEV = createJSXElement;
    console.log('✅ JSX Runtime: _jsxDEV polyfill installed');
  }

  // Production JSX helper polyfill (_jsx)
  if (!globalScope._jsx) {
    globalScope._jsx = function(type: any, props: any, key?: any) {
      return createJSXElement(type, props, key);
    };
    console.log('✅ JSX Runtime: _jsx polyfill installed');
  }

  // Fragment helper polyfill (_jsxs)
  if (!globalScope._jsxs) {
    globalScope._jsxs = function(type: any, props: any, key?: any) {
      return createJSXElement(type, props, key);
    };
    console.log('✅ JSX Runtime: _jsxs polyfill installed');
  }

  // Fragment reference
  if (!globalScope.Fragment) {
    globalScope.Fragment = React.Fragment;
    console.log('✅ JSX Runtime: Fragment polyfill installed');
  }

  // Make React globally available for JSX runtime
  if (!globalScope.React) {
    globalScope.React = React;
    console.log('✅ JSX Runtime: React global polyfill installed');
  }

  // Also ensure it's available on window specifically
  if (typeof window !== 'undefined') {
    window._jsxDEV = globalScope._jsxDEV;
    window._jsx = globalScope._jsx;
    window._jsxs = globalScope._jsxs;
    window.Fragment = globalScope.Fragment;
    window.React = globalScope.React;
  }

  console.log('🚀 JSX Runtime Polyfill fully initialized');
})();

// Export for explicit imports if needed
const globalScope = typeof globalThis !== 'undefined' ? globalThis :
                   typeof window !== 'undefined' ? window :
                   typeof global !== 'undefined' ? global : {};

export const jsx = globalScope._jsx;
export const jsxs = globalScope._jsxs;
export const jsxDEV = globalScope._jsxDEV;
export const Fragment = React.Fragment;

// Add a runtime check function
export function verifyJSXRuntime() {
  const checks = {
    _jsx: !!globalScope._jsx,
    _jsxs: !!globalScope._jsxs,
    _jsxDEV: !!globalScope._jsxDEV,
    Fragment: !!globalScope.Fragment,
    React: !!globalScope.React
  };

  console.log('JSX Runtime Check:', checks);
  return Object.values(checks).every(Boolean);
}

// Run verification
verifyJSXRuntime();
