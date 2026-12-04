import uuid
from typing import Literal

from pydantic import BaseModel, Field, field_validator


class VoiceOut(BaseModel):
    id: str
    name: str
    language: str
    description: str


class TicketRequest(BaseModel):
    language: Literal["en", "hi", "mr"] | None = None  # defaults to the user's response language
    conversation_id: uuid.UUID | None = None


class TicketResponse(BaseModel):
    ticket: str
    ws_path: str
    expires_in: int
    language: str
    voice: VoiceOut
    max_session_seconds: int
    audio: dict


class TTSRequest(BaseModel):
    text: str = Field(min_length=1, max_length=3000)
    language: Literal["en", "hi", "mr"] | None = None    
    voice: str | None = None

    @field_validator("text")
    @classmethod
    def _t(cls, v):
        v = v.strip()
        if not v:
            raise ValueError("Text cannot be empty.")
        return v


class TranscribeOut(BaseModel):
    text: str
