/**
 * Inline JSX Runtime Polyfill
 * This script must be loaded BEFORE any React/JSX code
 * It provides fallback implementations for JSX runtime helpers
 */
(function() {
  'use strict';
  
  console.log('🔧 Loading inline JSX Runtime Polyfill...');
  
  // Get global scope (works in browser, worker, and Node.js environments)
  var globalScope = (function() {
    if (typeof globalThis !== 'undefined') return globalThis;
    if (typeof window !== 'undefined') return window;
    if (typeof global !== 'undefined') return global;
    if (typeof self !== 'undefined') return self;
    return {};
  })();
  
  // JSX Element creation helper with error handling
  function createJSXElement(type, props, key, isStaticChildren, source, self) {
    try {
      // Use basic createElement if React is not available yet
      if (!globalScope.React && typeof globalScope.createElement === 'function') {
        return globalScope.createElement(type, props);
      }
      
      // Wait for React to be available (fallback)
      if (!globalScope.React) {
        console.warn('JSX Polyfill: React not available yet, creating placeholder');
        return { type: type, props: props || {}, key: key };
      }
      
      var finalProps = props || {};
      if (key !== undefined && key !== null) {
        finalProps.key = key;
      }
      
      var children = finalProps.children;
      var restProps = {};
      for (var prop in finalProps) {
        if (prop !== 'children') {
          restProps[prop] = finalProps[prop];
        }
      }
      
      if (children !== undefined) {
        if (Array.isArray(children)) {
          return globalScope.React.createElement.apply(globalScope.React, [type, restProps].concat(children));
        } else {
          return globalScope.React.createElement(type, restProps, children);
        }
      } else {
        return globalScope.React.createElement(type, restProps);
      }
    } catch (error) {
      console.error('JSX Runtime Error:', error);
      return null;
    }
  }
  
  // Install JSX helpers if they don't exist
  if (!globalScope._jsxDEV) {
    globalScope._jsxDEV = createJSXElement;
    console.log('✅ Installed _jsxDEV polyfill');
  }
  
  if (!globalScope._jsx) {
    globalScope._jsx = function(type, props, key) {
      return createJSXElement(type, props, key);
    };
    console.log('✅ Installed _jsx polyfill');
  }
  
  if (!globalScope._jsxs) {
    globalScope._jsxs = function(type, props, key) {
      return createJSXElement(type, props, key);
    };
    console.log('✅ Installed _jsxs polyfill');
  }
  
  // Install React Fragment polyfill
  if (!globalScope.Fragment) {
    globalScope.Fragment = 'React.Fragment';
    console.log('✅ Installed Fragment polyfill');
  }
  
  // When React becomes available, update Fragment reference
  function updateReactReferences() {
    if (globalScope.React && globalScope.React.Fragment) {
      globalScope.Fragment = globalScope.React.Fragment;
      console.log('✅ Updated Fragment to React.Fragment');
    }
  }
  
  // Check for React availability periodically
  var checkCount = 0;
  var reactChecker = setInterval(function() {
    checkCount++;
    if (globalScope.React) {
      updateReactReferences();
      clearInterval(reactChecker);
      console.log('🚀 JSX Runtime Polyfill: React detected, updated references');
    } else if (checkCount > 100) { // Stop after 10 seconds
      clearInterval(reactChecker);
      console.warn('JSX Runtime Polyfill: React not detected after 10 seconds');
    }
  }, 100);
  
  console.log('🛡️ JSX Runtime Polyfill loaded successfully');
})();
