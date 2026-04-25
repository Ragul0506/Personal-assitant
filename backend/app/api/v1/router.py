from fastapi import APIRouter

from app.api.v1.chat import router as chat_router
from app.api.v1.documents import router as documents_router
from app.api.v1.images import router as images_router
from app.api.v1.journal import router as journal_router
from app.api.v1.projects import router as projects_router
from app.api.v1.settings import router as settings_router
from app.api.v1.tags import router as tags_router
from app.api.v1.todos import router as todos_router

api_router = APIRouter()
api_router.include_router(chat_router)
api_router.include_router(documents_router)
api_router.include_router(images_router)
api_router.include_router(journal_router)
api_router.include_router(projects_router)
api_router.include_router(settings_router)
api_router.include_router(tags_router)
api_router.include_router(todos_router)


@api_router.get("/health", tags=["health"])
async def api_health_check() -> dict[str, str]:
    return {"status": "ok"}
