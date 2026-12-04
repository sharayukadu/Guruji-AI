"""Guruji AI - FastAPI application."""
import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text

from app.api.v1 import activities, auth, chats, study, users, voice
from app.core.config import get_settings
from app.core.errors import install_error_handlers
from app.core.logging import install_request_id_middleware, setup_logging
from app.db.session import get_engine

settings = get_settings()
setup_logging(settings.log_level)
logger = logging.getLogger("guruji")


@asynccontextmanager
async def lifespan(app: FastAPI):
    logger.info("Starting %s (%s). LLM provider: %s", settings.app_name, settings.environment, settings.llm_provider)
    yield
    await get_engine().dispose()


app = FastAPI(title=settings.app_name, version="2.0.0", lifespan=lifespan,
              description="Guruji AI - Learn. Ask. Understand. Backend API for Students, Teachers and Parents.")
install_request_id_middleware(app)
install_error_handlers(app)
app.add_middleware(CORSMiddleware, allow_origins=settings.cors_origin_list, allow_credentials=True,
                   allow_methods=["*"], allow_headers=["*"], expose_headers=["X-Request-ID"])

for r in (auth.router, users.router, chats.router, activities.router, voice.router, study.router):
    app.include_router(r, prefix="/api/v1")


@app.get("/health", tags=["meta"])
async def health():
    db_ok = True
    try:
        async with get_engine().connect() as c:
            await c.execute(text("SELECT 1"))
    except Exception:  # noqa: BLE001
        db_ok = False
    return {"status": "ok" if db_ok else "degraded", "app": settings.app_name, "environment": settings.environment,
            "database": "up" if db_ok else "down"}
