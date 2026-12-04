import { defineConfig, devices } from "@playwright/test";

const PY = process.env.E2E_PYTHON ?? "python";
const BACKEND_PORT = process.env.E2E_PORT ?? "8100";
const ui = "http://localhost:5174";

// Runs the real FastAPI backend (scripted AI, real PostgreSQL) + the Vite dev server. No API keys needed.
export default defineConfig({
  testDir: "./e2e", timeout: 45_000, expect: { timeout: 8_000 }, fullyParallel: false, workers: 1, retries: 0,
  reporter: [["list"], ["json", { outputFile: "e2e-results.json" }]],
  use: { baseURL: ui, trace: "retain-on-failure", screenshot: "only-on-failure",
    launchOptions: { args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream", "--autoplay-policy=no-user-gesture-required"] } },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 800 }, permissions: ["microphone"] } },
    { name: "mobile", use: { ...devices["Pixel 7"], permissions: ["microphone"] } },
  ],
  webServer: [
    { command: `${PY} -m tests.e2e_server`, cwd: "../backend", url: `http://127.0.0.1:${BACKEND_PORT}/api/v1/meta/options`, reuseExistingServer: true, timeout: 60_000, env: { E2E_PORT: BACKEND_PORT } },
    { command: "npx vite --port 5174 --strictPort", url: ui, reuseExistingServer: true, timeout: 60_000, env: { VITE_DEV_BACKEND: `http://127.0.0.1:${BACKEND_PORT}` } },
  ],
});
