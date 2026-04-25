from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict

TodoPriority = Literal["low", "medium", "high"]


class TodoBase(BaseModel):
    title: str
    description: str | None = None
    project_id: UUID | None = None
    due_date: datetime | None = None
    priority: TodoPriority | None = None


class TodoCreate(TodoBase):
    pass


class TodoUpdate(BaseModel):
    title: str | None = None
    description: str | None = None
    project_id: UUID | None = None
    due_date: datetime | None = None
    priority: TodoPriority | None = None
    completed: bool | None = None


class TodoResponse(BaseModel):
    id: UUID
    title: str
    description: str | None = None
    due_date: datetime | None = None
    priority: TodoPriority
    completed: bool
    project_id: UUID | None = None
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


TodoRead = TodoResponse
