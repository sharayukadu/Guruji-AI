"""Real-time voice: browser <-> FastAPI WebSocket <-> provider Live session.

Browser -> server : binary frames = 16 kHz 16-bit mono PCM mic audio;  text frames = JSON control
                    {"type":"pause"|"resume"|"end"|"ping"}
Server -> browser : binary frames = 24 kHz 16-bit mono PCM Guruji audio; text frames = JSON events
                    state / transcript / interrupted / conversation / support / limit / error / ended
"""
import asyncio
import json
import logging
import math
import time
import uuid
from collections import OrderedDict
from datetime import datetime, timezone

from fastapi import WebSocket, WebSocketDisconnect
from sqlalchemy import select

from app.catalog import LANGUAGES, VOICE_BY_ID
from app.core.config import get_settings
from app.db.session import get_sessionmaker
from app.models import Conversation, Message, User, VoiceSession
from app.prompts.builder import build_chat_prompt
from app.providers.base import LLMProvider, ProviderError
from app.safety.guard import check_message
from app.services import chat_service, usage

logger = logging.getLogger(__name__)
MAX_RECONNECTS = 4      # consecutive failures
MAX_GO_AWAYS = 8         # provider-initiated rollovers (~10 min each) per session


def voice_for(user: User, language: str):
    return VOICE_BY_ID[getattr(user.settings, f"voice_{language}")]


def voice_system_prompt(user: User, language: str) -> str:
    return (build_chat_prompt(user, voice=True) +
            f"\n\nSpeak in {LANGUAGES[language]}. The user may mix English words into {LANGUAGES[language]} - that is fine; "
            "answer naturally in the same mixed style. If the user speaks a different language, follow them.")


class _Turn:
    """Collects transcript fragments for one exchange and persists it when the model finishes."""

    def __init__(self, user_id: uuid.UUID, conv_id: uuid.UUID | None):
        self.user_id, self.conv_id = user_id, conv_id
        self.user_text = self.bot_text = ""

    async def persist(self, ws_send_json, model: str) -> str | None:
        u, b = self.user_text.strip(), self.bot_text.strip()
        self.user_text = self.bot_text = ""
        if not u and not b:
            return None
        async with get_sessionmaker()() as db:
            if self.conv_id is None:
                conv = Conversation(user_id=self.user_id, title=chat_service.make_title(u) if u else "Voice chat")
                db.add(conv)
                await db.flush()
                self.conv_id = conv.id
                await ws_send_json({"type": "conversation", "id": str(conv.id)})
            else:
                conv = (await db.execute(select(Conversation).where(Conversation.id == self.conv_id,
                                                                    Conversation.user_id == self.user_id))).scalar_one()
            last = None
            if u:
                last = Message(conversation_id=conv.id, role="user", content=u, input_mode="voice")
                db.add(last)
                await db.flush()
            if b:
                last = Message(conversation_id=conv.id, role="assistant", content=b, model=model, input_mode="voice")
                db.add(last)
                await db.flush()
            conv.last_message_at = last.created_at
            await db.commit()
        return u


async def run_live_session(ws: WebSocket, user: User, vs: VoiceSession, provider: LLMProvider) -> None:
    s = get_settings()
    send_lock = asyncio.Lock()

    async def send_json(obj: dict):
        async with send_lock:
            await ws.send_text(json.dumps(obj, ensure_ascii=False))

    voice = VOICE_BY_ID[vs.voice_id]
    system = voice_system_prompt(user, vs.language)
    inbox: asyncio.Queue[bytes] = asyncio.Queue(maxsize=60)
    ended = asyncio.Event()
    paused = False
    handle: str | None = None
    turn = _Turn(user.id, vs.conversation_id)
    t0 = time.monotonic()
    remaining = max(0, s.quota_voice_seconds - 0)  # refined below by ticket check

    async def reader():
        nonlocal paused
        try:
            while not ended.is_set():
                msg = await ws.receive()
                if msg["type"] == "websocket.disconnect":
                    break
                if msg.get("bytes") is not None:
                    if paused:
                        continue
                    if inbox.full():
                        inbox.get_nowait()  # drop oldest rather than build latency
                    inbox.put_nowait(msg["bytes"])
                elif msg.get("text"):
                    try:
                        ctl = json.loads(msg["text"]).get("type")
                    except (ValueError, AttributeError):
                        continue
                    if ctl == "pause":
                        paused = True
                        await send_json({"type": "state", "state": "paused"})
                    elif ctl == "resume":
                        paused = False
                        await send_json({"type": "state", "state": "listening"})
                    elif ctl == "end":
                        break
        except (WebSocketDisconnect, RuntimeError):
            pass
        finally:
            ended.set()

    async def watchdog():
        used_before = await _used_seconds(user.id)
        while not ended.is_set():
            await asyncio.sleep(2)
            elapsed = time.monotonic() - t0
            if elapsed > s.voice_max_session_seconds or used_before + elapsed > s.quota_voice_seconds:
                await send_json({"type": "limit", "message": "Voice time limit reached for now."})
                ended.set()

    async def one_connection() -> str:
        """Returns 'reconnect' or 'done'."""
        nonlocal handle
        async with provider.open_live(system_prompt=system, provider_voice=voice.provider_voice, resume_handle=handle) as live:
            await send_json({"type": "state", "state": "listening"})

            async def sender():
                while True:
                    await live.send_audio(await inbox.get())

            async def receiver() -> str:
                nonlocal handle
                speaking = False
                async for ev in live.events():
                    if ev.kind == "audio":
                        if not speaking:
                            speaking = True
                            await send_json({"type": "state", "state": "speaking"})
                        async with send_lock:
                            await ws.send_bytes(ev.data)
                    elif ev.kind in ("input_text", "output_text"):
                        role = "user" if ev.kind == "input_text" else "assistant"
                        if role == "user":
                            turn.user_text += ev.data
                        else:
                            turn.bot_text += ev.data
                        await send_json({"type": "transcript", "role": role, "text": ev.data})
                    elif ev.kind == "interrupted":
                        speaking = False
                        await send_json({"type": "interrupted"})  # client must flush its playback queue NOW
                        await send_json({"type": "state", "state": "listening"})
                    elif ev.kind == "turn_complete":
                        speaking = False
                        utext = await turn.persist(send_json, provider.model)
                        if utext and not check_message(utext, vs.language).allowed:
                            v = check_message(utext, vs.language)
                            if v.action == "support":
                                await send_json({"type": "support", "message": v.message})
                        await send_json({"type": "state", "state": "paused" if paused else "listening"})
                    elif ev.kind == "resumption":
                        handle = ev.data
                    elif ev.kind == "go_away":
                        return "reconnect"
                return "done"

            tasks = {asyncio.create_task(sender()), asyncio.create_task(receiver()), asyncio.create_task(ended.wait())}
            done, pending = await asyncio.wait(tasks, return_when=asyncio.FIRST_COMPLETED)
            for t in pending:
                t.cancel()
            await asyncio.gather(*pending, return_exceptions=True)
            for t in done:
                if t.exception():
                    raise t.exception()
                if t.result() == "reconnect":
                    return "reconnect"
            return "done"

    reader_t, watch_t = asyncio.create_task(reader()), asyncio.create_task(watchdog())
    try:
        attempts = go_aways = 0
        while not ended.is_set():
            try:
                outcome = await one_connection()
            except ProviderError as exc:
                attempts += 1
                if handle and attempts <= MAX_RECONNECTS and exc.kind == "unavailable":
                    logger.warning("voice reconnect %s/%s", attempts, MAX_RECONNECTS)
                    await send_json({"type": "state", "state": "reconnecting"})
                    await asyncio.sleep(0.5)
                    continue
                code = "ai_quota" if exc.kind == "quota" else "voice_unavailable"
                await send_json({"type": "error", "code": code,
                                 "message": "Voice is busy right now. Please try again in a moment." if exc.kind == "quota"
                                 else "I lost the voice connection. Please try again."})
                break
            if outcome == "done":
                break
            go_aways += 1
            if go_aways > MAX_GO_AWAYS:
                await send_json({"type": "limit", "message": "This voice session has reached its length limit."})
                break
            await send_json({"type": "state", "state": "reconnecting"})  # go_away: resume with saved handle
    finally:
        ended.set()
        for t in (reader_t, watch_t):
            t.cancel()
        await asyncio.gather(reader_t, watch_t, return_exceptions=True)
        try:
            await turn.persist(send_json, provider.model)
        except Exception:  # noqa: BLE001
            logger.exception("voice final persist failed")
        secs = int(time.monotonic() - t0)
        async with get_sessionmaker()() as db:
            row = (await db.execute(select(VoiceSession).where(VoiceSession.id == vs.id))).scalar_one_or_none()
            if row:
                row.ended_at, row.seconds, row.conversation_id = datetime.now(timezone.utc), secs, turn.conv_id
                await db.commit()
            await usage.consume(db, user.id, "voice", secs, 10**9)
        try:
            await send_json({"type": "ended", "seconds": secs, "conversation_id": str(turn.conv_id) if turn.conv_id else None})
            await ws.close()
        except Exception:  # noqa: BLE001
            pass


async def _used_seconds(user_id) -> int:
    async with get_sessionmaker()() as db:
        return await usage.used(db, user_id, "voice")


# ---------- Read Aloud (TTS) with a small in-memory LRU cache ----------
_CACHE: OrderedDict[str, bytes] = OrderedDict()
_CACHE_MAX_BYTES = 40 * 1024 * 1024


def cache_get(key: str) -> bytes | None:
    if key in _CACHE:
        _CACHE.move_to_end(key)
        return _CACHE[key]
    return None


def cache_put(key: str, data: bytes) -> None:
    _CACHE[key] = data
    while sum(len(v) for v in _CACHE.values()) > _CACHE_MAX_BYTES and len(_CACHE) > 1:
        _CACHE.popitem(last=False)


def cache_clear() -> None:
    _CACHE.clear()
