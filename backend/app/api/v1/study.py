import uuid
from typing import Annotated

from fastapi import APIRouter, Depends, File, Form, Query, Response, UploadFile
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_user
from app.db.session import get_db
from app.models import User
from app.schemas.chat import ConversationOut
from app.schemas.study import MaterialDetail, MaterialList
from app.services import study_service as svc

router = APIRouter(prefix="/study", tags=["study"])


@router.get("/materials", response_model=MaterialList)
async def list_materials(q: str | None = Query(default=None, max_length=100), board: str | None = Query(default=None, max_length=40),
                         class_level: int | None = Query(default=None, ge=1, le=12), subject: str | None = Query(default=None, max_length=80),
                         limit: int = Query(default=50, ge=1, le=100), offset: int = Query(default=0, ge=0),
                         user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    rows, total = await svc.list_materials(db, user, q, board, class_level, subject, limit, offset)
    return MaterialList(items=[svc.summary(m) for m in rows], total=total)


@router.post("/materials", response_model=MaterialDetail, status_code=201)
async def create_material(board: Annotated[str, Form(max_length=40)], class_level: Annotated[int, Form(ge=1, le=12)],
                          subject: Annotated[str, Form(max_length=120)], chapter: Annotated[str, Form(max_length=200)],
                          text: Annotated[str | None, Form(max_length=500_000)] = None, pdf: UploadFile | None = File(default=None),
                          user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    """multipart/form-data. At least one of `text` / `pdf` is required (both are allowed)."""
    m = await svc.create_material(db, user, board=board, class_level=class_level, subject=subject, chapter=chapter, text=text, pdf=pdf)
    return svc.detail(m)


@router.get("/materials/{material_id}", response_model=MaterialDetail)
async def get_material(material_id: uuid.UUID, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    return svc.detail(await svc.get_owned(db, user, material_id))


@router.put("/materials/{material_id}", response_model=MaterialDetail)
async def update_material(material_id: uuid.UUID, board: Annotated[str, Form(max_length=40)], class_level: Annotated[int, Form(ge=1, le=12)],
                          subject: Annotated[str, Form(max_length=120)], chapter: Annotated[str, Form(max_length=200)],
                          text: Annotated[str | None, Form(max_length=500_000)] = None, remove_pdf: Annotated[bool, Form()] = False,
                          pdf: UploadFile | None = File(default=None),
                          user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    """Full update (multipart). `text` replaces the pasted text (empty = none). The saved PDF is kept unless a new `pdf` is sent or `remove_pdf=true`."""
    m = await svc.update_material(db, user, material_id, board=board, class_level=class_level, subject=subject, chapter=chapter,
                                  text=text, pdf=pdf, remove_pdf=remove_pdf)
    return svc.detail(m)


@router.delete("/materials/{material_id}", status_code=204)
async def delete_material(material_id: uuid.UUID, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    await svc.delete_material(db, user, material_id)
    return Response(status_code=204)


@router.post("/materials/{material_id}/chats", response_model=ConversationOut, status_code=201)
async def new_thread(material_id: uuid.UUID, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    """Start a Q&A thread about this material. Send messages with the normal POST /chats/{id}/messages (SSE)."""
    return await svc.create_thread(db, user, material_id)


@router.get("/materials/{material_id}/chats", response_model=list[ConversationOut])
async def threads(material_id: uuid.UUID, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    return await svc.list_threads(db, user, material_id)
