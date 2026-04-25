from typing import Any, Literal
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, status
from postgrest.exceptions import APIError
from pydantic import BaseModel
from starlette.concurrency import run_in_threadpool
from supabase import Client

from app.core.security import get_current_user
from app.db.supabase_client import get_supabase_client

router = APIRouter(tags=["tags"])

TaggableType = Literal["note", "document", "diagram"]
SEGREGATED_ITEM_COLUMNS = "id,document_id,project_id,type,content,page_number,created_at"


class TagCreate(BaseModel):
    name: str


class TagAttach(BaseModel):
    tag_id: UUID


class TagResponse(BaseModel):
    id: UUID
    name: str
    created_at: str


class ItemUpdate(BaseModel):
    content: str


class VersionResponse(BaseModel):
    id: UUID
    item_id: UUID
    content: str
    timestamp: str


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


def _normalize_item_type(item_type: str) -> TaggableType:
    if item_type == "architecture_diagram":
        return "diagram"
    if item_type in {"note", "document", "diagram"}:
        return item_type  # type: ignore[return-value]
    raise HTTPException(
        status_code=status.HTTP_400_BAD_REQUEST,
        detail="Unsupported item type",
    )


async def _get_owned_tag(
    supabase: Client,
    tag_id: UUID,
    user_id: str,
) -> dict[str, Any]:
    response = await _execute(
        supabase.table("tags")
        .select("id,name,created_at")
        .eq("id", str(tag_id))
        .eq("user_id", user_id)
        .limit(1)
    )
    tag = _first_row(response)
    if tag is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Tag not found")
    return tag


async def _get_owned_item(
    supabase: Client,
    item_id: UUID,
    user_id: str,
) -> dict[str, Any]:
    response = await _execute(
        supabase.table("segregated_items")
        .select(SEGREGATED_ITEM_COLUMNS)
        .eq("id", str(item_id))
        .limit(1)
    )
    item = _first_row(response)
    if item is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Item not found")

    document_response = await _execute(
        supabase.table("documents")
        .select("id")
        .eq("id", item["document_id"])
        .eq("user_id", user_id)
        .limit(1)
    )
    if _first_row(document_response) is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Item not found")
    return item


async def save_item_version(
    supabase: Client,
    item_id: UUID,
    old_content: str,
) -> None:
    await _execute(
        supabase.table("versions")
        .insert({"item_id": str(item_id), "content": old_content})
    )


@router.post("/tags", response_model=TagResponse, status_code=status.HTTP_201_CREATED)
async def create_tag(
    payload: TagCreate,
    current_user: dict[str, Any] = Depends(get_current_user),
    supabase: Client = Depends(get_supabase_client),
) -> dict[str, Any]:
    name = payload.name.strip()
    if not name:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Tag name is required")

    response = await _execute(
        supabase.table("tags")
        .insert({"user_id": current_user["id"], "name": name})
        .select("id,name,created_at")
    )
    tag = _first_row(response)
    if tag is None:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Tag was not created",
        )
    return tag


@router.get("/tags", response_model=list[TagResponse])
async def list_tags(
    current_user: dict[str, Any] = Depends(get_current_user),
    supabase: Client = Depends(get_supabase_client),
) -> list[dict[str, Any]]:
    response = await _execute(
        supabase.table("tags")
        .select("id,name,created_at")
        .eq("user_id", current_user["id"])
        .order("name")
    )
    return response.data or []


@router.post("/items/{item_id}/tags", status_code=status.HTTP_204_NO_CONTENT)
async def attach_tag_to_item(
    item_id: UUID,
    payload: TagAttach,
    current_user: dict[str, Any] = Depends(get_current_user),
    supabase: Client = Depends(get_supabase_client),
) -> None:
    await _get_owned_tag(supabase, payload.tag_id, current_user["id"])
    item = await _get_owned_item(supabase, item_id, current_user["id"])
    item_type = _normalize_item_type(item["type"])

    await _execute(
        supabase.table("item_tags")
        .upsert(
            {
                "tag_id": str(payload.tag_id),
                "item_id": str(item_id),
                "item_type": item_type,
            },
            on_conflict="tag_id,item_id,item_type",
        )
    )


@router.delete("/items/{item_id}/tags/{tag_id}", status_code=status.HTTP_204_NO_CONTENT)
async def detach_tag_from_item(
    item_id: UUID,
    tag_id: UUID,
    current_user: dict[str, Any] = Depends(get_current_user),
    supabase: Client = Depends(get_supabase_client),
) -> None:
    await _get_owned_tag(supabase, tag_id, current_user["id"])
    await _get_owned_item(supabase, item_id, current_user["id"])

    await _execute(
        supabase.table("item_tags")
        .delete()
        .eq("tag_id", str(tag_id))
        .eq("item_id", str(item_id))
    )


@router.get("/items")
async def list_items(
    tag_id: UUID | None = Query(default=None),
    project_id: UUID | None = Query(default=None),
    type: TaggableType | None = Query(default=None),  # noqa: A002
    current_user: dict[str, Any] = Depends(get_current_user),
    supabase: Client = Depends(get_supabase_client),
) -> list[dict[str, Any]]:
    item_ids: list[str] | None = None
    if tag_id is not None:
        await _get_owned_tag(supabase, tag_id, current_user["id"])
        item_tag_query = supabase.table("item_tags").select("item_id").eq("tag_id", str(tag_id))
        if type is not None:
            item_tag_query = item_tag_query.eq("item_type", type)
        item_tag_response = await _execute(item_tag_query)
        item_ids = [row["item_id"] for row in item_tag_response.data or []]
        if not item_ids:
            return []

    item_query = supabase.table("segregated_items").select(SEGREGATED_ITEM_COLUMNS)
    if item_ids is not None:
        item_query = item_query.in_("id", item_ids)
    if project_id is not None:
        item_query = item_query.eq("project_id", str(project_id))
    if type is not None:
        item_query = item_query.eq("type", "architecture_diagram" if type == "diagram" else type)

    response = await _execute(item_query.order("created_at", desc=True))
    items = response.data or []
    owned_items = []
    for item in items:
        try:
            await _get_owned_item(supabase, UUID(item["id"]), current_user["id"])
        except HTTPException:
            continue
        owned_items.append(item)
    return owned_items


@router.delete("/items/{item_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_item(
    item_id: UUID,
    current_user: dict[str, Any] = Depends(get_current_user),
    supabase: Client = Depends(get_supabase_client),
) -> None:
    await _get_owned_item(supabase, item_id, current_user["id"])
    await _execute(
        supabase.table("segregated_items")
        .delete()
        .eq("id", str(item_id))
    )


@router.put("/items/{item_id}")
async def update_item(
    item_id: UUID,
    payload: ItemUpdate,
    current_user: dict[str, Any] = Depends(get_current_user),
    supabase: Client = Depends(get_supabase_client),
) -> dict[str, Any]:
    item = await _get_owned_item(supabase, item_id, current_user["id"])
    await save_item_version(supabase, item_id, item["content"])

    response = await _execute(
        supabase.table("segregated_items")
        .update({"content": payload.content})
        .eq("id", str(item_id))
        .select(SEGREGATED_ITEM_COLUMNS)
    )
    updated_item = _first_row(response)
    if updated_item is None:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Item was not updated",
        )
    return updated_item


@router.get("/items/{item_id}/versions", response_model=list[VersionResponse])
async def list_item_versions(
    item_id: UUID,
    current_user: dict[str, Any] = Depends(get_current_user),
    supabase: Client = Depends(get_supabase_client),
) -> list[dict[str, Any]]:
    await _get_owned_item(supabase, item_id, current_user["id"])
    response = await _execute(
        supabase.table("versions")
        .select('id,item_id,content,"timestamp"')
        .eq("item_id", str(item_id))
        .order("timestamp", desc=True)
    )
    return response.data or []


@router.post("/items/{item_id}/versions/{version_id}/revert")
async def revert_item_version(
    item_id: UUID,
    version_id: UUID,
    current_user: dict[str, Any] = Depends(get_current_user),
    supabase: Client = Depends(get_supabase_client),
) -> dict[str, Any]:
    item = await _get_owned_item(supabase, item_id, current_user["id"])
    version_response = await _execute(
        supabase.table("versions")
        .select('id,item_id,content,"timestamp"')
        .eq("id", str(version_id))
        .eq("item_id", str(item_id))
        .limit(1)
    )
    version = _first_row(version_response)
    if version is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Version not found")

    await save_item_version(supabase, item_id, item["content"])
    response = await _execute(
        supabase.table("segregated_items")
        .update({"content": version["content"]})
        .eq("id", str(item_id))
        .select(SEGREGATED_ITEM_COLUMNS)
    )
    reverted_item = _first_row(response)
    if reverted_item is None:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Item was not reverted",
        )
    return reverted_item
