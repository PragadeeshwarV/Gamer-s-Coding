from __future__ import annotations

from collections import Counter
from datetime import datetime, timezone
import hashlib
import json
import math
import re
import time
import uuid
from typing import Any, Dict, List, Optional, Tuple

from sqlalchemy.orm import Session

from ..core.config import settings
from ..core.database import RagDocumentChunkModel, RagDocumentModel

VECTOR_DIM = 192
TOKEN_RE = re.compile(r"[a-zA-Z0-9_+#.-]{2,}")


def _tokenize(text: str) -> List[str]:
    return [tok.lower() for tok in TOKEN_RE.findall(text or "")]


def _hash_embedding(text: str, dim: int = VECTOR_DIM) -> List[float]:
    """Deterministic normalized hashed unigram + bigram vector embedding.

    Runs locally with zero external API keys or binary bloat while providing
    smooth semantic + lexical cosine similarity across code, notes, and docs.
    """
    vec = [0.0] * dim
    tokens = _tokenize(text)
    if not tokens:
        return vec

    features: List[Tuple[str, float]] = []
    for idx, tok in enumerate(tokens):
        features.append((tok, 1.0))
        if len(tok) >= 4:
            for j in range(len(tok) - 2):
                features.append((f"tri:{tok[j:j+3]}", 0.35))
        if idx + 1 < len(tokens):
            features.append((f"{tok}__{tokens[idx + 1]}", 0.75))

    for feat, weight in features:
        digest = hashlib.blake2b(feat.encode("utf-8"), digest_size=8).digest()
        bucket = int.from_bytes(digest[:4], "little") % dim
        sign = 1.0 if (digest[4] & 1) == 0 else -1.0
        vec[bucket] += sign * weight

    norm = math.sqrt(sum(v * v for v in vec))
    if norm > 0:
        vec = [round(v / norm, 5) for v in vec]
    return vec


def _cosine(a: List[float], b: List[float]) -> float:
    if not a or not b or len(a) != len(b):
        return 0.0
    return sum(x * y for x, y in zip(a, b))


def chunk_document_text(text: str, chunk_chars: int = 750, overlap_chars: int = 120) -> List[str]:
    """Split text/code into readable chunks preserving paragraph/line boundaries."""
    clean = (text or "").replace("\r\n", "\n").strip()
    if not clean:
        return []
    if len(clean) <= chunk_chars:
        return [clean]

    chunks: List[str] = []
    start = 0
    n = len(clean)
    while start < n:
        end = min(n, start + chunk_chars)
        if end < n:
            split_at = clean.rfind("\n\n", start + chunk_chars // 2, end)
            if split_at == -1:
                split_at = clean.rfind("\n", start + chunk_chars // 2, end)
            if split_at == -1:
                split_at = clean.rfind(" ", start + chunk_chars // 2, end)
            if split_at > start:
                end = split_at
        piece = clean[start:end].strip()
        if piece:
            chunks.append(piece)
        if end >= n:
            break
        start = max(start + 1, end - overlap_chars)
    return chunks


def ingest_user_document(
    db: Session,
    *,
    user_id: str,
    title: str,
    content: str,
    source_type: str = "note",
    metadata: Optional[Dict[str, Any]] = None,
) -> Dict[str, Any]:
    clean_title = (title or "Untitled Knowledge Source").strip()[:200]
    clean_content = (content or "").strip()
    if len(clean_content) < 10:
        raise ValueError("Document content must contain at least 10 characters.")
    if len(clean_content) > 250000:
        raise ValueError("Document exceeds 250,000 character indexing limit.")

    pieces = chunk_document_text(clean_content)
    doc_id = str(uuid.uuid4())
    now = datetime.now(timezone.utc)
    doc = RagDocumentModel(
        id=doc_id,
        user_id=user_id,
        title=clean_title,
        source_type=(source_type or "note")[:40],
        char_count=len(clean_content),
        chunk_count=len(pieces),
        embedding_backend="hashed-ngram-192d",
        metadata_json=json.dumps(metadata or {}),
        created_at=now,
    )
    db.add(doc)
    db.flush()

    for idx, piece in enumerate(pieces):
        vec = _hash_embedding(piece)
        tokens = _tokenize(piece)
        chunk = RagDocumentChunkModel(
            id=str(uuid.uuid4()),
            document_id=doc_id,
            user_id=user_id,
            chunk_index=idx,
            content=piece,
            token_count=len(tokens),
            embedding_json=json.dumps(vec),
            metadata_json=json.dumps({"title": clean_title, "sourceType": source_type}),
            created_at=now,
        )
        db.add(chunk)

    db.commit()
    return {
        "id": doc.id,
        "title": doc.title,
        "sourceType": doc.source_type,
        "charCount": doc.char_count,
        "chunkCount": doc.chunk_count,
        "embeddingBackend": doc.embedding_backend,
        "createdAt": doc.created_at.isoformat() if doc.created_at else None,
    }


def list_user_documents(db: Session, user_id: str) -> List[Dict[str, Any]]:
    rows = (
        db.query(RagDocumentModel)
        .filter(RagDocumentModel.user_id == user_id)
        .order_by(RagDocumentModel.created_at.desc())
        .all()
    )
    return [
        {
            "id": r.id,
            "title": r.title,
            "sourceType": r.source_type,
            "charCount": r.char_count,
            "chunkCount": r.chunk_count,
            "embeddingBackend": r.embedding_backend,
            "createdAt": r.created_at.isoformat() if r.created_at else None,
        }
        for r in rows
    ]


def delete_user_document(db: Session, user_id: str, doc_id: str) -> bool:
    doc = (
        db.query(RagDocumentModel)
        .filter(RagDocumentModel.id == doc_id, RagDocumentModel.user_id == user_id)
        .first()
    )
    if not doc:
        return False
    db.query(RagDocumentChunkModel).filter(
        RagDocumentChunkModel.document_id == doc_id,
        RagDocumentChunkModel.user_id == user_id,
    ).delete(synchronize_session=False)
    db.delete(doc)
    db.commit()
    return True


def retrieve_relevant_chunks(
    db: Session,
    *,
    user_id: str,
    query: str,
    top_k: int = 5,
    document_id: Optional[str] = None,
) -> Tuple[List[Dict[str, Any]], Dict[str, Any]]:
    t0 = time.perf_counter()
    clean_query = (query or "").strip()
    if not clean_query:
        return [], {"retrievedCount": 0, "avgScore": 0.0, "latencyMs": 0.0}

    q = db.query(RagDocumentChunkModel).filter(RagDocumentChunkModel.user_id == user_id)
    if document_id:
        q = q.filter(RagDocumentChunkModel.document_id == document_id)
    chunks = q.all()
    if not chunks:
        return [], {"retrievedCount": 0, "avgScore": 0.0, "latencyMs": round((time.perf_counter() - t0) * 1000, 2)}

    docs = {
        d.id: d.title
        for d in db.query(RagDocumentModel).filter(RagDocumentModel.user_id == user_id).all()
    }

    q_vec = _hash_embedding(clean_query)
    q_tokens = set(_tokenize(clean_query))
    scored: List[Dict[str, Any]] = []

    for ch in chunks:
        try:
            c_vec = json.loads(ch.embedding_json or "[]")
        except Exception:
            c_vec = []
        dense_score = max(0.0, _cosine(q_vec, c_vec))
        c_tokens = Counter(_tokenize(ch.content))
        overlap = sum(c_tokens[t] for t in q_tokens if t in c_tokens)
        lexical_score = min(1.0, overlap / max(1.0, len(q_tokens) * 1.5))
        combined = round(0.65 * dense_score + 0.35 * lexical_score, 4)
        if combined > 0.02:
            scored.append(
                {
                    "chunkId": ch.id,
                    "documentId": ch.document_id,
                    "documentTitle": docs.get(ch.document_id, "Knowledge Document"),
                    "chunkIndex": ch.chunk_index,
                    "content": ch.content,
                    "score": combined,
                    "denseScore": round(dense_score, 4),
                    "lexicalScore": round(lexical_score, 4),
                }
            )

    scored.sort(key=lambda item: item["score"], reverse=True)
    top = scored[: max(1, min(10, top_k))]
    avg_score = round(sum(item["score"] for item in top) / max(1, len(top)), 4) if top else 0.0
    latency = round((time.perf_counter() - t0) * 1000, 2)
    return top, {
        "retrievedCount": len(top),
        "candidatePoolCount": len(chunks),
        "avgScore": avg_score,
        "latencyMs": latency,
        "highConfidenceCitations": sum(1 for item in top if item["score"] >= 0.25),
    }


async def answer_rag_query(
    db: Session,
    *,
    user_id: str,
    query: str,
    top_k: int = 4,
    document_id: Optional[str] = None,
) -> Dict[str, Any]:
    citations, metrics = retrieve_relevant_chunks(
        db, user_id=user_id, query=query, top_k=top_k, document_id=document_id
    )
    if not citations:
        return {
            "answer": (
                "No indexed knowledge chunks matched your query yet. Upload or index a document, lesson summary, "
                "or source file in your Knowledge Base first so answers stay strictly grounded in your materials."
            ),
            "mode": "rag-empty-index",
            "citations": [],
            "metrics": metrics,
        }

    context_blocks = "\n\n".join(
        f"[{idx + 1}] Source: {c['documentTitle']} (Chunk #{c['chunkIndex'] + 1}, score={c['score']}):\n{c['content']}"
        for idx, c in enumerate(citations)
    )

    # Attempt grounded Gemini synthesis when configured
    gemini_key = (settings.gemini_api_key or "").strip()
    if gemini_key:
        try:
            from google import genai
            from google.genai import types

            client = genai.Client(api_key=gemini_key)
            prompt = (
                "Answer the user question strictly using ONLY the numbered retrieved sources below. "
                "Include inline bracket citations like [1], [2]. If the sources do not contain the answer, say so explicitly.\n\n"
                f"SOURCES:\n{context_blocks}\n\nQUESTION: {query}"
            )
            resp = await client.aio.models.generate_content(
                model=settings.gemini_model or "gemini-2.5-flash",
                contents=prompt,
                config=types.GenerateContentConfig(temperature=0.2, max_output_tokens=700),
            )
            text = (getattr(resp, "text", None) or "").strip()
            if text:
                return {
                    "answer": text,
                    "mode": "rag-gemini-grounded",
                    "citations": citations,
                    "metrics": metrics,
                }
        except Exception:
            pass

    # Deterministic grounded extraction fallback (never hallucinates uncited claims)
    lead = citations[0]
    summary_lines = [
        f"[{idx + 1}] **{c['documentTitle']}** (relevance {c['score']}): {c['content'][:280].strip()}{'...' if len(c['content']) > 280 else ''}"
        for idx, c in enumerate(citations)
    ]
    return {
        "answer": (
            f"Based on your indexed materials (highest match in **{lead['documentTitle']}** [1]):\n\n"
            + "\n\n".join(summary_lines)
        ),
        "mode": "rag-extractive-grounded",
        "citations": citations,
        "metrics": metrics,
    }
