from fastapi import APIRouter, Cookie, Depends, Response
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import auth_rate_limit, get_current_user
from app.core.config import get_settings
from app.db.session import get_db
from app.models import User
from app.schemas.auth import AuthResponse, LoginRequest, SignupRequest, UserOut
from app.services import auth_service

router = APIRouter(prefix="/auth", tags=["auth"])
_COOKIE = get_settings().refresh_cookie_name


@router.post("/signup", response_model=AuthResponse, status_code=201, dependencies=[Depends(auth_rate_limit)])
async def signup(data: SignupRequest, response: Response, db: AsyncSession = Depends(get_db)):
    return await auth_service.signup(db, data, response)


@router.post("/login", response_model=AuthResponse, dependencies=[Depends(auth_rate_limit)])
async def login(data: LoginRequest, response: Response, db: AsyncSession = Depends(get_db)):
    return await auth_service.login(db, data, response)


@router.post("/refresh", response_model=AuthResponse, dependencies=[Depends(auth_rate_limit)])
async def refresh(response: Response, db: AsyncSession = Depends(get_db),
                  guruji_refresh: str | None = Cookie(default=None)):
    return await auth_service.refresh(db, guruji_refresh, response)


@router.post("/logout", status_code=204)
async def logout(db: AsyncSession = Depends(get_db), guruji_refresh: str | None = Cookie(default=None)):
    response = Response(status_code=204)
    await auth_service.logout(db, guruji_refresh, response)
    return response


@router.get("/me", response_model=UserOut)
async def me(user: User = Depends(get_current_user)):
    return auth_service.user_out(user)
