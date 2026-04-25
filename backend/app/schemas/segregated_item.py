from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, ConfigDict


class SegregatedItemBase(BaseModel):
    item_type: str
    title: str
    content: str | None = None
    project_id: UUID | None = None
    source_document_id: UUID | None = None
    extra_metadata: dict | None = None


class SegregatedItemCreate(SegregatedItemBase):
    pass


class SegregatedItemRead(SegregatedItemBase):
    id: UUID
    user_id: UUID
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)
