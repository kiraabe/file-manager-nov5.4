import { Request, Response } from "express";
import { spawn } from "child_process";

function getDbConfig() {
  const url = process.env.DATABASE_URL;
  if (url) {
    return { type: "url" as const, url };
  }
  const host = process.env.DB_HOST || "localhost";
  const port = process.env.DB_PORT || "5432";
  const user = process.env.DB_USER || "fm_admin";
  const password = process.env.DB_PASSWORD || "securepassword123";
  const database = process.env.DB_NAME || "file_manager";
  return { type: "params" as const, host, port, user, password, database };
}

function tsFilename(prefix: string, ext: string) {
  const ts = new Date().toISOString().replace(/[:.]/g, "-");
  return `${prefix}-${ts}.${ext}`;
}

export async function exportDatabase(req: Request, res: Response) {
  try {
    const format = (req.query.format as string) === "custom" ? "custom" : "sql"; // sql | custom
    const cfg = getDbConfig();

    const args: string[] = [];
    if (format === "custom") args.push("-Fc"); // custom pg_dump format
    else args.push("-Fp"); // plain SQL

    // Avoid owner/privilege statements for easier restore
    args.push("--no-owner", "--no-privileges");

    const env = { ...process.env } as NodeJS.ProcessEnv;

    if (cfg.type === "url") {
      args.push(cfg.url);
    } else {
      args.push("-h", cfg.host, "-p", cfg.port, "-U", cfg.user, "-d", cfg.database);
      env.PGPASSWORD = cfg.password;
    }

    const fileExt = format === "custom" ? "dump" : "sql";
    const filename = tsFilename("site-database", fileExt);

    // Set headers for download
    res.status(200);
    res.setHeader("Content-Type", "application/octet-stream");
    res.setHeader("Content-Disposition", `attachment; filename=\"${filename}\"`);
    res.setHeader("Cache-Control", "no-store");

    const child = spawn("pg_dump", args, { env });

    let stderrBuf = "";

    child.stdout.pipe(res);

    child.stderr.on("data", (d) => {
      stderrBuf += d.toString();
    });

    child.on("error", (err) => {
      if (!res.headersSent) {
        res.status(500).json({ error: "Failed to start pg_dump", details: err.message });
      } else {
        try { res.end(); } catch {}
      }
    });

    child.on("close", (code) => {
      if (code !== 0) {
        if (!res.headersSent) {
          res.status(500).json({ error: "pg_dump failed", details: stderrBuf.trim() });
        } else {
          try { res.end(); } catch {}
        }
      }
    });
  } catch (error: any) {
    res.status(500).json({ error: "Database export failed", details: error.message });
  }
}
