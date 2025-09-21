#!/usr/bin/env node

import { spawn } from "child_process";
import { fileURLToPath } from "url";
import { dirname, join } from "path";
import { existsSync, mkdirSync } from "fs";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const rootDir = join(__dirname, "..");

console.log("🚀 Starting File_Manager in production mode...");

// Ensure required directories exist
const getRequiredDirs = () => {
  const dirs = [join(rootDir, "dist")];

  if (process.env.NODE_ENV === "production") {
    // Production environment (Render) - use relative paths in project directory
    dirs.push(join(rootDir, "uploads"), join(rootDir, "data"));
  } else {
    // Development environment
    dirs.push(join(rootDir, "uploads"), join(rootDir, "data"));
  }

  return dirs;
};

const requiredDirs = getRequiredDirs();

requiredDirs.forEach((dir) => {
  if (!existsSync(dir)) {
    try {
      mkdirSync(dir, { recursive: true });
      console.log(`✅ Created directory: ${dir}`);
    } catch (error) {
      console.warn(`⚠️ Could not create directory ${dir}:`, error.message);
    }
  }
});

// Set production environment variables
process.env.NODE_ENV = "production";

// Use Render's assigned PORT or find an available port
const actualPort =
  process.env.PORT || process.env.RENDER_EXTERNAL_PORT || "10000";
process.env.PORT = actualPort;

console.log(`🔧 Using PORT: ${actualPort}`);
console.log(`🔧 Platform PORT env: ${process.env.PORT}`);
console.log(
  `🔧 All env vars with PORT: ${Object.keys(process.env)
    .filter((key) => key.includes("PORT"))
    .map((key) => `${key}=${process.env[key]}`)
    .join(", ")}`,
);

// Set explicit environment variables for the spawned process
process.env.HOST = "0.0.0.0";

// Start the application
const serverPath = join(rootDir, "dist", "server", "node-build.mjs");

if (!existsSync(serverPath)) {
  console.error('❌ Server build not found! Run "npm run build" first.');
  process.exit(1);
}

const getDatabasePath = () => {
  if (process.env.NODE_ENV === "production") {
    // Production path for Render
    return join(rootDir, "file_manager.db");
  }
  return "./file_manager.db";
};

console.log(`🌟 Starting server from: ${serverPath}`);
console.log(`🌐 Port: ${actualPort}`);
console.log(`📊 Database: ${getDatabasePath()}`);
console.log(`🆔 Platform: Render.com`);
console.log(`🔌 Server will bind to: 0.0.0.0:${actualPort}`);

// Start the server
const serverProcess = spawn("node", [serverPath], {
  stdio: "inherit",
  env: process.env,
});

serverProcess.on("error", (error) => {
  console.error("❌ Failed to start server:", error);
  process.exit(1);
});

serverProcess.on("exit", (code) => {
  console.log(`🛑 Server exited with code ${code}`);
  process.exit(code);
});

// Handle graceful shutdown
process.on("SIGTERM", () => {
  console.log("🛑 Received SIGTERM, shutting down gracefully");
  serverProcess.kill("SIGTERM");
});

process.on("SIGINT", () => {
  console.log("���� Received SIGINT, shutting down gracefully");
  serverProcess.kill("SIGINT");
});
