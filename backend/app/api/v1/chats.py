import uuid
from datetime import datetime

from fastapi import APIRouter, Depends, Query, Response
from fastapi.responses import StreamingResponse
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import ai_rate_limit, get_current_user
from app.db.session import get_db
from app.models import User
from app.providers.base import LLMProvider
from app.providers.registry import get_provider
from app.schemas.chat import (ConversationCreate, ConversationDetail, ConversationList, ConversationOut, ConversationRename,
                              FeedbackIn, MessageCreate, MessageOut)
from app.services import chat_service as svc

router = APIRouter(prefix="/chats", tags=["chats"])
_SSE_HEADERS = {"Cache-Control": "no-cache", "X-Accel-Buffering": "no"}


@router.get("", response_model=ConversationList)
async def list_chats(q: str | None = Query(default=None, max_length=100), limit: int = Query(default=30, ge=1, le=100),
                     before: datetime | None = None, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    items, nxt = await svc.list_conversations(db, user, q, limit, before)
    return ConversationList(items=items, next_cursor=nxt)


@router.post("", response_model=ConversationOut, status_code=201)
async def create_chat(data: ConversationCreate | None = None, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    return await svc.create_conversation(db, user, data.title if data else None)


@router.get("/{chat_id}", response_model=ConversationDetail)
async def get_chat(chat_id: uuid.UUID, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    c, msgs = await svc.get_detail(db, user, chat_id)
    return ConversationDetail(id=c.id, title=c.title, created_at=c.created_at, last_message_at=c.last_message_at,
                              messages=[MessageOut.model_validate(m) for m in msgs])


@router.patch("/{chat_id}", response_model=ConversationOut)
async def rename_chat(chat_id: uuid.UUID, data: ConversationRename, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    return await svc.rename(db, user, chat_id, data.title)


@router.delete("/{chat_id}", status_code=204)
async def delete_chat(chat_id: uuid.UUID, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    await svc.delete_conversation(db, user, chat_id)
    return Response(status_code=204)


@router.post("/{chat_id}/messages")
async def send_message(chat_id: uuid.UUID, data: MessageCreate, user: User = Depends(ai_rate_limit),
                       db: AsyncSession = Depends(get_db), provider: LLMProvider = Depends(get_provider)):
    """Server-Sent Events: user_message -> delta* -> done | error."""
    conv = await svc.get_owned(db, user, chat_id)
    m = await svc.prepare_user_turn(db, user, conv, data.content, data.input_mode)
    return StreamingResponse(svc.stream_assistant_reply(user.id, conv.id, m.id, provider),
                             media_type="text/event-stream", headers=_SSE_HEADERS)


@router.post("/{chat_id}/messages/{message_id}/regenerate")
async def regenerate(chat_id: uuid.UUID, message_id: uuid.UUID, user: User = Depends(ai_rate_limit),
                     db: AsyncSession = Depends(get_db), provider: LLMProvider = Depends(get_provider)):
    conv = await svc.get_owned(db, user, chat_id)
    await svc.prepare_regenerate(db, user, conv, message_id)
    return StreamingResponse(svc.stream_assistant_reply(user.id, conv.id, None, provider),
                             media_type="text/event-stream", headers=_SSE_HEADERS)


@router.put("/{chat_id}/messages/{message_id}/feedback", response_model=MessageOut)
async def feedback(chat_id: uuid.UUID, message_id: uuid.UUID, data: FeedbackIn, user: User = Depends(get_current_user),
                   db: AsyncSession = Depends(get_db)):
    return await svc.set_feedback(db, user, chat_id, message_id, data.value, data.note)
