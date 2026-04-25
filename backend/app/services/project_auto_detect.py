from uuid import UUID


async def detect_project_for_content(user_id: UUID, content: str) -> UUID | None:
    raise NotImplementedError("Project auto-detection service is not implemented yet")
