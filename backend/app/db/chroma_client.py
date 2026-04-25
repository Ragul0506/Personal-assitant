from functools import lru_cache

import chromadb
from chromadb.api import ClientAPI
from chromadb.api.models.Collection import Collection

from app.core.config import get_settings


@lru_cache
def get_chroma_client() -> ClientAPI:
    settings = get_settings()
    return chromadb.PersistentClient(path=settings.chroma_persist_directory)


@lru_cache
def get_documents_collection() -> Collection:
    settings = get_settings()
    client = get_chroma_client()
    return client.get_or_create_collection(name=settings.chroma_collection_name)
