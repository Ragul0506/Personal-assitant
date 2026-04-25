import logging
import math
import os
import re
import tempfile
from functools import lru_cache
from pathlib import Path
from typing import Any

import fitz
from fastapi import UploadFile
from sentence_transformers import SentenceTransformer
from starlette.concurrency import run_in_threadpool

from app.db.chroma_client import get_documents_collection
from app.db.supabase_client import get_supabase_client
from app.services.segregation import segregate_content

logger = logging.getLogger(__name__)
AUTO_PROJECT_THRESHOLD = 0.75


@lru_cache
def get_embedding_model() -> SentenceTransformer:
    return SentenceTransformer("all-MiniLM-L6-v2")


async def _execute(query: Any) -> Any:
    return await run_in_threadpool(query.execute)


def _first_row(response: Any) -> dict[str, Any] | None:
    if not response.data:
        return None
    if isinstance(response.data, list):
        return response.data[0] if response.data else None
    return response.data


async def _update_document_status(document_id: str, status: str) -> None:
    supabase = get_supabase_client()
    await _execute(
        supabase.table("documents")
        .update({"status": status})
        .eq("id", document_id)
    )


async def _update_document_project(document_id: str, project_id: str) -> None:
    supabase = get_supabase_client()
    await _execute(
        supabase.table("documents")
        .update({"project_id": project_id})
        .eq("id", document_id)
    )


def _downloaded_bytes(download_response: Any) -> bytes:
    if isinstance(download_response, bytes):
        return download_response
    if hasattr(download_response, "content"):
        return download_response.content
    raise TypeError("Unexpected Supabase storage download response")


async def _insert_chroma_document(
    document_id: str,
    page_number: int,
    page_text: str,
    embedding: list[float],
    metadata: dict[str, str | int | float | bool],
) -> None:
    collection = get_documents_collection()
    await run_in_threadpool(
        collection.add,
        ids=[f"{document_id}:page:{page_number}"],
        documents=[page_text],
        embeddings=[embedding],
        metadatas=[metadata],
    )


def _mean_embedding(embeddings: list[list[float]]) -> list[float]:
    if not embeddings:
        return []
    dimensions = len(embeddings[0])
    totals = [0.0] * dimensions
    for embedding in embeddings:
        for index, value in enumerate(embedding):
            totals[index] += float(value)
    return [value / len(embeddings) for value in totals]


def _cosine_similarity(left: list[float], right: list[float]) -> float:
    if not left or not right or len(left) != len(right):
        return 0.0

    dot_product = sum(a * b for a, b in zip(left, right, strict=False))
    left_norm = math.sqrt(sum(a * a for a in left))
    right_norm = math.sqrt(sum(b * b for b in right))
    if left_norm == 0.0 or right_norm == 0.0:
        return 0.0
    return dot_product / (left_norm * right_norm)


def _embedding_to_list(embedding: Any) -> list[float]:
    if hasattr(embedding, "tolist"):
        embedding = embedding.tolist()
    return [float(value) for value in embedding]


async def get_project_centroids(user_id: str) -> dict[str, list[float]]:
    collection = get_documents_collection()
    existing_items = await run_in_threadpool(
        collection.get,
        where={"user_id": user_id},
        include=["embeddings", "metadatas"],
    )

    embeddings = existing_items.get("embeddings")
    metadatas = existing_items.get("metadatas")
    if embeddings is None or metadatas is None:
        return {}
    grouped_embeddings: dict[str, list[list[float]]] = {}

    for embedding, metadata in zip(embeddings, metadatas, strict=False):
        if not metadata:
            continue
        project_id = metadata.get("project_id")
        if not project_id:
            continue
        grouped_embeddings.setdefault(str(project_id), []).append(_embedding_to_list(embedding))

    return {
        project_id: _mean_embedding(project_embeddings)
        for project_id, project_embeddings in grouped_embeddings.items()
        if project_embeddings
    }


def _project_name_from_pdf(first_page_text: str, filename: str | None) -> str:
    text_words = re.findall(r"[A-Za-z0-9][A-Za-z0-9_-]*", first_page_text)
    if text_words:
        return " ".join(text_words[:5])

    if filename:
        stem = Path(filename).stem.replace("_", " ").replace("-", " ")
        filename_words = re.findall(r"[A-Za-z0-9][A-Za-z0-9_-]*", stem)
        if filename_words:
            return " ".join(filename_words[:5])

    return "Untitled Project"


async def create_project_from_pdf(
    user_id: str,
    first_page_text: str,
    filename: str | None,
) -> str:
    supabase = get_supabase_client()
    name = _project_name_from_pdf(first_page_text, filename)
    response = await _execute(
        supabase.table("projects")
        .insert({"user_id": user_id, "name": name})
        .select("id")
    )
    project = _first_row(response)
    if project is None:
        raise ValueError("Failed to create project from PDF")
    return str(project["id"])


async def _detect_or_create_project(
    user_id: str,
    first_page_embedding: list[float],
    first_page_text: str,
    filename: str | None,
) -> str:
    centroids = await get_project_centroids(user_id)
    best_project_id: str | None = None
    best_similarity = 0.0

    for project_id, centroid in centroids.items():
        similarity = _cosine_similarity(first_page_embedding, centroid)
        if similarity > best_similarity:
            best_similarity = similarity
            best_project_id = project_id

    if best_project_id is not None and best_similarity > AUTO_PROJECT_THRESHOLD:
        logger.info(
            "Auto-detected project_id=%s with similarity=%.4f for user_id=%s",
            best_project_id,
            best_similarity,
            user_id,
        )
        return best_project_id

    project_id = await create_project_from_pdf(user_id, first_page_text, filename)
    logger.info(
        "Created project_id=%s from PDF for user_id=%s; best_similarity=%.4f",
        project_id,
        user_id,
        best_similarity,
    )
    return project_id


async def extract_pdf_text(file: UploadFile) -> tuple[str, int]:
    contents = await file.read()
    document = fitz.open(stream=contents, filetype="pdf")
    text = "\n".join(page.get_text() for page in document)
    return text, document.page_count


async def process_pdf(
    document_id: str,
    user_id: str,
    project_id: str | None = None,
) -> None:
    supabase = get_supabase_client()
    temp_path: str | None = None

    try:
        document_response = await _execute(
            supabase.table("documents")
            .select("id,user_id,project_id,filename,storage_path")
            .eq("id", document_id)
            .eq("user_id", user_id)
            .limit(1)
        )
        document = _first_row(document_response)
        if document is None:
            raise ValueError(f"Document {document_id} was not found for user {user_id}")

        project_id = project_id or document.get("project_id")

        storage_path = document.get("storage_path")
        if not storage_path:
            raise ValueError("Document is missing storage_path")

        download_response = await run_in_threadpool(
            supabase.storage.from_("pdfs").download,
            storage_path,
        )
        contents = _downloaded_bytes(download_response)

        with tempfile.NamedTemporaryFile(delete=False, suffix=".pdf") as temp_file:
            temp_file.write(contents)
            temp_path = temp_file.name

        pdf = await run_in_threadpool(fitz.open, temp_path)
        model = await run_in_threadpool(get_embedding_model)

        try:
            if pdf.page_count == 0:
                raise ValueError("PDF has no pages")

            first_page = pdf.load_page(0)
            first_page_text = first_page.get_text().strip()
            first_page_embedding = await run_in_threadpool(
                lambda: model.encode(first_page_text or document.get("filename") or " ").tolist()
            )

            if not project_id:
                project_id = await _detect_or_create_project(
                    user_id=user_id,
                    first_page_embedding=first_page_embedding,
                    first_page_text=first_page_text,
                    filename=document.get("filename"),
                )
                await _update_document_project(document_id, project_id)

            for page_index in range(pdf.page_count):
                page_number = page_index + 1
                page = pdf.load_page(page_index)
                page_text = page.get_text().strip()
                item_type = await segregate_content(page_text)

                await _execute(
                    supabase.table("segregated_items").insert(
                        {
                            "document_id": document_id,
                            "project_id": project_id,
                            "type": item_type,
                            "content": page_text,
                            "page_number": page_number,
                        }
                    )
                )

                if page_index == 0:
                    embedding = first_page_embedding
                else:
                    embedding = await run_in_threadpool(
                        lambda: model.encode(page_text or " ").tolist()
                    )
                await _insert_chroma_document(
                    document_id=document_id,
                    page_number=page_number,
                    page_text=page_text,
                    embedding=embedding,
                    metadata={
                        "user_id": user_id,
                        "project_id": str(project_id),
                        "type": item_type,
                        "document_id": document_id,
                        "page_number": page_number,
                    },
                )
        finally:
            pdf.close()

        await _update_document_status(document_id, "completed")
        logger.info("Completed PDF processing for document_id=%s user_id=%s", document_id, user_id)
    except Exception:
        logger.exception("Failed PDF processing for document_id=%s user_id=%s", document_id, user_id)
        try:
            await _update_document_status(document_id, "failed")
        except Exception:
            logger.exception("Failed to mark document_id=%s as failed", document_id)
    finally:
        if temp_path and os.path.exists(temp_path):
            os.unlink(temp_path)
