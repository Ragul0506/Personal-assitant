from typing import Any
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status
from postgrest.exceptions import APIError
from starlette.concurrency import run_in_threadpool
from supabase import Client

from app.core.security import get_current_user
from app.db.supabase_client import get_supabase_client
from app.schemas.project import ProjectCreate, ProjectResponse, ProjectUpdate

router = APIRouter(prefix="/projects", tags=["projects"])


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


async def _get_owned_project(
    supabase: Client,
    project_id: UUID,
    user_id: str,
) -> dict[str, Any]:
    response = await _execute(
        supabase.table("projects")
        .select("id,name,created_at")
        .eq("id", str(project_id))
        .eq("user_id", user_id)
        .limit(1)
    )
    project = _first_row(response)
    if project is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Project not found",
        )
    return project


@router.post("/", response_model=ProjectResponse, status_code=status.HTTP_201_CREATED)
async def create_project(
    payload: ProjectCreate,
    current_user: dict[str, Any] = Depends(get_current_user),
    supabase: Client = Depends(get_supabase_client),
) -> dict[str, Any]:
    response = await _execute(
        supabase.table("projects")
        .insert({"name": payload.name, "user_id": current_user["id"]})
        .select("id,name,created_at")
    )
    project = _first_row(response)
    if project is None:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Project was not created",
        )
    return project


@router.get("/", response_model=list[ProjectResponse])
async def list_projects(
    current_user: dict[str, Any] = Depends(get_current_user),
    supabase: Client = Depends(get_supabase_client),
) -> list[dict[str, Any]]:
    response = await _execute(
        supabase.table("projects")
        .select("id,name,created_at")
        .eq("user_id", current_user["id"])
        .order("created_at", desc=True)
    )
    return response.data or []


@router.get("/{project_id}", response_model=ProjectResponse)
async def get_project(
    project_id: UUID,
    current_user: dict[str, Any] = Depends(get_current_user),
    supabase: Client = Depends(get_supabase_client),
) -> dict[str, Any]:
    return await _get_owned_project(supabase, project_id, current_user["id"])


@router.put("/{project_id}", response_model=ProjectResponse)
async def update_project(
    project_id: UUID,
    payload: ProjectUpdate,
    current_user: dict[str, Any] = Depends(get_current_user),
    supabase: Client = Depends(get_supabase_client),
) -> dict[str, Any]:
    await _get_owned_project(supabase, project_id, current_user["id"])

    response = await _execute(
        supabase.table("projects")
        .update({"name": payload.name})
        .eq("id", str(project_id))
        .eq("user_id", current_user["id"])
        .select("id,name,created_at")
    )
    project = _first_row(response)
    if project is None:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Project was not updated",
        )
    return project


@router.delete("/{project_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_project(
    project_id: UUID,
    current_user: dict[str, Any] = Depends(get_current_user),
    supabase: Client = Depends(get_supabase_client),
) -> None:
    await _get_owned_project(supabase, project_id, current_user["id"])

    # Supabase REST calls are not a multi-table transaction. If atomic deletes
    # become required, move this cascade into a Postgres RPC function.
    await _execute(
        supabase.table("segregated_items")
        .delete()
        .eq("project_id", str(project_id))
    )
    await _execute(
        supabase.table("documents")
        .delete()
        .eq("project_id", str(project_id))
        .eq("user_id", current_user["id"])
    )
    response = await _execute(
        supabase.table("projects")
        .delete()
        .eq("id", str(project_id))
        .eq("user_id", current_user["id"])
        .select("id")
    )
    if _first_row(response) is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Project not found",
        )
