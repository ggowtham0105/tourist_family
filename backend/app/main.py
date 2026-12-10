"""YatraVerse AI FastAPI application entry point."""

from __future__ import annotations

import importlib.util
import logging
import sys
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, HTTPException, Request
from fastapi.encoders import jsonable_encoder
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from slowapi.errors import RateLimitExceeded
from slowapi.middleware import SlowAPIMiddleware
from sqlalchemy import func, select, text

from backend.app.api.routes import admin, assistant, auth, budget, catalog, geo, trips
from backend.app.core.config import get_settings
from backend.app.core.database import SessionLocal, init_db
from backend.app.core.logging_config import RequestLoggingMiddleware, configure_logging
from backend.app.middleware.rate_limit import limiter
from backend.app.models.entities import Destination, State


configure_logging()
logger = logging.getLogger("yatraverse")
settings = get_settings()


@asynccontextmanager
async def lifespan(_app: FastAPI):
    """Initialize relational tables and auto-seed India-wide catalog if database is empty."""
    init_db()
    try:
        with SessionLocal() as db:
            state_count = db.scalar(select(func.count(State.id))) or 0
            dest_count = db.scalar(select(func.count(Destination.id))) or 0
            distinct_dest_imgs = db.scalar(select(func.count(func.distinct(Destination.hero_image_url)))) or 0
        if state_count == 0 or dest_count == 0 or distinct_dest_imgs < dest_count:
            runner_path = Path(__file__).resolve().parents[2] / "data-engineering" / "scripts" / "run_pipeline.py"
            if runner_path.exists():
                spec = importlib.util.spec_from_file_location("startup_etl_runner", runner_path)
                mod = importlib.util.module_from_spec(spec)
                sys.modules["startup_etl_runner"] = mod
                assert spec and spec.loader
                spec.loader.exec_module(mod)
                mod.run_pipeline()
                logger.info('"Auto-seeded empty database via ETL pipeline on startup"')
    except Exception as exc:
        logger.warning('"Startup auto-seed skipped/failed: %s"', exc)
    yield


app = FastAPI(
    title="YatraVerse AI API",
    description="India-wide intelligent travel discovery, CrewAI itinerary orchestration, Google Maps routing, budget management, and ETL monitoring API.",
    version="2.0.0",
    docs_url="/api/docs",
    redoc_url="/api/redoc",
    openapi_url="/api/openapi.json",
    lifespan=lifespan,
)

app.state.limiter = limiter

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
app.add_middleware(SlowAPIMiddleware)
app.add_middleware(RequestLoggingMiddleware)


@app.exception_handler(RateLimitExceeded)
async def rate_limit_handler(_request: Request, exc: RateLimitExceeded):
    return JSONResponse(
        status_code=429,
        content={"error": "Rate Limit Exceeded", "message": f"Too many requests: {exc.detail}"},
    )


@app.exception_handler(RequestValidationError)
async def validation_exception_handler(_request: Request, exc: RequestValidationError):
    return JSONResponse(
        status_code=422,
        content={
            "error": "Validation Error",
            "message": "Invalid request parameters.",
            "details": jsonable_encoder(exc.errors()),
        },
    )


@app.exception_handler(HTTPException)
async def http_exception_handler(_request: Request, exc: HTTPException):
    return JSONResponse(
        status_code=exc.status_code,
        content={"error": "Request Failed", "message": exc.detail},
    )


@app.exception_handler(Exception)
async def unhandled_exception_handler(_request: Request, exc: Exception):
    logger.exception('"Unhandled server error: %s"', exc)
    return JSONResponse(
        status_code=500,
        content={"error": "Internal Server Error", "message": "An unexpected server error occurred."},
    )


@app.get("/api/health", tags=["System"])
def health_check():
    """Report live database connectivity and configured external service flags."""
    db_ok = False
    try:
        with SessionLocal() as db:
            db.execute(text("SELECT 1"))
            db_ok = True
    except Exception as exc:
        logger.error('"Database health check failed: %s"', exc)

    return {
        "status": "healthy" if db_ok else "degraded",
        "service": settings.app_name,
        "version": "2.0.0",
        "database_connected": db_ok,
        "database_backend": "postgresql" if settings.resolved_database_url.startswith("postgres") else "sqlite",
        "integrations": {
            "supabase_configured": bool(settings.supabase_url and settings.supabase_anon_key),
            "crewai_cloud_configured": bool(settings.effective_crewai_url),
            "google_maps_configured": bool(settings.google_maps_api_key),
            "openai_configured": bool(settings.openai_api_key),
        },
    }


app.include_router(catalog.router)
app.include_router(auth.router)
app.include_router(trips.router)
app.include_router(geo.router)
app.include_router(budget.router)
app.include_router(assistant.router)
app.include_router(admin.router)
