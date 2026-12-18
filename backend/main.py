"""Root ASGI entrypoint compatibility shim for Railpack and Uvicorn (`uvicorn main:app`)."""

from app.main import app

__all__ = ["app"]
