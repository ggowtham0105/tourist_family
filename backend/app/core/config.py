"""Application settings loaded strictly from environment variables."""

from functools import lru_cache
from pathlib import Path
from typing import List
from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


ROOT_DIR = Path(__file__).resolve().parents[3]
DEFAULT_SQLITE_PATH = ROOT_DIR / "backend" / "yatraverse.db"


def normalize_database_url(raw_url: str) -> str:
    """Ensure Supabase/Render postgres URLs use the installed psycopg v3 SQLAlchemy driver."""
    url = raw_url.strip()
    if url.startswith("postgres://"):
        return "postgresql+psycopg://" + url[len("postgres://") :]
    if url.startswith("postgresql://"):
        return "postgresql+psycopg://" + url[len("postgresql://") :]
    return url


class Settings(BaseSettings):
    """Centralized configuration for YatraVerse AI FastAPI backend."""

    model_config = SettingsConfigDict(
        env_file=str(ROOT_DIR / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_name: str = "YatraVerse AI"
    app_env: str = "development"
    debug: bool = True
    secret_key: str = "dev-insecure-change-in-production-yatraverse"
    access_token_expire_minutes: int = 60 * 24
    cors_origins_raw: str = Field(
        default="http://localhost:5173,http://localhost:3000,http://127.0.0.1:5173,https://tourist-family.vercel.app,https://tourist-family-i6za.vercel.app",
        alias="CORS_ORIGINS",
    )

    # Database: Supabase PostgreSQL URL or local SQLite fallback for offline dev/tests
    database_url: str = Field(default="", alias="DATABASE_URL")

    # Supabase REST & Auth (never expose service_role_key to frontend)
    supabase_url: str = Field(default="", alias="SUPABASE_URL")
    supabase_anon_key: str = Field(default="", alias="SUPABASE_ANON_KEY")
    supabase_service_role_key: str = Field(default="", alias="SUPABASE_SERVICE_ROLE_KEY")

    # CrewAI & LLM Providers
    crewai_url: str = Field(default="", alias="CREWAI_URL")
    crewai_bearer_token: str = Field(default="", alias="CREWAI_BEARER_TOKEN")
    webhook_url: str = Field(default="", alias="WEBHOOK_URL")
    bearer_token: str = Field(default="", alias="BEARER_TOKEN")
    openai_api_key: str = Field(default="", alias="OPENAI_API_KEY")
    gemini_api_key: str = Field(default="", alias="GEMINI_API_KEY")
    anthropic_api_key: str = Field(default="", alias="ANTHROPIC_API_KEY")
    llm_model: str = Field(default="gpt-4o-mini", alias="LLM_MODEL")

    # Google Maps & Weather
    google_maps_api_key: str = Field(default="", alias="GOOGLE_MAPS_API_KEY")
    openweather_api_key: str = Field(default="", alias="OPENWEATHER_API_KEY")

    rate_limit_per_minute: int = Field(default=60, alias="RATE_LIMIT_PER_MINUTE")

    @property
    def resolved_database_url(self) -> str:
        if self.database_url.strip():
            return normalize_database_url(self.database_url)
        return f"sqlite:///{DEFAULT_SQLITE_PATH.as_posix()}"

    @property
    def cors_origins(self) -> List[str]:
        return [o.strip() for o in self.cors_origins_raw.split(",") if o.strip()]

    @property
    def effective_crewai_url(self) -> str:
        return (self.crewai_url or self.webhook_url).strip()

    @property
    def effective_crewai_token(self) -> str:
        return (self.crewai_bearer_token or self.bearer_token).strip()


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    """Return cached Settings instance."""
    return Settings()

