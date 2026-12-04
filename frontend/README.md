# Guruji AI — Frontend
React 19 + TypeScript + Tailwind v4 + Vite. *Learn. Ask. Understand.* Roles: Student (Class 1–12), Teacher, Parent.

## Quick start (VS Code, Windows/macOS/Linux)
Prerequisites: Node 20+ and the backend running (see `../backend/README.md`, default http://localhost:8000).

```bash
cd frontend
npm install
cp .env.example .env      # Windows: copy .env.example .env   (defaults work for local dev)
npm run dev               # http://localhost:5173
```
In development Vite proxies `/api` (including WebSockets for voice) to `VITE_DEV_BACKEND` (default `http://localhost:8000`), so cookies are same-origin and nothing else is needed. Make sure the backend's `CORS_ORIGINS` contains `http://localhost:5173`.

Scripts: `npm run typecheck`, `npm run build` (typecheck + production build into `dist/`), `npm test` (Vitest unit tests), `npm run e2e` (Playwright, see below).

## Tests
- **Unit (Vitest):** `npm test` — API refresh/single-flight, SSE parser, text utils, age bands, PCM conversion.
- **End-to-end (Playwright, desktop 1280×800 + mobile Pixel 7):** `npm run e2e`. It starts the *real* FastAPI backend (`backend/tests/e2e_server.py`: real PostgreSQL + migrations, scripted AI provider and fake live-voice session, **no API keys**) and the Vite dev server.
  - One-time: `npx playwright install chromium`; create an empty Postgres database `guruji_e2e` (default DSN `postgresql+asyncpg://postgres@localhost:5433/guruji_e2e`, override with `E2E_DATABASE_URL`); set `E2E_PYTHON` to the Python of the backend virtualenv.
  - Fake microphone/permissions are provided by Chromium flags in `playwright.config.ts`.

## Production
`npm run build`, serve `dist/` from any static host behind HTTPS. Either serve it from the same origin as the API (reverse proxy `/api` incl. WebSocket upgrade) — simplest, cookies just work — or set `VITE_API_BASE=https://api.example.com` at build time and configure the backend for cross-site cookies (`COOKIE_SECURE=true`, CORS origin, `SameSite=None`).

## Structure
`src/lib` (api client with silent token refresh, SSE, voice client, text utils) · `src/context` (auth/theme/toasts) · `src/components` (UI kit, sidebar, layout) · `src/features/{auth,chat,voice,practice,study,profile,settings}` · `public/pcm-worklet.js` (mic capture → 16 kHz PCM).
