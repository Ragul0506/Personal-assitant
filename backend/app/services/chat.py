import logging
import math
from typing import Any
from uuid import UUID

import google.generativeai as genai
from starlette.concurrency import run_in_threadpool

from app.core.config import get_settings
from app.db.chroma_client import get_documents_collection
from app.services.pdf_processing import get_embedding_model

logger = logging.getLogger(__name__)

UNKNOWN_ANSWER = "Theriyala (I don't know)."
MIN_SIMILARITY = 0.5
MAX_CONTEXT_RESULTS = 3


def _first_query_result(result: dict[str, Any], key: str) -> list[Any]:
    values = result.get(key)
    if values is None or len(values) == 0:
        return []
    return values[0]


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


def _build_chroma_where(user_id: str, project_id: UUID | None) -> dict[str, Any]:
    if project_id is None:
        return {"user_id": user_id}
    return {
        "$and": [
            {"user_id": user_id},
            {"project_id": str(project_id)},
        ]
    }


def _build_prompt(question: str, snippets: list[dict[str, Any]]) -> str:
    context = "\n\n".join(
        f"Source {index + 1}:\n{snippet['content']}"
        for index, snippet in enumerate(snippets)
    )
    return (
        "Answer the question using only the following context. "
        "If you cannot answer, say exactly: I don't know.\n\n"
        f"Context:\n{context}\n\n"
        f"Question: {question}\n\n"
        "Answer:"
    )


async def _embed_text(text: str) -> list[float]:
    model = await run_in_threadpool(get_embedding_model)
    return await run_in_threadpool(lambda: model.encode(text).tolist())


async def _query_knowledge_base(
    question_embedding: list[float],
    user_id: str,
    project_id: UUID | None,
) -> list[dict[str, Any]]:
    collection = get_documents_collection()
    result = await run_in_threadpool(
        collection.query,
        query_embeddings=[question_embedding],
        n_results=MAX_CONTEXT_RESULTS,
        where=_build_chroma_where(user_id, project_id),
        include=["documents", "embeddings", "metadatas"],
    )

    documents = _first_query_result(result, "documents")
    embeddings = _first_query_result(result, "embeddings")
    metadatas = _first_query_result(result, "metadatas")

    snippets: list[dict[str, Any]] = []
    for document, embedding, metadata in zip(documents, embeddings, metadatas, strict=False):
        similarity = _cosine_similarity(question_embedding, _embedding_to_list(embedding))
        snippets.append(
            {
                "content": document,
                "metadata": metadata or {},
                "similarity": similarity,
            }
        )

    return sorted(snippets, key=lambda snippet: snippet["similarity"], reverse=True)


async def _generate_gemini_answer(question: str, snippets: list[dict[str, Any]]) -> str:
    settings = get_settings()
    genai.configure(api_key=settings.gemini_api_key)
    model = genai.GenerativeModel("gemini-1.5-flash")
    prompt = _build_prompt(question, snippets)
    response = await run_in_threadpool(model.generate_content, prompt)
    answer = getattr(response, "text", None)
    if not answer:
        logger.warning("Gemini returned an empty response")
        return "I don't know."
    return answer.strip()


async def answer_question_from_knowledge(
    question: str,
    user_id: str,
    project_id: UUID | None = None,
) -> dict[str, Any]:
    question_embedding = await _embed_text(question)
    snippets = await _query_knowledge_base(question_embedding, user_id, project_id)

    max_similarity = snippets[0]["similarity"] if snippets else 0.0
    if max_similarity < MIN_SIMILARITY:
        return {"answer": UNKNOWN_ANSWER, "sources": []}

    answer = await _generate_gemini_answer(question, snippets)
    return {
        "answer": answer,
        "sources": [
            {
                "content": snippet["content"],
                "metadata": snippet["metadata"],
                "similarity": snippet["similarity"],
            }
            for snippet in snippets
        ],
    }
