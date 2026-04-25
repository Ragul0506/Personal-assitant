# =============================================================================
# Stage 1 – Builder
# Install all Python dependencies into an isolated virtualenv using uv.
# Nothing from this stage ends up in the final image except /opt/venv.
# =============================================================================
FROM python:3.11-slim AS builder

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1

# Pull uv (fast Rust-based pip replacement) from its official image
COPY --from=ghcr.io/astral-sh/uv:latest /uv /uvx /usr/local/bin/

WORKDIR /app

COPY requirements.txt .

# Create a standalone venv and install deps; --no-cache keeps the layer small
RUN uv venv /opt/venv && \
    uv pip install --python /opt/venv/bin/python --no-cache -r requirements.txt


# =============================================================================
# Stage 2 – Runtime
# Lean image: only the venv + app source.  Runs as a non-root user.
# =============================================================================
FROM python:3.11-slim AS runtime

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    # Activate the pre-built venv so `uvicorn` is on PATH
    PATH="/opt/venv/bin:$PATH"

# Non-root user – Cloud Run still runs as UID 0 by default; this hardens the
# image so that a container-escape would land in an unprivileged account.
RUN addgroup --system appgroup && \
    adduser  --system --ingroup appgroup --no-create-home appuser

# Bring in the fully-resolved venv from the builder (no pip needed at runtime)
COPY --from=builder /opt/venv /opt/venv

WORKDIR /app

# Copy application source; keep owner as appuser
COPY --chown=appuser:appgroup app ./app

USER appuser

EXPOSE 8080

# Graceful shutdown: Cloud Run sends SIGTERM before SIGKILL (10s grace period)
STOPSIGNAL SIGTERM

# Container health check — Cloud Run uses its own probe, but this helps local
# docker-compose and docker run detect unhealthy containers.
HEALTHCHECK --interval=30s --timeout=5s --start-period=60s --retries=3 \
    CMD python -c "import urllib.request; urllib.request.urlopen('http://localhost:8080/health')" || exit 1

# uvicorn is on PATH via /opt/venv/bin – no `uv run` wrapper needed at runtime
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8080", "--workers", "1"]
