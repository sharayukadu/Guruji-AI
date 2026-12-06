# Guruji AI — Frontend

React 19 + TypeScript + Tailwind CSS v4 + Vite.

**Learn. Ask. Understand.**

The frontend for Guruji AI, a role-based AI learning platform for Students, Teachers, and Parents.

## Prerequisites

- Node.js 20 or later
- npm
- Guruji AI backend running locally (default: `http://localhost:8000`)
- PostgreSQL configured and running for the backend

## Getting Started

Open PowerShell in the project root and run:

```powershell
cd frontend
npm install
```

Create your local environment file:

```powershell
Copy-Item .env.example .env
```

Start the development server:

```powershell
npm run dev
```

Open the URL shown in the terminal (default: `http://localhost:5173`).

## Backend Connection

The Vite development server proxies API requests to the backend.

Default backend URL:

```text
http://localhost:8000
```

The proxy handles:

- `/api` requests
- WebSocket connections used by voice features

The default setup allows the frontend to communicate with the backend through the Vite proxy. If you change the backend URL, configure `VITE_DEV_BACKEND` in your frontend environment.

For direct cross-origin API requests, configure the backend's `CORS_ORIGINS` to include the frontend origin, such as:

```text
http://localhost:5173
```

## Available Scripts

Run these commands from the `frontend` directory.

| Command | Description |
|---|---|
| `npm run dev` | Start the Vite development server |
| `npm run typecheck` | Run TypeScript type checking |
| `npm run build` | Run type checking and create the production build |
| `npm test` | Run frontend unit tests using Vitest |
| `npm run e2e` | Run end-to-end tests using Playwright |

## End-to-End Testing

The E2E suite uses a real FastAPI backend and PostgreSQL database.

It uses:

- `backend/tests/e2e_server.py` to start the test backend
- Real PostgreSQL with database migrations
- Scripted AI provider responses
- Simulated live voice responses
- No external AI API key requirement

### One-time setup

Install Playwright's Chromium browser:

```powershell
npx playwright install chromium
```

### E2E database

The E2E setup uses a separate database named `guruji_e2e`.

The default database connection configured in the E2E setup is:

```text
postgresql+asyncpg://postgres@localhost:5433/guruji_e2e
```

If your PostgreSQL instance uses a different port or credentials, configure `E2E_DATABASE_URL` with the correct connection string.

For example, if you are using your local PostgreSQL instance on port `5432`:

```powershell
$env:E2E_DATABASE_URL="postgresql+asyncpg://YOUR_USERNAME:YOUR_PASSWORD@localhost:5432/guruji_e2e"
```

Make sure the `guruji_e2e` database exists and that the configured PostgreSQL user has permission to access it.

If the backend uses a separate Python virtual environment, configure `E2E_PYTHON` with the path to that environment's Python executable.

Example:

```powershell
$env:E2E_PYTHON="..\backend\.venv\Scripts\python.exe"
```

Run the E2E suite:

```powershell
npm run e2e
```

The Playwright configuration handles browser permissions required for simulated microphone access.

**Important:** E2E tests use a dedicated test database. Do not point `E2E_DATABASE_URL` to your development or production database.

## Production Build

Create the production build:

```powershell
npm run build
```

The generated files are placed in:

```text
dist/
```

For a future deployment, the recommended setup is to serve the frontend over HTTPS and configure a same-origin reverse proxy for backend API and WebSocket requests.

If the frontend and backend are hosted on separate origins, configure:

- `VITE_API_BASE`
- Backend CORS origins
- Secure cross-site cookie settings
- `SameSite=None` where cross-site cookies are required
- HTTPS and `COOKIE_SECURE=true`

These are future deployment considerations. Guruji AI is currently intended to run as a local prototype.

## Project Structure

```text
frontend/
├── public/              # Static assets
├── src/
│   ├── assets/          # Frontend assets
│   ├── components/      # Reusable UI components
│   ├── pages/           # Application pages
│   ├── hooks/           # Custom React hooks
│   ├── services/        # API and service integrations
│   ├── types/           # TypeScript types
│   └── ...              # Application source
├── tests/               # Frontend tests
├── e2e/                 # End-to-end tests, if configured
├── .env.example         # Environment variable template
├── package.json
├── playwright.config.ts
├── tsconfig.json
└── vite.config.ts
```

## Notes

- The frontend uses React 19, TypeScript, Tailwind CSS v4, and Vite.
- API communication is handled through the Vite proxy during local development.
- Voice features use WebSocket connections through the backend proxy.
- The E2E suite uses scripted responses and does not require paid AI API calls.
- Study Material is currently a placeholder in the frontend; do not assume the complete study-material workflow is available through the UI.
- Keep API keys, passwords, and other secrets in local environment files. Never commit `.env` files to GitHub.
