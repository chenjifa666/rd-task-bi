import fs from "node:fs";
import os from "node:os";
import path from "node:path";

function findRepoRoot(startDir: string): string {
  let cur = startDir;
  for (let i = 0; i < 6; i++) {
    if (fs.existsSync(path.join(cur, "pnpm-workspace.yaml"))) return cur;
    const parent = path.dirname(cur);
    if (parent === cur) break;
    cur = parent;
  }
  return process.cwd();
}

export const REPO_ROOT = findRepoRoot(__dirname);

for (const file of [".env.local", ".env"]) {
  const full = path.join(REPO_ROOT, file);
  if (fs.existsSync(full)) {
    try {
      process.loadEnvFile(full);
    } catch {
      /* ignore */
    }
  }
}

export const ENV = {
  port: Number(process.env.PORT || 8789),
  host: process.env.HOST || "0.0.0.0",
  databaseUrl: process.env.DATABASE_URL || "",
  dataDir: process.env.DATA_DIR
    ? path.resolve(REPO_ROOT, process.env.DATA_DIR)
    : path.join(REPO_ROOT, "data"),
  kdocsCli:
    process.env.KDOCS_CLI?.trim() ||
    (process.platform === "win32"
      ? path.join(os.homedir(), ".local", "bin", "kdocs-cli.exe")
      : "kdocs-cli"),
  kdocsFileId: process.env.KDOCS_FILE_ID?.trim() || "",
  kdocsSheet: Number(process.env.KDOCS_SHEET || 5),
  syncEnabled: process.env.SYNC_ENABLED === "true",
  syncCron: process.env.SYNC_CRON?.trim() || "0 0 9,15 * * *",
  authRequired: process.env.AUTH_REQUIRED === "true",
  jwtSecret:
    process.env.JWT_SECRET?.trim() || "local-dev-secret-change-in-production-2026",
  cookieDomain: process.env.SESSION_COOKIE_DOMAIN?.trim() || undefined,
  corsOrigin: process.env.CORS_ORIGIN?.trim() || true,
};
