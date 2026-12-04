import asyncio
import os
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent

from dotenv import load_dotenv
load_dotenv(ROOT / ".env")


# --- Configure BEFORE importing the app. Env vars beat .env, so a developer's real keys are never used. ---
TEST_DB = os.environ.get("TEST_DATABASE_URL", "postgresql+asyncpg://postgres@localhost:5432/guruji_test")
os.environ.update({
    "DATABASE_URL": TEST_DB, "ENVIRONMENT": "test", "DB_NULL_POOL": "true", "GEMINI_API_KEY": "", "OPENAI_API_KEY": "",
    "LLM_PROVIDER": "gemini", "JWT_SECRET": "test-secret-test-secret-test-secret-123", "LOG_LEVEL": "WARNING",
    "AUTH_RATE_LIMIT_PER_MINUTE": "1000", "AI_RATE_LIMIT_PER_MINUTE": "1000",
})

import asyncpg  # noqa: E402
import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from app.core import rate_limit  # noqa: E402
from app.core.config import get_settings  # noqa: E402
from app.main import app  # noqa: E402
from app.providers.registry import get_provider  # noqa: E402
from app.services import voice_service  # noqa: E402
from tests.mocks import MockProvider  # noqa: E402


RAW_DSN = TEST_DB.replace("postgresql+asyncpg://", "postgresql://")


def db(sql: str, *args):
    """Run raw SQL against the test DB (for assertions)."""
    async def _run():
        c = await asyncpg.connect(RAW_DSN)
        try:
            return await c.fetch(sql, *args)
        finally:
            await c.close()
    return asyncio.run(_run())


@pytest.fixture(scope="session", autouse=True)
def _migrated():
    async def _reset():
        c = await asyncpg.connect(RAW_DSN)
        await c.execute("DROP SCHEMA public CASCADE; CREATE SCHEMA public;")
        await c.close()
    asyncio.run(_reset())
    r = subprocess.run([sys.executable, "-m", "alembic", "upgrade", "head"], cwd=ROOT, capture_output=True, text=True)
    assert r.returncode == 0, r.stderr  # the real migrations build the test schema
    yield


@pytest.fixture(autouse=True)
def _clean():
    db("TRUNCATE users CASCADE")
    rate_limit.reset()
    voice_service.cache_clear()
    yield


@pytest.fixture()
def provider():
    p = MockProvider()
    app.dependency_overrides[get_provider] = lambda: p
    yield p
    app.dependency_overrides.pop(get_provider, None)


@pytest.fixture()
def client(provider):
    return TestClient(app, base_url="http://localhost")


@pytest.fixture()
def settings_override():
    """Temporarily change settings values (e.g. quotas)."""
    s = get_settings()
    saved = {}

    def _set(**kw):
        for k, v in kw.items():
            saved.setdefault(k, getattr(s, k))
            setattr(s, k, v)
    yield _set
    for k, v in saved.items():
        setattr(s, k, v)


# ---------- helpers ----------
STUDENT = dict(role="student", name="Asha Patil", email="asha@example.com", password="Passw0rd!x", consent_accepted=True,
               board="CBSE", class_level=7, medium="English")
TEACHER = dict(role="teacher", name="Meena Rao", email="meena@example.com", password="Passw0rd!x", consent_accepted=True,
               board="ICSE", teaching_classes=[6, 7])
PARENT = dict(role="parent", name="Ravi Kumar", email="ravi@example.com", password="Passw0rd!x", consent_accepted=True)
PAYLOADS = {"student": STUDENT, "teacher": TEACHER, "parent": PARENT}


def signup(client, role="student", **over):
    body = {**PAYLOADS[role], **over}
    r = client.post("/api/v1/auth/signup", json=body)
    assert r.status_code == 201, r.text
    data = r.json()
    return {"Authorization": f"Bearer {data['access_token']}"}, data["user"]


def parse_sse(text: str):
    events = []
    for block in text.strip().split("\n\n"):
        lines = dict(l.split(": ", 1) for l in block.split("\n") if ": " in l)
        if "event" in lines:
            import json
            events.append((lines["event"], json.loads(lines["data"])))
    return events


def chat(client, headers, content="What is photosynthesis?", chat_id=None):
    if chat_id is None:
        chat_id = client.post("/api/v1/chats", headers=headers).json()["id"]
    r = client.post(f"/api/v1/chats/{chat_id}/messages", headers=headers, json={"content": content})
    return chat_id, r, parse_sse(r.text) if r.status_code == 200 else None
