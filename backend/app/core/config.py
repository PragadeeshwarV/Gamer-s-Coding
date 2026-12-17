from __future__ import annotations

import os
from pathlib import Path
from dotenv import load_dotenv
from pydantic_settings import BaseSettings, SettingsConfigDict

import sys as _sys

PROJECT_ROOT = Path(__file__).resolve().parents[3]
BACKEND_DIR = Path(__file__).resolve().parents[2]
if getattr(_sys, "frozen", False):
    _frozen_res = Path(_sys.executable).resolve().parents[1]
    EXECUTION_ENGINE_DIR = Path(os.getenv("GAMERS_CODING_ENGINE_DIR") or (_frozen_res / "execution-engine"))
else:
    EXECUTION_ENGINE_DIR = Path(os.getenv("GAMERS_CODING_ENGINE_DIR") or (PROJECT_ROOT / "execution-engine"))
DEFAULT_DB_PATH = PROJECT_ROOT / "database" / "codesight.db"

# Call load_dotenv() explicitly before reading os.getenv("GEMINI_API_KEY").
# If GEMINI_API_KEY is unset or blank in the shell, allow .env to populate it cleanly.
for _env_candidate in (BACKEND_DIR / ".env", PROJECT_ROOT / ".env", BACKEND_DIR / "app" / ".env"):
    if _env_candidate.is_file():
        load_dotenv(_env_candidate, override=not bool(os.getenv("GEMINI_API_KEY", "").strip()))


class Settings(BaseSettings):
    app_name: str = "Gamer's Coding — Visual Programming Studio"
    environment: str = "development"
    database_url: str = f"sqlite:///{DEFAULT_DB_PATH.as_posix()}"
    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173,http://localhost:4173,http://127.0.0.1:4173,http://localhost:8000,http://127.0.0.1:8000,http://localhost:8081,http://localhost,https://localhost,capacitor://localhost,ionic://localhost"
    cors_origin_regex: str = r"^https?://(localhost|127\.0\.0\.1|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+)(:\d+)?$|^(capacitor|ionic|app)://localhost$"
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

    model_config = SettingsConfigDict(
        env_file=(str(PROJECT_ROOT / ".env"), str(BACKEND_DIR / ".env"), ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )


settings = Settings()
