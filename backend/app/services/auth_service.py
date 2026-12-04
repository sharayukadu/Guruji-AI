import uuid
from datetime import datetime, timedelta, timezone

from fastapi import Response
from sqlalchemy import delete, func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core import security
from app.core.config import get_settings
from app.core.errors import AppError, conflict, unauthorized
from app.models import RefreshToken, StudentProfile, TeacherProfile, User, UserSettings
from app.schemas.auth import AuthResponse, LoginRequest, SignupRequest, UserOut

COOKIE_PATH = "/api/v1/auth"
_DUMMY_HASH = security.hash_password("dummy-password-for-timing-1")


def user_out(u: User) -> UserOut:
    return UserOut(id=u.id, role=u.role, avatar=u.role, name=u.name, nickname=u.nickname, email=u.email,
                   phone=u.phone, student=u.student, teacher=u.teacher)


def _set_cookie(response: Response, token: str) -> None:
    s = get_settings()
    response.set_cookie(s.refresh_cookie_name, token, max_age=s.refresh_token_days * 86400, httponly=True,
                        secure=s.cookie_secure, samesite=s.cookie_samesite, path=COOKIE_PATH)


def clear_cookie(response: Response) -> None:
    response.delete_cookie(get_settings().refresh_cookie_name, path=COOKIE_PATH)


async def _issue(db: AsyncSession, user: User, response: Response, family: uuid.UUID | None = None) -> AuthResponse:
    s = get_settings()
    raw = security.new_refresh_token()
    db.add(RefreshToken(user_id=user.id, family_id=family or uuid.uuid4(), token_hash=security.hash_refresh_token(raw),
                        expires_at=datetime.now(timezone.utc) + timedelta(days=s.refresh_token_days)))
    await db.commit()
    _set_cookie(response, raw)
    return AuthResponse(access_token=security.create_access_token(user.id, user.role),
                        expires_in=s.access_token_minutes * 60, user=user_out(user))


async def signup(db: AsyncSession, data: SignupRequest, response: Response) -> AuthResponse:
    s = get_settings()
    user = User(role=data.role, email=data.email.lower(), name=data.name, nickname=data.nickname, phone=data.phone,
                password_hash=security.hash_password(data.password), consent_accepted_at=datetime.now(timezone.utc),
                consent_version=s.consent_version)
    user.settings = UserSettings(response_language=data.response_language or "en")
    user.student = user.teacher = None  # mark both relationships as loaded (no lazy IO in async)
    if data.role == "student":
        user.student = StudentProfile(board=data.board, class_level=data.class_level, medium=data.medium,
                                      preferred_subjects=data.preferred_subjects or [],
                                      learning_preferences=data.learning_preferences)
    elif data.role == "teacher":
        user.teacher = TeacherProfile(board=data.board, teaching_classes=data.teaching_classes or [])
    db.add(user)
    try:
        await db.flush()
    except IntegrityError:
        await db.rollback()
        raise conflict("An account with this email, role and name already exists. Try logging in.", "account_exists")
    return await _issue(db, user, response)


async def login(db: AsyncSession, data: LoginRequest, response: Response) -> AuthResponse:
    q = select(User).where(func.lower(User.email) == data.email.lower(), User.role == data.role)
    if data.account_id:
        q = q.where(User.id == data.account_id)
    candidates = list((await db.execute(q)).unique().scalars())
    matches = [u for u in candidates if security.verify_password(data.password, u.password_hash)]
    if not candidates:
        security.verify_password(data.password, _DUMMY_HASH)  # equalise timing
    if not matches:
        raise unauthorized("Incorrect email, password or role.", "invalid_credentials")
    if len(matches) > 1:
        raise AppError(409, "multiple_accounts", "Several accounts use this email. Please choose yours.",
                       [{"id": str(u.id), "name": u.name, "nickname": u.nickname} for u in matches])
    return await _issue(db, matches[0], response)


async def refresh(db: AsyncSession, raw: str | None, response: Response) -> AuthResponse:
    if not raw:
        raise unauthorized("Session expired. Please log in again.", "session_expired")
    row = (await db.execute(select(RefreshToken).where(RefreshToken.token_hash == security.hash_refresh_token(raw)))).scalar_one_or_none()
    now = datetime.now(timezone.utc)
    if row is None or row.expires_at < now:
        clear_cookie(response)
        raise unauthorized("Session expired. Please log in again.", "session_expired")
    if row.revoked_at is not None:
        # Reuse of a rotated token => likely theft: kill the whole family.
        await db.execute(delete(RefreshToken).where(RefreshToken.family_id == row.family_id))
        await db.commit()
        clear_cookie(response)
        raise unauthorized("Session expired. Please log in again.", "session_expired")
    user = (await db.execute(select(User).where(User.id == row.user_id))).unique().scalar_one_or_none()
    if user is None:
        raise unauthorized("Session expired. Please log in again.", "session_expired")
    row.revoked_at = now
    return await _issue(db, user, response, family=row.family_id)


async def logout(db: AsyncSession, raw: str | None, response: Response) -> None:
    if raw:
        await db.execute(delete(RefreshToken).where(RefreshToken.family_id.in_(
            select(RefreshToken.family_id).where(RefreshToken.token_hash == security.hash_refresh_token(raw)))))
        await db.commit()
    clear_cookie(response)
