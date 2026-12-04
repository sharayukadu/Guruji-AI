# Guruji AI — Backend (v2)
FastAPI + PostgreSQL + Gemini. *Learn. Ask. Understand.* Roles: Student, Teacher, Parent.

## Quick start (VS Code, Windows/macOS/Linux)
**Prerequisites:** Python 3.12+, PostgreSQL 16 (or Docker Desktop), a Gemini API key from https://aistudio.google.com/apikey

```bash
# 1. Database (easiest): Docker
docker compose up -d db            # PostgreSQL on localhost:5432 (user/pass/db = guruji)

# 2. Python env
python -m venv .venv
.venv\Scripts\activate             # Windows PowerShell   (macOS/Linux: source .venv/bin/activate)
pip install -r requirements-dev.txt

# 3. Config
copy .env.example .env             # (macOS/Linux: cp)   then edit .env: set GEMINI_API_KEY and JWT_SECRET

# 4. Create tables, run the API
alembic upgrade head
uvicorn app.main:app --reload --port 8000
```
Open http://localhost:8000/docs. Health: http://localhost:8000/health.
No Docker? Install PostgreSQL, create a database `guruji`, and set `DATABASE_URL=postgresql+asyncpg://USER:PASS@localhost:5432/guruji`.

Everything in Docker: `docker compose up --build` (reads `.env`).

## Tests (need NO API keys; use a real PostgreSQL)
```bash
# one-time: create an empty test database
psql -U postgres -c "CREATE DATABASE guruji_test"      # or: docker compose exec db createdb -U guruji guruji_test
set TEST_DATABASE_URL=postgresql+asyncpg://guruji:guruji@localhost:5432/guruji_test    # (export on macOS/Linux)
pytest -q
```
Tests build the schema from the real Alembic migrations, mock every AI provider, and blank out API-key variables, so a key in your `.env` is never used. **The test database is wiped each run — never point it at real data.**

## Live AI check (uses your key; do this once)
```bash
python -m scripts.smoke_test_ai
```
Verifies text, streaming, Quiz JSON in English/Hindi/Marathi, all 6 voices (writes WAVs to `smoke_output/` to listen to), transcription and a real Live-voice round trip. Then fill in `docs/VOICE_LISTENING_CHECKLIST.md`.

## Layout
`app/api/v1` routes · `app/services` business logic · `app/providers` Gemini (+optional OpenAI) behind one interface · `app/models` ORM · `app/schemas` API contracts · `app/prompts` + `app/grade` role/class-aware prompts · `app/safety` pre-screening · `alembic/` migrations · `tests/` · `docs/API.md` frontend contract.

## Notes
- OpenAI is **not installed or used** by default (paid). To enable later with approval: `pip install -r requirements-openai.txt`, set `LLM_PROVIDER=openai` + `OPENAI_API_KEY`. Text only — voice is Gemini-only.
- Model names (`GEMINI_*_MODEL`) are config because Google renames/retires preview models; if a call 404s, update them from AI Studio's model list.
- **Before real students use it:** use a paid (billing-enabled) Gemini key, have the consent/privacy flow legally reviewed (children's data), and set a strong `JWT_SECRET`, `COOKIE_SECURE=true`, HTTPS.
