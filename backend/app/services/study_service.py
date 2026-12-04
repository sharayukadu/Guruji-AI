"""Study Material: private library + RAG indexing. Every query is scoped by user_id (ownership)."""
import asyncio
import re
import uuid

from fastapi import UploadFile
from sqlalchemy import delete, func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.catalog import BOARDS
from app.core.config import get_settings
from app.core.errors import AppError, not_found
from app.models import Conversation, MaterialChunk, StudyMaterial, User
from app.rag import embeddings
from app.rag.chunking import chunk_material
from app.rag.extract import PAGE_SEP, PdfText, clean_text, extract_pdf
from app.schemas.study import MaterialDetail, MaterialSummary


def _like(q: str) -> str:
    return "%" + q.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%"


async def get_owned(db: AsyncSession, user: User, material_id: uuid.UUID) -> StudyMaterial:
    m = (await db.execute(select(StudyMaterial).where(StudyMaterial.id == material_id, StudyMaterial.user_id == user.id))).scalar_one_or_none()
    if m is None:
        raise not_found("Study material not found.", "material_not_found")  # 404, never reveal other users' ids
    return m


def _preview(m: StudyMaterial) -> str:
    src = m.pasted_text or (m.pdf_text or "").replace(PAGE_SEP, " ")
    return " ".join(src.split())[:180]


def summary(m: StudyMaterial) -> MaterialSummary:
    return MaterialSummary(id=m.id, board=m.board, class_level=m.class_level, subject=m.subject, chapter=m.chapter,
                           source_type=m.source_type, pdf_filename=m.pdf_filename, pdf_page_count=m.pdf_page_count,
                           char_count=m.char_count, chunk_count=m.chunk_count, preview=_preview(m),
                           created_at=m.created_at, updated_at=m.updated_at)


def detail(m: StudyMaterial) -> MaterialDetail:
    return MaterialDetail(**summary(m).model_dump(), text=m.pasted_text,
                          pdf_pages=(m.pdf_text or "").split(PAGE_SEP) if m.pdf_text else [])


async def list_materials(db: AsyncSession, user: User, q: str | None, board: str | None, class_level: int | None,
                         subject: str | None, limit: int, offset: int):
    cond = [StudyMaterial.user_id == user.id]
    if board:
        cond.append(StudyMaterial.board == board)
    if class_level:
        cond.append(StudyMaterial.class_level == class_level)
    if subject:
        cond.append(func.lower(StudyMaterial.subject) == subject.strip().lower())
    if q and q.strip():
        pat = _like(q.strip())
        cond.append(or_(*[c.ilike(pat, escape="\\") for c in (StudyMaterial.chapter, StudyMaterial.subject, StudyMaterial.pdf_filename,
                                                            StudyMaterial.pasted_text, StudyMaterial.pdf_text)]))
    total = (await db.execute(select(func.count()).select_from(StudyMaterial).where(*cond))).scalar_one()
    rows = list((await db.execute(select(StudyMaterial).where(*cond).order_by(StudyMaterial.updated_at.desc()).limit(limit).offset(offset))).scalars())
    return rows, total


# ---------- validation + indexing ----------
def _validate_meta(board: str, class_level: int, subject: str, chapter: str) -> tuple[str, int, str, str]:
    board = board.strip()
    if board not in BOARDS:
        raise AppError(422, "validation_error", "Please choose a valid board.")
    if not 1 <= class_level <= 12:
        raise AppError(422, "validation_error", "Please choose a class from 1 to 12.")
    subject, chapter = " ".join(subject.split()), " ".join(chapter.split())
    if not subject or len(subject) > 80:
        raise AppError(422, "validation_error", "Please choose or enter a subject (up to 80 characters).")
    if not chapter or len(chapter) > 160:
        raise AppError(422, "validation_error", "Please enter the chapter or topic name (up to 160 characters).")
    return board, class_level, subject, chapter


async def read_pdf_upload(pdf: UploadFile) -> tuple[PdfText, str, int]:
    s = get_settings()
    limit = s.study_max_pdf_mb * 1024 * 1024
    data = await pdf.read(limit + 1)
    if len(data) > limit:
        raise AppError(413, "pdf_too_large", f"This PDF is larger than {s.study_max_pdf_mb} MB. Upload a smaller file or a shorter chapter.")
    if not data:
        raise AppError(422, "pdf_invalid", "The PDF file is empty.")
    text = await asyncio.to_thread(extract_pdf, data, s.study_max_pdf_pages)
    name = re.sub(r"[\x00-\x1f\\/]", "", pdf.filename or "document.pdf").strip()[-200:] or "document.pdf"
    return text, name, len(data)


def _effective_sources(pasted: str | None, pdf_pages: list[str] | None) -> tuple[str | None, list[str]]:
    s = get_settings()
    pasted = clean_text(pasted) if pasted else ""
    pages = pdf_pages or []
    pdf_chars = sum(len(p) for p in pages)
    if not pasted and not pages:
        raise AppError(422, "content_required", "Paste some study content or upload a PDF (or both).")
    if pasted and len(pasted) < s.study_min_chars and not pages:
        raise AppError(422, "content_too_short", f"The pasted text is too short to learn from (at least {s.study_min_chars} characters).")
    if pages and pdf_chars < s.study_min_chars:
        raise AppError(422, "pdf_no_text", "We couldn't find any readable text in this PDF. Scanned or image-only PDFs aren't supported yet - paste the text instead.")
    if pasted and 0 < len(pasted) < s.study_min_chars:
        pasted = ""  # a stray few characters next to a real PDF is ignored rather than rejected
    if len(pasted) + pdf_chars > s.study_max_chars:
        raise AppError(413, "content_too_large", f"This material is too long ({len(pasted) + pdf_chars:,} characters; the limit is {s.study_max_chars:,}). Split it into chapters.")
    return (pasted or None), pages


def _build_chunks(pasted: str | None, pages: list[str]):
    chunks = chunk_material(pasted or "", pages)
    return chunks, [embeddings.embed(c.text) for c in chunks]


async def _index(db: AsyncSession, user: User, m: StudyMaterial, pasted: str | None, pages: list[str]) -> None:
    chunks, vectors = await asyncio.to_thread(_build_chunks, pasted, pages)
    if not chunks:
        raise AppError(422, "content_too_short", "There isn't enough text to learn from.")
    await db.execute(delete(MaterialChunk).where(MaterialChunk.material_id == m.id, MaterialChunk.user_id == user.id))
    for c, v in zip(chunks, vectors):
        db.add(MaterialChunk(material_id=m.id, user_id=user.id, idx=c.index, source=c.source, page_start=c.page_start,
                             page_end=c.page_end, content=c.text, embedding=v))
    m.pasted_text = pasted
    m.pdf_text = PAGE_SEP.join(pages) if pages else None
    m.char_count = len(pasted or "") + sum(len(p) for p in pages)
    m.chunk_count = len(chunks)
    m.embed_model = embeddings.NAME


async def create_material(db: AsyncSession, user: User, *, board: str, class_level: int, subject: str, chapter: str,
                          text: str | None, pdf: UploadFile | None) -> StudyMaterial:
    board, class_level, subject, chapter = _validate_meta(board, class_level, subject, chapter)
    count = (await db.execute(select(func.count()).select_from(StudyMaterial).where(StudyMaterial.user_id == user.id))).scalar_one()
    if count >= get_settings().study_max_materials:
        raise AppError(409, "library_full", f"Your library is full ({get_settings().study_max_materials} materials). Delete one to add another.")
    pdf_text, fname, pages_n = None, None, None
    if pdf is not None and pdf.filename:
        pdf_text, fname, _ = await read_pdf_upload(pdf)
    pasted, pages = _effective_sources(text, pdf_text.pages if pdf_text else None)
    m = StudyMaterial(user_id=user.id, board=board, class_level=class_level, subject=subject, chapter=chapter,
                      pdf_filename=fname if pages else None, pdf_page_count=pdf_text.page_count if pages and pdf_text else None,
                      char_count=0, chunk_count=0, embed_model=embeddings.NAME)
    db.add(m)
    await db.flush()
    await _index(db, user, m, pasted, pages)
    await db.commit()
    await db.refresh(m)
    return m


async def update_material(db: AsyncSession, user: User, material_id: uuid.UUID, *, board: str, class_level: int, subject: str,
                          chapter: str, text: str | None, pdf: UploadFile | None, remove_pdf: bool) -> StudyMaterial:
    m = await get_owned(db, user, material_id)
    board, class_level, subject, chapter = _validate_meta(board, class_level, subject, chapter)
    new_pdf = None
    if pdf is not None and pdf.filename:
        new_pdf = await read_pdf_upload(pdf)
    cur_pages = (m.pdf_text or "").split(PAGE_SEP) if m.pdf_text else []
    if new_pdf:
        pages, fname, pcount = new_pdf[0].pages, new_pdf[1], new_pdf[0].page_count
    elif remove_pdf:
        pages, fname, pcount = [], None, None
    else:
        pages, fname, pcount = cur_pages, m.pdf_filename, m.pdf_page_count
    pasted, pages = _effective_sources(text, pages)  # PUT is a full replace of the pasted text (the saved PDF is kept unless replaced/removed)
    changed = (pasted or None) != (m.pasted_text or None) or pages != cur_pages or m.embed_model != embeddings.NAME
    m.board, m.class_level, m.subject, m.chapter = board, class_level, subject, chapter
    m.pdf_filename, m.pdf_page_count = (fname, pcount) if pages else (None, None)
    if changed:
        await _index(db, user, m, pasted, pages)
    await db.commit()
    await db.refresh(m)
    return m


async def delete_material(db: AsyncSession, user: User, material_id: uuid.UUID) -> None:
    m = await get_owned(db, user, material_id)
    await db.delete(m)  # chunks and this material's Q&A chats go with it (FK ON DELETE CASCADE)
    await db.commit()


# ---------- Q&A threads ----------
async def create_thread(db: AsyncSession, user: User, material_id: uuid.UUID) -> Conversation:
    m = await get_owned(db, user, material_id)
    c = Conversation(user_id=user.id, material_id=m.id, title="New chat")
    db.add(c)
    await db.commit()
    return c


async def list_threads(db: AsyncSession, user: User, material_id: uuid.UUID) -> list[Conversation]:
    m = await get_owned(db, user, material_id)
    return list((await db.execute(select(Conversation).where(Conversation.user_id == user.id, Conversation.material_id == m.id)
                                  .order_by(Conversation.last_message_at.desc()).limit(50))).scalars())


# ---------- retrieval for chat ----------
async def load_candidates(db: AsyncSession, user_id: uuid.UUID, material_id: uuid.UUID):
    from app.rag.retrieval import Candidate
    rows = (await db.execute(select(MaterialChunk).where(MaterialChunk.material_id == material_id, MaterialChunk.user_id == user_id)
                             .order_by(MaterialChunk.idx))).scalars()
    return [Candidate(r.idx, r.content, r.page_start, r.page_end, list(r.embedding)) for r in rows]
