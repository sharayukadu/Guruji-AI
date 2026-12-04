import json
import logging
import uuid
from collections.abc import AsyncIterator
from datetime import datetime

from sqlalchemy import delete, desc, exists, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.core.errors import AppError, bad_request, not_found
from app.db.session import get_sessionmaker
from app.models import Conversation, Message, StudyMaterial, User
from app.prompts.builder import build_chat_prompt, material_block
from app.providers.base import ChatMessage, LLMProvider, ProviderError
from app.safety.guard import check_message
from app.services import usage

logger = logging.getLogger(__name__)


# ---------- conversations (every query is scoped by user_id => ownership) ----------
async def get_owned(db: AsyncSession, user: User, conv_id: uuid.UUID) -> Conversation:
    c = (await db.execute(select(Conversation).where(Conversation.id == conv_id, Conversation.user_id == user.id))).scalar_one_or_none()
    if c is None:
        raise not_found("Conversation not found.", "conversation_not_found")  # 404 (not 403) - don't reveal existence
    return c


def _like(q: str) -> str:
    return "%" + q.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%"


async def list_conversations(db: AsyncSession, user: User, q: str | None, limit: int, before: datetime | None):
    stmt = select(Conversation).where(Conversation.user_id == user.id, Conversation.material_id.is_(None))  # Study Material Q&A lives on its own page
    if q and q.strip():
        pat = _like(q.strip())
        stmt = stmt.where(or_(Conversation.title.ilike(pat, escape="\\"),
                              exists().where(Message.conversation_id == Conversation.id, Message.content.ilike(pat, escape="\\"))))
    if before:
        stmt = stmt.where(Conversation.last_message_at < before)
    rows = list((await db.execute(stmt.order_by(desc(Conversation.last_message_at)).limit(limit + 1))).scalars())
    nxt = rows[limit - 1].last_message_at if len(rows) > limit else None
    return rows[:limit], nxt


async def create_conversation(db: AsyncSession, user: User, title: str | None) -> Conversation:
    c = Conversation(user_id=user.id, title=(title or "New chat").strip() or "New chat")
    db.add(c)
    await db.commit()
    return c


async def get_detail(db: AsyncSession, user: User, conv_id: uuid.UUID):
    c = await get_owned(db, user, conv_id)
    msgs = list((await db.execute(select(Message).where(Message.conversation_id == c.id).order_by(Message.created_at))).scalars())
    return c, msgs


async def rename(db: AsyncSession, user: User, conv_id: uuid.UUID, title: str) -> Conversation:
    c = await get_owned(db, user, conv_id)
    c.title = title  # ONLY the title changes: id, messages, timestamps of messages untouched
    await db.commit()
    return c


async def delete_conversation(db: AsyncSession, user: User, conv_id: uuid.UUID) -> None:
    c = await get_owned(db, user, conv_id)
    await db.execute(delete(Message).where(Message.conversation_id == c.id))
    await db.delete(c)
    await db.commit()


async def set_feedback(db: AsyncSession, user: User, conv_id: uuid.UUID, msg_id: uuid.UUID, value: int, note: str | None) -> Message:
    c = await get_owned(db, user, conv_id)
    m = (await db.execute(select(Message).where(Message.id == msg_id, Message.conversation_id == c.id))).scalar_one_or_none()
    if m is None:
        raise not_found("Message not found.", "message_not_found")
    if m.role != "assistant":
        raise bad_request("Feedback can only be given on Guruji's replies.", "feedback_not_allowed")
    m.feedback, m.feedback_note = value, note
    await db.commit()
    return m


# ---------- messaging ----------
def make_title(text: str) -> str:
    t = " ".join(text.split())
    return t if len(t) <= 50 else t[:49].rstrip() + "…"


def _sse(event: str, data: dict) -> str:
    return f"event: {event}\ndata: {json.dumps(data, ensure_ascii=False)}\n\n"


async def _history(db: AsyncSession, conv_id: uuid.UUID) -> list[ChatMessage]:
    n = get_settings().chat_history_messages
    rows = list((await db.execute(select(Message).where(Message.conversation_id == conv_id)
                                  .order_by(desc(Message.created_at)).limit(n))).scalars())
    return [ChatMessage(m.role, m.content) for m in reversed(rows)]


async def prepare_user_turn(db: AsyncSession, user: User, conv: Conversation, content: str, mode: str) -> Message:
    """Quota check + persist the user's message. Runs BEFORE streaming so failures are normal HTTP errors."""
    await usage.consume(db, user.id, "chat", 1, get_settings().quota_chat_messages)
    first = (await db.execute(select(Message.id).where(Message.conversation_id == conv.id).limit(1))).first() is None
    m = Message(conversation_id=conv.id, role="user", content=content, input_mode=mode)
    db.add(m)
    if first and conv.title == "New chat":
        conv.title = make_title(content)
    await db.flush()
    conv.last_message_at = m.created_at
    await db.commit()
    return m


async def stream_assistant_reply(user_id: uuid.UUID, conv_id: uuid.UUID, user_msg_id: uuid.UUID | None,
                                 provider: LLMProvider) -> AsyncIterator[str]:
    """SSE generator. Uses its OWN db session (the request-scoped one may be closed once streaming starts)."""
    async with get_sessionmaker()() as db:
        user = (await db.execute(select(User).where(User.id == user_id))).unique().scalar_one()
        history = await _history(db, conv_id)
        last_user = next((m.content for m in reversed(history) if m.role == "user"), "")
        lang = user.settings.response_language if user.settings else "en"
        if user_msg_id:
            yield _sse("user_message", {"id": str(user_msg_id)})

        verdict = check_message(last_user, lang)
        text, model = "", None
        system = None
        if verdict.allowed:
            conv0 = (await db.execute(select(Conversation).where(Conversation.id == conv_id))).scalar_one()
            if conv0.material_id:
                system, shortcut = await _material_system(db, user, conv0.material_id, history, last_user)
                if shortcut:
                    text = shortcut
                    await usage.refund(db, user_id, "chat")  # answered locally, no AI call was made
        if not verdict.allowed:
            text = verdict.message
            yield _sse("delta", {"text": text})
        elif text:
            yield _sse("delta", {"text": text})
        else:
            try:
                async for piece in provider.stream(system or build_chat_prompt(user), history):
                    text += piece
                    yield _sse("delta", {"text": piece})
                model = provider.model
            except ProviderError as exc:
                logger.warning("chat stream failed kind=%s", exc.kind)
                await usage.refund(db, user_id, "chat")
                msg = ("Guruji is very busy right now (AI quota reached). Please try again in a little while."
                       if exc.kind == "quota" else "I couldn't answer just now. Please try again.")
                yield _sse("error", {"code": "ai_unavailable" if exc.kind != "quota" else "ai_quota", "message": msg})
                return
        reply = Message(conversation_id=conv_id, role="assistant", content=text, model=model)
        db.add(reply)
        await db.flush()
        conv = (await db.execute(select(Conversation).where(Conversation.id == conv_id))).scalar_one()
        conv.last_message_at = reply.created_at
        await db.commit()
        yield _sse("done", {"message_id": str(reply.id), "safety": verdict.reason or None})


_NOT_COVERED = {
    "en": "This isn't covered in your saved material, so I can't answer it from there. Try asking in different words, or add more content to this chapter.",
    "hi": "यह आपकी सहेजी हुई सामग्री में नहीं है, इसलिए मैं इसका उत्तर वहाँ से नहीं दे सकता। कृपया दूसरे शब्दों में पूछें, या इस अध्याय में और सामग्री जोड़ें।",
    "mr": "हे तुमच्या सेव्ह केलेल्या साहित्यात नाही, त्यामुळे मी त्यातून उत्तर देऊ शकत नाही. कृपया वेगळ्या शब्दांत विचारा, किंवा या धड्यात अधिक मजकूर जोडा.",
}


async def _material_system(db: AsyncSession, user: User, material_id: uuid.UUID, history: list[ChatMessage],
                           last_user: str) -> tuple[str, str | None]:
    """Retrieve passages from THIS user's material and build the grounded prompt.
    Returns (system_prompt, local_answer). local_answer is set only when the question's key words appear nowhere in the material."""
    from app.rag import retrieval
    from app.services import study_service
    m = (await db.execute(select(StudyMaterial).where(StudyMaterial.id == material_id, StudyMaterial.user_id == user.id))).scalar_one_or_none()
    if m is None:  # defensive: cascade normally removes the thread with the material
        return build_chat_prompt(user), None
    cands = await study_service.load_candidates(db, user.id, m.id)
    prev = [h.content for h in history if h.role == "user"][:-1]
    r = retrieval.retrieve(last_user, cands, m.char_count, fallback_query=prev[-1] if prev else None)
    if retrieval.clearly_not_covered(r, last_user, " ".join(c.text for c in cands[:3])):
        lang = user.settings.response_language if user.settings else "en"
        return build_chat_prompt(user), _NOT_COVERED.get(lang, _NOT_COVERED["en"])
    passages = []
    for c in r.passages:
        label = "pasted text" if c.page_start is None else (f"page {c.page_start}" if c.page_start == c.page_end else f"pages {c.page_start}-{c.page_end}")
        passages.append((label, c.text))
    weak = r.mode == "ranked" and r.best_overlap < 0.34
    block = material_block(m.chapter, m.subject, m.board, m.class_level, passages, weak)
    return build_chat_prompt(user, material=block), None


async def prepare_regenerate(db: AsyncSession, user: User, conv: Conversation, msg_id: uuid.UUID) -> None:
    last = (await db.execute(
        select(Message)
        .where(Message.conversation_id == conv.id)
        .order_by(desc(Message.created_at))
        .limit(1)
    )).scalar_one_or_none()

    if last is None or last.id != msg_id:
        raise AppError(409, "not_last_reply", "Only Guruji's most recent reply can be regenerated.")

    await usage.consume(db, user.id, "chat", 1, get_settings().quota_chat_messages)

    if last.role == "assistant":
        await db.delete(last)

    await db.commit()
