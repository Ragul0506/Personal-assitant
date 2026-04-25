import re


async def classify_page(content: str) -> str:
    text = content.strip()
    lowered = text.lower()

    diagram_keywords = (
        "architecture",
        "diagram",
        "figure",
        "fig.",
        "flowchart",
        "sequence diagram",
        "component diagram",
        "deployment diagram",
        "system design",
    )
    if any(keyword in lowered for keyword in diagram_keywords):
        return "architecture_diagram"

    if re.search(r"\bfigure\s+\d+", lowered):
        return "architecture_diagram"

    bullet_lines = sum(
        1
        for line in text.splitlines()
        if re.match(r"^\s*(?:[-*•]|\d+[.)])\s+", line)
    )
    note_markers = ("note:", "notes:", "todo:", "remember:", "important:")
    if bullet_lines >= 2 or any(marker in lowered for marker in note_markers):
        return "note"

    return "document"


async def segregate_content(content: str) -> str:
    return await classify_page(content)
