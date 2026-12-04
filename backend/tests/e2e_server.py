"""Backend for browser (Playwright) tests: the REAL app, REAL PostgreSQL + migrations, but a scripted AI provider.
No API keys needed. Run:  python -m tests.e2e_server   (serves on :8100)
Test-only control routes live under /__e2e__ and exist only in this process."""
import asyncio
import math
import os
import re
import struct
import subprocess
import sys
from pathlib import Path

DSN = os.environ.get("E2E_DATABASE_URL", "postgresql+asyncpg://postgres@localhost:5433/guruji_e2e")
os.environ.update({
    "DATABASE_URL": DSN, "ENVIRONMENT": "test", "GEMINI_API_KEY": "", "OPENAI_API_KEY": "", "LLM_PROVIDER": "gemini",
    "JWT_SECRET": "e2e-secret-e2e-secret-e2e-secret-1234", "LOG_LEVEL": "WARNING",
    "AUTH_RATE_LIMIT_PER_MINUTE": "100000", "AI_RATE_LIMIT_PER_MINUTE": "100000",
    "CORS_ORIGINS": "http://localhost:5174,http://127.0.0.1:5174",
})
ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

import asyncpg  # noqa: E402
import uvicorn  # noqa: E402

from app.core import rate_limit  # noqa: E402
from app.main import app  # noqa: E402
from app.providers.base import ProviderError  # noqa: E402
from app.providers.registry import get_provider  # noqa: E402
from app.services import voice_service  # noqa: E402
from tests.mocks import FakeLive, MockProvider, ev  # noqa: E402

RAW = DSN.replace("postgresql+asyncpg://", "postgresql://")


def tone(ms=400, hz=330):
    n = int(24000 * ms / 1000)
    return b"".join(struct.pack("<h", int(6000 * math.sin(2 * math.pi * hz * i / 24000))) for i in range(n))


class E2EProvider(MockProvider):
    """Streams slowly enough for the UI to show 'typing', and can be told to fail."""

    def reset(self):
        super().reset()
        self.stream_chunks = ["Photosynthesis is how ", "plants make food ", "from **sunlight**, water ", "and carbon dioxide."]
        self.fail_next_stream = False
        self.live_script = [0.4, ev("input_text", "what is "), ev("input_text", "gravity"), ev("audio", tone()), ev("output_text", "Gravity pulls things together."), ev("turn_complete")]

    async def stream(self, system, messages):
        if self.fail_next_stream:
            self.fail_next_stream = False
            raise ProviderError("down", "unavailable")
        chunks = self.stream_chunks
        if "STUDY MATERIAL MODE" in system:  # prove the passages reached the model
            m = re.search(r"\[Passage 1 - [^\]]*\]\n(.{0,80})", system)
            chunks = ["From your material: ", (m.group(1) if m else "(no passages)")]
        for c in chunks:
            await asyncio.sleep(0.12)
            yield c


provider = E2EProvider()
app.dependency_overrides[get_provider] = lambda: provider


@app.post("/__e2e__/reset")
async def reset():
    c = await asyncpg.connect(RAW)
    try:
        await c.execute("TRUNCATE users CASCADE")
    finally:
        await c.close()
    rate_limit.reset(); voice_service.cache_clear(); provider.reset()
    return {"ok": True}


@app.post("/__e2e__/fail-next-stream")
async def fail_next():
    provider.fail_next_stream = True
    return {"ok": True}


@app.post("/__e2e__/revoke-sessions")
async def revoke():
    """Simulate a server-side sign-out of every device (refresh tokens deleted)."""
    c = await asyncpg.connect(RAW)
    try:
        await c.execute("DELETE FROM refresh_tokens")
    finally:
        await c.close()
    return {"ok": True}


def prepare_db():
    async def _go():
        admin = await asyncpg.connect(RAW.rsplit("/", 1)[0] + "/postgres")
        if not await admin.fetchval("SELECT 1 FROM pg_database WHERE datname='guruji_e2e'"):
            await admin.execute("CREATE DATABASE guruji_e2e")
        await admin.close()
        c = await asyncpg.connect(RAW)
        await c.execute("DROP SCHEMA public CASCADE; CREATE SCHEMA public;")
        await c.close()
    asyncio.run(_go())
    r = subprocess.run([sys.executable, "-m", "alembic", "upgrade", "head"], cwd=ROOT, capture_output=True, text=True)
    if r.returncode:
        raise SystemExit(r.stderr)


if __name__ == "__main__":
    prepare_db()
    uvicorn.run(app, host="127.0.0.1", port=int(os.environ.get("E2E_PORT", "8100")), log_level="warning")
