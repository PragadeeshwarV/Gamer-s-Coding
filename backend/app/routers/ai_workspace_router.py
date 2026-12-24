from __future__ import annotations

from datetime import datetime, timezone
import json
import os
import sqlite3
import uuid
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, Header, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from ..core.config import settings
from ..core.database import BuildProjectModel, get_db
from ..services.auth_service import require_user_from_bearer
from ..services.ml_analytics import compute_learner_analytics, simulate_ml_algorithm
from ..services.rag_service import (
    answer_rag_query,
    delete_user_document,
    ingest_user_document,
    list_user_documents,
)

router = APIRouter(prefix="/api", tags=["ai-rag-ml-build"])


class RagIngestRequest(BaseModel):
    title: str = Field(..., min_length=1, max_length=200)
    content: str = Field(..., min_length=10, max_length=250000)
    sourceType: str = Field(default="note", max_length=40)


class RagQueryRequest(BaseModel):
    query: str = Field(..., min_length=2, max_length=2000)
    topK: int = Field(default=4, ge=1, le=10)
    documentId: Optional[str] = Field(default=None, max_length=64)


class MlSimulateRequest(BaseModel):
    algorithm: str = Field(default="linear_regression", max_length=40)
    learningRate: float = Field(default=0.08, ge=0.005, le=0.2)
    iterations: int = Field(default=12, ge=2, le=30)
    kClusters: int = Field(default=2, ge=2, le=3)


class BuildProjectCreateRequest(BaseModel):
    title: str = Field(..., min_length=1, max_length=200)
    category: str = Field(default="workspace", max_length=48)
    language: str = Field(default="python", max_length=32)
    summary: str = Field(default="", max_length=2000)
    payload: Dict[str, Any] = Field(default_factory=dict)
    status: str = Field(default="active", max_length=32)


class SqliteSandboxRequest(BaseModel):
    setupSql: str = Field(default="", max_length=20000)
    querySql: str = Field(..., min_length=1, max_length=20000)


@router.get("/ai/providers")
def get_ai_providers(
    authorization: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    require_user_from_bearer(db, authorization)
    gemini_ok = bool((settings.gemini_api_key or "").strip())
    ollama_url = os.getenv("OLLAMA_BASE_URL", "").strip()
    return {
        "activeDefault": "gemini" if gemini_ok else ("ollama" if ollama_url else "offline-deterministic"),
        "providers": [
            {
                "id": "gemini",
                "label": "Google Gemini",
                "configured": gemini_ok,
                "model": settings.gemini_model,
            },
            {
                "id": "ollama",
                "label": "Local Open-Source Model (Ollama)",
                "configured": bool(ollama_url),
                "endpointConfigured": bool(ollama_url),
            },
            {
                "id": "offline",
                "label": "Deterministic Execution & Retrieval Fallback",
                "configured": True,
                "model": "hashed-ngram-rag + rule-tracer",
            },
        ],
    }


@router.get("/rag/documents")
def api_list_rag_documents(
    authorization: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    user = require_user_from_bearer(db, authorization)
    return {"documents": list_user_documents(db, user.id)}


@router.post("/rag/documents")
def api_ingest_rag_document(
    req: RagIngestRequest,
    authorization: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    user = require_user_from_bearer(db, authorization)
    try:
        doc = ingest_user_document(
            db,
            user_id=user.id,
            title=req.title,
            content=req.content,
            source_type=req.sourceType,
        )
        return {"document": doc}
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.delete("/rag/documents/{document_id}")
def api_delete_rag_document(
    document_id: str,
    authorization: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    user = require_user_from_bearer(db, authorization)
    removed = delete_user_document(db, user.id, document_id)
    if not removed:
        raise HTTPException(status_code=404, detail="Document not found.")
    return {"deleted": True, "documentId": document_id}


@router.post("/rag/query")
async def api_query_rag(
    req: RagQueryRequest,
    authorization: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    user = require_user_from_bearer(db, authorization)
    return await answer_rag_query(
        db,
        user_id=user.id,
        query=req.query,
        top_k=req.topK,
        document_id=req.documentId,
    )


@router.get("/analytics/learner")
def api_get_learner_analytics(
    authorization: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    user = require_user_from_bearer(db, authorization)
    return compute_learner_analytics(db, user.id)


@router.post("/analytics/ml-lab/simulate")
def api_simulate_ml(
    req: MlSimulateRequest,
    authorization: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    require_user_from_bearer(db, authorization)
    return simulate_ml_algorithm(
        algorithm=req.algorithm,
        learning_rate=req.learningRate,
        iterations=req.iterations,
        k_clusters=req.kClusters,
    )


@router.get("/build/projects")
def api_list_build_projects(
    category: Optional[str] = None,
    authorization: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    user = require_user_from_bearer(db, authorization)
    q = db.query(BuildProjectModel).filter(BuildProjectModel.user_id == user.id)
    if category:
        q = q.filter(BuildProjectModel.category == category)
    rows = q.order_by(BuildProjectModel.updated_at.desc()).all()
    items = []
    for r in rows:
        try:
            payload = json.loads(r.payload_json or "{}")
        except Exception:
            payload = {}
        items.append(
            {
                "id": r.id,
                "title": r.title,
                "category": r.category,
                "language": r.language,
                "summary": r.summary,
                "payload": payload,
                "status": r.status,
                "createdAt": r.created_at.isoformat() if r.created_at else None,
                "updatedAt": r.updated_at.isoformat() if r.updated_at else None,
            }
        )
    return {"projects": items}


@router.post("/build/projects")
def api_save_build_project(
    req: BuildProjectCreateRequest,
    authorization: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    user = require_user_from_bearer(db, authorization)
    now = datetime.now(timezone.utc)
    proj = BuildProjectModel(
        id=str(uuid.uuid4()),
        user_id=user.id,
        title=req.title.strip(),
        category=req.category.strip() or "workspace",
        language=req.language.strip() or "python",
        summary=req.summary.strip(),
        payload_json=json.dumps(req.payload or {}),
        status=req.status.strip() or "active",
        created_at=now,
        updated_at=now,
    )
    db.add(proj)
    db.commit()
    return {
        "project": {
            "id": proj.id,
            "title": proj.title,
            "category": proj.category,
            "language": proj.language,
            "summary": proj.summary,
            "payload": req.payload or {},
            "status": proj.status,
            "createdAt": proj.created_at.isoformat(),
            "updatedAt": proj.updated_at.isoformat(),
        }
    }


@router.delete("/build/projects/{project_id}")
def api_delete_build_project(
    project_id: str,
    authorization: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    user = require_user_from_bearer(db, authorization)
    proj = (
        db.query(BuildProjectModel)
        .filter(BuildProjectModel.id == project_id, BuildProjectModel.user_id == user.id)
        .first()
    )
    if not proj:
        raise HTTPException(status_code=404, detail="Build project not found.")
    db.delete(proj)
    db.commit()
    return {"deleted": True, "projectId": project_id}


@router.post("/build/sqlite-sandbox")
def api_sqlite_sandbox(
    req: SqliteSandboxRequest,
    authorization: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    """Execute SQL statements strictly inside an ephemeral, isolated in-memory SQLite database."""
    require_user_from_bearer(db, authorization)
    conn = sqlite3.connect(":memory:")
    conn.row_factory = sqlite3.Row
    try:
        if req.setupSql.strip():
            conn.executescript(req.setupSql)
        cur = conn.cursor()
        cur.execute(req.querySql)
        columns = [d[0] for d in cur.description] if cur.description else []
        rows = [dict(zip(columns, r)) for r in cur.fetchmany(200)] if columns else []
        schema_rows = conn.execute(
            "SELECT name, sql FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'"
        ).fetchall()
        return {
            "success": True,
            "columns": columns,
            "rows": rows,
            "rowCount": len(rows),
            "tables": [{"name": s[0], "ddl": s[1]} for s in schema_rows],
            "isolation": "ephemeral-in-memory-sqlite",
        }
    except Exception as exc:
        return {
            "success": False,
            "error": str(exc),
            "columns": [],
            "rows": [],
            "rowCount": 0,
            "tables": [],
            "isolation": "ephemeral-in-memory-sqlite",
        }
    finally:
        conn.close()
