"""LIVE AI smoke test. Run this LOCALLY with your own key to verify what mocks cannot:
text, streaming, Quiz JSON (en/hi/mr), the 6 voices, transcription and a real Live-voice round trip.

    python -m scripts.smoke_test_ai

Needs GEMINI_API_KEY in .env. Writes audio to ./smoke_output/ so you can LISTEN to each voice
(see docs/VOICE_LISTENING_CHECKLIST.md). It calls the paid/free Gemini API, so it uses a little quota.
"""
import asyncio
import io
import json
import sys
import wave
from pathlib import Path

from app.catalog import VOICES
from app.core.config import get_settings
from app.providers.base import ChatMessage
from app.providers.gemini import GeminiProvider

OUT = Path("smoke_output")
RESULTS: list[tuple[str, bool, str]] = []


def record(name, ok, detail=""):
    RESULTS.append((name, ok, detail))
    print(("PASS " if ok else "FAIL ") + name + (f" - {detail}" if detail else ""))


def wav_to_pcm16k(wav_bytes: bytes) -> bytes:
    import array
    with wave.open(io.BytesIO(wav_bytes)) as w:
        src, rate = array.array("h", w.readframes(w.getnframes())), w.getframerate()
    n = int(len(src) * 16000 / rate)
    out = array.array("h", (src[min(int(i * rate / 16000), len(src) - 1)] for i in range(n)))
    return out.tobytes()


async def main() -> int:
    s = get_settings()
    if not s.gemini_api_key:
        print("GEMINI_API_KEY is not set in .env - nothing to test.")
        return 2
    OUT.mkdir(exist_ok=True)
    p = GeminiProvider(s.gemini_api_key, s.gemini_model, s.gemini_tts_model, s.gemini_live_model,
                       s.gemini_transcribe_model, s.llm_timeout_seconds, s.llm_max_retries)

    async def step(name, coro):
        try:
            detail = await coro
            record(name, True, detail or "")
        except Exception as exc:  # noqa: BLE001
            record(name, False, f"{type(exc).__name__}: {exc}")

    async def text():
        r = await p.generate("You are a teacher.", [ChatMessage("user", "In one sentence: what is photosynthesis?")])
        assert len(r) > 10
        return r[:70]

    async def stream():
        n = 0
        async for c in p.stream("You are a teacher.", [ChatMessage("user", "Count from 1 to 5 in words.")]):
            n += 1
        assert n >= 1
        return f"{n} chunks"

    def quiz(lang_name):
        async def _():
            from app.services.activity_service import _parse
            raw = await p.generate(f"Write questions in {lang_name}.", [ChatMessage("user",
                'Create exactly 3 multiple-choice questions about fractions for Class 5. Return ONLY JSON: {"questions":[{"question":"...","options":["A","B","C","D"],"correct_index":0,"explanation":"..."}]}')], json_mode=True)
            qs = _parse(raw, 3)
            return qs[0].question[:60]
        return _

    await step("text generate", text())
    await step("text stream", stream())
    for lang in ("English", "Hindi (Devanagari)", "Marathi (Devanagari)"):
        await step(f"quiz JSON - {lang}", quiz(lang)())
    sample = {"en": "Hello! Today we will learn about fractions together.",
              "hi": "नमस्ते! आज हम साथ में भिन्न के बारे में सीखेंगे।",
              "mr": "नमस्कार! आज आपण एकत्र अपूर्णांकांबद्दल शिकूया."}
    wavs = {}
    for v in VOICES:
        async def tts(v=v):
            data = await p.synthesize(sample[v.language], v.provider_voice)
            (OUT / f"{v.id}.wav").write_bytes(data)
            wavs[v.id] = data
            return f"{len(data)//1024} KB -> smoke_output/{v.id}.wav  (LISTEN to this)"
        await step(f"TTS voice {v.name} ({v.language})", tts())
    for lang, vid in (("en", "en_aria"), ("hi", "hi_meera"), ("mr", "mr_gauri")):
        if vid in wavs:
            async def stt(lang=lang, vid=vid):
                t = await p.transcribe(wavs[vid], "audio/wav", lang)
                assert t
                return t[:70]
            await step(f"transcribe round-trip ({lang})", stt())

    async def live():
        if "en_aria" not in wavs:
            raise RuntimeError("needs the TTS step to pass first")
        pcm = wav_to_pcm16k(wavs["en_aria"]) + b"\x00\x00" * 16000  # speech then 1s silence so VAD ends the turn
        got_audio = got_text = False
        async with p.open_live(system_prompt="You are Guruji, a friendly tutor. Reply in one short sentence.", provider_voice="Kore") as sess:
            async def feed():
                for i in range(0, len(pcm), 3200):
                    await sess.send_audio(pcm[i:i + 3200])
                    await asyncio.sleep(0.1)
            feeder = asyncio.create_task(feed())
            async def listen():
                nonlocal got_audio, got_text
                async for ev in sess.events():
                    got_audio |= ev.kind == "audio"
                    got_text |= ev.kind == "output_text"
                    if ev.kind == "turn_complete":
                        return
            await asyncio.wait_for(listen(), 40)
            feeder.cancel()
        assert got_audio, "no audio came back"
        return f"audio=yes transcript={'yes' if got_text else 'no'}"
    await step("LIVE voice round trip", live())

    failed = [r for r in RESULTS if not r[1]]
    print(f"\n{len(RESULTS) - len(failed)}/{len(RESULTS)} passed")
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(asyncio.run(main()))
