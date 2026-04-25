from pathlib import PurePath
from typing import Any
from uuid import UUID, uuid4

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile, status
from postgrest.exceptions import APIError
from pydantic import BaseModel
from starlette.concurrency import run_in_threadpool
from supabase import Client

from app.core.security import get_current_user
from app.db.supabase_client import get_supabase_client

router = APIRouter(prefix="/images", tags=["images"])

ALLOWED_IMAGE_TYPES = {
    "image/png": "png",
    "image/jpeg": "jpg",
    "image/webp": "webp",
}
IMAGE_COLUMNS = "id,user_id,project_id,storage_path,filename,uploaded_at"


class ImageResponse(BaseModel):
    id: UUID
    user_id: UUID
    project_id: UUID | None = None
    storage_path: str
    filename: str
    uploaded_at: str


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


def _safe_filename(filename: str | None, content_type: str | None) -> str:
    extension = ALLOWED_IMAGE_TYPES.get(content_type or "", "img")
    if not filename:
        return f"upload.{extension}"

    name = PurePath(filename).name.replace("\\", "_").replace("/", "_")
    return name or f"upload.{extension}"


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


@router.post("/upload", response_model=ImageResponse, status_code=status.HTTP_201_CREATED)
async def upload_image(
    file: UploadFile = File(...),
    project_id: UUID | None = Form(default=None),
    current_user: dict[str, Any] = Depends(get_current_user),
    supabase: Client = Depends(get_supabase_client),
) -> dict[str, Any]:
    if file.content_type not in ALLOWED_IMAGE_TYPES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Only PNG, JPG, and WebP images are supported",
        )

    contents = await file.read()
    if not contents:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Uploaded image is empty",
        )

    user_id = current_user["id"]
    if project_id is not None:
        await _verify_project_owner(supabase, project_id, user_id)

    filename = _safe_filename(file.filename, file.content_type)
    storage_path = f"{user_id}/{uuid4()}-{filename}"

    try:
        await run_in_threadpool(
            supabase.storage.from_("images").upload,
            storage_path,
            contents,
            {"content-type": file.content_type},
        )
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Failed to upload image to storage",
        ) from exc

    response = await _execute(
        supabase.table("images")
        .insert(
            {
                "user_id": user_id,
                "project_id": str(project_id) if project_id is not None else None,
                "storage_path": storage_path,
                "filename": filename,
            }
        )
        .select(IMAGE_COLUMNS)
    )
    image = _first_row(response)
    if image is None:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Image record was not created",
        )
    return image


@router.get("/", response_model=list[ImageResponse])
async def list_images(
    project_id: UUID | None = Query(default=None),
    current_user: dict[str, Any] = Depends(get_current_user),
    supabase: Client = Depends(get_supabase_client),
) -> list[dict[str, Any]]:
    query = (
        supabase.table("images")
        .select(IMAGE_COLUMNS)
        .eq("user_id", current_user["id"])
    )
    if project_id is not None:
        query = query.eq("project_id", str(project_id))

    response = await _execute(query.order("uploaded_at", desc=True))
    return response.data or []


@router.delete("/{image_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_image(
    image_id: UUID,
    current_user: dict[str, Any] = Depends(get_current_user),
    supabase: Client = Depends(get_supabase_client),
) -> None:
    response = await _execute(
        supabase.table("images")
        .select("id,storage_path")
        .eq("id", str(image_id))
        .eq("user_id", current_user["id"])
        .limit(1)
    )
    image = _first_row(response)
    if image is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Image not found",
        )

    try:
        await run_in_threadpool(
            supabase.storage.from_("images").remove,
            [image["storage_path"]],
        )
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Failed to delete image from storage",
        ) from exc

    delete_response = await _execute(
        supabase.table("images")
        .delete()
        .eq("id", str(image_id))
        .eq("user_id", current_user["id"])
        .select("id")
    )
    if _first_row(delete_response) is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Image not found",
        )
