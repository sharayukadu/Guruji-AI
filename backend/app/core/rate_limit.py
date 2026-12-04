"""Small in-process sliding-window limiter. (Single worker; move to Redis if you scale out.)"""
import time
from collections import defaultdict, deque

from fastapi import Request

from app.core.errors import too_many

_hits: dict[str, deque[float]] = defaultdict(deque)


def check(key: str, limit: int, window: float = 60.0) -> None:
    now = time.monotonic()
    q = _hits[key]
    while q and now - q[0] > window:
        q.popleft()
    if len(q) >= limit:
        raise too_many()
    q.append(now)


def reset() -> None:
    _hits.clear()


def client_ip(request: Request) -> str:
    return request.client.host if request.client else "unknown"
