import uuid

from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import ai_rate_limit, get_current_user
from app.db.session import get_db
from app.models import User
from app.providers.base import LLMProvider
from app.providers.registry import get_provider
from app.schemas.activity import ActivityRequest, PracticeOut, QuizOut, QuizResult, QuizSubmit
from app.services import activity_service as svc

# Deliberately NO role restriction: Students, Teachers and Parents share the exact same endpoints.
router = APIRouter(tags=["practice-quiz"])


@router.post("/practice", response_model=PracticeOut, status_code=201)
async def create_practice(req: ActivityRequest, user: User = Depends(ai_rate_limit), db: AsyncSession = Depends(get_db),
                          provider: LLMProvider = Depends(get_provider)):
    return await svc.create_practice(db, user, req, provider)


@router.post("/quizzes", response_model=QuizOut, status_code=201)
async def create_quiz(req: ActivityRequest, user: User = Depends(ai_rate_limit), db: AsyncSession = Depends(get_db),
                      provider: LLMProvider = Depends(get_provider)):
    return await svc.create_quiz(db, user, req, provider)


@router.get("/quizzes/{quiz_id}", response_model=QuizOut)
async def get_quiz(quiz_id: uuid.UUID, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    return await svc.get_quiz(db, user, quiz_id)


@router.post("/quizzes/{quiz_id}/submit", response_model=QuizResult)
async def submit_quiz(quiz_id: uuid.UUID, data: QuizSubmit, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    return await svc.submit_quiz(db, user, quiz_id, data)


@router.get("/quizzes/{quiz_id}/result", response_model=QuizResult)
async def quiz_result(quiz_id: uuid.UUID, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    return await svc.get_result(db, user, quiz_id)
