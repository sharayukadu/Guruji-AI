# Guruji AI — Frontend

*Learn. Ask. Understand.*

**Study Material. Organized Learning. Contextual AI.**

## Overview

Guruji AI is an AI-powered learning platform for Classes 1–12, supporting Students, Teachers, and Parents through academic assistance, organized study resources, interactive practice, and multilingual AI conversations.

## Tech Stack

| Technology                  | Purpose                      |
| --------------------------- | ---------------------------- |
| React 19 + TypeScript 7     | Frontend development         |
| Vite 8                      | Development server and build |
| Tailwind CSS 4              | Styling                      |
| React Router 7              | Client-side routing          |
| TanStack React Query        | Server-state management      |
| Lucide React                | Icons                        |
| React Markdown + Remark GFM | Markdown rendering           |
| Vitest + Testing Library    | Unit testing                 |
| Playwright                  | End-to-end testing           |

## Core Features

- **Authentication:** Role-based signup, login, and session management.
- **Ask Guruji:** AI conversations, chat history, and streaming responses.
- **Study Material:** Personal library for text and PDF content with contextual Q&A.
- **Practice & Quiz:** Topic-based practice and interactive quizzes.
- **Voice:** Multilingual voice interaction in English, Hindi, and Marathi.
- **Profile & Settings:** Account details, learning preferences, language, voice, and theme settings.

## Project Structure

```text
frontend/
├── public/
│   ├── favicon.svg
│   └── pcm-worklet.js
├── src/
│   ├── assets/
│   ├── components/
│   ├── context/
│   ├── features/
│   │   ├── auth/
│   │   ├── chat/
│   │   ├── practice/
│   │   ├── profile/
│   │   ├── settings/
│   │   ├── study/
│   │   └── voice/
│   ├── lib/
│   │   └── __tests__/
│   ├── App.tsx
│   ├── index.css
│   └── main.tsx
├── e2e/
├── index.html
├── package.json
├── playwright.config.ts
├── tsconfig.json
└── vite.config.ts
```

## Setup & Installation

**Prerequisites:** Node.js and npm.

```bash
cd frontend
npm install
```

Create the local environment file:

```powershell
Copy-Item .env.example .env
```

Start the development server:

```bash
npm run dev
```

Frontend: `http://localhost:5173`

The Vite development server proxies `/api` requests, including WebSocket connections, and `/health` to the FastAPI backend. The default backend URL is `http://localhost:8000`.

If the backend runs on another address, configure `VITE_DEV_BACKEND` in the environment file.

## Available Scripts

| Command             | Purpose                   |
| ------------------- | ------------------------- |
| `npm run dev`       | Start development server  |
| `npm run typecheck` | Run TypeScript checks     |
| `npm run build`     | Generate production build |
| `npm run preview`   | Preview production build  |
| `npm run test`      | Run unit tests            |
| `npm run e2e`       | Run Playwright tests      |

## API Integration

The frontend communicates with the FastAPI backend through:

- **REST APIs:** Authentication, profiles, chats, study material, and activities.
- **Server-Sent Events (SSE):** Streaming AI responses.
- **WebSockets:** Real-time voice conversations.

## Testing

Unit tests use Vitest and Testing Library.

End-to-end tests use Playwright with desktop and mobile browser configurations. They run against a real FastAPI test server, PostgreSQL, and scripted AI responses, so live AI API keys are not required.

## Production Build

```bash
npm run build
```

The production build is generated in `dist/`.

## Related Project Files

- [Backend README](../backend/README.md)
