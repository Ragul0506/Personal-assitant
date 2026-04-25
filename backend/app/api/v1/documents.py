from pathlib import PurePath
from typing import Any
from uuid import UUID, uuid4

from fastapi import APIRouter, BackgroundTasks, Depends, File, Form, HTTPException, UploadFile, status
from postgrest.exceptions import APIError
from starlette.concurrency import run_in_threadpool
from supabase import Client

from app.core.security import get_current_user
from app.db.supabase_client import get_supabase_client
from app.services.pdf_processing import process_pdf

router = APIRouter(prefix="/documents", tags=["documents"])

MAX_PDF_SIZE_BYTES = 10 * 1024 * 1024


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


def _safe_filename(filename: str | None) -> str:
    if not filename:
        return "upload.pdf"
    name = PurePath(filename).name.replace("\\", "_").replace("/", "_")
    return name or "upload.pdf"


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


@router.post("/upload", status_code=status.HTTP_202_ACCEPTED)
async def upload_document(
    background_tasks: BackgroundTasks,
    file: UploadFile = File(...),
    project_id: UUID | None = Form(default=None),
    current_user: dict[str, Any] = Depends(get_current_user),
    supabase: Client = Depends(get_supabase_client),
) -> dict[str, str]:
    if file.content_type != "application/pdf":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Only PDF files are supported",
        )

    contents = await file.read()
    if not contents:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Uploaded PDF is empty",
        )
    if len(contents) >= MAX_PDF_SIZE_BYTES:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail="PDF must be smaller than 10 MB",
        )

    user_id = current_user["id"]
    if project_id is not None:
        await _verify_project_owner(supabase, project_id, user_id)

    filename = _safe_filename(file.filename)
    storage_path = f"{user_id}/{uuid4()}-{filename}"

    try:
        await run_in_threadpool(
            supabase.storage.from_("pdfs").upload,
            storage_path,
            contents,
            {"content-type": "application/pdf"},
        )
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Failed to upload PDF to storage",
        ) from exc

    response = await _execute(
        supabase.table("documents")
        .insert(
            {
                "user_id": user_id,
                "project_id": str(project_id) if project_id is not None else None,
                "filename": filename,
                "storage_path": storage_path,
                "status": "processing",
            }
        )
        .select("id")
    )
    document = _first_row(response)
    if document is None:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Document record was not created",
        )

    document_id = document["id"]
    background_tasks.add_task(
        process_pdf,
        document_id,
        user_id,
        str(project_id) if project_id is not None else None,
    )
    return {"document_id": document_id, "status": "processing"}


@router.get("/{document_id}")
async def get_document(
    document_id: UUID,
    current_user: dict[str, Any] = Depends(get_current_user),
    supabase: Client = Depends(get_supabase_client),
) -> dict[str, Any]:
    response = await _execute(
        supabase.table("documents")
        .select("id,user_id,project_id,filename,storage_path,status,uploaded_at")
        .eq("id", str(document_id))
        .eq("user_id", current_user["id"])
        .limit(1)
    )
    document = _first_row(response)
    if document is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Document not found",
        )
    return document
