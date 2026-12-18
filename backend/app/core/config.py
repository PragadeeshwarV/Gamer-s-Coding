from __future__ import annotations

import os
from pathlib import Path
from dotenv import load_dotenv
from pydantic_settings import BaseSettings, SettingsConfigDict

import sys as _sys

BACKEND_DIR = Path(__file__).resolve().parents[2]
_ROOT_MARKER = (BACKEND_DIR.parent / "frontend").is_dir() or (BACKEND_DIR.parent / "execution-engine").is_dir()
PROJECT_ROOT = BACKEND_DIR.parent if _ROOT_MARKER else BACKEND_DIR

if getattr(_sys, "frozen", False):
    _frozen_res = Path(_sys.executable).resolve().parents[1]
    EXECUTION_ENGINE_DIR = Path(os.getenv("GAMERS_CODING_ENGINE_DIR") or (_frozen_res / "execution-engine"))
else:
    _local_engine = BACKEND_DIR / "execution-engine"
    _root_engine = PROJECT_ROOT / "execution-engine"
    EXECUTION_ENGINE_DIR = Path(
        os.getenv("GAMERS_CODING_ENGINE_DIR")
        or (_local_engine if _local_engine.is_dir() else _root_engine)
    )

DEFAULT_DB_PATH = PROJECT_ROOT / "database" / "codesight.db"


def _normalize_db_url(raw_url: str) -> str:
    url = raw_url.strip()
    if url.startswith("postgres://"):
        return "postgresql+psycopg2://" + url[len("postgres://"):]
    if url.startswith("postgresql://"):
        return "postgresql+psycopg2://" + url[len("postgresql://"):]
    return url


def _is_vercel_runtime() -> bool:
    return bool(os.getenv("VERCEL") or os.getenv("VERCEL_ENV"))


def _resolve_default_database_url() -> str:
    explicit = os.getenv("DATABASE_URL", "").strip()
    if explicit:
        return _normalize_db_url(explicit)
    sqlite_override = os.getenv("SQLITE_DB_PATH", "").strip()
    if sqlite_override:
        return f"sqlite:///{Path(sqlite_override).as_posix()}"
    for vol_var in ("RAILWAY_VOLUME_MOUNT_PATH", "HOSTKB_VOLUME_PATH", "PERSISTENT_DATA_DIR", "DATA_DIR"):
        vol_dir = os.getenv(vol_var, "").strip()
        if vol_dir:
            return f"sqlite:///{(Path(vol_dir) / 'codesight.db').as_posix()}"
    if os.name != "nt" and Path("/data").is_dir() and os.access("/data", os.W_OK):
        return "sqlite:////data/codesight.db"
    if _is_vercel_runtime():
        return "sqlite:////tmp/codesight.db"
    return f"sqlite:///{DEFAULT_DB_PATH.as_posix()}"


# Call load_dotenv() explicitly before reading os.getenv("GEMINI_API_KEY").
# If GEMINI_API_KEY is unset or blank in the shell, allow .env to populate it cleanly.
for _env_candidate in (BACKEND_DIR / ".env", PROJECT_ROOT / ".env", BACKEND_DIR / "app" / ".env"):
    if _env_candidate.is_file():
        load_dotenv(_env_candidate, override=not bool(os.getenv("GEMINI_API_KEY", "").strip()))


class Settings(BaseSettings):
    app_name: str = "Gamer's Coding — Visual Programming Studio"
    environment: str = os.getenv("ENVIRONMENT", "development")
    database_url: str = _resolve_default_database_url()
    frontend_url: str = os.getenv("FRONTEND_URL", "")
    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173,http://localhost:4173,http://127.0.0.1:4173,http://localhost:8000,http://127.0.0.1:8000,http://localhost:8081,http://localhost,https://localhost,capacitor://localhost,ionic://localhost"
    cors_origin_regex: str = r"^https?://(localhost|127\.0\.0\.1|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+)(:\d+)?$|^https://[a-zA-Z0-9-]+\.(vercel\.app|up\.railway\.app)$|^(capacitor|ionic|app)://localhost$"
    execution_timeout_sec: float = 4.0
    max_code_bytes: int = 200000
    max_upload_bytes: int = 2097152
    rate_limit_per_minute: int = 90

    # AI Tutor / Google Gemini configuration (backend-only)
    tutor_provider: str = os.getenv("TUTOR_PROVIDER", "gemini")
    gemini_api_key: str = os.getenv("GEMINI_API_KEY", "")
    gemini_model: str = os.getenv("GEMINI_MODEL", "gemini-3.5-flash-lite")
    gemini_timeout_sec: float = float(os.getenv("GEMINI_TIMEOUT_SEC", "25.0"))
    gemini_history_limit: int = int(os.getenv("GEMINI_HISTORY_LIMIT", "12"))
    gemini_max_prompt_chars: int = int(os.getenv("GEMINI_MAX_PROMPT_CHARS", "4000"))
    openai_api_key: str = os.getenv("OPENAI_API_KEY", "")

    # Authentication, OAuth & Email Verification (optional; backend-only)
    access_token_minutes: int = int(os.getenv("ACCESS_TOKEN_MINUTES", "60"))
    auth_session_days: int = int(os.getenv("AUTH_SESSION_DAYS", "30"))
    github_client_id: str = os.getenv("GITHUB_CLIENT_ID", "")
    github_client_secret: str = os.getenv("GITHUB_CLIENT_SECRET", "")
    github_redirect_uri: str = os.getenv("GITHUB_REDIRECT_URI", "")
    smtp_host: str = os.getenv("SMTP_HOST", "")
    smtp_port: int = int(os.getenv("SMTP_PORT", "587"))
    smtp_user: str = os.getenv("SMTP_USER", "")
    smtp_password: str = os.getenv("SMTP_PASSWORD", "")
    smtp_from_email: str = os.getenv("SMTP_FROM_EMAIL", "")

    # Temporary private interview recording policy (1800s = 30 minutes production default)
    interview_recording_retention_sec: int = int(os.getenv("INTERVIEW_RECORDING_RETENTION_SEC", "1800"))
    interview_recording_access_ttl_sec: int = int(os.getenv("INTERVIEW_RECORDING_ACCESS_TTL_SEC", "180"))
    interview_recording_max_chunk_bytes: int = int(os.getenv("INTERVIEW_RECORDING_MAX_CHUNK_BYTES", "26214400"))
    interview_recording_signing_secret: str = os.getenv("INTERVIEW_RECORDING_SIGNING_SECRET", "")

    model_config = SettingsConfigDict(
        env_file=(str(PROJECT_ROOT / ".env"), str(BACKEND_DIR / ".env"), ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    def model_post_init(self, __context: object) -> None:
        sqlite_path = os.getenv("SQLITE_DB_PATH", "").strip()
        if sqlite_path and not self.database_url.startswith("postgres"):
            self.database_url = f"sqlite:///{Path(sqlite_path).as_posix()}"
            return
        for vol_var in ("RAILWAY_VOLUME_MOUNT_PATH", "HOSTKB_VOLUME_PATH", "PERSISTENT_DATA_DIR", "DATA_DIR"):
            vol_dir = os.getenv(vol_var, "").strip()
            if vol_dir and not self.database_url.startswith("postgres"):
                self.database_url = f"sqlite:///{(Path(vol_dir) / 'codesight.db').as_posix()}"
                return
        if _is_vercel_runtime() and self.database_url.startswith("sqlite") and "/tmp/" not in self.database_url:
            self.database_url = "sqlite:////tmp/codesight.db"
            return
        self.database_url = _normalize_db_url(self.database_url)


settings = Settings()
