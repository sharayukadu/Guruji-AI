"""Lazy provider construction: the app boots (and tests run) with NO API keys."""
from functools import lru_cache

from app.core.config import get_settings
from app.core.errors import AppError
from app.providers.base import LLMProvider, ProviderError


@lru_cache
def _build() -> LLMProvider:
    s = get_settings()
    name = s.llm_provider.lower()
    if name == "gemini":
        from app.providers.gemini import GeminiProvider
        return GeminiProvider(s.gemini_api_key, s.gemini_model, s.gemini_tts_model, s.gemini_live_model,
                              s.gemini_transcribe_model, s.llm_timeout_seconds, s.llm_max_retries)
    if name == "openai":
        from app.providers.openai_provider import OpenAIProvider
        return OpenAIProvider(s.openai_api_key, s.openai_model, s.llm_timeout_seconds)
    raise ProviderError(f"Unsupported LLM_PROVIDER '{s.llm_provider}'. Use 'gemini' or 'openai'.", "config")


def get_provider() -> LLMProvider:
    """FastAPI dependency. Tests override this with a mock."""
    try:
        return _build()
    except ProviderError as exc:
        raise AppError(503, "ai_not_configured", "The AI service is not configured on the server.") from exc


def reset_provider_cache() -> None:
    _build.cache_clear()
