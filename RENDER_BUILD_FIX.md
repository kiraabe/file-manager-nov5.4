# Render.com Build Fix

## ❌ Problem
The build was failing with `vite: not found` because Render.com doesn't install devDependencies by default, but vite is needed for building.

## ✅ Solution Applied

### 1. Moved Required Build Dependencies
I've moved the following packages from `devDependencies` to `dependencies`:

- `vite`: ^6.2.2
- `@vitejs/plugin-react-swc`: ^3.5.0

This ensures they're available during the Render.com build process.

### 2. Alternative Build Script
Created `scripts/build-render.js` that uses `npx` commands for additional reliability.

## 🔧 Render.com Configuration

Use one of these build configurations in your Render dashboard:

### Option 1: Standard Build (Recommended)
```
Build Command: npm install && npm run build
Start Command: npm start
```

### Option 2: Alternative Build Script
```
Build Command: npm install && node scripts/build-render.js
Start Command: npm start
```

### Option 3: Force DevDependencies Install
```
Build Command: npm install --include=dev && npm run build
Start Command: npm start
```

## 🔍 What Was Changed

### package.json Changes:
```diff
"dependencies": {
  // ... other dependencies
+ "vite": "^6.2.2",
+ "@vitejs/plugin-react-swc": "^3.5.0",
  "xlsx": "^0.18.5",
  "zod": "^3.23.8"
},
"devDependencies": {
  // ... other dev dependencies
- "vite": "^6.2.2",
- "@vitejs/plugin-react-swc": "^3.5.0",
  "vitest": "^3.1.4"
}
```

## 🚀 Expected Build Process

After this fix, Render.com should:

1. ✅ Install all dependencies including vite
2. ✅ Run `npm run build` successfully
3. ✅ Build client with `vite build`
4. ✅ Build server with `vite build --config vite.config.server.ts`
5. ✅ Create dist/spa/ and dist/server/ directories
6. ✅ Start the application with `npm start`

## 🔧 Verification

After deployment, the build logs should show:
```
> build:client
> vite build
✓ built successfully

> build:server  
> vite build --config vite.config.server.ts
✓ built successfully
```

## 📝 Alternative Solutions

If you prefer to keep vite in devDependencies:

### Option A: Update Build Command
```
npm install --include=dev && npm run build
```

### Option B: Use npx in package.json scripts
```json
{
  "scripts": {
    "build:client": "npx vite build",
    "build:server": "npx vite build --config vite.config.server.ts"
  }
}
```

The current solution (moving to dependencies) is the most reliable for production deployments.
