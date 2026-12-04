"""Provider abstraction. Services depend ONLY on these types, never on a vendor SDK."""
from abc import ABC, abstractmethod
from collections.abc import AsyncIterator
from contextlib import AbstractAsyncContextManager
from dataclasses import dataclass
from typing import Literal


class ProviderError(Exception):
    """Any AI-provider failure. `kind` lets callers choose the right user message."""

    def __init__(self, message: str, kind: Literal["unavailable", "quota", "config", "unsupported", "bad_output"] = "unavailable"):
        super().__init__(message)
        self.kind = kind


@dataclass(frozen=True)
class ChatMessage:
    role: Literal["user", "assistant"]
    content: str


@dataclass
class LiveEvent:
    kind: Literal["audio", "input_text", "output_text", "interrupted", "turn_complete", "go_away", "resumption"]
    data: bytes | str | None = None


class LiveSession(ABC):
    @abstractmethod
    async def send_audio(self, pcm16k: bytes) -> None: ...

    @abstractmethod
    def events(self) -> AsyncIterator[LiveEvent]: ...


class LLMProvider(ABC):
    name: str = "base"
    model: str = ""

    @abstractmethod
    async def generate(self, system: str, messages: list[ChatMessage], *, json_mode: bool = False) -> str: ...

    @abstractmethod
    def stream(self, system: str, messages: list[ChatMessage]) -> AsyncIterator[str]: ...

    async def synthesize(self, text: str, provider_voice: str) -> bytes:
        """Return WAV bytes."""
        raise ProviderError(f"{self.name} does not support text-to-speech.", "unsupported")

    async def transcribe(self, audio: bytes, mime_type: str, language: str) -> str:
        raise ProviderError(f"{self.name} does not support transcription.", "unsupported")

    def open_live(self, *, system_prompt: str, provider_voice: str,
                  resume_handle: str | None = None) -> AbstractAsyncContextManager[LiveSession]:
        raise ProviderError(f"{self.name} does not support live voice.", "unsupported")
