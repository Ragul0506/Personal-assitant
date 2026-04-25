from datetime import datetime
from typing import Any, Literal
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, status
from postgrest.exceptions import APIError
from starlette.concurrency import run_in_threadpool
from supabase import Client

from app.core.security import get_current_user
from app.db.supabase_client import get_supabase_client
from app.schemas.todo import TodoCreate, TodoResponse, TodoUpdate

router = APIRouter(prefix="/todos", tags=["todos"])
TODO_COLUMNS = "id,title,description,due_date,priority,completed,project_id,created_at"
TodoPriority = Literal["low", "medium", "high"]


async def _execute(query: Any) -> Any:
    try:
        return await run_in_threadpool(query.execute)
    except APIError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=getattr(exc, "message", "Supabase request failed"),
        ) from exc


def _first_row(response: Any) -> dict[str, Any] | None:
    if not response.data:
        return None
    if isinstance(response.data, list):
        return response.data[0] if response.data else None
    return response.data


def _serialize_payload(payload: dict[str, Any]) -> dict[str, Any]:
    serialized: dict[str, Any] = {}
    for key, value in payload.items():
        if isinstance(value, UUID):
            serialized[key] = str(value)
        elif isinstance(value, datetime):
            serialized[key] = value.isoformat()
        else:
            serialized[key] = value
    return serialized


async def _verify_project_owner(
    supabase: Client,
    project_id: UUID,
    user_id: str,
) -> None:
    response = await _execute(
        supabase.table("projects")
        .select("id")
        .eq("id", str(project_id))
        .eq("user_id", user_id)
        .limit(1)
    )
    if _first_row(response) is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Project not found",
        )


async def _get_owned_todo(
    supabase: Client,
    todo_id: UUID,
    user_id: str,
) -> dict[str, Any]:
    response = await _execute(
        supabase.table("todos")
        .select(TODO_COLUMNS)
        .eq("id", str(todo_id))
        .eq("user_id", user_id)
        .limit(1)
    )
    todo = _first_row(response)
    if todo is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Todo not found",
        )
    return todo


@router.post("/", response_model=TodoResponse, status_code=status.HTTP_201_CREATED)
async def create_todo(
    payload: TodoCreate,
    current_user: dict[str, Any] = Depends(get_current_user),
    supabase: Client = Depends(get_supabase_client),
) -> dict[str, Any]:
    user_id = current_user["id"]
    if payload.project_id is not None:
        await _verify_project_owner(supabase, payload.project_id, user_id)

    insert_payload = payload.model_dump(exclude_none=True)
    insert_payload["user_id"] = user_id
    if "priority" not in insert_payload:
        insert_payload["priority"] = "medium"

    response = await _execute(
        supabase.table("todos")
        .insert(_serialize_payload(insert_payload))
        .select(TODO_COLUMNS)
    )
    todo = _first_row(response)
    if todo is None:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Todo was not created",
        )
    return todo


@router.get("/", response_model=list[TodoResponse])
async def list_todos(
    project_id: UUID | None = Query(default=None),
    completed: bool | None = Query(default=None),
    priority: TodoPriority | None = Query(default=None),
    current_user: dict[str, Any] = Depends(get_current_user),
    supabase: Client = Depends(get_supabase_client),
) -> list[dict[str, Any]]:
    query = (
        supabase.table("todos")
        .select(TODO_COLUMNS)
        .eq("user_id", current_user["id"])
    )
    if project_id is not None:
        query = query.eq("project_id", str(project_id))
    if completed is not None:
        query = query.eq("completed", completed)
    if priority is not None:
        query = query.eq("priority", priority)

    response = await _execute(query.order("due_date", desc=False))
    return response.data or []


@router.get("/{todo_id}", response_model=TodoResponse)
async def get_todo(
    todo_id: UUID,
    current_user: dict[str, Any] = Depends(get_current_user),
    supabase: Client = Depends(get_supabase_client),
) -> dict[str, Any]:
    return await _get_owned_todo(supabase, todo_id, current_user["id"])


@router.put("/{todo_id}", response_model=TodoResponse)
async def update_todo(
    todo_id: UUID,
    payload: TodoUpdate,
    current_user: dict[str, Any] = Depends(get_current_user),
    supabase: Client = Depends(get_supabase_client),
) -> dict[str, Any]:
    user_id = current_user["id"]
    await _get_owned_todo(supabase, todo_id, user_id)

    update_payload = payload.model_dump(exclude_unset=True)
    if not update_payload:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="No fields provided for update",
        )

    project_id = update_payload.get("project_id")
    if project_id is not None:
        await _verify_project_owner(supabase, project_id, user_id)

    response = await _execute(
        supabase.table("todos")
        .update(_serialize_payload(update_payload))
        .eq("id", str(todo_id))
        .eq("user_id", user_id)
        .select(TODO_COLUMNS)
    )
    todo = _first_row(response)
    if todo is None:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Todo was not updated",
        )
    return todo


@router.delete("/{todo_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_todo(
    todo_id: UUID,
    current_user: dict[str, Any] = Depends(get_current_user),
    supabase: Client = Depends(get_supabase_client),
) -> None:
    await _get_owned_todo(supabase, todo_id, current_user["id"])
    response = await _execute(
        supabase.table("todos")
        .delete()
        .eq("id", str(todo_id))
        .eq("user_id", current_user["id"])
        .select("id")
    )
    if _first_row(response) is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Todo not found",
        )


@router.patch("/{todo_id}/toggle", response_model=TodoResponse)
async def toggle_todo(
    todo_id: UUID,
    current_user: dict[str, Any] = Depends(get_current_user),
    supabase: Client = Depends(get_supabase_client),
) -> dict[str, Any]:
    todo = await _get_owned_todo(supabase, todo_id, current_user["id"])
    response = await _execute(
        supabase.table("todos")
        .update({"completed": not bool(todo["completed"])})
        .eq("id", str(todo_id))
        .eq("user_id", current_user["id"])
        .select(TODO_COLUMNS)
    )
    updated_todo = _first_row(response)
    if updated_todo is None:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Todo was not toggled",
        )
    return updated_todo
