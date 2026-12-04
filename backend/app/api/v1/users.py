from fastapi import APIRouter, Depends, Response
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_user
from app.catalog import BOARDS, DIFFICULTIES, LANGUAGES, MEDIUMS, SUBJECTS, VOICES
from app.db.session import get_db
from app.models import User
from app.schemas.auth import AccountDelete, PasswordChange, ProfileUpdate, SettingsOut, SettingsUpdate, UserOut
from app.services import auth_service, user_service

router = APIRouter(tags=["users"])


@router.get("/users/me", response_model=UserOut)
async def get_profile(user: User = Depends(get_current_user)):
    return auth_service.user_out(user)


@router.patch("/users/me", response_model=UserOut)
async def update_profile(data: ProfileUpdate, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    return auth_service.user_out(await user_service.update_profile(db, user, data))


@router.post("/users/me/password", status_code=204)
async def change_password(data: PasswordChange, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    await user_service.change_password(db, user, data)
    return Response(status_code=204)


@router.delete("/users/me", status_code=204)
async def delete_account(data: AccountDelete, user: User = Depends(get_current_user),
                         db: AsyncSession = Depends(get_db)):
    await user_service.delete_account(db, user, data.password)
    response = Response(status_code=204)
    auth_service.clear_cookie(response)
    return response


@router.get("/settings", response_model=SettingsOut)
async def get_settings_(user: User = Depends(get_current_user)):
    return user.settings


@router.patch("/settings", response_model=SettingsOut)
async def update_settings(data: SettingsUpdate, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    return await user_service.update_settings(db, user, data)


@router.get("/meta/options", tags=["meta"])
async def options():
    return {
        "boards": BOARDS, "mediums": MEDIUMS, "classes": list(range(1, 13)), "languages": LANGUAGES,
        "difficulties": DIFFICULTIES, "subjects": SUBJECTS, "roles": ["student", "teacher", "parent"],
        "voices": [{"id": v.id, "name": v.name, "language": v.language, "description": v.description} for v in VOICES],
    }
