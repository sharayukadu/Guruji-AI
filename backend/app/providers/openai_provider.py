"""OPTIONAL text-only OpenAI provider. Disabled unless LLM_PROVIDER=openai AND `openai` is installed
(requirements-openai.txt). It is a paid service: do not enable without explicit approval."""
import logging
from collections.abc import AsyncIterator

from app.providers.base import ChatMessage, LLMProvider, ProviderError

logger = logging.getLogger(__name__)


class OpenAIProvider(LLMProvider):
    name = "openai"

    def __init__(self, api_key: str, model: str, timeout_seconds: float = 45.0):
        if not api_key:
            raise ProviderError("OPENAI_API_KEY is not configured.", "config")
        try:
            from openai import AsyncOpenAI
        except ImportError as exc:
            raise ProviderError("The 'openai' package is not installed (see requirements-openai.txt).", "config") from exc
        self._client = AsyncOpenAI(api_key=api_key, timeout=timeout_seconds)
        self.model = model

    @staticmethod
    def _msgs(system, messages):
        return [{"role": "system", "content": system}] + [{"role": m.role, "content": m.content} for m in messages]

    async def generate(self, system, messages, *, json_mode=False) -> str:
        try:
            r = await self._client.chat.completions.create(
                model=self.model, messages=self._msgs(system, messages), temperature=0.5,
                **({"response_format": {"type": "json_object"}} if json_mode else {}))
        except Exception as exc:  # noqa: BLE001
            logger.warning("OpenAI generate failed: %s", type(exc).__name__)
            raise ProviderError("AI provider error.", "unavailable") from exc
        if not r.choices[0].message.content:
            raise ProviderError("The AI returned an empty answer.", "bad_output")
        return r.choices[0].message.content

    async def stream(self, system, messages) -> AsyncIterator[str]:
        try:
            s = await self._client.chat.completions.create(model=self.model, messages=self._msgs(system, messages),
                                                           temperature=0.5, stream=True)
            async for chunk in s:
                if chunk.choices and chunk.choices[0].delta.content:
                    yield chunk.choices[0].delta.content
        except Exception as exc:  # noqa: BLE001
            logger.warning("OpenAI stream failed: %s", type(exc).__name__)
            raise ProviderError("AI provider error.", "unavailable") from exc
