import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";

// Static production build configuration for Render
export default defineConfig({
  build: {
    outDir: "dist/spa",
    rollupOptions: {
      external: [],
    },
  },
  plugins: [
    react({
      jsxRuntime: "automatic",
      // Force production mode JSX helpers
      jsxImportSource: undefined,
      plugins: [],
    })
  ],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./client"),
      "@shared": path.resolve(__dirname, "./shared"),
    },
  },
  define: {
    // Ensure production environment
    'process.env.NODE_ENV': '"production"',
    '__DEV__': false,
  },
  esbuild: {
    jsx: "automatic",
    jsxDev: false, // Explicitly disable development JSX helpers
  },
});
