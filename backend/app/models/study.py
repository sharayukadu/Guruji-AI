import uuid
from datetime import datetime

from sqlalchemy import DateTime, ForeignKey, Index, Integer, SmallInteger, String, Text, func
from sqlalchemy.dialects.postgresql import ARRAY, REAL, UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base


class StudyMaterial(Base):
    """A user's private saved chapter/topic. Only the extracted text is stored (never the PDF file itself)."""
    __tablename__ = "study_materials"
    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    board: Mapped[str] = mapped_column(String(40), nullable=False)
    class_level: Mapped[int] = mapped_column(SmallInteger, nullable=False)
    subject: Mapped[str] = mapped_column(String(80), nullable=False)
    chapter: Mapped[str] = mapped_column(String(160), nullable=False)
    pasted_text: Mapped[str | None] = mapped_column(Text)
    pdf_text: Mapped[str | None] = mapped_column(Text)          # pages joined with "\f"
    pdf_filename: Mapped[str | None] = mapped_column(String(200))
    pdf_page_count: Mapped[int | None] = mapped_column(Integer)
    char_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    chunk_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    embed_model: Mapped[str] = mapped_column(String(40), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())
    chunks: Mapped[list["MaterialChunk"]] = relationship(cascade="all, delete-orphan", passive_deletes=True,
                                                         order_by="MaterialChunk.idx")
    __table_args__ = (
        Index("ix_study_user_updated", "user_id", "updated_at"),
        Index("ix_study_chapter_trgm", "chapter", postgresql_using="gin", postgresql_ops={"chapter": "gin_trgm_ops"}),
    )

    @property
    def source_type(self) -> str:
        return "both" if (self.pasted_text and self.pdf_text) else ("pdf" if self.pdf_text else "text")


class MaterialChunk(Base):
    __tablename__ = "material_chunks"
    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    material_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("study_materials.id", ondelete="CASCADE"), nullable=False)
    user_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False)  # isolation guard
    idx: Mapped[int] = mapped_column(Integer, nullable=False)
    source: Mapped[str] = mapped_column(String(5), nullable=False)  # text | pdf
    page_start: Mapped[int | None] = mapped_column(Integer)
    page_end: Mapped[int | None] = mapped_column(Integer)
    content: Mapped[str] = mapped_column(Text, nullable=False)
    embedding: Mapped[list[float]] = mapped_column(ARRAY(REAL), nullable=False)
    __table_args__ = (Index("ix_chunks_material_idx", "material_id", "idx"),)
