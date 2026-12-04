import uuid
from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict


class MaterialSummary(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: uuid.UUID
    board: str
    class_level: int
    subject: str
    chapter: str
    source_type: Literal["text", "pdf", "both"]
    pdf_filename: str | None
    pdf_page_count: int | None
    char_count: int
    chunk_count: int
    preview: str
    created_at: datetime
    updated_at: datetime


class MaterialDetail(MaterialSummary):
    text: str | None            # the pasted text
    pdf_pages: list[str]        # extracted text per PDF page (empty list when no PDF)


class MaterialList(BaseModel):
    items: list[MaterialSummary]
    total: int
