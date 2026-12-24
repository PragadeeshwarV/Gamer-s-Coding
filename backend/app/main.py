from __future__ import annotations

import asyncio
import json
import time
import uuid
from collections import defaultdict, deque
from contextlib import asynccontextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional

from fastapi import Depends, FastAPI, File, Header, HTTPException, Request, Response, UploadFile, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse, StreamingResponse
from fastapi.staticfiles import StaticFiles
from starlette.concurrency import run_in_threadpool
from pydantic import BaseModel, Field
from sqlalchemy import or_
from sqlalchemy.orm import Session

from .core.config import PROJECT_ROOT, settings
from .core.database import (
    BookmarkModel,
    ChallengeSessionModel,
    ConversationMessageModel,
    ConversationModel,
    HumanInterviewRoomModel,
    HumanRoomParticipantModel,
    LearningSessionModel,
    NoteModel,
    SessionLocal,
    UserProgressModel,
    check_db_health,
    get_db,
    init_db,
)
from .routers.ai_workspace_router import router as ai_workspace_router
from .routers.auth_router import router as auth_router
from .routers.interview_router import router as interview_router
from .routers.platform_router import router as platform_router
from .routers.recording_router import router as recording_router
from .routers.recruitment_router import room_signal_hub, router as recruitment_router
from .services.recording_service import purge_expired_recordings
from .services.achievements_service import evaluate_and_unlock_achievements, get_or_create_progress
from .services.auth_service import require_user_from_bearer
from .services.ai_tutor import (
    TutorServiceError,
    ask_contextual_tutor,
    get_tutor_status,
    stream_contextual_tutor,
)
from .services.challenges_bank import (
    CHALLENGES_BANK,
    CHALLENGE_TOPICS,
    select_challenges_batch,
)
from .services.codebase_analyzer import analyze_codebase
from .services.executor import execute_visual_trace
from .services.glossary_service import query_glossary
from .services.ocr_service import DOCUMENT_EXTENSIONS, IMAGE_EXTENSIONS, extract_uploaded_document
from .services.question_analyzer import analyze_question_text
from .services.topic_guide import generate_topic_guide
from .services.zip_service import extract_zip_source_files

ALLOWED_CODE_EXTENSIONS = {
    ".py", ".js", ".jsx", ".mjs", ".ts", ".tsx",
    ".c", ".h", ".cpp", ".cc", ".cxx", ".hpp",
    ".java", ".dart", ".go", ".rs", ".php", ".cs",
    ".rb", ".kt", ".kts", ".swift",
    ".sql", ".html", ".htm", ".css", ".txt", ".md", ".json",
}
ALLOWED_UPLOAD_EXTENSIONS = ALLOWED_CODE_EXTENSIONS | IMAGE_EXTENSIONS | DOCUMENT_EXTENSIONS | {".zip"}


async def _recording_expiry_loop():
    while True:
        try:
            db = SessionLocal()
            try:
                purge_expired_recordings(db)
            finally:
                db.close()
        except Exception:
            pass
        await asyncio.sleep(30)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    init_db()
    task = asyncio.create_task(_recording_expiry_loop())
    try:
        yield
    finally:
        task.cancel()
        try:
            await task
        except asyncio.CancelledError:
            pass


app = FastAPI(
    title=settings.app_name,
    version="2.0.0",
    description="Gamer's Coding Visual Programming Learning Platform API — Deterministic Execution Tracer, Question Studio, DSA Academy, Persistent AI Chat History, Notes, and Uploads.",
    lifespan=lifespan,
)


@app.exception_handler(TutorServiceError)
async def tutor_service_exception_handler(_request: Request, exc: TutorServiceError):
    return JSONResponse(
        status_code=exc.status_code,
        content={
            "detail": exc.message,
            "errorType": exc.error_type,
            "retryable": exc.retryable,
        },
    )


@app.exception_handler(Exception)
async def unhandled_exception_handler(_request: Request, _exc: Exception):
    return JSONResponse(
        status_code=500,
        content={"detail": "Internal server error."},
    )

import os as _os

origins = [o.strip().rstrip("/") for o in settings.cors_origins.split(",") if o.strip()]
for extra_origin in settings.frontend_url.split(","):
    cleaned_origin = extra_origin.strip().rstrip("/")
    if cleaned_origin and cleaned_origin not in origins:
        origins.append(cleaned_origin)
for runtime_env_var in (
    "VERCEL_URL",
    "VERCEL_BRANCH_URL",
    "VERCEL_PROJECT_PRODUCTION_URL",
    "RAILWAY_PUBLIC_DOMAIN",
    "RAILWAY_STATIC_URL",
):
    runtime_host = _os.getenv(runtime_env_var, "").strip().rstrip("/")
    if runtime_host:
        runtime_origin = runtime_host if runtime_host.startswith("http") else f"https://{runtime_host}"
        if runtime_origin not in origins:
            origins.append(runtime_origin)
_allow_wildcard_only = origins == ["*"] and not settings.cors_origin_regex
app.add_middleware(
    CORSMiddleware,
    allow_origins=origins or ["*"],
    allow_origin_regex=settings.cors_origin_regex or None,
    allow_credentials=not _allow_wildcard_only,
    allow_methods=["*"],
    allow_headers=["*"],
)

_rate_buckets: Dict[str, deque] = defaultdict(deque)


@app.middleware("http")
async def rate_limit_middleware(request: Request, call_next):
    if request.url.path.startswith("/api/execute") or request.url.path.startswith("/api/tutor") or (
        request.url.path.startswith("/api/conversations/") and request.method == "POST" and request.url.path.endswith(("/messages", "/messages/stream"))
    ):
        ip = request.client.host if request.client else "local"
        now = time.time()
        bucket = _rate_buckets[ip]
        while bucket and now - bucket[0] > 60:
            bucket.popleft()
        if len(bucket) >= settings.rate_limit_per_minute:
            return JSONResponse(
                status_code=429,
                content={"detail": "Rate limit exceeded. Please pause a moment."},
            )
        bucket.append(now)
    return await call_next(request)


def _resolve_session_id(x_session_id: Optional[str]) -> str:
    if x_session_id and x_session_id.strip():
        clean = "".join(ch for ch in x_session_id.strip() if ch.isalnum() or ch in "-_")
        if clean:
            return clean[:120]
    return "default-session"


def _resolve_user_and_sid(
    authorization: Optional[str],
    x_session_id: Optional[str],
    db: Session,
):
    user = require_user_from_bearer(db, authorization)
    sid = _resolve_session_id(x_session_id)
    return user.id, sid


def _conv_owner_filter(uid: str, sid: str):
    return ConversationModel.user_id == uid


def _auto_title_from_message(text: str) -> str:
    cleaned = " ".join(text.strip().split())
    if not cleaned:
        return "New Chat"
    return cleaned[:52] + ("..." if len(cleaned) > 52 else "")


# ----------------- Pydantic Request Models -----------------


class ExecuteTraceRequest(BaseModel):
    code: str = Field(..., min_length=1, max_length=200000)
    language: str = Field(default="python")


class QuestionAnalyzeRequest(BaseModel):
    prompt: str = Field(..., min_length=3, max_length=30000)


class QuestionTestRequest(BaseModel):
    code: str = Field(..., min_length=1, max_length=200000)
    language: str = Field(default="python")
    testHarness: str = Field(default="")


class TopicLearnRequest(BaseModel):
    topic: str = Field(..., min_length=1, max_length=120)
    level: str = Field(default="beginner")
    provider: str = Field(default="gemini")
    apiKey: Optional[str] = None


class CodebaseFileInput(BaseModel):
    path: str = Field(..., min_length=1, max_length=300)
    content: str = Field(..., max_length=500000)


class CodebaseAnalyzeRequest(BaseModel):
    projectName: str = Field(default="Uploaded Project", max_length=120)
    files: List[CodebaseFileInput] = Field(..., min_length=1, max_length=120)


class TutorAskRequest(BaseModel):
    question: str = Field(default="", max_length=12000)
    level: str = Field(default="beginner")
    code: str = Field(default="")
    language: str = Field(default="python")
    currentStep: Optional[Dict[str, Any]] = None
    problemTitle: Optional[str] = None
    lessonTitle: Optional[str] = None
    executionSummary: Optional[Dict[str, Any]] = None
    recentMistakes: List[str] = Field(default_factory=list)
    history: List[Dict[str, Any]] = Field(default_factory=list)
    provider: str = Field(default="")
    apiKey: Optional[str] = None
    model: Optional[str] = None


class ConversationCreateRequest(BaseModel):
    title: str = Field(default="New Chat", max_length=200)
    contextType: str = Field(default="general", max_length=40)
    category: str = Field(default="general", max_length=64)
    context: Dict[str, Any] = Field(default_factory=dict)


class ConversationRenameRequest(BaseModel):
    title: Optional[str] = Field(default=None, min_length=1, max_length=200)
    category: Optional[str] = Field(default=None, max_length=64)
    notes: Optional[str] = Field(default=None, max_length=10000)
    isPinned: Optional[bool] = None
    context: Optional[Dict[str, Any]] = None


class ConversationMessageRequest(BaseModel):
    content: str = Field(default="", max_length=12000)
    level: str = Field(default="beginner")
    code: str = Field(default="")
    language: str = Field(default="python")
    currentStep: Optional[Dict[str, Any]] = None
    problemTitle: Optional[str] = None
    lessonTitle: Optional[str] = None
    executionSummary: Optional[Dict[str, Any]] = None
    recentMistakes: List[str] = Field(default_factory=list)
    provider: str = Field(default="")
    apiKey: Optional[str] = None
    model: Optional[str] = None
    retryLast: bool = Field(default=False)
    attachCodeContext: bool = Field(default=True)


class SessionCreateRequest(BaseModel):
    title: str = Field(..., min_length=1, max_length=200)
    mode: str = Field(..., pattern="^(code|question|codebase|playground)$")
    language: str = Field(default="python")
    content: str
    metadata: Dict[str, Any] = Field(default_factory=dict)


class BookmarkCreateRequest(BaseModel):
    title: str = Field(..., min_length=1, max_length=200)
    category: str = Field(..., min_length=1, max_length=64)
    targetId: str = Field(..., min_length=1, max_length=128)
    snippet: str = Field(default="")


class NoteCreateRequest(BaseModel):
    title: str = Field(..., min_length=1, max_length=200)
    body: str = Field(..., min_length=1, max_length=20000)
    conceptTag: str = Field(default="general", max_length=64)
    lessonId: Optional[str] = Field(default=None, max_length=128)
    codeLine: Optional[int] = None


class NoteUpdateRequest(BaseModel):
    title: Optional[str] = Field(default=None, min_length=1, max_length=200)
    body: Optional[str] = Field(default=None, min_length=1, max_length=20000)
    conceptTag: Optional[str] = Field(default=None, max_length=64)
    lessonId: Optional[str] = Field(default=None, max_length=128)
    codeLine: Optional[int] = None


class QuizVerifyRequest(BaseModel):
    challengeId: str
    userAnswer: str


class ProgressEventRequest(BaseModel):
    action: str = Field(
        ...,
        pattern="^(trace_run|question_analyzed|quiz_passed|quiz_mistake|concept_completed|lesson_completed|topic_visited|last_position)$",
    )
    conceptId: Optional[str] = None
    lessonId: Optional[str] = None
    topic: Optional[str] = None
    detail: Optional[str] = None
    position: Optional[Dict[str, Any]] = None


# ----------------- Core API Endpoints -----------------


@app.get("/api/health")
@app.get("/health")
def health_check():
    status = get_tutor_status()
    return {
        "status": "ok",
        "service": settings.app_name,
        "environment": settings.environment,
        "offlineReady": True,
        "database": check_db_health(),
        "tutor": status,
    }


@app.post("/api/execute/trace")
def run_trace(
    req: ExecuteTraceRequest,
    authorization: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    user = require_user_from_bearer(db, authorization)
    result = execute_visual_trace(req.code, req.language)
    try:
        prog = get_or_create_progress(db, user.id)
        prog.traces_run += 1
        prog.xp += 10
        achievements = json.loads(prog.achievements_json or "[]")
        if prog.traces_run >= 1 and "first_trace" not in achievements:
            achievements.append("first_trace")
        if "linked_list" in result.get("detectedConcepts", []) and "pointer_explorer" not in achievements:
            achievements.append("pointer_explorer")
        if "recursion" in result.get("detectedConcepts", []) and "recursion_climber" not in achievements:
            achievements.append("recursion_climber")
        prog.achievements_json = json.dumps(achievements)
        db.commit()
    except Exception:
        db.rollback()
    return result


@app.websocket("/ws/trace")
async def websocket_trace(websocket: WebSocket):
    token = websocket.query_params.get("token", "").strip()
    db = SessionLocal()
    try:
        require_user_from_bearer(db, f"Bearer {token}" if token else None)
    except HTTPException:
        # Accept first so the WebSocket handshake completes and the
        # close frame with the rejection code is properly delivered to
        # the client (Starlette requires the handshake before close).
        await websocket.accept()
        await websocket.close(code=4401)
        return
    finally:
        db.close()

    await websocket.accept()
    try:
        while True:
            raw = await websocket.receive_text()
            data = json.loads(raw)
            code = data.get("code", "")
            language = data.get("language", "python")
            result = execute_visual_trace(code, language)
            await websocket.send_json(result)
    except WebSocketDisconnect:
        return


@app.websocket("/ws/interview-room/{room_id}")
async def websocket_interview_room(websocket: WebSocket, room_id: str):
    token = websocket.query_params.get("token", "").strip()
    db = SessionLocal()

    # Determine whether this connection is authorised before accepting so we can
    # send a proper close code.  The WebSocket handshake MUST be accepted before
    # any close frame can be delivered – otherwise Starlette (and many real
    # clients) will never see the rejection reason.
    try:
        user = require_user_from_bearer(
            db,
            f"Bearer {token}" if token else None,
        )

        room = (
            db.query(HumanInterviewRoomModel)
            .filter(HumanInterviewRoomModel.id == room_id)
            .first()
        )

        if not room:
            await websocket.accept()
            await websocket.close(code=4404)
            return

        if room.status == "ended":
            await websocket.accept()
            await websocket.close(code=4409, reason="Interview room closed")
            return

        part = (
            db.query(HumanRoomParticipantModel)
            .filter(
                HumanRoomParticipantModel.room_id == room.id,
                HumanRoomParticipantModel.user_id == user.id,
            )
            .first()
        )

        if not part and room.creator_user_id != user.id:
            await websocket.accept()
            await websocket.close(code=4403)
            return

        if part and part.admission_status == "rejected":
            await websocket.accept()
            await websocket.close(code=4403, reason="Room admission rejected")
            return

        uid = user.id
        display_name = user.full_name
        is_admitted = bool(
            room.creator_user_id == uid
            or (part and part.admission_status == "admitted")
        )

    except HTTPException:
        # Accept first so the close frame is properly delivered.
        await websocket.accept()
        await websocket.close(code=4401)
        return

    finally:
        db.close()

    await room_signal_hub.connect(room_id, uid, websocket)

    await room_signal_hub.broadcast(
        room_id,
        {
            "type": "presence",
            "event": "joined",
            "userId": uid,
            "displayName": display_name,
            "admitted": is_admitted,
            "onlineUserIds": room_signal_hub.connected_user_ids(room_id),
        },
    )

    try:
        while True:
            raw = await websocket.receive_text()
            data = json.loads(raw)
            msg_type = str(data.get("type") or "")

            # Only hit the database when the participant is still in the
            # waiting room or when a "ping" message requests a fresh check.
            # Admitted users do not need a DB round-trip on every message —
            # this keeps two concurrent connections from contending on SQLite.
            if not is_admitted or msg_type == "ping_room_state":
                chk = SessionLocal()
                try:
                    current_room = (
                        chk.query(HumanInterviewRoomModel)
                        .filter(HumanInterviewRoomModel.id == room_id)
                        .first()
                    )

                    if not current_room or current_room.status == "ended":
                        await websocket.close(
                            code=4409,
                            reason="Interview room closed",
                        )
                        break

                    if current_room.creator_user_id == uid:
                        is_admitted = True
                    else:
                        p = (
                            chk.query(HumanRoomParticipantModel)
                            .filter(
                                HumanRoomParticipantModel.room_id == room_id,
                                HumanRoomParticipantModel.user_id == uid,
                            )
                            .first()
                        )

                        if not p or p.admission_status == "rejected":
                            await websocket.close(
                                code=4403,
                                reason="Room admission rejected",
                            )
                            break

                        is_admitted = p.admission_status == "admitted"

                finally:
                    chk.close()

            if not is_admitted:
                await websocket.send_json({
                    "type": "error",
                    "detail": "Waiting for creator admission.",
                })
                continue

            if msg_type in (
                "webrtc_offer",
                "webrtc_answer",
                "webrtc_ice",
            ) and data.get("toUserId"):
                await room_signal_hub.send_to_user(
                    room_id,
                    str(data["toUserId"]),
                    {
                        "type": msg_type,
                        "fromUserId": uid,
                        "fromDisplayName": display_name,
                        "sdp": data.get("sdp"),
                        "candidate": data.get("candidate"),
                    },
                )

            elif msg_type == "speaking_level":
                level = max(
                    0.0,
                    min(1.0, float(data.get("level", 0.0) or 0.0)),
                )
                await room_signal_hub.broadcast(
                    room_id,
                    {
                        "type": "speaking_level",
                        "userId": uid,
                        "level": level,
                    },
                    exclude_user_id=uid,
                )

            elif msg_type == "slide_sync":
                slide_idx = max(
                    0,
                    min(200, int(data.get("slideIndex", 0) or 0)),
                )
                await room_signal_hub.broadcast(
                    room_id,
                    {
                        "type": "slide_sync",
                        "userId": uid,
                        "slideIndex": slide_idx,
                    },
                    exclude_user_id=uid,
                )

    except WebSocketDisconnect:
        pass

    finally:
        room_signal_hub.disconnect(room_id, uid, websocket)

        await room_signal_hub.broadcast(
            room_id,
            {
                "type": "presence",
                "event": "left",
                "userId": uid,
                "onlineUserIds": room_signal_hub.connected_user_ids(room_id),
            },
        )


@app.post("/api/questions/analyze")
def analyze_question(
    req: QuestionAnalyzeRequest,
    authorization: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    user = require_user_from_bearer(db, authorization)
    analysis = analyze_question_text(req.prompt)
    prog = get_or_create_progress(db, user.id)
    prog.questions_analyzed += 1
    prog.xp += 15
    achievements = json.loads(prog.achievements_json or "[]")
    if "question_decoder" not in achievements:
        achievements.append("question_decoder")
    prog.achievements_json = json.dumps(achievements)
    db.commit()
    return analysis


@app.post("/api/questions/test")
def test_question_solution(
    req: QuestionTestRequest,
    authorization: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    require_user_from_bearer(db, authorization)
    harness = req.testHarness.strip() if req.language == "python" else ""
    harness_available = bool(harness)
    combined = req.code.rstrip()
    if harness_available:
        combined = f"{combined}\n\n# Automated Test Harness\n{harness}\nprint('ALL_TESTS_PASSED')"
    trace = execute_visual_trace(combined, req.language)
    last_stdout = trace["events"][-1]["stdout"] if trace.get("events") else []
    if harness_available:
        passed = bool(trace.get("success")) and any("ALL_TESTS_PASSED" in str(ln) for ln in last_stdout)
        message = None
    else:
        passed = False
        if req.language != "python":
            message = (
                "Automated test harnesses are only available for Python solutions right now. "
                "Use Run & Animate to inspect your code step by step."
            )
        else:
            message = (
                "No automated test assertions are defined for this problem yet. "
                "Use Run & Animate, or add assert statements to verify your output."
            )
    return {
        "passed": passed,
        "harnessAvailable": harness_available,
        "message": message,
        "trace": trace,
        "stdout": last_stdout,
        "error": trace.get("error"),
    }


@app.post("/api/questions/upload")
async def upload_question_document(
    file: UploadFile = File(...),
    authorization: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    user = require_user_from_bearer(db, authorization)
    safe_name = Path(file.filename or "question.txt").name
    ext = Path(safe_name).suffix.lower()
    if ext not in ALLOWED_UPLOAD_EXTENSIONS or ext == ".zip":
        raise HTTPException(
            status_code=400,
            detail=f"Unsupported file type '{ext}'. Upload PNG/JPG/WEBP images, PDF, DOCX, TXT/MD, or code files.",
        )
    raw_bytes = await file.read()
    if not raw_bytes:
        raise HTTPException(status_code=400, detail="Uploaded file is empty.")
    if len(raw_bytes) > settings.max_upload_bytes * 3:
        raise HTTPException(status_code=413, detail="Uploaded file exceeds 6 MB limit.")
    try:
        extracted = await run_in_threadpool(extract_uploaded_document, raw_bytes, safe_name)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    analysis = None
    if extracted.get("extractedText") and not extracted.get("isUnclear"):
        analysis = analyze_question_text(extracted["extractedText"])
        prog = get_or_create_progress(db, user.id)
        prog.questions_analyzed += 1
        db.commit()

    return {
        **extracted,
        "analysis": analysis,
    }


@app.post("/api/codebase/analyze")
def analyze_project(
    req: CodebaseAnalyzeRequest,
    authorization: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    require_user_from_bearer(db, authorization)
    files_payload = []
    for f in req.files:
        clean_path = f.path.replace("\\", "/").lstrip("/")
        if ".." in clean_path.split("/"):
            raise HTTPException(status_code=400, detail=f"Invalid file path: {f.path}")
        files_payload.append({"path": clean_path, "content": f.content})
    return analyze_codebase(req.projectName, files_payload)


@app.post("/api/codebase/upload")
async def upload_project_files(
    files: List[UploadFile] = File(...),
    authorization: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    require_user_from_bearer(db, authorization)
    if not files or len(files) > 120:
        raise HTTPException(status_code=400, detail="Upload between 1 and 120 source files.")

    parsed_inputs: List[Dict[str, str]] = []
    skipped_files: List[str] = []
    extracted_notices: List[str] = []
    total_bytes = 0
    max_total = settings.max_upload_bytes * 3
    project_name = "Uploaded Project"

    for uf in files:
        safe_name = Path(uf.filename or "file.py").name
        ext = Path(safe_name).suffix.lower()
        if ext not in ALLOWED_UPLOAD_EXTENSIONS:
            skipped_files.append(safe_name)
            continue
        raw_bytes = await uf.read()
        total_bytes += len(raw_bytes)
        if total_bytes > max_total:
            raise HTTPException(status_code=413, detail="Uploaded files exceed 6 MB total limit.")

        if ext == ".zip":
            try:
                zip_files, zip_skipped = extract_zip_source_files(raw_bytes, ALLOWED_CODE_EXTENSIONS)
                parsed_inputs.extend(zip_files)
                skipped_files.extend(zip_skipped)
                project_name = Path(safe_name).stem or "Uploaded ZIP Project"
                if not zip_files:
                    extracted_notices.append(f"{safe_name}: No supported source files found inside ZIP archive.")
            except ValueError as exc:
                raise HTTPException(status_code=400, detail=str(exc)) from exc
            continue

        if ext in IMAGE_EXTENSIONS or ext in (".pdf", ".docx"):
            try:
                doc_res = extract_uploaded_document(raw_bytes, safe_name)
                text = doc_res.get("extractedText") or ""
                if doc_res.get("warning"):
                    extracted_notices.append(f"{safe_name}: {doc_res['warning']}")
                if not text:
                    text = f"// Uploaded {safe_name} (no text extracted automatically)"
            except ValueError as exc:
                raise HTTPException(status_code=400, detail=str(exc)) from exc
        else:
            try:
                text = raw_bytes.decode("utf-8")
            except UnicodeDecodeError:
                text = raw_bytes.decode("latin-1", errors="replace")

        clean_rel = (uf.filename or safe_name).replace("\\", "/").lstrip("/")
        if ".." in clean_rel.split("/"):
            clean_rel = safe_name
        parsed_inputs.append({"path": clean_rel, "content": text})

    if not parsed_inputs:
        raise HTTPException(
            status_code=400,
            detail="No supported code, ZIP, document, or image files found in the selection.",
        )

    analysis = analyze_codebase(project_name, parsed_inputs)
    analysis["uploadedFiles"] = parsed_inputs
    analysis["skippedFiles"] = skipped_files
    analysis["notices"] = extracted_notices
    return analysis


@app.get("/api/tutor/status")
def tutor_status(
    authorization: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    require_user_from_bearer(db, authorization)
    return get_tutor_status()


@app.post("/api/tutor/ask")
async def tutor_ask(
    req: TutorAskRequest,
    authorization: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    require_user_from_bearer(db, authorization)
    return await ask_contextual_tutor(req.model_dump())


@app.post("/api/learn/topic")
async def learn_any_topic(
    req: TopicLearnRequest,
    authorization: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    require_user_from_bearer(db, authorization)
    return await generate_topic_guide(req.topic, req.level, req.provider, req.apiKey)


# ----------------- Persistent Conversations & Chat History -----------------


@app.get("/api/conversations")
def list_conversations(
    q: Optional[str] = None,
    authorization: Optional[str] = Header(default=None),
    x_session_id: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    uid, sid = _resolve_user_and_sid(authorization, x_session_id, db)
    rows = (
        db.query(ConversationModel)
        .filter(_conv_owner_filter(uid, sid))
        .order_by(ConversationModel.is_pinned.desc(), ConversationModel.updated_at.desc())
        .limit(80)
        .all()
    )
    needle = (q or "").strip().lower()
    items = []
    for c in rows:
        if needle:
            title_hit = needle in (c.title or "").lower() or needle in (c.notes or "").lower()
            msg_hit = any(needle in (m.content or "").lower() for m in c.messages)
            if not (title_hit or msg_hit):
                continue
        msg_count = len(c.messages)
        last_msg = c.messages[-1].content[:90] if c.messages else ""
        items.append({
            "id": c.id,
            "sessionId": c.session_id,
            "title": c.title,
            "category": c.category or "general",
            "notes": c.notes or "",
            "isPinned": bool(c.is_pinned),
            "contextType": c.context_type,
            "context": json.loads(c.context_json or "{}"),
            "messageCount": msg_count,
            "lastMessagePreview": last_msg,
            "createdAt": c.created_at.isoformat() if c.created_at else None,
            "updatedAt": c.updated_at.isoformat() if c.updated_at else None,
        })
    return {"sessionId": sid, "conversations": items}


@app.post("/api/conversations")
def create_conversation(
    req: ConversationCreateRequest,
    authorization: Optional[str] = Header(default=None),
    x_session_id: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    uid, sid = _resolve_user_and_sid(authorization, x_session_id, db)
    cid = f"conv_{uuid.uuid4().hex[:12]}"
    now = datetime.now(timezone.utc)
    conv = ConversationModel(
        id=cid,
        user_id=uid,
        session_id=sid,
        title=req.title.strip() or "New Chat",
        category=(req.category or "general").strip(),
        context_type=req.contextType,
        context_json=json.dumps(req.context),
        created_at=now,
        updated_at=now,
    )
    db.add(conv)
    db.commit()
    return {
        "id": cid,
        "sessionId": sid,
        "title": conv.title,
        "category": conv.category,
        "notes": "",
        "isPinned": False,
        "contextType": conv.context_type,
        "context": req.context,
        "messages": [],
        "createdAt": now.isoformat(),
        "updatedAt": now.isoformat(),
    }


@app.get("/api/conversations/{conversation_id}")
def get_conversation(
    conversation_id: str,
    authorization: Optional[str] = Header(default=None),
    x_session_id: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    uid, sid = _resolve_user_and_sid(authorization, x_session_id, db)
    conv = (
        db.query(ConversationModel)
        .filter(ConversationModel.id == conversation_id, _conv_owner_filter(uid, sid))
        .first()
    )
    if not conv:
        raise HTTPException(status_code=404, detail="Conversation not found for this session.")
    msgs = (
        db.query(ConversationMessageModel)
        .filter(ConversationMessageModel.conversation_id == conv.id)
        .order_by(ConversationMessageModel.created_at.asc())
        .all()
    )
    return {
        "id": conv.id,
        "sessionId": conv.session_id,
        "title": conv.title,
        "category": conv.category or "general",
        "notes": conv.notes or "",
        "isPinned": bool(conv.is_pinned),
        "contextType": conv.context_type,
        "context": json.loads(conv.context_json or "{}"),
        "createdAt": conv.created_at.isoformat() if conv.created_at else None,
        "updatedAt": conv.updated_at.isoformat() if conv.updated_at else None,
        "messages": [
            {
                "id": m.id,
                "conversationId": m.conversation_id,
                "role": m.role,
                "content": m.content,
                "metadata": json.loads(m.metadata_json or "{}"),
                "createdAt": m.created_at.isoformat() if m.created_at else None,
            }
            for m in msgs
        ],
    }


@app.patch("/api/conversations/{conversation_id}")
def update_conversation(
    conversation_id: str,
    req: ConversationRenameRequest,
    authorization: Optional[str] = Header(default=None),
    x_session_id: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    uid, sid = _resolve_user_and_sid(authorization, x_session_id, db)
    conv = (
        db.query(ConversationModel)
        .filter(ConversationModel.id == conversation_id, _conv_owner_filter(uid, sid))
        .first()
    )
    if not conv:
        raise HTTPException(status_code=404, detail="Conversation not found for this session.")
    if req.title is not None:
        conv.title = req.title.strip()
    if req.category is not None:
        conv.category = req.category.strip()
    if req.notes is not None:
        conv.notes = req.notes
    if req.isPinned is not None:
        conv.is_pinned = req.isPinned
    if req.context is not None:
        conv.context_json = json.dumps(req.context)
    conv.updated_at = datetime.now(timezone.utc)
    db.commit()
    return {
        "id": conv.id,
        "title": conv.title,
        "category": conv.category or "general",
        "notes": conv.notes or "",
        "isPinned": bool(conv.is_pinned),
        "context": json.loads(conv.context_json or "{}"),
        "updatedAt": conv.updated_at.isoformat(),
    }


@app.delete("/api/conversations/{conversation_id}")
def delete_conversation(
    conversation_id: str,
    authorization: Optional[str] = Header(default=None),
    x_session_id: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    uid, sid = _resolve_user_and_sid(authorization, x_session_id, db)
    conv = (
        db.query(ConversationModel)
        .filter(ConversationModel.id == conversation_id, _conv_owner_filter(uid, sid))
        .first()
    )
    if not conv:
        raise HTTPException(status_code=404, detail="Conversation not found for this session.")
    db.delete(conv)
    db.commit()
    return {"deleted": True, "id": conversation_id}


def _prepare_conversation_turn(conv: ConversationModel, req: ConversationMessageRequest, db: Session):
    prior_rows = (
        db.query(ConversationMessageModel)
        .filter(ConversationMessageModel.conversation_id == conv.id)
        .order_by(ConversationMessageModel.created_at.asc())
        .all()
    )
    existing_user_msg: Optional[ConversationMessageModel] = None
    prompt_text = req.content.strip()

    if req.retryLast and prior_rows:
        # If retrying the last turn, drop any trailing assistant answer and reuse the last user message
        if prior_rows[-1].role == "assistant":
            db.delete(prior_rows[-1])
            db.commit()
            prior_rows = prior_rows[:-1]
        if prior_rows and prior_rows[-1].role == "user":
            existing_user_msg = prior_rows[-1]
            if not prompt_text:
                prompt_text = existing_user_msg.content
            prior_rows = prior_rows[:-1]

    history_payload = [{"role": r.role, "content": r.content} for r in prior_rows]
    stored_ctx = json.loads(conv.context_json or "{}")
    stored_ctx.update({
        "language": req.language,
        "problemTitle": req.problemTitle or stored_ctx.get("problemTitle"),
        "lessonTitle": req.lessonTitle or stored_ctx.get("lessonTitle"),
        "code": req.code[:4000] if req.code else stored_ctx.get("code", ""),
        "lastLine": req.currentStep.get("line") if req.currentStep else stored_ctx.get("lastLine"),
    })
    tutor_payload = {
        "question": prompt_text,
        "level": req.level,
        "code": (req.code if req.code else stored_ctx.get("code", "")) if req.attachCodeContext else "",
        "language": req.language,
        "currentStep": req.currentStep if req.attachCodeContext else None,
        "problemTitle": req.problemTitle or stored_ctx.get("problemTitle"),
        "lessonTitle": req.lessonTitle or stored_ctx.get("lessonTitle"),
        "executionSummary": req.executionSummary if req.attachCodeContext else None,
        "recentMistakes": req.recentMistakes,
        "history": history_payload,
        "provider": req.provider,
        "apiKey": req.apiKey,
        "model": req.model,
    }
    return prior_rows, existing_user_msg, prompt_text, stored_ctx, tutor_payload


def _persist_conversation_turn(
    conv: ConversationModel,
    req: ConversationMessageRequest,
    prior_count: int,
    existing_user_msg: Optional[ConversationMessageModel],
    prompt_text: str,
    stored_ctx: Dict[str, Any],
    tutor_reply: Dict[str, Any],
    db: Session,
):
    now_user = datetime.now(timezone.utc)
    if existing_user_msg is not None:
        user_msg = existing_user_msg
    else:
        user_msg = ConversationMessageModel(
            id=f"msg_{uuid.uuid4().hex[:12]}",
            conversation_id=conv.id,
            role="user",
            content=prompt_text,
            metadata_json=json.dumps({"language": req.language, "level": req.level}),
            created_at=now_user,
        )
        db.add(user_msg)

    if conv.title in ("New Chat", "Untitled Chat") and prior_count == 0:
        conv.title = _auto_title_from_message(prompt_text)

    conv.context_json = json.dumps(stored_ctx)
    now_assistant = datetime.now(timezone.utc)
    assistant_meta = {
        "mode": tutor_reply.get("mode", "gemini"),
        "model": tutor_reply.get("model"),
        "suggestedFollowUps": tutor_reply.get("suggestedFollowUps", []),
        "notice": tutor_reply.get("notice"),
    }
    assistant_msg = ConversationMessageModel(
        id=f"msg_{uuid.uuid4().hex[:12]}",
        conversation_id=conv.id,
        role="assistant",
        content=tutor_reply["answer"],
        metadata_json=json.dumps(assistant_meta),
        created_at=now_assistant,
    )
    db.add(assistant_msg)
    conv.updated_at = now_assistant
    db.commit()

    return {
        "conversationId": conv.id,
        "title": conv.title,
        "userMessage": {
            "id": user_msg.id,
            "conversationId": conv.id,
            "role": "user",
            "content": user_msg.content,
            "createdAt": (user_msg.created_at or now_user).isoformat(),
        },
        "assistantMessage": {
            "id": assistant_msg.id,
            "conversationId": conv.id,
            "role": "assistant",
            "content": assistant_msg.content,
            "metadata": assistant_meta,
            "createdAt": now_assistant.isoformat(),
        },
    }


@app.delete("/api/conversations/{conversation_id}/messages")
def clear_conversation_messages(
    conversation_id: str,
    authorization: Optional[str] = Header(default=None),
    x_session_id: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    uid, sid = _resolve_user_and_sid(authorization, x_session_id, db)
    conv = (
        db.query(ConversationModel)
        .filter(ConversationModel.id == conversation_id, _conv_owner_filter(uid, sid))
        .first()
    )
    if not conv:
        raise HTTPException(status_code=404, detail="Conversation not found for this session.")
    db.query(ConversationMessageModel).filter(ConversationMessageModel.conversation_id == conv.id).delete()
    conv.title = "New Chat"
    conv.updated_at = datetime.now(timezone.utc)
    db.commit()
    return {"cleared": True, "id": conv.id}


@app.post("/api/conversations/{conversation_id}/messages")
async def send_conversation_message(
    conversation_id: str,
    req: ConversationMessageRequest,
    authorization: Optional[str] = Header(default=None),
    x_session_id: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    uid, sid = _resolve_user_and_sid(authorization, x_session_id, db)
    conv = (
        db.query(ConversationModel)
        .filter(ConversationModel.id == conversation_id, _conv_owner_filter(uid, sid))
        .first()
    )
    if not conv:
        raise HTTPException(status_code=404, detail="Conversation not found for this session.")

    prior_rows, existing_user_msg, prompt_text, stored_ctx, tutor_payload = _prepare_conversation_turn(conv, req, db)
    tutor_reply = await ask_contextual_tutor(tutor_payload)
    return _persist_conversation_turn(
        conv, req, len(prior_rows), existing_user_msg, prompt_text, stored_ctx, tutor_reply, db
    )


@app.post("/api/conversations/{conversation_id}/messages/stream")
async def stream_conversation_message(
    conversation_id: str,
    req: ConversationMessageRequest,
    authorization: Optional[str] = Header(default=None),
    x_session_id: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    uid, sid = _resolve_user_and_sid(authorization, x_session_id, db)
    conv = (
        db.query(ConversationModel)
        .filter(ConversationModel.id == conversation_id, _conv_owner_filter(uid, sid))
        .first()
    )
    if not conv:
        raise HTTPException(status_code=404, detail="Conversation not found for this session.")

    prior_rows, existing_user_msg, prompt_text, stored_ctx, tutor_payload = _prepare_conversation_turn(conv, req, db)

    async def event_stream():
        try:
            final_result: Optional[Dict[str, Any]] = None
            async for item in stream_contextual_tutor(tutor_payload):
                if item["type"] == "chunk":
                    yield f"data: {json.dumps({'type': 'chunk', 'delta': item['delta']})}\n\n"
                elif item["type"] == "complete":
                    final_result = item["result"]
            if final_result is not None:
                saved = _persist_conversation_turn(
                    conv, req, len(prior_rows), existing_user_msg, prompt_text, stored_ctx, final_result, db
                )
                yield f"data: {json.dumps({'type': 'done', **saved})}\n\n"
        except TutorServiceError as exc:
            err_payload = {
                "type": "error",
                "errorType": exc.error_type,
                "message": exc.message,
                "retryable": exc.retryable,
            }
            yield f"data: {json.dumps(err_payload)}\n\n"
        except Exception:
            err_payload = {
                "type": "error",
                "errorType": "stream_error",
                "message": "Streaming interrupted while reaching Mayura AI. Please click Retry.",
                "retryable": True,
            }
            yield f"data: {json.dumps(err_payload)}\n\n"

    return StreamingResponse(
        event_stream(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )


# ----------------- Dynamic Challenges & Glossary -----------------


def _get_challenge_session(sid: str, db: Session) -> ChallengeSessionModel:
    row = db.query(ChallengeSessionModel).filter(ChallengeSessionModel.session_id == sid).first()
    if not row:
        row = ChallengeSessionModel(
            session_id=sid,
            state_json=json.dumps({
                "activeIds": [],
                "completedIds": [],
                "attemptedIds": [],
                "topic": "all",
                "difficulty": "all",
            }),
            updated_at=datetime.now(timezone.utc),
        )
        db.add(row)
        db.commit()
    return row


def _public_challenge_view(ch: Dict[str, Any], completed_set: set, attempted_set: set) -> Dict[str, Any]:
    return {
        "id": ch["id"],
        "type": ch["type"],
        "topic": ch["topic"],
        "difficulty": ch["difficulty"],
        "language": ch["language"],
        "relatedLessonId": ch.get("relatedLessonId"),
        "title": ch["title"],
        "code": ch["code"],
        "question": ch["question"],
        "options": ch["options"],
        "completed": ch["id"] in completed_set,
        "attempted": ch["id"] in attempted_set,
    }


@app.get("/api/challenges")
def list_challenges(
    topic: str = "all",
    difficulty: str = "all",
    refresh: bool = False,
    authorization: Optional[str] = Header(default=None),
    x_session_id: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    uid, _sid = _resolve_user_and_sid(authorization, x_session_id, db)
    row = _get_challenge_session(f"user_{uid}", db)
    state = json.loads(row.state_json or "{}")
    selected, new_state = select_challenges_batch(
        state=state,
        topic=(topic or "all").strip().lower(),
        difficulty=(difficulty or "all").strip().lower(),
        refresh=refresh,
        batch_size=6,
    )
    row.state_json = json.dumps(new_state)
    row.updated_at = datetime.now(timezone.utc)
    db.commit()

    completed_set = set(new_state.get("completedIds", []))
    attempted_set = set(new_state.get("attemptedIds", []))
    return {
        "challenges": [_public_challenge_view(c, completed_set, attempted_set) for c in selected],
        "topics": CHALLENGE_TOPICS,
        "completedIds": list(completed_set),
        "attemptedIds": list(attempted_set),
        "totalBankCount": len(CHALLENGES_BANK),
    }


@app.post("/api/challenges/verify")
def verify_challenge(
    req: QuizVerifyRequest,
    authorization: Optional[str] = Header(default=None),
    x_session_id: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    uid, _sid = _resolve_user_and_sid(authorization, x_session_id, db)
    challenge = next((c for c in CHALLENGES_BANK if c["id"] == req.challengeId), None)
    if not challenge:
        raise HTTPException(status_code=404, detail="Challenge not found.")
    correct = req.userAnswer.strip() == challenge["correctAnswer"]

    row = _get_challenge_session(f"user_{uid}", db)
    state = json.loads(row.state_json or "{}")
    attempted_ids = list(state.get("attemptedIds", []))
    completed_ids = list(state.get("completedIds", []))
    if req.challengeId not in attempted_ids:
        attempted_ids.append(req.challengeId)
    if correct and req.challengeId not in completed_ids:
        completed_ids.append(req.challengeId)
    state["attemptedIds"] = attempted_ids
    state["completedIds"] = completed_ids
    row.state_json = json.dumps(state)
    row.updated_at = datetime.now(timezone.utc)

    prog = get_or_create_progress(db, uid)
    quiz_res = json.loads(prog.quiz_results_json or "{}")
    quiz_res[req.challengeId] = correct
    prog.quiz_results_json = json.dumps(quiz_res)
    if correct:
        prog.quizzes_passed += 1
    else:
        mistakes = json.loads(prog.mistakes_json or "[]")
        entry = f"{challenge['title']}: {challenge['explanation']}"
        if entry not in mistakes:
            mistakes.append(entry)
        prog.mistakes_json = json.dumps(mistakes[-15:])
    db.commit()
    return {
        "correct": correct,
        "correctAnswer": challenge["correctAnswer"],
        "explanation": challenge["explanation"],
        "completedIds": completed_ids,
        "attemptedIds": attempted_ids,
        "totalBankCount": len(CHALLENGES_BANK),
    }


@app.get("/api/glossary")
def get_glossary(
    q: Optional[str] = None,
    topic: Optional[str] = None,
    authorization: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    require_user_from_bearer(db, authorization)
    return query_glossary(q=q, topic=topic)


# ----------------- Verified Multi-Platform Releases -----------------


import hashlib
import urllib.request
import zipfile

APP_RELEASE_VERSION = "1.0.0"
RELEASE_DIR = PROJECT_ROOT / "release-builds"
MIN_RELEASE_ARTIFACT_BYTES = 100 * 1024
_SHA256_CACHE: Dict[str, tuple[float, int, str]] = {}
_REMOTE_PROBE_CACHE: Dict[str, tuple[float, bool, int]] = {}

RELEASE_ARTIFACTS = {
    "windows": {
        "filename": "Gamers-Coding-Setup.exe",
        "label": "Windows Installer (.exe)",
        "mime": "application/vnd.microsoft.portable-executable",
        "version": APP_RELEASE_VERSION,
        "osRequirement": "Windows 10 / 11 (64-bit x64)",
        "packageId": "com.gamerscoding.desktop",
        "envUrlKey": "WINDOWS_INSTALLER_URL",
    },
    "android": {
        "filename": "gamers-coding-android.apk",
        "label": "Android Application (.apk)",
        "mime": "application/vnd.android.package-archive",
        "version": APP_RELEASE_VERSION,
        "osRequirement": "Android 8.0+ (API 26+) · Portrait & Landscape",
        "packageId": "com.gamerscoding.app",
        "envUrlKey": "ANDROID_APK_URL",
    },
    "android_aab": {
        "filename": "gamers-coding-android.aab",
        "label": "Android App Bundle (.aab)",
        "mime": "application/octet-stream",
        "version": APP_RELEASE_VERSION,
        "osRequirement": "Google Play App Bundle",
        "packageId": "com.gamerscoding.app",
        "envUrlKey": "ANDROID_AAB_URL",
    },
}


def _cached_sha256(path: Path) -> str:
    st = path.stat()
    key = str(path)
    prev = _SHA256_CACHE.get(key)
    if prev and prev[0] == st.st_mtime and prev[1] == st.st_size:
        return prev[2]
    h = hashlib.sha256()
    with path.open("rb") as fh:
        for chunk in iter(lambda: fh.read(1024 * 1024), b""):
            h.update(chunk)
    digest = h.hexdigest()
    _SHA256_CACHE[key] = (st.st_mtime, st.st_size, digest)
    return digest


def _probe_remote_artifact(url: str) -> tuple[bool, int]:
    now = time.time()
    cached = _REMOTE_PROBE_CACHE.get(url)
    if cached and (now - cached[0]) < 120:
        return cached[1], cached[2]
    try:
        req = urllib.request.Request(url, method="HEAD", headers={"User-Agent": "GamersCodingReleaseCheck/1.0"})
        with urllib.request.urlopen(req, timeout=4) as resp:
            cl = int(resp.headers.get("Content-Length") or "0")
            ok = resp.status == 200 and (cl == 0 or cl >= MIN_RELEASE_ARTIFACT_BYTES)
            _REMOTE_PROBE_CACHE[url] = (now, ok, cl)
            return ok, cl
    except Exception:
        _REMOTE_PROBE_CACHE[url] = (now, False, 0)
        return False, 0


DEFAULT_RELEASE_BASE_URL = "https://github.com/PragadeeshwarV/Gamer-s-Coding/releases/download/v1.0.0"


def _resolve_remote_artifact_url(platform_id: str, spec: Dict[str, Any]) -> Optional[str]:
    explicit = _os.getenv(spec["envUrlKey"], "").strip()
    if explicit and explicit.startswith(("https://", "http://")):
        return explicit
    base = _os.getenv("RELEASE_ARTIFACTS_BASE_URL", "").strip().rstrip("/")
    if base and base.startswith(("https://", "http://")):
        return f"{base}/{spec['filename']}"
    if platform_id in ("windows", "android"):
        return f"{DEFAULT_RELEASE_BASE_URL}/{spec['filename']}"
    return None


def _is_valid_release_artifact(platform_id: str, path: Path) -> bool:
    if not path.is_file() or path.stat().st_size < MIN_RELEASE_ARTIFACT_BYTES:
        return False
    try:
        if platform_id == "windows":
            with path.open("rb") as f:
                return f.read(2) == b"MZ"
        if platform_id == "android":
            if not zipfile.is_zipfile(path):
                return False
            with zipfile.ZipFile(path, "r") as zf:
                return "AndroidManifest.xml" in zf.namelist()
        if platform_id == "android_aab":
            if not zipfile.is_zipfile(path):
                return False
            with zipfile.ZipFile(path, "r") as zf:
                names = set(zf.namelist())
                return "BundleConfig.pb" in names or "base/manifest/AndroidManifest.xml" in names
    except Exception:
        return False
    return False


@app.get("/api/downloads")
def list_verified_downloads():
    items: Dict[str, Any] = {}
    for key, spec in RELEASE_ARTIFACTS.items():
        path = RELEASE_DIR / spec["filename"]
        exists = _is_valid_release_artifact(key, path)
        if exists:
            st = path.stat()
            items[key] = {
                "platform": key,
                "label": spec["label"],
                "filename": spec["filename"],
                "version": spec["version"],
                "osRequirement": spec["osRequirement"],
                "packageId": spec["packageId"],
                "available": True,
                "sizeBytes": st.st_size,
                "sha256": _cached_sha256(path),
                "updatedAt": datetime.fromtimestamp(st.st_mtime, tz=timezone.utc).isoformat(),
                "source": "local_release",
                "downloadUrl": f"/api/downloads/{key}",
            }
        else:
            remote_url = _resolve_remote_artifact_url(key, spec)
            remote_ok, remote_size = _probe_remote_artifact(remote_url) if remote_url else (False, 0)
            items[key] = {
                "platform": key,
                "label": spec["label"],
                "filename": spec["filename"],
                "version": spec["version"],
                "osRequirement": spec["osRequirement"],
                "packageId": spec["packageId"],
                "available": remote_ok,
                "sizeBytes": remote_size if remote_ok else 0,
                "sha256": None,
                "updatedAt": None,
                "source": "remote_release" if remote_ok else "unavailable",
                "downloadUrl": remote_url if remote_ok else None,
            }
    return {"version": APP_RELEASE_VERSION, "downloads": items}


def _serve_verified_artifact(platform_id: str, head_only: bool = False):
    spec = RELEASE_ARTIFACTS.get(platform_id)
    if not spec:
        raise HTTPException(status_code=404, detail="Unknown download platform.")
    path = RELEASE_DIR / spec["filename"]
    if not _is_valid_release_artifact(platform_id, path):
        raise HTTPException(
            status_code=404,
            detail=f"Verified build for '{platform_id}' is not currently available.",
        )
    stat = path.stat()
    headers = {
        "Content-Disposition": f'attachment; filename="{spec["filename"]}"',
        "Content-Length": str(stat.st_size),
        "Accept-Ranges": "bytes",
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "no-store",
    }
    if head_only:
        return Response(status_code=200, media_type=spec["mime"], headers=headers)
    return FileResponse(
        path=path,
        media_type=spec["mime"],
        filename=spec["filename"],
        headers={
            "X-Content-Type-Options": "nosniff",
            "Cache-Control": "no-store",
        },
    )


@app.get("/api/downloads/{platform_id}")
def download_verified_artifact(platform_id: str):
    return _serve_verified_artifact(platform_id, head_only=False)


@app.head("/api/downloads/{platform_id}", include_in_schema=False)
def head_verified_artifact(platform_id: str):
    return _serve_verified_artifact(platform_id, head_only=True)


# ----------------- Persistence: Sessions, Bookmarks, Notes, Progress -----------------


@app.get("/api/sessions")
def list_sessions(
    authorization: Optional[str] = Header(default=None),
    x_session_id: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    uid, _sid = _resolve_user_and_sid(authorization, x_session_id, db)
    rows = (
        db.query(LearningSessionModel)
        .filter(LearningSessionModel.user_id == uid)
        .order_by(LearningSessionModel.updated_at.desc())
        .limit(30)
        .all()
    )
    return {
        "sessions": [
            {
                "id": r.id,
                "title": r.title,
                "mode": r.mode,
                "language": r.language,
                "content": r.content,
                "metadata": json.loads(r.metadata_json or "{}"),
                "createdAt": r.created_at.isoformat() if r.created_at else None,
            }
            for r in rows
        ]
    }


@app.post("/api/sessions")
def create_session(
    req: SessionCreateRequest,
    authorization: Optional[str] = Header(default=None),
    x_session_id: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    uid, s_id = _resolve_user_and_sid(authorization, x_session_id, db)
    sid = str(uuid.uuid4())[:12]
    row = LearningSessionModel(
        id=sid,
        user_id=uid,
        session_id=s_id,
        title=req.title,
        mode=req.mode,
        language=req.language,
        content=req.content,
        metadata_json=json.dumps(req.metadata),
    )
    db.add(row)
    db.commit()
    return {"id": sid, "title": req.title, "mode": req.mode}


@app.get("/api/sessions/{session_id}")
def get_session(
    session_id: str,
    authorization: Optional[str] = Header(default=None),
    x_session_id: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    uid, _sid = _resolve_user_and_sid(authorization, x_session_id, db)
    row = (
        db.query(LearningSessionModel)
        .filter(LearningSessionModel.id == session_id, LearningSessionModel.user_id == uid)
        .first()
    )
    if not row:
        raise HTTPException(status_code=404, detail="Session not found.")
    return {
        "id": row.id,
        "title": row.title,
        "mode": row.mode,
        "language": row.language,
        "content": row.content,
        "metadata": json.loads(row.metadata_json or "{}"),
    }


@app.delete("/api/sessions/{session_id}")
def delete_session(
    session_id: str,
    authorization: Optional[str] = Header(default=None),
    x_session_id: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    uid, _sid = _resolve_user_and_sid(authorization, x_session_id, db)
    row = (
        db.query(LearningSessionModel)
        .filter(LearningSessionModel.id == session_id, LearningSessionModel.user_id == uid)
        .first()
    )
    if not row:
        raise HTTPException(status_code=404, detail="Session not found.")
    db.delete(row)
    db.commit()
    return {"deleted": True}


@app.get("/api/bookmarks")
def list_bookmarks(
    authorization: Optional[str] = Header(default=None),
    x_session_id: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    uid, _sid = _resolve_user_and_sid(authorization, x_session_id, db)
    rows = (
        db.query(BookmarkModel)
        .filter(BookmarkModel.user_id == uid)
        .order_by(BookmarkModel.created_at.desc())
        .all()
    )
    return {
        "bookmarks": [
            {
                "id": r.id,
                "title": r.title,
                "category": r.category,
                "targetId": r.target_id,
                "snippet": r.snippet,
                "createdAt": r.created_at.isoformat() if r.created_at else None,
            }
            for r in rows
        ]
    }


@app.post("/api/bookmarks")
def create_bookmark(
    req: BookmarkCreateRequest,
    authorization: Optional[str] = Header(default=None),
    x_session_id: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    uid, s_id = _resolve_user_and_sid(authorization, x_session_id, db)
    bid = str(uuid.uuid4())[:10]
    row = BookmarkModel(
        id=bid,
        user_id=uid,
        session_id=s_id,
        title=req.title,
        category=req.category,
        target_id=req.targetId,
        snippet=req.snippet,
    )
    db.add(row)
    db.commit()
    return {"id": bid, "title": req.title}


@app.delete("/api/bookmarks/{bookmark_id}")
def delete_bookmark(
    bookmark_id: str,
    authorization: Optional[str] = Header(default=None),
    x_session_id: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    uid, _sid = _resolve_user_and_sid(authorization, x_session_id, db)
    row = (
        db.query(BookmarkModel)
        .filter(BookmarkModel.id == bookmark_id, BookmarkModel.user_id == uid)
        .first()
    )
    if not row:
        raise HTTPException(status_code=404, detail="Bookmark not found.")
    db.delete(row)
    db.commit()
    return {"deleted": True}


def _serialize_note(r: NoteModel) -> Dict[str, Any]:
    return {
        "id": r.id,
        "title": r.title,
        "body": r.body,
        "conceptTag": r.concept_tag,
        "lessonId": r.lesson_id,
        "codeLine": r.code_line,
        "createdAt": r.created_at.isoformat() if r.created_at else None,
        "updatedAt": r.updated_at.isoformat() if r.updated_at else (r.created_at.isoformat() if r.created_at else None),
    }


@app.get("/api/notes")
def list_notes(
    q: Optional[str] = None,
    topic: Optional[str] = None,
    authorization: Optional[str] = Header(default=None),
    x_session_id: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    uid, _sid = _resolve_user_and_sid(authorization, x_session_id, db)
    query = db.query(NoteModel).filter(NoteModel.user_id == uid)
    if topic and topic != "all":
        query = query.filter(NoteModel.concept_tag == topic)
    rows = query.order_by(NoteModel.created_at.desc()).all()
    if q and q.strip():
        needle = q.strip().lower()
        rows = [
            r
            for r in rows
            if needle in (r.title or "").lower()
            or needle in (r.body or "").lower()
            or needle in (r.concept_tag or "").lower()
            or needle in (r.lesson_id or "").lower()
        ]
    return {"notes": [_serialize_note(r) for r in rows]}


@app.post("/api/notes")
def create_note(
    req: NoteCreateRequest,
    authorization: Optional[str] = Header(default=None),
    x_session_id: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    uid, sid = _resolve_user_and_sid(authorization, x_session_id, db)
    nid = str(uuid.uuid4())[:10]
    now = datetime.now(timezone.utc)
    row = NoteModel(
        id=nid,
        user_id=uid,
        session_id=sid,
        title=req.title.strip(),
        body=req.body.strip(),
        concept_tag=(req.conceptTag or "general").strip(),
        lesson_id=req.lessonId,
        code_line=req.codeLine,
        created_at=now,
        updated_at=now,
    )
    db.add(row)
    db.commit()
    return _serialize_note(row)


@app.put("/api/notes/{note_id}")
@app.patch("/api/notes/{note_id}")
def update_note(
    note_id: str,
    req: NoteUpdateRequest,
    authorization: Optional[str] = Header(default=None),
    x_session_id: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    uid, _sid = _resolve_user_and_sid(authorization, x_session_id, db)
    row = db.query(NoteModel).filter(NoteModel.id == note_id, NoteModel.user_id == uid).first()
    if not row:
        raise HTTPException(status_code=404, detail="Note not found.")
    if req.title is not None:
        row.title = req.title.strip()
    if req.body is not None:
        row.body = req.body.strip()
    if req.conceptTag is not None:
        row.concept_tag = req.conceptTag.strip()
    if req.lessonId is not None:
        row.lesson_id = req.lessonId
    if req.codeLine is not None:
        row.code_line = req.codeLine
    row.updated_at = datetime.now(timezone.utc)
    db.commit()
    return _serialize_note(row)


@app.delete("/api/notes/{note_id}")
def delete_note(
    note_id: str,
    authorization: Optional[str] = Header(default=None),
    x_session_id: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    uid, _sid = _resolve_user_and_sid(authorization, x_session_id, db)
    row = db.query(NoteModel).filter(NoteModel.id == note_id, NoteModel.user_id == uid).first()
    if not row:
        raise HTTPException(status_code=404, detail="Note not found.")
    db.delete(row)
    db.commit()
    return {"deleted": True}


@app.get("/api/progress")
def get_progress(
    authorization: Optional[str] = Header(default=None),
    x_session_id: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    uid, _sid = _resolve_user_and_sid(authorization, x_session_id, db)
    prog = get_or_create_progress(db, uid)
    return {
        "xp": prog.xp,
        "streakDays": prog.streak_days,
        "completedConcepts": json.loads(prog.completed_concepts_json or "[]"),
        "completedLessons": json.loads(prog.completed_lessons_json or "[]"),
        "achievements": json.loads(prog.achievements_json or "[]"),
        "quizResults": json.loads(prog.quiz_results_json or "{}"),
        "mistakes": json.loads(prog.mistakes_json or "[]"),
        "recentTopics": json.loads(prog.recent_topics_json or "[]"),
        "lastPosition": json.loads(prog.last_position_json or "{}"),
        "quizzesPassed": prog.quizzes_passed,
        "tracesRun": prog.traces_run,
        "questionsAnalyzed": prog.questions_analyzed,
        "dailyGoalTarget": prog.daily_goal_target,
    }


@app.post("/api/progress/event")
def record_progress(
    req: ProgressEventRequest,
    authorization: Optional[str] = Header(default=None),
    x_session_id: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    uid, sid = _resolve_user_and_sid(authorization, x_session_id, db)
    prog = get_or_create_progress(db, uid)

    completed_concepts = json.loads(prog.completed_concepts_json or "[]")
    completed_lessons = json.loads(prog.completed_lessons_json or "[]")
    recent_topics = json.loads(prog.recent_topics_json or "[]")
    mistakes = json.loads(prog.mistakes_json or "[]")
    quiz_results = json.loads(prog.quiz_results_json or "{}")
    achievements = json.loads(prog.achievements_json or "[]")

    if req.action == "concept_completed" and req.conceptId and req.conceptId not in completed_concepts:
        completed_concepts.append(req.conceptId)
        prog.completed_concepts_json = json.dumps(completed_concepts)
        prog.xp += 20
    elif req.action == "lesson_completed" and req.lessonId:
        if req.lessonId not in completed_lessons:
            completed_lessons.append(req.lessonId)
            prog.completed_lessons_json = json.dumps(completed_lessons)
            prog.xp += 30
        if len(completed_lessons) >= 3 and "dsa_apprentice" not in achievements:
            achievements.append("dsa_apprentice")
        if "binary-tree" in completed_lessons and "tree_navigator" not in achievements:
            achievements.append("tree_navigator")
    elif req.action == "topic_visited" and req.topic:
        recent_topics = [t for t in recent_topics if t != req.topic]
        recent_topics.insert(0, req.topic)
        prog.recent_topics_json = json.dumps(recent_topics[:10])
    elif req.action == "quiz_passed":
        prog.quizzes_passed += 1
        prog.xp += 25
        if req.lessonId:
            quiz_results[req.lessonId] = True
            prog.quiz_results_json = json.dumps(quiz_results)
    elif req.action == "quiz_mistake" and req.detail:
        if req.detail not in mistakes:
            mistakes.append(req.detail)
        prog.mistakes_json = json.dumps(mistakes[-15:])
        if req.lessonId:
            quiz_results[req.lessonId] = False
            prog.quiz_results_json = json.dumps(quiz_results)
    elif req.action == "last_position" and req.position is not None:
        prog.last_position_json = json.dumps(req.position)

    prog.achievements_json = json.dumps(achievements)
    prog.updated_at = datetime.now(timezone.utc)
    db.commit()
    evaluate_and_unlock_achievements(db, uid, sid)
    prog = get_or_create_progress(db, uid)
    return {
        "xp": prog.xp,
        "completedConcepts": completed_concepts,
        "completedLessons": completed_lessons,
        "recentTopics": recent_topics,
        "achievements": json.loads(prog.achievements_json or "[]"),
    }


app.include_router(auth_router)
app.include_router(platform_router)
app.include_router(recording_router)
app.include_router(interview_router)
app.include_router(recruitment_router)
app.include_router(ai_workspace_router)


# ----------------- Standalone Production SPA Serving -----------------

import os
_custom_dist = os.getenv("GAMERS_CODING_FRONTEND_DIST", "").strip()
FRONTEND_DIST_DIR = Path(_custom_dist) if _custom_dist else (PROJECT_ROOT / "frontend" / "dist")
if (FRONTEND_DIST_DIR / "index.html").is_file():
    if (FRONTEND_DIST_DIR / "assets").is_dir():
        app.mount("/assets", StaticFiles(directory=str(FRONTEND_DIST_DIR / "assets")), name="frontend-assets")

    def _serve_frontend_spa(full_path: str):
        if full_path.startswith(("api/", "ws/")):
            raise HTTPException(status_code=404, detail="Endpoint not found.")
        dist_root = FRONTEND_DIST_DIR.resolve()
        candidate = (FRONTEND_DIST_DIR / full_path).resolve()
        if full_path and candidate.is_file() and dist_root in candidate.parents:
            headers = {"Accept-Ranges": "bytes"} if full_path.startswith("audio/") else None
            return FileResponse(candidate, headers=headers)
        return FileResponse(FRONTEND_DIST_DIR / "index.html")

    @app.get("/{full_path:path}", include_in_schema=False)
    def serve_frontend_spa_get(full_path: str):
        return _serve_frontend_spa(full_path)

    @app.head("/{full_path:path}", include_in_schema=False)
    def serve_frontend_spa_head(full_path: str):
        return _serve_frontend_spa(full_path)
else:
    @app.get("/", include_in_schema=False)
    def root_status():
        return {
            "status": "ok",
            "service": settings.app_name,
            "environment": settings.environment,
            "health": "/api/health",
            "docs": "/docs",
        }
