from typing import Any
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel

from app.core.security import get_current_user
from app.services.chat import answer_question_from_knowledge

router = APIRouter(tags=["chat"])


class ChatRequest(BaseModel):
    question: str
    project_id: UUID | None = None


class ChatSource(BaseModel):
    content: str
    metadata: dict[str, Any]
    similarity: float


class ChatResponse(BaseModel):
    answer: str
    sources: list[ChatSource] = []


@router.post("/chat", response_model=ChatResponse)
async def chat(
    payload: ChatRequest,
    current_user: dict[str, Any] = Depends(get_current_user),
) -> dict[str, Any]:
    if not payload.question.strip():
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Question cannot be empty",
        )

    try:
        return await answer_question_from_knowledge(
            question=payload.question,
            user_id=current_user["id"],
            project_id=payload.project_id,
        )
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Failed to generate chat response",
        ) from exc
