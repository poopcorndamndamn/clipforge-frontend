import { randomBytes } from "node:crypto";
import path from "node:path";
import { defineConfig, devices } from "@playwright/test";

/**
 * Browser end-to-end tests against the REAL stack: a fresh SQLite database, the real FastAPI API with its embedded
 * background worker (real FFmpeg, Whisper, embeddings), and the production Next.js build.
 *
 *   ALLOW_NO_BACKEND=1 ALLOW_NO_LEGAL_IDENTITY=1 npm run build   (a production build refuses to run without an https BACKEND_URL and the operator details; these two switches are for builds that are never deployed)
 *   CF_PYTHON=<path to venv python> CF_BACKEND=<path to backend> CF_E2E_DIR=<scratch dir> npm run test:e2e
 */
const PY = process.env.CF_PYTHON ?? (process.platform === "win32" ? "..\\backend\\.venv\\Scripts\\python.exe" : "../backend/.venv/bin/python");
const BACKEND = process.env.CF_BACKEND ?? path.resolve(__dirname, "../backend");
// A fresh directory per invocation (the web servers start before globalSetup, so we cannot wipe a live database).
const RUN_ID = (process.env.PW_RUN_ID ||= String(Date.now()));
// Seed a distinct test user for editor checks to keep the full run under the real signup limit.
const stylePassword = (process.env.PW_STYLE_PASSWORD ||= randomBytes(32).toString("base64url") + "1aB!");
// Both ports can be moved when something else on the machine holds them. The site bakes the API address in at BUILD time, so
// build with BACKEND_URL=http://127.0.0.1:<PW_API_PORT> when PW_API_PORT is not 8000.
const API_PORT = process.env.PW_API_PORT || "8000";
const WEB_PORT = process.env.PW_WEB_PORT || "3100";
const WEB = `http://localhost:${WEB_PORT}`;
const RUN = path.join(process.env.CF_E2E_DIR ?? path.resolve(__dirname, ".e2e-run"), `pw-run-${RUN_ID}`);

export default defineConfig({
  testDir: "./e2e",
  timeout: 180_000,
  expect: { timeout: 15_000 },
  workers: 1,
  retries: 0,
  reporter: [["list"], ["json", { outputFile: path.join(process.env.CF_E2E_DIR ?? ".", "playwright-report.json") }]],
  // A click or a fill that finds nothing fails after a minute with the missing element's name, instead of hanging until the test's own (long) timeout.
  use: { baseURL: WEB, actionTimeout: 60_000, trace: "retain-on-failure", screenshot: "only-on-failure", acceptDownloads: true },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] }, testIgnore: /responsive/ },
    { name: "mobile", use: { ...devices["Pixel 7"] }, testMatch: /responsive/ },
  ],
  webServer: [
    {
      command: `"${PY}" -m uvicorn app.main:app --host 127.0.0.1 --port ${API_PORT} --log-level warning`,
      cwd: BACKEND,
      url: `http://127.0.0.1:${API_PORT}/api/health`,
      reuseExistingServer: false,
      timeout: 120_000,
      env: {
        DATABASE_URL: `sqlite:///${path.join(RUN, "e2e.db").replace(/\\/g, "/")}`,
        STORAGE_ROOT: path.join(RUN, "storage"),
        SECRET_KEY: "playwright-secret-key-playwright-0123456789",
        AUTO_MIGRATE: "true",
        BOOTSTRAP_USER_EMAIL: "style-fixture@example.com",
        BOOTSTRAP_USER_PASSWORD: stylePassword,
        WORKER_ENABLED: "true",
        CORS_ORIGINS: WEB,
        PUBLIC_BASE_URL: WEB,
        UPLOAD_CHUNK_MB: "1",
        WHISPER_MODEL: process.env.WHISPER_MODEL ?? "base",
        WHISPER_MODEL_DIR: process.env.WHISPER_MODEL_DIR ?? path.join(RUN, "whisper"),
        EMBEDDING_CACHE_DIR: process.env.EMBEDDING_CACHE_DIR ?? path.join(RUN, "embeddings"),
        HF_HOME: process.env.HF_HOME ?? path.join(RUN, "hf"),
        OPERATOR_EMAIL: "sales@clipforge.test",
        LOG_LEVEL: "WARNING",
      },
    },
    { command: `npx next start -p ${WEB_PORT}`, cwd: __dirname, env: { ...(process.env as Record<string, string>), ALLOW_NO_BACKEND: "1", ALLOW_NO_LEGAL_IDENTITY: "1" }, url: `${WEB}/login`, reuseExistingServer: false, timeout: 120_000 },
  ],
});
