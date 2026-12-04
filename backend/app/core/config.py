"""Application configuration (environment / .env). No secrets in code."""
from functools import lru_cache

from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    # --- App
    app_name: str = "Guruji AI"
    environment: str = "development"  # development | production | test
    log_level: str = "INFO"
    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173"

    # --- Database
    database_url: str = "postgresql+asyncpg://postgres:postgres@localhost:5432/guruji"
    db_null_pool: bool = False  # used by tests

    # --- Auth
    jwt_secret: str = "dev-only-change-me-please-use-a-long-random-string"
    access_token_minutes: int = 15
    refresh_token_days: int = 30
    refresh_cookie_name: str = "guruji_refresh"
    cookie_secure: bool = False  # set True behind HTTPS
    cookie_samesite: str = "lax"
    consent_version: str = "2026-12-v1"

    # --- AI providers
    llm_provider: str = "gemini"  # gemini | openai (openai only if you approve/pay for it)
    gemini_api_key: str = ""
    gemini_model: str = "gemini-2.5-flash"
    gemini_tts_model: str = "gemini-2.5-flash-preview-tts"
    gemini_live_model: str = "gemini-2.5-flash-native-audio-preview-12-2025"
    gemini_transcribe_model: str = "gemini-2.5-flash"
    openai_api_key: str = ""
    openai_model: str = "gpt-4o-mini"
    llm_timeout_seconds: float = 45.0
    llm_max_retries: int = 1

    # --- Study Material (local RAG; no external service)
    study_max_pdf_mb: int = 10
    study_max_pdf_pages: int = 300
    study_max_chars: int = 400_000       # pasted text + PDF text per material
    study_max_materials: int = 100       # per user
    study_min_chars: int = 30

    # --- Limits / cost control (per user, per UTC day)
    quota_chat_messages: int = 300
    quota_activities: int = 40
    quota_tts_calls: int = 300
    quota_voice_seconds: int = 3600
    voice_max_session_seconds: int = 1800
    chat_history_messages: int = 20
    auth_rate_limit_per_minute: int = 10
    ai_rate_limit_per_minute: int = 30

    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    @field_validator("cookie_samesite")
    @classmethod
    def _samesite(cls, v: str) -> str:
        v = v.lower()
        if v not in {"lax", "strict", "none"}:
            raise ValueError("cookie_samesite must be lax, strict or none")
        return v

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]

    @property
    def is_production(self) -> bool:
        return self.environment.lower() == "production"


@lru_cache
def get_settings() -> Settings:
    s = Settings()

    if s.is_production:
        secret = s.jwt_secret.strip()
        normalized = secret.lower()

        placeholders = (
            "dev-only",
            "change-me",
            "changeme",
            "your-secret",
            "placeholder",
            "replace-this",
            "example",
        )

        if (
            len(secret) < 32
            or any(value in normalized for value in placeholders)
            or len(set(secret)) < 8
        ):
            raise RuntimeError(
                "JWT_SECRET must be a strong random value of at least 32 characters in production."
            )

    return s
