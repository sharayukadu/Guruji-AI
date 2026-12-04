"""Local, deterministic embeddings: no model download, no network, no cost.

A signed feature-hashing embedding over word unigrams, word bigrams and character trigrams
(works for English, Hindi and Marathi because tokenisation is Unicode-aware). It captures
lexical/morphological similarity, NOT deep semantics or cross-language meaning; retrieval therefore
also uses an IDF-weighted keyword score (see retrieval.py). The Embedder interface lets a neural
model (e.g. a sentence-transformers or fastembed model) be swapped in later: bump `name`, and
existing materials can be re-embedded with `scripts/reindex_materials.py` logic (`embed` over stored chunk text).
"""
import math
import re
import unicodedata
import zlib
from collections import Counter

DIM = 384
NAME = "hash-v1-384"

_WORD = re.compile(r"\w+", re.UNICODE)
STOPWORDS = frozenset("""
a an the and or but if then else of in on at to for from by with without about into over under as is are was were be been being
am do does did done have has had having it its this that these those there here he she they we you i me my our your their his her
what which who whom whose when where why how can could should would will shall may might must not no yes so than too very just
also any all some each more most other such only own same both few many much please tell give explain say said
का की के को से में पर है हैं था थे थी और या कि यह वह एक भी तो ही नहीं क्या कौन कैसे कब कहाँ जो इस उस के लिए
चा ची चे ला ना ने ते हे आहे आहेत होते होता आणि किंवा की हा ही हे तो ती ते काय कोण कसे केव्हा कुठे जे या त्या
""".split())

# words that describe the *request*, not the content ("summarise this chapter")
META_WORDS = frozenset("""
chapter topic material materials notes note summary summarize summarise summarized overview main key points point important
questions question quiz test practice lesson text content saved study explain explanation describe simple simply easy easily
short brief briefly detail details example examples understand learn teach
""".split())


def _stem(w: str) -> str:
    if w.isascii() and len(w) > 4:
        for suf in ("ing", "ed", "es", "s"):
            if w.endswith(suf) and len(w) - len(suf) >= 3:
                return w[: -len(suf)]
    return w


def tokenize(text: str) -> list[str]:
    return [_stem(w) for w in _WORD.findall(unicodedata.normalize("NFC", text).lower()) if not w.isdigit() or len(w) > 1]


def content_tokens(text: str) -> list[str]:
    """Tokens that carry meaning for matching (no stop-words)."""
    return [t for t in tokenize(text) if t not in STOPWORDS and len(t) > 1]


def _h(s: str) -> int:
    return zlib.crc32(s.encode("utf-8"))


def embed(text: str) -> list[float]:
    toks = tokenize(text)
    words = [t for t in toks if t not in STOPWORDS and len(t) > 1]
    feats: Counter[str] = Counter()
    for w in words:
        feats["u:" + w] += 1.0
        if len(w) >= 4:
            p = f"^{w}$"
            for i in range(len(p) - 2):
                feats["c:" + p[i:i + 3]] += 0.25
    for a, b in zip(words, words[1:]):
        feats[f"b:{a} {b}"] += 0.6
    v = [0.0] * DIM
    for f, c in feats.items():
        h = _h(f)
        v[h % DIM] += (1.0 if (h >> 20) & 1 else -1.0) * (1.0 + math.log(c) if c >= 1 else c)
    n = math.sqrt(sum(x * x for x in v))
    return [round(x / n, 6) for x in v] if n else v


def cosine(a: list[float], b: list[float]) -> float:
    return sum(x * y for x, y in zip(a, b))
