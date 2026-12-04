import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { fileURLToPath } from "node:url";
const backend = process.env.VITE_DEV_BACKEND ?? "http://localhost:8000";

// In dev, /api (REST + SSE + WebSocket) is proxied to FastAPI, so the browser sees ONE origin:
// the refresh cookie is first-party and no CORS setup is needed.
export default defineConfig({
resolve: {
  alias: {
    "@": fileURLToPath(new URL("./src", import.meta.url)),
  },
},  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    proxy: { "/api": { target: backend, ws: true, changeOrigin: false }, "/health": backend },
  },
  test: { environment: "jsdom", setupFiles: ["./src/test-setup.ts"], globals: true, include: ["src/**/*.test.{ts,tsx}"] },
});
