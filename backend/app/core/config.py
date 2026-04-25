from functools import lru_cache
from typing import Any

from dotenv import load_dotenv
from pydantic import AnyUrl, Field, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

load_dotenv()


class Settings(BaseSettings):
    app_name: str = "Personal Assistant API"
    app_version: str = "0.1.0"
    environment: str = "development"
    debug: bool = True

    supabase_url: AnyUrl = Field(..., alias="SUPABASE_URL")
    supabase_key: str = Field(..., alias="SUPABASE_KEY")
    supabase_jwt_secret: str | None = Field(default=None, alias="SUPABASE_JWT_SECRET")

    gemini_api_key: str = Field(..., alias="GEMINI_API_KEY")

    # Not used directly — Supabase REST API handles all DB access.
    # Kept for future SQLAlchemy / local tooling integration.
    database_url: str | None = Field(default=None, alias="DATABASE_URL")

    chroma_persist_directory: str = Field(
        default="/tmp/chroma",
        alias="CHROMA_PERSIST_DIRECTORY",
    )
    chroma_collection_name: str = Field(
        default="knowledge_base",
        alias="CHROMA_COLLECTION_NAME",
    )

    cors_origins: list[str] = Field(default=["*"], alias="CORS_ORIGINS")

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
        populate_by_name=True,
    )

    @field_validator("cors_origins", mode="before")
    @classmethod
    def parse_cors_origins(cls, value: Any) -> list[str]:
        if value is None or value == "":
            return ["*"]
        if isinstance(value, str):
            return [origin.strip() for origin in value.split(",") if origin.strip()]
        if isinstance(value, list):
            return value
        raise ValueError("CORS_ORIGINS must be a comma-separated string or list")


@lru_cache
def get_settings() -> Settings:
    return Settings()
