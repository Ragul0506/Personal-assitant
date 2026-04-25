from datetime import date, datetime
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, status
from postgrest.exceptions import APIError
from pydantic import BaseModel
from starlette.concurrency import run_in_threadpool
from supabase import Client

from app.core.security import get_current_user
from app.db.supabase_client import get_supabase_client

router = APIRouter(prefix="/journal", tags=["journal"])

JOURNAL_COLUMNS = "id,user_id,entry_date,content,updated_at"


class JournalUpsert(BaseModel):
    content: str
    entry_date: date | None = None


class JournalResponse(BaseModel):
    id: str
    user_id: str
    entry_date: str
    content: str
    updated_at: datetime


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
    return response.data[0] if isinstance(response.data, list) else response.data


@router.get("/{entry_date}", response_model=JournalResponse | None)
async def get_journal_entry(
    entry_date: date,
    current_user: dict[str, Any] = Depends(get_current_user),
    supabase: Client = Depends(get_supabase_client),
) -> dict[str, Any] | None:
    response = await _execute(
        supabase.table("journal_entries")
        .select(JOURNAL_COLUMNS)
        .eq("user_id", current_user["id"])
        .eq("entry_date", str(entry_date))
        .limit(1)
    )
    return _first_row(response)


@router.put("/{entry_date}", response_model=JournalResponse)
async def upsert_journal_entry(
    entry_date: date,
    payload: JournalUpsert,
    current_user: dict[str, Any] = Depends(get_current_user),
    supabase: Client = Depends(get_supabase_client),
) -> dict[str, Any]:
    response = await _execute(
        supabase.table("journal_entries")
        .upsert(
            {
                "user_id": current_user["id"],
                "entry_date": str(entry_date),
                "content": payload.content,
            },
            on_conflict="user_id,entry_date",
        )
        .select(JOURNAL_COLUMNS)
    )
    entry = _first_row(response)
    if entry is None:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Journal entry was not saved",
        )
    return entry


@router.get("/", response_model=list[JournalResponse])
async def list_journal_entries(
    current_user: dict[str, Any] = Depends(get_current_user),
    supabase: Client = Depends(get_supabase_client),
) -> list[dict[str, Any]]:
    response = await _execute(
        supabase.table("journal_entries")
        .select(JOURNAL_COLUMNS)
        .eq("user_id", current_user["id"])
        .order("entry_date", desc=True)
        .limit(30)
    )
    return response.data or []
