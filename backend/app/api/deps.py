import uuid

from fastapi import Depends, Request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core import rate_limit, security
from app.core.config import get_settings
from app.core.errors import forbidden, unauthorized
from app.db.session import get_db
from app.models import User

_bearer = HTTPBearer(auto_error=False)


async def get_current_user(creds: HTTPAuthorizationCredentials | None = Depends(_bearer),
                           db: AsyncSession = Depends(get_db)) -> User:
    if creds is None:
        raise unauthorized()
    claims = security.decode_token(creds.credentials, "access")
    if not claims:
        raise unauthorized("Your session has expired. Please log in again.", "token_expired")
    user = (await db.execute(select(User).where(User.id == uuid.UUID(claims["sub"])))).unique().scalar_one_or_none()
    if user is None:
        raise unauthorized("Account not found.", "account_not_found")
    return user


def require_roles(*roles: str):
    async def dep(user: User = Depends(get_current_user)) -> User:
        if user.role not in roles:
            raise forbidden()
        return user
    return dep


async def auth_rate_limit(request: Request) -> None:
    rate_limit.check(f"auth:{rate_limit.client_ip(request)}", get_settings().auth_rate_limit_per_minute)


async def ai_rate_limit(user: User = Depends(get_current_user)) -> User:
    rate_limit.check(f"ai:{user.id}", get_settings().ai_rate_limit_per_minute)
    return user
