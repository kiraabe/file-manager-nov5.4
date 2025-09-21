import { defineConfig, Plugin } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";

// https://vitejs.dev/config/
export default defineConfig(({ mode, command }) => ({
  define: {
    // Ensure proper environment detection
    'process.env.NODE_ENV': JSON.stringify(mode === 'production' ? 'production' : 'development'),
  },
  server: {
    host: "0.0.0.0",
    port: 8080,
    strictPort: true,
  },
  build: {
    outDir: "dist/spa",
  },
  plugins: [
    react({
      jsxRuntime: "automatic",
      // Ensure production builds use production JSX runtime
      jsxImportSource: mode === 'production' ? undefined : undefined,
      plugins: mode === 'production' ? [] : undefined
    }),
    // Only include express plugin during development serve mode
    ...(command === 'serve' && mode === 'development' ? [expressPlugin()] : [])
  ],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./client"),
      "@shared": path.resolve(__dirname, "./shared"),
    },
  },
}));

function expressPlugin(): Plugin {
  return {
    name: "express-plugin",
    apply: "serve", // Only apply during development (serve mode)
    async configureServer(server) {
      try {
        // Ensure we can run without a local PostgreSQL instance during development
        if (process.env.SKIP_DB_INIT === undefined) {
          process.env.SKIP_DB_INIT = 'true';
          console.log('⏭️ SKIP_DB_INIT not set; defaulting to true for development.');
        }
        // Load TS modules via Vite to avoid Node TS/ESM issues
        const mod = await server.ssrLoadModule("/server/index.ts");
        const app = mod.createServer();

        // Configure Socket.IO with Vite's HTTP server
        try {
          const socketMod = await server.ssrLoadModule("/server/services/socketService.ts");
          const io = socketMod.socketService.initialize(server.httpServer);
          app.set("io", io);
          console.log("✅ Socket.IO initialized for real-time notifications (Vite dev mode)");
        } catch (socketError: any) {
          console.warn("⚠️ Socket.IO initialization failed:", socketError?.message || socketError);
          console.log("📝 Running without real-time notifications (REST API only)");
        }

        server.middlewares.use(app);
      } catch (error: any) {
        console.warn("Failed to load Express server:", error?.message || error);
      }
    },
  };
}
