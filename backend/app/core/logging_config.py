"""Structured JSON logging and centralized FastAPI request middleware."""

from __future__ import annotations

import logging
import time
import uuid

from fastapi import Request
from starlette.middleware.base import BaseHTTPMiddleware


def configure_logging() -> logging.Logger:
    """Configure root YatraVerse logger with structured JSON formatting."""
    logger = logging.getLogger("yatraverse")
    if not logger.handlers:
        handler = logging.StreamHandler()
        formatter = logging.Formatter(
            '{"ts":"%(asctime)s","service":"yatraverse-api","level":"%(levelname)s","msg":%(message)s}'
        )
        handler.setFormatter(formatter)
        logger.addHandler(handler)
        logger.setLevel(logging.INFO)
    return logger


class RequestLoggingMiddleware(BaseHTTPMiddleware):
    """Attach X-Request-ID and log HTTP status and latency in milliseconds."""

    async def dispatch(self, request: Request, call_next):
        req_id = request.headers.get("X-Request-ID") or uuid.uuid4().hex[:12]
        start = time.perf_counter()
        response = await call_next(request)
        elapsed_ms = round((time.perf_counter() - start) * 1000, 2)
        response.headers["X-Request-ID"] = req_id
        logger = logging.getLogger("yatraverse")
        logger.info(
            '"request_id=%s method=%s path=%s status=%s duration_ms=%s"',
            req_id,
            request.method,
            request.url.path,
            response.status_code,
            elapsed_ms,
        )
        return response

