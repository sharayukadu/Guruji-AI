# Guruji AI — Backend

FastAPI + PostgreSQL + Gemini. *Learn. Ask. Understand.*

Supports three roles: Student, Teacher and Parent.

## Quick Start (Windows / VS Code PowerShell)

**Prerequisites:** Python 3.12+, PostgreSQL 16+ (or Docker Desktop), and a Gemini API key from https://aistudio.google.com/apikey.

Open the project in VS Code and navigate to the backend directory:

```powershell
cd backend
```

### 1. Database

**Option A — Docker (easiest)**

```powershell
docker compose up -d db
```

PostgreSQL runs on `localhost:5432` with the default Docker credentials:

- Database: `guruji`
- Username: `guruji`
- Password: `guruji`

**Option B — Local PostgreSQL**

Create a database named `guruji` and configure its connection string in `.env`.

### 2. Python environment

```powershell
python -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements-dev.txt
```

### 3. Environment configuration

```powershell
Copy-Item .env.example .env
```

Edit `.env` and configure your `GEMINI_API_KEY` and a strong `JWT_SECRET`. Keep `.env` private; never commit it to GitHub.

### 4. Database migrations and API

```powershell
alembic upgrade head
uvicorn app.main:app --reload --port 8000
```

Open:

- API documentation: http://localhost:8000/docs
- Health check: http://localhost:8000/health

**Run everything using Docker:**

```powershell
docker compose up --build
```

This uses the backend Docker Compose configuration and reads the environment settings from `.env`.

## Tests

Tests require a real PostgreSQL test database but do not require live AI API keys.

Create an empty test database:

```powershell
psql -U postgres -c "CREATE DATABASE guruji_test"
```

Set the test database connection string:

```powershell
$env:TEST_DATABASE_URL="postgresql+asyncpg://guruji:guruji@localhost:5432/guruji_test"
```

Run the test suite:

```powershell
pytest -q
```

Tests use real Alembic migrations and mock AI providers. They do not use the API keys from your `.env`.

**Important:** The test database is wiped during test execution. Never use your actual application database for testing.

## Live AI Check

This check requires a working Gemini API key and internet access.

```powershell
python -m scripts.smoke_test_ai
```

It checks text generation, streaming, Quiz JSON in English/Hindi/Marathi, voice functionality, transcription and a Live voice round trip. Generated WAV files are saved in `smoke_output/` for listening.

After testing, complete `docs/VOICE_LISTENING_CHECKLIST.md`.

Live Gemini functionality must be verified separately with your own API key.

## Project Structure

- `app/api/v1/` — API routes
- `app/services/` — Business logic
- `app/providers/` — Gemini and optional OpenAI integrations
- `app/models/` — Database models
- `app/schemas/` — Request and response schemas
- `app/prompts/` and `app/grade/` — Role- and class-aware prompts
- `app/safety/` — Safety checks
- `alembic/` — Database migrations
- `tests/` — Backend tests
- `docs/` — API documentation and voice testing checklist

## AI Provider Configuration

Gemini is the default AI provider.

OpenAI is optional and is not installed or used by default. To enable it later, with approval:

```powershell
pip install -r requirements-openai.txt
```

Then configure `LLM_PROVIDER=openai` and `OPENAI_API_KEY` in `.env`.

OpenAI integration currently supports text only; voice functionality uses Gemini.

Model names are configurable through the `GEMINI_*_MODEL` environment variables. If a model becomes unavailable, update the configuration to a supported model.

## Security and Privacy Notes

Before using Guruji AI with real students:

- Use a billing-enabled Gemini API key and review applicable usage limits.
- Have the privacy and consent flow legally reviewed, especially for children's data.
- Use a strong, private `JWT_SECRET`.
- Enable `COOKIE_SECURE=true` and HTTPS when running in a secure production environment.
- Never commit `.env` files, API keys or database credentials to GitHub.

Guruji AI is currently intended as a local prototype, not a production deployment.
