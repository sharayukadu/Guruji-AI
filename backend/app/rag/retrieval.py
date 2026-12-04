"""Retrieve the most relevant chunks of ONE material (the caller guarantees ownership)."""
import math
from dataclasses import dataclass

from app.rag.embeddings import META_WORDS, content_tokens, cosine, embed, tokenize

WHOLE_DOC_CHARS = 9000   # small materials are sent in full
TOP_K = 6
MIN_K = 2


@dataclass
class Candidate:
    index: int
    text: str
    page_start: int | None
    page_end: int | None
    embedding: list[float]


@dataclass
class Retrieval:
    passages: list[Candidate]
    mode: str            # "whole" | "spread" | "ranked" | "none"
    best_overlap: float  # 0..1 IDF-weighted share of the question's key words found in the best passage
    best_cosine: float


def _script(text: str) -> str:
    dev = sum(1 for ch in text if "ऀ" <= ch <= "ॿ")
    letters = sum(1 for ch in text if ch.isalpha()) or 1
    return "deva" if dev / letters > 0.3 else "latin"


def same_script(a: str, b: str) -> bool:
    return _script(a) == _script(b)


def _spread(cands: list[Candidate], k: int) -> list[Candidate]:
    if len(cands) <= k:
        return cands
    step = (len(cands) - 1) / (k - 1)
    return [cands[round(i * step)] for i in range(k)]


def retrieve(query: str, cands: list[Candidate], total_chars: int, fallback_query: str | None = None) -> Retrieval:
    if not cands:
        return Retrieval([], "none", 0.0, 0.0)
    cands = sorted(cands, key=lambda c: c.index)
    if total_chars <= WHOLE_DOC_CHARS:
        return Retrieval(cands, "whole", 1.0, 1.0)

    q_tokens = [t for t in content_tokens(query) if t not in META_WORDS]
    if len(q_tokens) < 2 and fallback_query:  # short follow-up ("why?", "explain more"): borrow the earlier question
        query = f"{fallback_query} {query}"
        q_tokens = [t for t in content_tokens(query) if t not in META_WORDS]
    if not q_tokens:  # "summarise this chapter": cover the whole material evenly
        return Retrieval(_spread(cands, TOP_K), "spread", 1.0, 1.0)

    # IDF over this material's chunks
    docs = [set(tokenize(c.text)) for c in cands]
    n = len(cands)
    idf = {t: math.log(1 + (n - sum(1 for d in docs if t in d) + 0.5) / (sum(1 for d in docs if t in d) + 0.5)) for t in set(q_tokens)}
    total_idf = sum(idf.values()) or 1.0
    qv = embed(query)
    scored = []
    for c, d in zip(cands, docs):
        overlap = sum(idf[t] for t in set(q_tokens) if t in d) / total_idf
        cos = max(0.0, cosine(qv, c.embedding))
        scored.append((0.6 * overlap + 0.4 * min(1.0, cos * 2.0), overlap, cos, c))
    scored.sort(key=lambda x: x[0], reverse=True)
    best = scored[0][0]
    top = [x for x in scored[:TOP_K] if x[0] >= 0.4 * best]  # drop clearly weaker matches to keep the context focused
    if len(top) < MIN_K:
        top = scored[:MIN_K]
    picked = sorted((s[3] for s in top), key=lambda c: c.index)
    return Retrieval(picked, "ranked", max(s[1] for s in scored), max(s[2] for s in scored))


def clearly_not_covered(r: Retrieval, query: str, sample_text: str) -> bool:
    """True only when it is safe to answer "not in your material" without calling the AI:
    a ranked search, the question's key words appear NOWHERE in the material, similarity is negligible,
    and question and material use the same script (so a Hindi question about English notes is never cut short)."""
    return r.mode == "ranked" and r.best_overlap == 0.0 and r.best_cosine < 0.12 and same_script(query, sample_text)
