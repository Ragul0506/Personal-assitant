import logging
from contextlib import asynccontextmanager
from typing import Any

from dotenv import load_dotenv
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from slowapi import Limiter, _rate_limit_exceeded_handler
from slowapi.errors import RateLimitExceeded
from slowapi.middleware import SlowAPIMiddleware
from slowapi.util import get_remote_address
from starlette.concurrency import run_in_threadpool
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.responses import Response

from app.api.v1.router import api_router
from app.core.config import get_settings
from app.db.chroma_client import get_chroma_client, get_documents_collection
from app.db.supabase_client import get_supabase_client
from app.services.pdf_processing import get_embedding_model

load_dotenv()
settings = get_settings()

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s %(levelname)s %(name)s %(message)s",
)
logger = logging.getLogger(__name__)


class SecurityHeadersMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next: Any) -> Response:
        response = await call_next(request)
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["X-Frame-Options"] = "DENY"
        response.headers["X-XSS-Protection"] = "1; mode=block"
        response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
        response.headers["Permissions-Policy"] = "camera=(), microphone=(), geolocation=()"
        if settings.environment == "production":
            response.headers["Strict-Transport-Security"] = "max-age=31536000; includeSubDomains"
        return response


limiter = Limiter(key_func=get_remote_address, default_limits=["100/minute"])


@asynccontextmanager
async def lifespan(app: FastAPI):  # type: ignore[type-arg]
    logger.info("Starting up DevVault API...")

    try:
        logger.info("Pre-warming sentence-transformer model (all-MiniLM-L6-v2)...")
        await run_in_threadpool(get_embedding_model)
        logger.info("Embedding model ready.")
    except Exception:
        logger.exception("Failed to pre-warm embedding model — first request will be slow")

    try:
        logger.info("Initializing ChromaDB collection...")
        get_documents_collection()
        logger.info("ChromaDB ready.")
    except Exception:
        logger.exception("Failed to initialize ChromaDB — RAG features may be unavailable")

    yield

    logger.info("Shutting down DevVault API.")


app = FastAPI(
    title=settings.app_name,
    version=settings.app_version,
    debug=settings.debug,
    lifespan=lifespan,
)

# Rate limiting — 100 req/min per IP
app.state.limiter = limiter
app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)
app.add_middleware(SlowAPIMiddleware)

# CORS — origins controlled via CORS_ORIGINS env var
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Security response headers
app.add_middleware(SecurityHeadersMiddleware)

app.include_router(api_router, prefix="/api/v1")


@app.get("/health", tags=["health"])
async def health_check() -> dict[str, Any]:
    health: dict[str, Any] = {
        "status": "ok",
        "version": settings.app_version,
        "environment": settings.environment,
        "checks": {},
    }

    # Supabase connectivity
    try:
        supabase = get_supabase_client()
        await run_in_threadpool(
            lambda: supabase.table("projects").select("id").limit(1).execute()
        )
        health["checks"]["supabase"] = "ok"
    except Exception as exc:
        health["checks"]["supabase"] = f"error: {exc}"
        health["status"] = "degraded"

    # ChromaDB connectivity
    try:
        client = get_chroma_client()
        await run_in_threadpool(client.heartbeat)
        health["checks"]["chromadb"] = "ok"
    except Exception as exc:
        health["checks"]["chromadb"] = f"error: {exc}"
        health["status"] = "degraded"

    return health
