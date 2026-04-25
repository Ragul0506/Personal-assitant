from typing import Any, Literal

from fastapi import APIRouter, Depends, HTTPException, status
from postgrest.exceptions import APIError
from pydantic import BaseModel
from starlette.concurrency import run_in_threadpool
from supabase import Client

from app.core.security import get_current_user
from app.db.supabase_client import get_supabase_client

router = APIRouter(prefix="/settings", tags=["settings"])

Theme = Literal["light", "dark", "solarized", "high-contrast"]
ClockFormat = Literal["12h", "24h"]
DEFAULT_SETTINGS = {"theme": "dark", "clock_format": "24h"}


class UserSettingsUpdate(BaseModel):
    theme: Theme
    clock_format: ClockFormat


class UserSettingsResponse(BaseModel):
    theme: Theme
    clock_format: ClockFormat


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


@router.get("/", response_model=UserSettingsResponse)
async def get_user_settings(
    current_user: dict[str, Any] = Depends(get_current_user),
    supabase: Client = Depends(get_supabase_client),
) -> dict[str, str]:
    response = await _execute(
        supabase.table("user_settings")
        .select("theme,clock_format")
        .eq("user_id", current_user["id"])
        .limit(1)
    )
    settings = _first_row(response)
    if settings is None:
        return DEFAULT_SETTINGS
    return {
        "theme": settings.get("theme") or DEFAULT_SETTINGS["theme"],
        "clock_format": settings.get("clock_format") or DEFAULT_SETTINGS["clock_format"],
    }


@router.put("/", response_model=UserSettingsResponse)
async def update_user_settings(
    payload: UserSettingsUpdate,
    current_user: dict[str, Any] = Depends(get_current_user),
    supabase: Client = Depends(get_supabase_client),
) -> dict[str, str]:
    response = await _execute(
        supabase.table("user_settings")
        .upsert(
            {
                "user_id": current_user["id"],
                "theme": payload.theme,
                "clock_format": payload.clock_format,
            },
            on_conflict="user_id",
        )
        .select("theme,clock_format")
    )
    settings = _first_row(response)
    if settings is None:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Settings were not updated",
        )
    return settings
