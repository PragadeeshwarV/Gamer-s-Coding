"""Vercel Serverless Python ASGI entrypoint for Gamer's Coding FastAPI backend."""

from pathlib import Path
import sys

_BACKEND_DIR = Path(__file__).resolve().parents[1] / "backend"
if str(_BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(_BACKEND_DIR))

from app.main import app

__all__ = ["app"]
