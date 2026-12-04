"""Password hashing (Argon2id), access JWTs, opaque refresh tokens, short-lived voice tickets."""
import hashlib
import secrets
import uuid
from datetime import datetime, timedelta, timezone

import jwt
from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerificationError

from app.core.config import get_settings

_ph = PasswordHasher()
ALGO = "HS256"


def hash_password(password: str) -> str:
    return _ph.hash(password)


def verify_password(password: str, hashed: str) -> bool:
    try:
        return _ph.verify(hashed, password)
    except (VerificationError, InvalidHashError):
        return False


def _encode(claims: dict, minutes: float) -> str:
    now = datetime.now(timezone.utc)
    payload = {**claims, "iat": now, "exp": now + timedelta(minutes=minutes)}
    return jwt.encode(payload, get_settings().jwt_secret, algorithm=ALGO)


def create_access_token(user_id: uuid.UUID, role: str) -> str:
    return _encode({"sub": str(user_id), "role": role, "typ": "access"}, get_settings().access_token_minutes)


def create_voice_ticket(user_id: uuid.UUID, session_id: uuid.UUID) -> str:
    return _encode({"sub": str(user_id), "sid": str(session_id), "typ": "voice"}, 1)  # 60 s


def decode_token(token: str, expected_type: str) -> dict | None:
    try:
        data = jwt.decode(token, get_settings().jwt_secret, algorithms=[ALGO])
    except jwt.PyJWTError:
        return None
    return data if data.get("typ") == expected_type else None


def new_refresh_token() -> str:
    return secrets.token_urlsafe(48)


def hash_refresh_token(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()
