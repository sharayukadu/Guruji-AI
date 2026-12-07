"""Gemini provider: text, streaming, JSON, TTS, transcription and Live (real-time voice)."""
import asyncio
import io
import logging
import wave
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from google import genai
from google.genai import errors, types

from app.providers.base import ChatMessage, LiveEvent, LiveSession, LLMProvider, ProviderError

logger = logging.getLogger(__name__)


def _contents(messages: list[ChatMessage]) -> list[types.Content]:
    return [types.Content(role="user" if m.role == "user" else "model", parts=[types.Part(text=m.content)]) for m in messages]


def _map_error(exc: Exception) -> ProviderError:
    if isinstance(exc, errors.APIError):
        code = getattr(exc, "code", 0)
        if code == 429:
            return ProviderError("AI quota reached.", "quota")
        if code in (401, 403):
            return ProviderError("AI provider rejected the API key.", "config")
        return ProviderError(f"AI provider error ({code}).", "unavailable")
    if isinstance(exc, (asyncio.TimeoutError, TimeoutError)):
        return ProviderError("AI provider timed out.", "unavailable")
    return ProviderError(f"AI provider failure: {type(exc).__name__}", "unavailable")


def pcm_to_wav(pcm: bytes, rate: int = 24000) -> bytes:
    buf = io.BytesIO()
    with wave.open(buf, "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(rate)
        w.writeframes(pcm)
    return buf.getvalue()


class _GeminiLiveSession(LiveSession):
    def __init__(self, session):
        self._s = session

    async def send_audio(self, pcm16k: bytes) -> None:
        await self._s.send_realtime_input(audio=types.Blob(data=pcm16k, mime_type="audio/pcm;rate=16000"))

    async def events(self) -> AsyncIterator[LiveEvent]:
        while True:  # receive() yields one model turn at a time
            async for msg in self._s.receive():
                if msg.go_away is not None:
                    yield LiveEvent("go_away")
                upd = msg.session_resumption_update
                if upd is not None and upd.resumable and upd.new_handle:
                    yield LiveEvent("resumption", upd.new_handle)
                sc = msg.server_content
                if sc is None:
                    continue
                if sc.interrupted:
                    yield LiveEvent("interrupted")
                if sc.model_turn and sc.model_turn.parts:
                    for part in sc.model_turn.parts:
                        if part.inline_data and part.inline_data.data:
                            yield LiveEvent("audio", part.inline_data.data)
                if sc.input_transcription and sc.input_transcription.text:
                    yield LiveEvent("input_text", sc.input_transcription.text)
                if sc.output_transcription and sc.output_transcription.text:
                    yield LiveEvent("output_text", sc.output_transcription.text)
                if sc.turn_complete:
                    yield LiveEvent("turn_complete")


class GeminiProvider(LLMProvider):
    name = "gemini"

    def __init__(self, api_key: str, model: str, tts_model: str, live_model: str, transcribe_model: str,
                 timeout_seconds: float = 45.0, max_retries: int = 1):
        if not api_key:
            raise ProviderError("GEMINI_API_KEY is not configured.", "config")
        self._client = genai.Client(api_key=api_key, http_options=types.HttpOptions(api_version="v1beta", timeout=int(timeout_seconds * 1000)))
        self.model, self._tts, self._live, self._stt = model, tts_model, live_model, transcribe_model
        self._retries = max_retries

    def _config(self, system: str, json_mode: bool = False) -> types.GenerateContentConfig:
        return types.GenerateContentConfig(system_instruction=system, temperature=0.5,
                                           response_mime_type="application/json" if json_mode else None)

    async def generate(self, system, messages, *, json_mode=False) -> str:
        last: Exception | None = None
        for attempt in range(self._retries + 1):
            try:
                r = await self._client.aio.models.generate_content(model=self.model, contents=_contents(messages),
                                                                    config=self._config(system, json_mode))
                if not r.text:
                    raise ProviderError("The AI returned an empty answer.", "bad_output")
                return r.text
            except ProviderError:
                raise
            except Exception as exc:  # noqa: BLE001
                last = exc
                mapped = _map_error(exc)
                logger.warning("Gemini generate failed (attempt %s): %s", attempt + 1, mapped)
                if mapped.kind in ("quota", "config"):
                    raise mapped from exc
                await asyncio.sleep(0.5)
        raise _map_error(last) from last

    async def stream(self, system, messages) -> AsyncIterator[str]:
        try:
            stream = await self._client.aio.models.generate_content_stream(
                model=self.model, contents=_contents(messages), config=self._config(system))
            got = False
            async for chunk in stream:
                if chunk.text:
                    got = True
                    yield chunk.text
            if not got:
                raise ProviderError("The AI returned an empty answer.", "bad_output")
        except ProviderError:
            raise
        except Exception as exc:  # noqa: BLE001
            logger.warning("Gemini stream failed: %s", type(exc).__name__)
            raise _map_error(exc) from exc

    async def synthesize(self, text: str, provider_voice: str) -> bytes:
        try:
            r = await self._client.aio.models.generate_content(
                model=self._tts, contents=text,
                config=types.GenerateContentConfig(
                    response_modalities=["AUDIO"],
                    speech_config=types.SpeechConfig(voice_config=types.VoiceConfig(
                        prebuilt_voice_config=types.PrebuiltVoiceConfig(voice_name=provider_voice)))))
            data = r.candidates[0].content.parts[0].inline_data.data
        except Exception as exc:  # noqa: BLE001
            raise _map_error(exc) from exc
        if not data:
            raise ProviderError("The AI returned no audio.", "bad_output")
        return pcm_to_wav(data)

    async def transcribe(self, audio: bytes, mime_type: str, language: str) -> str:
        names = {"en": "English", "hi": "Hindi", "mr": "Marathi"}
        prompt = (f"Transcribe this speech exactly. The speaker mainly uses {names.get(language, 'English')} "
                  "and may mix in English words. Write Hindi/Marathi in Devanagari. Output only the transcript.")
        try:
            r = await self._client.aio.models.generate_content(
                model=self._stt, contents=[prompt, types.Part.from_bytes(data=audio, mime_type=mime_type)])
        except Exception as exc:  # noqa: BLE001
            raise _map_error(exc) from exc
        return (r.text or "").strip()

    @asynccontextmanager
    async def open_live(self, *, system_prompt, provider_voice, resume_handle=None):
        config = types.LiveConnectConfig(
            response_modalities=["AUDIO"],
            system_instruction=system_prompt,
            speech_config=types.SpeechConfig(voice_config=types.VoiceConfig(
                prebuilt_voice_config=types.PrebuiltVoiceConfig(voice_name=provider_voice))),
            input_audio_transcription=types.AudioTranscriptionConfig(),
            output_audio_transcription=types.AudioTranscriptionConfig(),
            session_resumption=types.SessionResumptionConfig(handle=resume_handle),
            context_window_compression=types.ContextWindowCompressionConfig(sliding_window=types.SlidingWindow()),
        )
        try:
            async with self._client.aio.live.connect(model=self._live, config=config) as session:
                yield _GeminiLiveSession(session)
        except ProviderError:
            raise
        except Exception as exc:  # noqa: BLE001
            raise _map_error(exc) from exc