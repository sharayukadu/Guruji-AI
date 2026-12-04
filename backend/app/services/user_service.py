from sqlalchemy import delete, func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.catalog import VOICE_BY_ID
from app.core import security
from app.core.errors import AppError, conflict, unauthorized
from app.models import RefreshToken, User
from app.schemas.auth import PasswordChange, ProfileUpdate, SettingsUpdate

_STUDENT_ONLY = {"class_level", "medium", "preferred_subjects", "learning_preferences"}


def _not_allowed(fields):
    return AppError(422, "field_not_allowed", f"These fields can't be set for your account type: {', '.join(sorted(fields))}.")


async def update_profile(db: AsyncSession, user: User, data: ProfileUpdate) -> User:
    sent = data.model_dump(exclude_unset=True)
    base = {k: sent.pop(k) for k in ("name", "nickname", "email", "phone") if k in sent}
    if user.role == "student":
        if "teaching_classes" in sent:
            raise _not_allowed({"teaching_classes"})
        target = user.student
    elif user.role == "teacher":
        bad = set(sent) & (_STUDENT_ONLY)
        if bad:
            raise _not_allowed(bad)
        target = user.teacher
    else:
        if sent:
            raise _not_allowed(set(sent))
        target = None
    for k, v in base.items():
        if k in ("name", "email") and not v:
            raise AppError(422, "validation_error", f"{k} cannot be empty.")
        setattr(user, k, v.lower() if k == "email" else v)
    for k, v in sent.items():
        if v is None and k in ("board", "class_level", "medium"):
            raise AppError(422, "validation_error", f"{k} cannot be empty.")
        setattr(target, k, v if v is not None else ([] if k in ("preferred_subjects", "teaching_classes") else None))
    try:
        await db.commit()
    except IntegrityError:
        await db.rollback()
        raise conflict("Another account with this email, role and name already exists.", "account_exists")
    return user


async def change_password(db: AsyncSession, user: User, data: PasswordChange) -> None:
    if not security.verify_password(data.current_password, user.password_hash):
        raise unauthorized("Current password is incorrect.", "invalid_credentials")
    user.password_hash = security.hash_password(data.new_password)
    # sign out every other session
    await db.execute(delete(RefreshToken).where(RefreshToken.user_id == user.id))
    await db.commit()


async def delete_account(db: AsyncSession, user: User, password: str) -> None:
    if not security.verify_password(password, user.password_hash):
        raise unauthorized("Password is incorrect.", "invalid_credentials")
    await db.delete(user)  # FK ON DELETE CASCADE removes chats, quizzes, tokens, etc.
    await db.commit()


async def update_settings(db: AsyncSession, user: User, data: SettingsUpdate):
    sent = data.model_dump(exclude_unset=True)
    for k, v in sent.items():
        if v is None:
            raise AppError(422, "validation_error", f"{k} cannot be empty.")
        if k.startswith("voice_"):
            voice = VOICE_BY_ID.get(v)
            if not voice or voice.language != k.removeprefix("voice_"):
                raise AppError(422, "invalid_voice", f"'{v}' is not a valid {k.removeprefix('voice_').upper()} voice.")
        setattr(user.settings, k, v)
    await db.commit()
    return user.settings
