# Guruji AI — Backend

*Learn. Ask. Understand.*

**Study Material. Organized Learning. Contextual AI.**

## Overview

Guruji AI backend powers authentication, role-based user profiles, AI conversations, Study Material processing, practice and quizzes, and multilingual voice interactions.

Built with FastAPI and PostgreSQL, it provides REST APIs, streaming responses, and real-time voice communication.

## Tech Stack

| Technology                 | Purpose                              |
| -------------------------- | ------------------------------------ |
| Python + FastAPI           | Backend application and APIs         |
| Pydantic                   | Data validation and settings         |
| SQLAlchemy Async + asyncpg | Asynchronous database operations     |
| PostgreSQL                 | Relational database                  |
| Alembic                    | Database migrations                  |
| JWT + Argon2               | Authentication and password security |
| Google Gemini              | AI conversations and voice           |
| OpenAI                     | Optional AI provider                 |
| pypdf                      | PDF text extraction                  |
| Pytest + HTTPX             | Backend testing                      |

## Core Modules

| Module         | Responsibility                                            |
| -------------- | --------------------------------------------------------- |
| Authentication | Signup, login, logout, and token management               |
| Users          | Role-based profiles and account settings                  |
| Chats          | AI conversations, history, and streaming                  |
| Activities     | Practice questions and quizzes                            |
| Study Material | Material management, extraction, and contextual retrieval |
| Voice          | Text-to-speech, transcription, and live voice sessions    |

## Project Structure

```text
backend/
├── alembic/
│   └── versions/
├── app/
│   ├── api/
│   │   └── v1/
│   ├── core/
│   ├── db/
│   ├── grade/
│   ├── models/
│   ├── prompts/
│   ├── providers/
│   ├── rag/
│   ├── safety/
│   ├── schemas/
│   ├── services/
│   ├── catalog.py
│   └── main.py
├── docs/
│   ├── API.md
│   ├── STUDY_MATERIAL.md
│   └── VOICE_LISTENING_CHECKLIST.md
├── scripts/
│   └── smoke_test_ai.py
├── tests/
├── .env.example
├── alembic.ini
├── docker-compose.yml
├── requirements.txt
├── requirements-dev.txt
└── requirements-openai.txt
```

## Study Material Processing

The Study Material module supports pasted text and text-based PDFs.

Processing pipeline:

1. Extract PDF text locally using pypdf.
2. Clean and split content into sentence-aware chunks.
3. Generate local deterministic feature-hashing representations.
4. Retrieve relevant passages using keyword overlap and cosine similarity.
5. Provide retrieved context to the AI for material-based answers.

The retrieval system uses local feature hashing and does not require an external embedding service. It is lexical and feature-based, not a neural semantic embedding model. Scanned PDFs without a text layer are not supported by the current extraction pipeline.

## AI Provider Configuration

- **Gemini:** Default provider for AI conversations and voice.
- **OpenAI:** Optional provider, requiring its separate dependency and API key.

Provider selection and model settings are configured through environment variables.

## Setup & Installation

**Prerequisites:** Python 3.12 recommended, PostgreSQL, and Git.

Create and activate a virtual environment:

```bash
cd backend
py -3.12 -m venv .venv
```

```powershell
.\.venv\Scripts\Activate.ps1
```

Install dependencies:

```bash
pip install -r requirements-dev.txt
```

For the optional OpenAI provider:

```bash
pip install -r requirements-openai.txt
```

Create your environment file:

```powershell
Copy-Item .env.example .env
```

Configure your PostgreSQL connection, test database, JWT secret, and Gemini API key in `.env`.

Ensure PostgreSQL is running and the configured database exists. Then run migrations:

```bash
alembic upgrade head
```

Start the development server:

```bash
uvicorn app.main:app --reload
```

Backend: `http://localhost:8000`

- Health check: `http://localhost:8000/health`
- Interactive API documentation: `http://localhost:8000/docs`
- OpenAPI schema: `http://localhost:8000/openapi.json`

## Environment Configuration

Important variables from `.env.example`:

| Variable                  | Purpose                              |
| ------------------------- | ------------------------------------ |
| `DATABASE_URL`            | PostgreSQL connection                |
| `TEST_DATABASE_URL`       | PostgreSQL test database             |
| `JWT_SECRET`              | Authentication token signing         |
| `CORS_ORIGINS`            | Allowed frontend origins             |
| `COOKIE_SECURE`           | Secure authentication cookie setting |
| `LLM_PROVIDER`            | Select Gemini or OpenAI              |
| `GEMINI_API_KEY`          | Gemini API key                       |
| `GEMINI_MODEL`            | Gemini text model                    |
| `GEMINI_TTS_MODEL`        | Text-to-speech model                 |
| `GEMINI_LIVE_MODEL`       | Live voice model                     |
| `GEMINI_TRANSCRIBE_MODEL` | Transcription model                  |
| `OPENAI_API_KEY`          | Optional OpenAI API key              |

Keep `.env` private. Never commit API keys or secrets.

## Testing

Configure `TEST_DATABASE_URL` with a separate PostgreSQL test database before running:

```bash
pytest
```

The test suite uses mocked AI responses and does not require live AI API calls.

## Live AI Verification

Run the AI integration smoke test:

```bash
python -m scripts.smoke_test_ai
```

It checks text generation, streaming, quiz generation, voice output, transcription, and live voice functionality. Valid provider credentials are required.

Generated voice samples are saved in `smoke_output/`.

## Related Project Files

- [Frontend README](../frontend/README.md)
