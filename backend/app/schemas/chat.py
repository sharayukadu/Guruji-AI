import uuid
from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator


class ConversationOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: uuid.UUID
    title: str
    created_at: datetime
    last_message_at: datetime


class MessageOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: uuid.UUID
    role: Literal["user", "assistant"]
    content: str
    input_mode: str
    feedback: int
    created_at: datetime


class ConversationDetail(ConversationOut):
    messages: list[MessageOut]


class ConversationList(BaseModel):
    items: list[ConversationOut]
    next_cursor: datetime | None = None


class ConversationCreate(BaseModel):
    title: str | None = Field(default=None, max_length=120)


class ConversationRename(BaseModel):
    title: str = Field(min_length=1, max_length=120)

    @field_validator("title")
    @classmethod
    def _t(cls, v):
        v = " ".join(v.split())
        if not v:
            raise ValueError("Title cannot be empty.")
        return v


class MessageCreate(BaseModel):
    content: str = Field(min_length=1, max_length=4000)
    input_mode: Literal["text", "voice"] = "text"

    @field_validator("content")
    @classmethod
    def _c(cls, v):
        v = v.strip()
        if not v:
            raise ValueError("Message cannot be empty.")
        return v


class FeedbackIn(BaseModel):
    value: Literal[-1, 0, 1]
    note: str | None = Field(default=None, max_length=500)
