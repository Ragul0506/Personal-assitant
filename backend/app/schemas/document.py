from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, ConfigDict


class DocumentBase(BaseModel):
    filename: str
    content_type: str | None = None
    project_id: UUID | None = None


class DocumentCreate(DocumentBase):
    storage_path: str | None = None


class DocumentUpdate(BaseModel):
    project_id: UUID | None = None
    filename: str | None = None
    extracted_text: str | None = None


class DocumentRead(DocumentBase):
    id: UUID
    user_id: UUID
    storage_path: str | None
    status: str
    page_count: int | None
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)


class DocumentUploadResponse(BaseModel):
    document_id: UUID
    status: str
