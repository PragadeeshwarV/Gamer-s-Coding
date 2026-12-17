from __future__ import annotations

import json
import time
import uuid
from collections import defaultdict, deque
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Any, Dict, List, Optional

from fastapi import Depends, FastAPI, File, HTTPException, Request, UploadFile, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from .core.config import settings
from .core.database import (
    BookmarkModel,
    LearningSessionModel,
    NoteModel,
    UserProgressModel,
    get_db,
    init_db,
)
from .services.ai_tutor import ask_contextual_tutor
from .services.codebase_analyzer import analyze_codebase
from .services.executor import execute_visual_trace
from .services.question_analyzer import analyze_question_text

ALLOWED_UPLOAD_EXTENSIONS = {".py", ".js", ".ts", ".tsx", ".jsx", ".mjs", ".txt", ".md"}

@asynccontextmanager
async def lifespan(_app: FastAPI):
    init_db()
    yield


app = FastAPI(
    title=settings.app_name,
    version="1.0.0",
    description="Visual Programming Learning Platform API — Deterministic Execution Tracer, Question Analyzer, Codebase Explorer, and Contextual AI Tutor.",
    lifespan=lifespan,
)

origins = [o.strip() for o in settings.cors_origins.split(",") if o.strip()]
app.add_middleware(
    CORSMiddleware,
    allow_origins=origins or ["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Simple in-memory sliding-window rate limiter per client IP
_rate_buckets: Dict[str, deque] = defaultdict(deque)


@app.middleware("http")
async def rate_limit_middleware(request: Request, call_next):
    if request.url.path.startswith("/api/execute"):
        ip = request.client.host if request.client else "local"
        now = time.time()
        bucket = _rate_buckets[ip]
        while bucket and now - bucket[0] > 60:
            bucket.popleft()
        if len(bucket) >= settings.rate_limit_per_minute:
            raise HTTPException(status_code=429, detail="Rate limit exceeded. Please pause a moment.")
        bucket.append(now)
    return await call_next(request)


# ----------------- Pydantic Request Models -----------------


class ExecuteTraceRequest(BaseModel):
    code: str = Field(..., min_length=1, max_length=200000)
    language: str = Field(default="python")


class QuestionAnalyzeRequest(BaseModel):
    prompt: str = Field(..., min_length=3, max_length=30000)


class CodebaseFileInput(BaseModel):
    path: str = Field(..., min_length=1, max_length=300)
    content: str = Field(..., max_length=500000)


class CodebaseAnalyzeRequest(BaseModel):
    projectName: str = Field(default="Uploaded Project", max_length=120)
    files: List[CodebaseFileInput] = Field(..., min_length=1, max_length=80)


class TutorAskRequest(BaseModel):
    question: str = Field(..., min_length=1, max_length=4000)
    level: str = Field(default="beginner")
    code: str = Field(default="")
    language: str = Field(default="python")
    currentStep: Optional[Dict[str, Any]] = None
    problemTitle: Optional[str] = None
    provider: str = Field(default="offline")
    apiKey: Optional[str] = None
    model: Optional[str] = None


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
    conceptTag: str = Field(default="general")


class QuizVerifyRequest(BaseModel):
    challengeId: str
    userAnswer: str


class ProgressEventRequest(BaseModel):
    action: str = Field(..., pattern="^(trace_run|question_analyzed|quiz_passed|concept_completed)$")
    conceptId: Optional[str] = None


# ----------------- Core API Endpoints -----------------


@app.get("/api/health")
def health_check():
    return {
        "status": "ok",
        "service": settings.app_name,
        "environment": settings.environment,
        "offlineReady": True,
    }


@app.post("/api/execute/trace")
def run_trace(req: ExecuteTraceRequest, db: Session = Depends(get_db)):
    result = execute_visual_trace(req.code, req.language)
    # Record trace progress safely
    prog = db.query(UserProgressModel).filter(UserProgressModel.id == 1).first()
    if prog:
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
    return result


@app.websocket("/ws/trace")
async def websocket_trace(websocket: WebSocket):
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


@app.post("/api/questions/analyze")
def analyze_question(req: QuestionAnalyzeRequest, db: Session = Depends(get_db)):
    analysis = analyze_question_text(req.prompt)
    prog = db.query(UserProgressModel).filter(UserProgressModel.id == 1).first()
    if prog:
        prog.questions_analyzed += 1
        prog.xp += 15
        achievements = json.loads(prog.achievements_json or "[]")
        if "question_decoder" not in achievements:
            achievements.append("question_decoder")
        prog.achievements_json = json.dumps(achievements)
        db.commit()
    return analysis


@app.post("/api/codebase/analyze")
def analyze_project(req: CodebaseAnalyzeRequest):
    files_payload = []
    for f in req.files:
        # Path traversal protection
        clean_path = f.path.replace("\\", "/").lstrip("/")
        if ".." in clean_path.split("/"):
            raise HTTPException(status_code=400, detail=f"Invalid file path: {f.path}")
        files_payload.append({"path": clean_path, "content": f.content})
    return analyze_codebase(req.projectName, files_payload)


@app.post("/api/codebase/upload")
async def upload_project_files(files: List[UploadFile] = File(...)):
    if not files or len(files) > 60:
        raise HTTPException(status_code=400, detail="Upload between 1 and 60 source files.")

    parsed_inputs: List[Dict[str, str]] = []
    total_bytes = 0
    for uf in files:
        safe_name = Path(uf.filename or "file.py").name
        ext = Path(safe_name).suffix.lower()
        if ext not in ALLOWED_UPLOAD_EXTENSIONS:
            raise HTTPException(
                status_code=400,
                detail=f"File extension '{ext}' is not supported. Allowed: {', '.join(sorted(ALLOWED_UPLOAD_EXTENSIONS))}",
            )
        raw_bytes = await uf.read()
        total_bytes += len(raw_bytes)
        if total_bytes > settings.max_upload_bytes:
            raise HTTPException(status_code=413, detail="Uploaded project exceeds 2 MB limit.")
        try:
            text = raw_bytes.decode("utf-8")
        except UnicodeDecodeError:
            raise HTTPException(status_code=400, detail=f"File '{safe_name}' is not valid UTF-8 text.")
        clean_rel = (uf.filename or safe_name).replace("\\", "/").lstrip("/")
        if ".." in clean_rel.split("/"):
            clean_rel = safe_name
        parsed_inputs.append({"path": clean_rel, "content": text})

    analysis = analyze_codebase("Uploaded Project", parsed_inputs)
    analysis["uploadedFiles"] = parsed_inputs
    return analysis


@app.post("/api/tutor/ask")
async def tutor_ask(req: TutorAskRequest):
    return await ask_contextual_tutor(req.model_dump())


# ----------------- Quizzes & Challenges -----------------


CHALLENGES = [
    {
        "id": "predict-1",
        "type": "predict_output",
        "title": "Trace the Variable Update",
        "code": "a = 4\nb = a + 3\na = 10\nprint(a, b)",
        "question": "What will `print(a, b)` display at the end?",
        "options": ["10 7", "10 13", "4 7", "7 10"],
        "correctAnswer": "10 7",
        "explanation": "`b` captured `4 + 3 = 7` BEFORE `a` changed to `10`. Changing `a` later does not retroactively change `b`!",
    },
    {
        "id": "predict-2",
        "type": "predict_output",
        "title": "Loop Accumulator",
        "code": "total = 0\nfor x in [2, 5, 1]:\n    if x > 2:\n        total = total + x\nprint(total)",
        "question": "What final value does `total` hold?",
        "options": ["8", "5", "7", "3"],
        "correctAnswer": "5",
        "explanation": "Only `5` is strictly greater than `2`, so only `5` gets added to `total`.",
    },
    {
        "id": "find-error-1",
        "type": "find_error",
        "title": "Spot the Off-by-One List Bug",
        "code": "nums = [10, 20, 30]\nprint(nums[3])",
        "question": "Which line causes an IndexError, and why?",
        "options": [
            "Line 2: valid indexes for 3 items are 0, 1, and 2",
            "Line 1: lists cannot hold 3 integers",
            "Line 2: print requires quotes around nums",
        ],
        "correctAnswer": "Line 2: valid indexes for 3 items are 0, 1, and 2",
        "explanation": "Because indexes start at 0, the last item `30` is at `nums[2]`, not `nums[3]`.",
    },
    {
        "id": "complete-1",
        "type": "code_completion",
        "title": "Complete the Base Case",
        "code": "def countdown(n):\n    if ___:\n        return\n    print(n)\n    countdown(n - 1)",
        "question": "Which condition stops recursion cleanly when `n` reaches 0?",
        "options": ["n <= 0", "n > 0", "n == 10"],
        "correctAnswer": "n <= 0",
        "explanation": "Stopping at `n <= 0` guarantees the recursive calls unwind cleanly.",
    },
]


@app.get("/api/challenges")
def list_challenges():
    return {"challenges": CHALLENGES}


@app.post("/api/challenges/verify")
def verify_challenge(req: QuizVerifyRequest, db: Session = Depends(get_db)):
    challenge = next((c for c in CHALLENGES if c["id"] == req.challengeId), None)
    if not challenge:
        raise HTTPException(status_code=404, detail="Challenge not found.")
    correct = req.userAnswer.strip() == challenge["correctAnswer"]
    if correct:
        prog = db.query(UserProgressModel).filter(UserProgressModel.id == 1).first()
        if prog:
            prog.quizzes_passed += 1
            prog.xp += 25
            achievements = json.loads(prog.achievements_json or "[]")
            if "quiz_solver" not in achievements:
                achievements.append("quiz_solver")
            prog.achievements_json = json.dumps(achievements)
            db.commit()
    return {
        "correct": correct,
        "correctAnswer": challenge["correctAnswer"],
        "explanation": challenge["explanation"],
    }


# ----------------- Persistence: Sessions, Bookmarks, Notes, Progress -----------------


@app.get("/api/sessions")
def list_sessions(db: Session = Depends(get_db)):
    rows = db.query(LearningSessionModel).order_by(LearningSessionModel.updated_at.desc()).limit(30).all()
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
def create_session(req: SessionCreateRequest, db: Session = Depends(get_db)):
    sid = str(uuid.uuid4())[:12]
    row = LearningSessionModel(
        id=sid,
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
def get_session(session_id: str, db: Session = Depends(get_db)):
    row = db.query(LearningSessionModel).filter(LearningSessionModel.id == session_id).first()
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
def delete_session(session_id: str, db: Session = Depends(get_db)):
    row = db.query(LearningSessionModel).filter(LearningSessionModel.id == session_id).first()
    if row:
        db.delete(row)
        db.commit()
    return {"deleted": True}


@app.get("/api/bookmarks")
def list_bookmarks(db: Session = Depends(get_db)):
    rows = db.query(BookmarkModel).order_by(BookmarkModel.created_at.desc()).all()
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
def create_bookmark(req: BookmarkCreateRequest, db: Session = Depends(get_db)):
    bid = str(uuid.uuid4())[:10]
    row = BookmarkModel(
        id=bid,
        title=req.title,
        category=req.category,
        target_id=req.targetId,
        snippet=req.snippet,
    )
    db.add(row)
    db.commit()
    return {"id": bid, "title": req.title}


@app.delete("/api/bookmarks/{bookmark_id}")
def delete_bookmark(bookmark_id: str, db: Session = Depends(get_db)):
    row = db.query(BookmarkModel).filter(BookmarkModel.id == bookmark_id).first()
    if row:
        db.delete(row)
        db.commit()
    return {"deleted": True}


@app.get("/api/notes")
def list_notes(db: Session = Depends(get_db)):
    rows = db.query(NoteModel).order_by(NoteModel.created_at.desc()).all()
    return {
        "notes": [
            {
                "id": r.id,
                "title": r.title,
                "body": r.body,
                "conceptTag": r.concept_tag,
                "createdAt": r.created_at.isoformat() if r.created_at else None,
            }
            for r in rows
        ]
    }


@app.post("/api/notes")
def create_note(req: NoteCreateRequest, db: Session = Depends(get_db)):
    nid = str(uuid.uuid4())[:10]
    row = NoteModel(id=nid, title=req.title, body=req.body, concept_tag=req.conceptTag)
    db.add(row)
    db.commit()
    return {"id": nid, "title": req.title}


@app.delete("/api/notes/{note_id}")
def delete_note(note_id: str, db: Session = Depends(get_db)):
    row = db.query(NoteModel).filter(NoteModel.id == note_id).first()
    if row:
        db.delete(row)
        db.commit()
    return {"deleted": True}


@app.get("/api/progress")
def get_progress(db: Session = Depends(get_db)):
    prog = db.query(UserProgressModel).filter(UserProgressModel.id == 1).first()
    if not prog:
        init_db()
        prog = db.query(UserProgressModel).filter(UserProgressModel.id == 1).first()
    return {
        "xp": prog.xp,
        "streakDays": prog.streak_days,
        "completedConcepts": json.loads(prog.completed_concepts_json or "[]"),
        "achievements": json.loads(prog.achievements_json or "[]"),
        "quizzesPassed": prog.quizzes_passed,
        "tracesRun": prog.traces_run,
        "questionsAnalyzed": prog.questions_analyzed,
        "dailyGoalTarget": prog.daily_goal_target,
    }


@app.post("/api/progress/event")
def record_progress(req: ProgressEventRequest, db: Session = Depends(get_db)):
    prog = db.query(UserProgressModel).filter(UserProgressModel.id == 1).first()
    if not prog:
        init_db()
        prog = db.query(UserProgressModel).filter(UserProgressModel.id == 1).first()
    completed = json.loads(prog.completed_concepts_json or "[]")
    if req.action == "concept_completed" and req.conceptId and req.conceptId not in completed:
        completed.append(req.conceptId)
        prog.completed_concepts_json = json.dumps(completed)
        prog.xp += 20
    elif req.action == "quiz_passed":
        prog.quizzes_passed += 1
        prog.xp += 25
    db.commit()
    return {"xp": prog.xp, "completedConcepts": completed}
