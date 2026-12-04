"""Test doubles. Tests NEVER call real AI providers and need NO API keys."""
import asyncio
import json
import re
from contextlib import asynccontextmanager

from app.providers.base import ChatMessage, LiveEvent, LiveSession, LLMProvider, ProviderError
from app.providers.gemini import pcm_to_wav


def make_questions(n: int) -> str:
    qs = [{"question": f"Question {i + 1}?", "options": [f"A{i}", f"B{i}", f"C{i}", f"D{i}"],
           "correct_index": i % 4, "explanation": f"Because {i}."} for i in range(n)]
    return json.dumps({"questions": qs})


class FakeLive(LiveSession):
    def __init__(self, script):
        self.script, self.audio_in = script, []

    async def send_audio(self, pcm16k: bytes) -> None:
        self.audio_in.append(pcm16k)

    async def events(self):
        for ev in self.script:
            if isinstance(ev, (int, float)):
                await asyncio.sleep(ev)
                continue
            yield ev
        await asyncio.sleep(3600)  # connection stays open until the client ends it


class MockProvider(LLMProvider):
    name, model = "mock", "mock-model-1"

    def __init__(self):
        self.reset()

    def reset(self):
        self.stream_chunks = ["Hello ", "from ", "Guruji."]
        self.generate_queue: list = []   # strings, or Exception instances to raise
        self.fail_stream: ProviderError | None = None
        self.fail_tts: ProviderError | None = None
        self.calls: list[dict] = []
        self.tts_calls = 0
        self.live_script: list = []
        self.live_queue: list = []  # per-connection scripts (first connect uses first item)
        self.live_sessions: list[FakeLive] = []
        self.live_opens: list[dict] = []
        self.live_fail: ProviderError | None = None
        self.last_system = ""
        self.last_messages: list[ChatMessage] = []

    async def generate(self, system, messages, *, json_mode=False):
        self.last_system, self.last_messages = system, messages
        self.calls.append({"system": system, "messages": messages, "json": json_mode})
        if self.generate_queue:
            item = self.generate_queue.pop(0)
            if isinstance(item, Exception):
                raise item
            return item
        n = int(re.search(r"exactly (\d+)", messages[-1].content).group(1))
        return make_questions(n)

    async def stream(self, system, messages):
        self.last_system, self.last_messages = system, list(messages)
        if self.fail_stream:
            raise self.fail_stream
        for c in self.stream_chunks:
            yield c

    async def synthesize(self, text, provider_voice):
        self.tts_calls += 1
        self.last_voice = provider_voice
        if self.fail_tts:
            raise self.fail_tts
        return pcm_to_wav(b"\x00\x00" * 240)

    async def transcribe(self, audio, mime_type, language):
        return "यह एक परीक्षा है" if language == "hi" else "this is a test"

    @asynccontextmanager
    async def open_live(self, *, system_prompt, provider_voice, resume_handle=None):
        self.live_opens.append({"system": system_prompt, "voice": provider_voice, "handle": resume_handle})
        if self.live_fail:
            raise self.live_fail
        s = FakeLive(self.live_queue.pop(0) if self.live_queue else self.live_script)
        self.live_sessions.append(s)
        yield s


def ev(kind, data=None):
    return LiveEvent(kind, data)
