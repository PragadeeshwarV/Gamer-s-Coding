from __future__ import annotations

import os
from pathlib import Path
from pydantic_settings import BaseSettings

PROJECT_ROOT = Path(__file__).resolve().parents[3]
EXECUTION_ENGINE_DIR = PROJECT_ROOT / "execution-engine"
DEFAULT_DB_PATH = PROJECT_ROOT / "database" / "codesight.db"


class Settings(BaseSettings):
    app_name: str = "CodeSight Visual Programming Studio"
    environment: str = os.getenv("ENVIRONMENT", "development")
    database_url: str = os.getenv("DATABASE_URL", f"sqlite:///{DEFAULT_DB_PATH.as_posix()}")
    cors_origins: str = os.getenv("CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173,http://localhost:8081")
    execution_timeout_sec: float = float(os.getenv("EXECUTION_TIMEOUT_SEC", "4.0"))
    max_code_bytes: int = int(os.getenv("MAX_CODE_BYTES", "200000"))
    max_upload_bytes: int = int(os.getenv("MAX_UPLOAD_BYTES", "2097152"))
    rate_limit_per_minute: int = int(os.getenv("RATE_LIMIT_PER_MINUTE", "90"))
    openai_api_key: str = os.getenv("OPENAI_API_KEY", "")
    gemini_api_key: str = os.getenv("GEMINI_API_KEY", "")

    model_config = {"env_file": ".env", "extra": "ignore"}


settings = Settings()
