import asyncio
import os
import subprocess
import sys
from pathlib import Path

import asyncpg

from tests.conftest import RAW_DSN

ROOT = Path(__file__).resolve().parent.parent


def test_migrations_upgrade_downgrade_upgrade_on_scratch_db():
    base = RAW_DSN.rsplit("/", 1)[0]

    async def mk():
        c = await asyncpg.connect(base + "/postgres")
        await c.execute("DROP DATABASE IF EXISTS guruji_migtest")
        await c.execute("CREATE DATABASE guruji_migtest")
        await c.close()
    asyncio.run(mk())
    env = {**os.environ, "DATABASE_URL": "postgresql+asyncpg://" + base.removeprefix("postgresql://") + "/guruji_migtest"}
    for args in (["upgrade", "head"], ["downgrade", "base"], ["upgrade", "head"]):
        r = subprocess.run([sys.executable, "-m", "alembic", *args], cwd=ROOT, env=env, capture_output=True, text=True)
        assert r.returncode == 0, r.stderr


def test_models_match_migrations(client):
    """No drift: alembic autogenerate against the migrated test DB must find nothing to change."""
    r = subprocess.run([sys.executable, "-m", "alembic", "check"], cwd=ROOT, capture_output=True, text=True, env=os.environ)
    assert r.returncode == 0, r.stdout + r.stderr
