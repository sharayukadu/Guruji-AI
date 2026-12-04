"""Text cleaning and PDF text extraction (pypdf, pure Python, runs locally)."""
import io
import re
import unicodedata
from dataclasses import dataclass

from app.core.errors import AppError

PAGE_SEP = "\f"  # pages are stored joined with a form-feed so page numbers survive re-chunking
_CTRL = re.compile(r"[\x00-\x08\x0b\x0e-\x1f\x7f]")


def clean_text(text: str) -> str:
    """Normalise pasted/extracted text: unicode NFC, newlines, control chars, runaway blank lines."""
    t = unicodedata.normalize("NFC", text.replace("\r\n", "\n").replace("\r", "\n").replace(PAGE_SEP, "\n\n"))
    t = _CTRL.sub("", t).replace(" ", " ")
    t = re.sub(r"[ \t]+", " ", t)
    t = re.sub(r" ?\n ?", "\n", t)
    t = re.sub(r"\n{3,}", "\n\n", t)
    return t.strip()


def _clean_pdf_page(text: str) -> str:
    t = re.sub(r"(\w)-\n(\w)", r"\1\2", text)  # re-join words hyphenated across line ends
    return clean_text(t)


@dataclass
class PdfText:
    pages: list[str]  # cleaned text per page (may contain empty strings)
    page_count: int

    @property
    def joined(self) -> str:
        return PAGE_SEP.join(self.pages)

    @property
    def chars(self) -> int:
        return sum(len(p) for p in self.pages)


def extract_pdf(data: bytes, max_pages: int) -> PdfText:
    """Raises AppError with a friendly message for anything that is not a readable text PDF."""
    if not data.startswith(b"%PDF-") and b"%PDF-" not in data[:1024]:
        raise AppError(422, "pdf_invalid", "That file is not a PDF. Please upload a .pdf file.")
    try:
        from pypdf import PdfReader
        from pypdf.errors import PyPdfError
    except ImportError as exc:  # pragma: no cover - dependency is pinned
        raise AppError(500, "pdf_unavailable", "PDF reading is not available on this server.") from exc
    try:
        reader = PdfReader(io.BytesIO(data), strict=False)
        if reader.is_encrypted:
            try:
                ok = reader.decrypt("")
            except Exception:  # noqa: BLE001
                ok = 0
            if not ok:
                raise AppError(422, "pdf_encrypted", "This PDF is password-protected. Remove the password and upload it again.")
        n = len(reader.pages)
        if n > max_pages:
            raise AppError(422, "pdf_too_many_pages", f"This PDF has {n} pages; the limit is {max_pages}. Upload a shorter chapter.")
        pages: list[str] = []
        for page in reader.pages:
            try:
                pages.append(_clean_pdf_page(page.extract_text() or ""))
            except Exception:  # noqa: BLE001 - one bad page must not lose the rest
                pages.append("")
    except AppError:
        raise
    except (PyPdfError, ValueError, KeyError, TypeError, AttributeError, RecursionError, OSError) as exc:
        raise AppError(422, "pdf_unreadable", "We couldn't read this PDF. It may be damaged. Try saving it again or paste the text instead.") from exc
    return PdfText(pages=pages, page_count=n)
