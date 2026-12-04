import hashlib
import uuid
from datetime import datetime, timezone
from app.catalog import VOICE_BY_ID
from fastapi import APIRouter, Depends, File, Form, Response, UploadFile, WebSocket
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import ai_rate_limit, get_current_user
from app.catalog import LANGUAGES, VOICES
from app.core import security
from app.core.config import get_settings
from app.core.errors import AppError, bad_request, not_found, unavailable
from app.db.session import get_db, get_sessionmaker
from app.models import Conversation, User, VoiceSession
from app.providers.base import LLMProvider, ProviderError
from app.providers.registry import get_provider
from app.schemas.voice import TicketRequest, TicketResponse, TranscribeOut, TTSRequest, VoiceOut
from app.services import usage, voice_service

router = APIRouter(prefix="/voice", tags=["voice"])
MAX_AUDIO_BYTES = 5 * 1024 * 1024


def _vo(v) -> VoiceOut:
    return VoiceOut(id=v.id, name=v.name, language=v.language, description=v.description)


def _lang(user: User, requested: str | None) -> str:
    return requested or (user.settings.response_language if user.settings else "en")

@router.get("/voices", response_model=list[VoiceOut])
async def voices():
    return [_vo(v) for v in VOICES]


@router.post("/ticket", response_model=TicketResponse)
async def ticket(req: TicketRequest, user: User = Depends(ai_rate_limit), db: AsyncSession = Depends(get_db),
                 provider: LLMProvider = Depends(get_provider)):
    """Browsers can't send auth headers on WebSockets, so exchange the access token for a 60-second, single-use ticket."""
    s = get_settings()
    if await usage.used(db, user.id, "voice") >= s.quota_voice_seconds:
        raise AppError(429, "daily_limit", "You've used today's voice time. Please try again tomorrow.")
    if req.conversation_id:
        ok = (await db.execute(select(Conversation.id).where(Conversation.id == req.conversation_id, Conversation.user_id == user.id))).first()
        if not ok:
            raise not_found("Conversation not found.", "conversation_not_found")
    lang = _lang(user, req.language)
    voice = voice_service.voice_for(user, lang)
    vs = VoiceSession(user_id=user.id, conversation_id=req.conversation_id, language=lang, voice_id=voice.id)
    db.add(vs)
    await db.commit()
    return TicketResponse(ticket=security.create_voice_ticket(user.id, vs.id), ws_path="/api/v1/voice/live", expires_in=60,
                          language=lang, voice=_vo(voice), max_session_seconds=s.voice_max_session_seconds,
                          audio={"input": "pcm_s16le_16000_mono", "output": "pcm_s16le_24000_mono"})


@router.websocket("/live")
async def live(ws: WebSocket, ticket: str = ""):
    s = get_settings()
    origin = ws.headers.get("origin")
    if origin and origin not in s.cors_origin_list:  # CORS doesn't protect WebSockets - check Origin ourselves
        await ws.close(code=4403)
        return
    claims = security.decode_token(ticket, "voice")
    if not claims:
        await ws.close(code=4401)
        return
    async with get_sessionmaker()() as db:
        vs = (await db.execute(select(VoiceSession).where(VoiceSession.id == uuid.UUID(claims["sid"]),
                                                          VoiceSession.user_id == uuid.UUID(claims["sub"])))).scalar_one_or_none()
        if vs is None or vs.started_at is not None:  # unknown or already used => single-use
            await ws.close(code=4401)
            return
        vs.started_at = datetime.now(timezone.utc)
        user = (await db.execute(select(User).where(User.id == vs.user_id))).unique().scalar_one()
        await db.commit()
    try:
        resolver = ws.app.dependency_overrides.get(get_provider, get_provider)
        provider = resolver()
    except AppError:
        await ws.accept()
        await ws.send_json({"type": "error", "code": "ai_not_configured", "message": "Voice is not configured on the server."})
        await ws.close()
        return
    await ws.accept()
    await voice_service.run_live_session(ws, user, vs, provider)


@router.post("/tts")
async def tts(req: TTSRequest, user: User = Depends(ai_rate_limit), db: AsyncSession = Depends(get_db),
              provider: LLMProvider = Depends(get_provider)):
    """Read Aloud for normal text replies. Returns audio/wav. Speaking speed is applied by the player (playbackRate)."""
    lang = _lang(user, req.language)

    if req.voice:
        voice = VOICE_BY_ID.get(req.voice)
        if voice is None or voice.language != lang:
            raise bad_request("That voice isn't available for this language.", "invalid_voice")
    else:
        voice = voice_service.voice_for(user, lang)

    key = hashlib.sha256(f"{voice.id}|{req.text}".encode()).hexdigest()
    audio = voice_service.cache_get(key)
    if audio is None:
        await usage.consume(db, user.id, "tts", 1, get_settings().quota_tts_calls)
        try:
            audio = await provider.synthesize(req.text, voice.provider_voice)
        except ProviderError as exc:
            await usage.refund(db, user.id, "tts")
            raise unavailable("Read aloud is busy right now. Please try again.", "tts_unavailable") if exc.kind != "unsupported" \
                else AppError(501, "tts_unsupported", "Read aloud isn't available with the current AI provider.")
        voice_service.cache_put(key, audio)
    return Response(content=audio, media_type="audio/wav", headers={"Cache-Control": "private, max-age=3600"})


@router.post("/transcribe", response_model=TranscribeOut)
async def transcribe(file: UploadFile = File(...), language: str | None = Form(default=None), user: User = Depends(ai_rate_limit),
                     db: AsyncSession = Depends(get_db), provider: LLMProvider = Depends(get_provider)):
    """Voice-typing fallback for browsers without speech recognition. The user edits the text before sending."""
    lang = language or _lang(user, None)
    if lang not in LANGUAGES:
        raise bad_request("language must be en, hi or mr.", "invalid_language")
    mime = (file.content_type or "").split(";")[0]
    if not mime.startswith("audio/"):
        raise bad_request("Please upload an audio file.", "invalid_audio")
    data = await file.read(MAX_AUDIO_BYTES + 1)
    if len(data) > MAX_AUDIO_BYTES:
        raise AppError(413, "audio_too_large", "That recording is too long. Please keep it under about a minute.")
    if not data:
        raise bad_request("The recording was empty.", "invalid_audio")
    await usage.consume(db, user.id, "stt", 1, get_settings().quota_tts_calls)
    try:
        text = await provider.transcribe(data, mime, lang)
    except ProviderError as exc:
        await usage.refund(db, user.id, "stt")
        raise unavailable("Voice typing is busy right now. Please try again.", "stt_unavailable") if exc.kind != "unsupported" \
            else AppError(501, "stt_unsupported", "Voice typing isn't available with the current AI provider.")
    return TranscribeOut(text=text)
