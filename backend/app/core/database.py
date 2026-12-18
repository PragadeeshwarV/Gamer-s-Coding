from __future__ import annotations

from datetime import datetime, timezone
import os
import threading
from sqlalchemy import Column, DateTime, ForeignKey, Integer, String, Text, create_engine, event, inspect, text
from sqlalchemy.orm import declarative_base, relationship, sessionmaker

from .config import DEFAULT_DB_PATH, _is_vercel_runtime, _normalize_db_url, settings

_active_db_url = _normalize_db_url(settings.database_url)

if _active_db_url.startswith("sqlite:///"):
    _db_file_part = _active_db_url.replace("sqlite:///", "", 1).split("?", 1)[0]
    if _db_file_part and _db_file_part != ":memory:":
        from pathlib import Path as _Path
        try:
            _Path(_db_file_part).parent.mkdir(parents=True, exist_ok=True)
        except OSError:
            # Read-only filesystem (e.g. Vercel /var/task): fall back cleanly to /tmp
            _active_db_url = "sqlite:////tmp/codesight.db"
            _Path("/tmp").mkdir(parents=True, exist_ok=True)
    connect_args = {"check_same_thread": False, "timeout": 15.0}
else:
    connect_args = {}

engine = create_engine(_active_db_url, connect_args=connect_args, pool_pre_ping=True, future=True)

if _active_db_url.startswith("sqlite:///"):
    @event.listens_for(engine, "connect")
    def _configure_sqlite_pragmas(dbapi_connection, _connection_record):
        cursor = dbapi_connection.cursor()
        try:
            cursor.execute("PRAGMA journal_mode=WAL")
            cursor.execute("PRAGMA synchronous=NORMAL")
            cursor.execute("PRAGMA foreign_keys=ON")
            cursor.execute("PRAGMA busy_timeout=15000")
        finally:
            cursor.close()

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine, future=True)
Base = declarative_base()


class LearningSessionModel(Base):
    __tablename__ = "learning_sessions"

    id = Column(String(64), primary_key=True, index=True)
    title = Column(String(200), nullable=False)
    mode = Column(String(40), nullable=False)  # code | question | codebase | playground
    language = Column(String(32), default="python")
    content = Column(Text, nullable=False)
    metadata_json = Column(Text, default="{}")
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))
    updated_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))


class BookmarkModel(Base):
    __tablename__ = "bookmarks"

    id = Column(String(64), primary_key=True, index=True)
    title = Column(String(200), nullable=False)
    category = Column(String(64), nullable=False)
    target_id = Column(String(128), nullable=False)
    snippet = Column(Text, default="")
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))


class NoteModel(Base):
    __tablename__ = "notes"

    id = Column(String(64), primary_key=True, index=True)
    title = Column(String(200), nullable=False)
    body = Column(Text, nullable=False)
    concept_tag = Column(String(64), default="general")
    lesson_id = Column(String(128), nullable=True)
    code_line = Column(Integer, nullable=True)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))
    updated_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))


class UserProgressModel(Base):
    __tablename__ = "user_progress"

    id = Column(Integer, primary_key=True, index=True)
    xp = Column(Integer, default=0)
    streak_days = Column(Integer, default=1)
    completed_concepts_json = Column(Text, default="[]")
    completed_lessons_json = Column(Text, default="[]")
    achievements_json = Column(Text, default="[]")
    quiz_results_json = Column(Text, default="{}")
    mistakes_json = Column(Text, default="[]")
    recent_topics_json = Column(Text, default="[]")
    last_position_json = Column(Text, default="{}")
    quizzes_passed = Column(Integer, default=0)
    traces_run = Column(Integer, default=0)
    questions_analyzed = Column(Integer, default=0)
    daily_goal_target = Column(Integer, default=3)
    updated_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))


class ConversationModel(Base):
    __tablename__ = "conversations"

    id = Column(String(64), primary_key=True, index=True)
    session_id = Column(String(128), nullable=False, index=True)
    title = Column(String(200), nullable=False, default="New Chat")
    context_type = Column(String(40), default="general")
    context_json = Column(Text, default="{}")
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))
    updated_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))

    messages = relationship(
        "ConversationMessageModel",
        back_populates="conversation",
        cascade="all, delete-orphan",
        order_by="ConversationMessageModel.created_at.asc()",
    )


class ConversationMessageModel(Base):
    __tablename__ = "conversation_messages"

    id = Column(String(64), primary_key=True, index=True)
    conversation_id = Column(String(64), ForeignKey("conversations.id", ondelete="CASCADE"), nullable=False, index=True)
    role = Column(String(20), nullable=False)  # user | assistant
    content = Column(Text, nullable=False)
    metadata_json = Column(Text, default="{}")
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))

    conversation = relationship("ConversationModel", back_populates="messages")


class ChallengeSessionModel(Base):
    __tablename__ = "challenge_sessions"

    session_id = Column(String(128), primary_key=True, index=True)
    state_json = Column(Text, default="{}")
    updated_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))


def _migrate_missing_columns() -> None:
    """Safely add newly introduced columns to existing SQLite tables without losing user data."""
    inspector = inspect(engine)
    migrations = {
        "notes": {
            "lesson_id": "VARCHAR(128)",
            "code_line": "INTEGER",
            "updated_at": "TIMESTAMP",
        },
        "user_progress": {
            "completed_lessons_json": "TEXT DEFAULT '[]'",
            "quiz_results_json": "TEXT DEFAULT '{}'",
            "mistakes_json": "TEXT DEFAULT '[]'",
            "recent_topics_json": "TEXT DEFAULT '[]'",
            "last_position_json": "TEXT DEFAULT '{}'",
        },
    }
    with engine.begin() as conn:
        for table_name, cols in migrations.items():
            if not inspector.has_table(table_name):
                continue
            existing = {c["name"] for c in inspector.get_columns(table_name)}
            for col_name, col_def in cols.items():
                if col_name not in existing:
                    conn.execute(text(f"ALTER TABLE {table_name} ADD COLUMN {col_name} {col_def}"))


_db_init_lock = threading.Lock()
_db_initialized = False


def init_db() -> None:
    global _db_initialized
    Base.metadata.create_all(bind=engine)
    _migrate_missing_columns()
    db = SessionLocal()
    try:
        prog = db.query(UserProgressModel).filter(UserProgressModel.id == 1).first()
        if not prog:
            prog = UserProgressModel(
                id=1,
                xp=40,
                streak_days=1,
                completed_concepts_json='["variables"]',
                completed_lessons_json='[]',
                achievements_json='["first_spark"]',
                quiz_results_json='{}',
                mistakes_json='[]',
                recent_topics_json='[]',
                last_position_json='{}',
                quizzes_passed=0,
                traces_run=0,
                questions_analyzed=0,
                daily_goal_target=3,
            )
            db.add(prog)
            db.commit()
        _db_initialized = True
    finally:
        db.close()


def _ensure_db_initialized() -> None:
    if _db_initialized:
        return
    with _db_init_lock:
        if not _db_initialized:
            init_db()


def check_db_health() -> dict:
    backend_kind = "sqlite" if _active_db_url.startswith("sqlite") else "postgresql"
    has_persistent_volume = any(
        bool(os.getenv(k, "").strip())
        for k in ("RAILWAY_VOLUME_MOUNT_PATH", "HOSTKB_VOLUME_PATH", "PERSISTENT_DATA_DIR", "DATA_DIR")
    )
    in_ephemeral_railway = bool(os.getenv("RAILWAY_ENVIRONMENT", "").strip()) and not has_persistent_volume
    persistent = backend_kind == "postgresql" or (
        not _is_vercel_runtime() and not in_ephemeral_railway and "/tmp/" not in _active_db_url
    )
    try:
        _ensure_db_initialized()
        with engine.connect() as conn:
            conn.execute(text("SELECT 1"))
        return {"connected": True, "engine": backend_kind, "persistent": persistent}
    except Exception:
        return {"connected": False, "engine": backend_kind, "persistent": persistent}


def get_db():
    _ensure_db_initialized()
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
