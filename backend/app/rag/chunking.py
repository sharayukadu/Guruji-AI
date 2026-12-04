"""Sentence-aware chunking with a little overlap. Page numbers are kept for PDF chunks."""
import re
from dataclasses import dataclass

TARGET = 900      # characters per chunk (about 150 words)
HARD_MAX = 1300   # a single over-long "sentence" is split on words beyond this
OVERLAP = 150
MIN_CHUNK = 25

_SENT = re.compile(r"(?<=[.!?।॥?])\s+")


@dataclass
class Chunk:
    index: int
    text: str
    source: str            # "text" | "pdf"
    page_start: int | None
    page_end: int | None


def _units(text: str, source: str, page: int | None):
    """Yield (sentence, source, page) with paragraph breaks treated as sentence breaks."""
    for para in re.split(r"\n\s*\n", text):
        para = " ".join(para.split())  # single newlines inside a paragraph are just line wraps
        if not para:
            continue
        for s in _SENT.split(para):
            s = s.strip()
            while len(s) > HARD_MAX:  # pathological: no punctuation
                cut = s.rfind(" ", 0, TARGET)
                cut = cut if cut > 200 else TARGET
                yield s[:cut].strip(), source, page
                s = s[cut:].strip()
            if s:
                yield s, source, page


def chunk_material(pasted: str, pdf_pages: list[str]) -> list[Chunk]:
    """Pasted text first, then PDF pages; a chunk never mixes the two sources."""
    chunks: list[Chunk] = []

    def pack(units):
        buf: list[tuple[str, int | None]] = []
        size = 0
        source = units[0][1] if units else "text"

        def flush():
            nonlocal buf, size
            if not buf:
                return
            text = " ".join(s for s, _ in buf).strip()
            pages = [p for _, p in buf if p is not None]
            chunks.append(Chunk(len(chunks), text, source, min(pages) if pages else None, max(pages) if pages else None))
            tail, tsize = [], 0
            for s, p in reversed(buf):  # carry the last sentence(s) forward as overlap
                if tsize + len(s) > OVERLAP:
                    break
                tail.insert(0, (s, p))
                tsize += len(s) + 1
            buf, size = tail, tsize

        for s, _, p in units:
            if size + len(s) > TARGET and buf and size > OVERLAP:
                flush()
            buf.append((s, p))
            size += len(s) + 1
        if buf and (not chunks or any(len(s) for s, _ in buf)):
            # final remainder: skip if it is only overlap already contained in the previous chunk
            text = " ".join(s for s, _ in buf)
            if not chunks or chunks[-1].source != source or text not in chunks[-1].text:
                flush()

    if pasted.strip():
        pack(list(_units(pasted, "text", None)))
    pdf_units: list[tuple[str, str, int | None]] = []
    for i, page in enumerate(pdf_pages, start=1):
        if page.strip():
            pdf_units.extend(_units(page, "pdf", i))
    if pdf_units:
        pack(pdf_units)
    kept = [c for c in chunks if len(c.text) >= MIN_CHUNK] or chunks
    for i, c in enumerate(kept):
        c.index = i
    return kept
