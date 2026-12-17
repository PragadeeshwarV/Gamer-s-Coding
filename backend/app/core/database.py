from __future__ import annotations

from datetime import datetime, timezone
from pathlib import Path
from sqlalchemy import Column, DateTime, Integer, String, Text, create_engine
from sqlalchemy.orm import declarative_base, sessionmaker

from .config import DEFAULT_DB_PATH, settings

if settings.database_url.startswith("sqlite:///"):
    DEFAULT_DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    connect_args = {"check_same_thread": False}
else:
    connect_args = {}

engine = create_engine(settings.database_url, connect_args=connect_args, future=True)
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
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))


class UserProgressModel(Base):
    __tablename__ = "user_progress"

    id = Column(Integer, primary_key=True, index=True)
    xp = Column(Integer, default=0)
    streak_days = Column(Integer, default=1)
    completed_concepts_json = Column(Text, default="[]")
    achievements_json = Column(Text, default="[]")
    quizzes_passed = Column(Integer, default=0)
    traces_run = Column(Integer, default=0)
    questions_analyzed = Column(Integer, default=0)
    daily_goal_target = Column(Integer, default=3)
    updated_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))


def init_db() -> None:
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        prog = db.query(UserProgressModel).filter(UserProgressModel.id == 1).first()
        if not prog:
            prog = UserProgressModel(
                id=1,
                xp=40,
                streak_days=1,
                completed_concepts_json='["variables"]',
                achievements_json='["first_spark"]',
                quizzes_passed=0,
                traces_run=0,
                questions_analyzed=0,
                daily_goal_target=3,
            )
            db.add(prog)
            db.commit()
    finally:
        db.close()


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
