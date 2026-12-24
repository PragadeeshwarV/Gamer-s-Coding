from __future__ import annotations

from datetime import datetime, timezone
import os
import shutil
import threading
from pathlib import Path
from typing import Optional
from sqlalchemy import Boolean, Column, DateTime, Float, ForeignKey, Index, Integer, String, Text, create_engine, event, inspect, text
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
    user_id = Column(String(64), nullable=True, index=True)
    session_id = Column(String(128), nullable=True, index=True)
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
    user_id = Column(String(64), nullable=True, index=True)
    session_id = Column(String(128), nullable=True, index=True)
    title = Column(String(200), nullable=False)
    category = Column(String(64), nullable=False)
    target_id = Column(String(128), nullable=False)
    snippet = Column(Text, default="")
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))


class NoteModel(Base):
    __tablename__ = "notes"

    id = Column(String(64), primary_key=True, index=True)
    user_id = Column(String(64), nullable=True, index=True)
    session_id = Column(String(128), nullable=True, index=True)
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
    user_id = Column(String(64), nullable=True, unique=True, index=True)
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
    user_id = Column(String(64), nullable=True, index=True)
    session_id = Column(String(128), nullable=False, index=True)
    title = Column(String(200), nullable=False, default="New Chat")
    category = Column(String(64), default="general")
    context_type = Column(String(40), default="general")
    context_json = Column(Text, default="{}")
    notes = Column(Text, default="")
    is_pinned = Column(Boolean, default=False)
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
    user_id = Column(String(64), nullable=True, index=True)
    state_json = Column(Text, default="{}")
    updated_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))


# ----------------- Multi-User Accounts, Sync, Playgrounds, Roadmaps, Interviews, Battles, Feedback -----------------


class UserModel(Base):
    __tablename__ = "users"

    id = Column(String(64), primary_key=True, index=True)
    email = Column(String(254), unique=True, nullable=False, index=True)
    password_hash = Column(String(256), nullable=True)
    full_name = Column(String(120), nullable=False, default="Coder")
    avatar_url = Column(Text, default="")
    email_verified = Column(Boolean, default=False)
    verification_token_hash = Column(String(128), nullable=True, index=True)
    verification_expires_at = Column(DateTime, nullable=True)
    reset_token_hash = Column(String(128), nullable=True, index=True)
    reset_expires_at = Column(DateTime, nullable=True)
    github_id = Column(String(64), nullable=True, unique=True, index=True)
    github_username = Column(String(120), nullable=True)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))
    updated_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))


class AuthSessionModel(Base):
    __tablename__ = "auth_sessions"

    token_hash = Column(String(128), primary_key=True)
    refresh_token_hash = Column(String(128), nullable=True, index=True)
    user_id = Column(String(64), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    platform = Column(String(32), default="web")  # web | desktop | android
    device_label = Column(String(160), default="")
    expires_at = Column(DateTime, nullable=False, index=True)
    refresh_expires_at = Column(DateTime, nullable=True, index=True)
    revoked_at = Column(DateTime, nullable=True)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))


class UserProfileModel(Base):
    __tablename__ = "user_profiles"

    user_id = Column(String(64), ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    bio = Column(Text, default="")
    education = Column(String(240), default="")
    skills_json = Column(Text, default="[]")
    experience_level = Column(String(40), default="beginner")
    experience_summary = Column(Text, default="")
    career_interests_json = Column(Text, default="[]")
    preferred_languages_json = Column(Text, default='["python"]')
    theme_id = Column(String(32), default="light")
    mayura_config_json = Column(
        Text,
        default='{"accessory":"none","effect":"none","background":"default","unlocked":["none"]}',
    )
    notification_prefs_json = Column(
        Text,
        default='{"reminders":true,"achievements":true,"interviews":true,"battles":true,"browserPush":false}',
    )
    privacy_settings_json = Column(
        Text,
        default='{"micTranscriptConsent":false,"publicLeaderboard":true,"saveHistory":true}',
    )
    updated_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))


class CodeProgramModel(Base):
    __tablename__ = "code_programs"

    id = Column(String(64), primary_key=True, index=True)
    user_id = Column(String(64), nullable=True, index=True)
    session_id = Column(String(128), nullable=False, index=True)
    title = Column(String(200), nullable=False)
    language = Column(String(32), nullable=False, default="python")
    code = Column(Text, nullable=False)
    custom_input = Column(Text, default="")
    test_cases_json = Column(Text, default="[]")
    last_output = Column(Text, default="")
    last_error = Column(Text, default="")
    is_project = Column(Boolean, default=False)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))
    updated_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))


class CodeRevisionModel(Base):
    __tablename__ = "code_revisions"

    id = Column(String(64), primary_key=True, index=True)
    program_id = Column(String(64), ForeignKey("code_programs.id", ondelete="CASCADE"), nullable=True, index=True)
    user_id = Column(String(64), nullable=True, index=True)
    session_id = Column(String(128), nullable=False, index=True)
    title = Column(String(200), default="Playground Run")
    language = Column(String(32), nullable=False)
    code = Column(Text, nullable=False)
    custom_input = Column(Text, default="")
    output_text = Column(Text, default="")
    error_text = Column(Text, default="")
    test_results_json = Column(Text, default="[]")
    passed_count = Column(Integer, default=0)
    total_count = Column(Integer, default=0)
    execution_time_ms = Column(Float, default=0.0)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))


class RoadmapProgressModel(Base):
    __tablename__ = "roadmap_progress"
    __table_args__ = (Index("ix_roadmap_owner", "user_id", "session_id", "roadmap_id"),)

    id = Column(String(64), primary_key=True, index=True)
    user_id = Column(String(64), nullable=True, index=True)
    session_id = Column(String(128), nullable=False, index=True)
    roadmap_id = Column(String(64), nullable=False, index=True)
    completed_lessons_json = Column(Text, default="[]")
    exercise_results_json = Column(Text, default="{}")
    last_lesson_id = Column(String(128), nullable=True)
    progress_percent = Column(Integer, default=0)
    updated_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))


class InterviewSessionModel(Base):
    __tablename__ = "interview_sessions"

    id = Column(String(64), primary_key=True, index=True)
    user_id = Column(String(64), nullable=True, index=True)
    session_id = Column(String(128), nullable=False, index=True)
    mode = Column(String(32), nullable=False, default="simulation")  # simulation | preparation
    role = Column(String(120), nullable=False)
    company_style = Column(String(120), default="General Tech")
    domain = Column(String(120), default="Software Engineering")
    experience_level = Column(String(40), default="fresher")
    difficulty = Column(String(32), default="adaptive")
    language = Column(String(32), default="python")
    job_description = Column(Text, default="")
    skills_json = Column(Text, default="[]")
    config_json = Column(Text, default="{}")
    status = Column(String(32), default="active")  # active | completed | failed
    current_round_index = Column(Integer, default=0)
    overall_score = Column(Float, default=0.0)
    strict_mode = Column(Boolean, default=False)
    stage_fear_practice = Column(Boolean, default=False)
    room_id = Column(String(64), nullable=True, index=True)
    selection_status = Column(String(32), default="in_progress")  # in_progress | selected | rejected | on_hold | practice_completed
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))
    updated_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))


class InterviewRoundModel(Base):
    __tablename__ = "interview_rounds"

    id = Column(String(64), primary_key=True, index=True)
    interview_id = Column(String(64), ForeignKey("interview_sessions.id", ondelete="CASCADE"), nullable=False, index=True)
    round_index = Column(Integer, nullable=False)
    round_type = Column(String(64), nullable=False)
    interviewer_animal = Column(String(32), nullable=False)  # mayura | lion | owl | fox | elephant
    title = Column(String(160), nullable=False)
    status = Column(String(32), default="locked")  # locked | active | passed | failed
    score = Column(Float, default=0.0)
    feedback = Column(Text, default="")
    passing_threshold = Column(Float, default=60.0)
    is_mandatory = Column(Boolean, default=True)
    attempt_count = Column(Integer, default=0)
    max_attempts = Column(Integer, default=2)
    duration_limit_sec = Column(Integer, default=900)
    started_at = Column(DateTime, nullable=True)
    completed_at = Column(DateTime, nullable=True)


class InterviewTurnModel(Base):
    __tablename__ = "interview_turns"

    id = Column(String(64), primary_key=True, index=True)
    interview_id = Column(String(64), ForeignKey("interview_sessions.id", ondelete="CASCADE"), nullable=False, index=True)
    round_id = Column(String(64), ForeignKey("interview_rounds.id", ondelete="CASCADE"), nullable=True, index=True)
    user_id = Column(String(64), nullable=True, index=True)
    session_id = Column(String(128), nullable=False, index=True)
    turn_index = Column(Integer, nullable=False, default=0)
    speaker = Column(String(32), default="interviewer")
    speaker_name = Column(String(80), default="Mayura")
    category = Column(String(64), default="technical")
    question_kind = Column(String(32), default="open")  # open | mcq | coding | gd
    question_text = Column(Text, nullable=False)
    question_fingerprint = Column(String(128), nullable=False, index=True)
    mcq_options_json = Column(Text, default="[]")
    mcq_correct_index = Column(Integer, nullable=True)
    mcq_selected_index = Column(Integer, nullable=True)
    why_asked = Column(Text, default="")
    competencies_json = Column(Text, default="[]")
    candidate_answer = Column(Text, default="")
    code_submission = Column(Text, default="")
    code_language = Column(String(32), default="python")
    execution_result_json = Column(Text, default="{}")
    voice_transcript_consent = Column(Boolean, default=False)
    timestamp_offset_sec = Column(Float, default=0.0)
    interrupted_by_candidate = Column(Boolean, default=False)
    evaluation_json = Column(Text, default="{}")
    score = Column(Float, default=0.0)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))


class InterviewRecordingModel(Base):
    __tablename__ = "interview_recordings"

    id = Column(String(64), primary_key=True, index=True)
    interview_id = Column(String(64), nullable=True, index=True)
    user_id = Column(String(64), nullable=True, index=True)
    session_id = Column(String(128), nullable=False, index=True)
    mode = Column(String(32), nullable=False, default="simulator")  # simulator | preparation | real_world
    title = Column(String(200), nullable=False, default="Interview Recording")
    role = Column(String(120), default="General Interview")
    status = Column(String(40), default="recording", index=True)  # consent_pending | recording | uploading | finalized | failed | expired_pending_delete | deleted | deletion_failed
    mime_type = Column(String(80), default="video/webm")
    storage_rel_path = Column(String(320), default="")
    chunk_count = Column(Integer, default=0)
    total_bytes = Column(Integer, default=0)
    duration_sec = Column(Float, default=0.0)
    camera_consented = Column(Boolean, default=False)
    mic_consented = Column(Boolean, default=False)
    recording_consented = Column(Boolean, default=False)
    ai_training_opted_in = Column(Boolean, default=False)
    third_party_consent_confirmed = Column(Boolean, default=False)
    consent_statement = Column(Text, default="")
    consented_at = Column(DateTime, nullable=True)
    withdrawn_at = Column(DateTime, nullable=True)
    started_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))
    finalized_at = Column(DateTime, nullable=True)
    expires_at = Column(DateTime, nullable=True, index=True)
    deleted_at = Column(DateTime, nullable=True)
    deletion_status = Column(String(32), default="active", index=True)  # active | deleted | pending | failed
    deletion_error = Column(Text, default="")
    delete_retry_count = Column(Integer, default=0)
    download_count = Column(Integer, default=0)
    last_downloaded_at = Column(DateTime, nullable=True)
    timeline_markers_json = Column(Text, default="[]")
    error_message = Column(Text, default="")
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))
    updated_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))


class InterviewRecordingAuditModel(Base):
    __tablename__ = "interview_recording_audits"

    id = Column(String(64), primary_key=True, index=True)
    recording_id = Column(String(64), ForeignKey("interview_recordings.id", ondelete="CASCADE"), nullable=False, index=True)
    user_id = Column(String(64), nullable=True, index=True)
    session_id = Column(String(128), nullable=False, index=True)
    event_type = Column(String(64), nullable=False)
    detail = Column(Text, default="")
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))


class InterviewReportModel(Base):
    __tablename__ = "interview_reports"

    id = Column(String(64), primary_key=True, index=True)
    interview_id = Column(String(64), ForeignKey("interview_sessions.id", ondelete="CASCADE"), nullable=False, unique=True, index=True)
    user_id = Column(String(64), nullable=True, index=True)
    session_id = Column(String(128), nullable=False, index=True)
    role = Column(String(120), nullable=False)
    overall_score = Column(Float, default=0.0)
    passed = Column(Boolean, default=False)
    report_json = Column(Text, nullable=False)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))


class CodingBattleModel(Base):
    __tablename__ = "coding_battles"

    id = Column(String(64), primary_key=True, index=True)
    creator_user_id = Column(String(64), nullable=True, index=True)
    session_id = Column(String(128), nullable=False, index=True)
    opponent_type = Column(String(32), default="ai_practice")  # ai_practice | open_invite
    invite_code = Column(String(24), unique=True, nullable=False, index=True)
    title = Column(String(200), nullable=False)
    problem_id = Column(String(64), nullable=False)
    difficulty = Column(String(32), default="beginner")
    language = Column(String(32), default="python")
    status = Column(String(32), default="active")  # waiting | active | completed
    duration_sec = Column(Integer, default=600)
    started_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))
    ended_at = Column(DateTime, nullable=True)
    participants_json = Column(Text, default="[]")
    results_json = Column(Text, default="{}")
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))


class BattleSubmissionModel(Base):
    __tablename__ = "battle_submissions"

    id = Column(String(64), primary_key=True, index=True)
    battle_id = Column(String(64), ForeignKey("coding_battles.id", ondelete="CASCADE"), nullable=False, index=True)
    user_id = Column(String(64), nullable=True, index=True)
    session_id = Column(String(128), nullable=False, index=True)
    participant_name = Column(String(120), nullable=False)
    is_ai = Column(Boolean, default=False)
    language = Column(String(32), default="python")
    code = Column(Text, nullable=False)
    passed_count = Column(Integer, default=0)
    total_count = Column(Integer, default=0)
    score = Column(Integer, default=0)
    execution_time_ms = Column(Float, default=0.0)
    results_json = Column(Text, default="[]")
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))


class ReviewFeedbackModel(Base):
    __tablename__ = "reviews_feedback"

    id = Column(String(64), primary_key=True, index=True)
    user_id = Column(String(64), nullable=True, index=True)
    session_id = Column(String(128), nullable=False, index=True)
    category = Column(String(40), nullable=False, default="app")  # app | lesson | mayura | interview | bug | feature
    target_id = Column(String(128), nullable=True)
    rating = Column(Integer, default=5)
    title = Column(String(200), nullable=False)
    comment = Column(Text, nullable=False)
    status = Column(String(32), default="received")
    response_text = Column(Text, default="")
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))


class NotificationModel(Base):
    __tablename__ = "notifications"

    id = Column(String(64), primary_key=True, index=True)
    user_id = Column(String(64), nullable=True, index=True)
    session_id = Column(String(128), nullable=False, index=True)
    type = Column(String(40), nullable=False, default="info")  # reminder | achievement | interview | battle | account | update
    title = Column(String(200), nullable=False)
    body = Column(Text, nullable=False)
    link_view = Column(String(40), nullable=True)
    is_read = Column(Boolean, default=False, index=True)
    metadata_json = Column(Text, default="{}")
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))


class OfflineSyncRecordModel(Base):
    __tablename__ = "offline_sync_records"

    id = Column(String(64), primary_key=True, index=True)
    user_id = Column(String(64), nullable=True, index=True)
    session_id = Column(String(128), nullable=False, index=True)
    pack_id = Column(String(128), nullable=False)
    action = Column(String(64), nullable=False)
    payload_json = Column(Text, default="{}")
    client_updated_at = Column(String(64), nullable=False)
    synced_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))


class QuestionExposureModel(Base):
    __tablename__ = "question_exposures"

    id = Column(String(64), primary_key=True, index=True)
    user_id = Column(String(64), nullable=False, index=True)
    category = Column(String(64), nullable=False, index=True)
    role = Column(String(120), default="Software Developer", index=True)
    question_fingerprint = Column(String(128), nullable=False, index=True)
    question_text = Column(Text, nullable=False)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))


class InterviewPresentationModel(Base):
    __tablename__ = "interview_presentations"

    id = Column(String(64), primary_key=True, index=True)
    interview_id = Column(String(64), ForeignKey("interview_sessions.id", ondelete="CASCADE"), nullable=True, index=True)
    round_id = Column(String(64), nullable=True, index=True)
    user_id = Column(String(64), nullable=False, index=True)
    role = Column(String(120), default="Software Developer")
    title = Column(String(200), nullable=False)
    topic = Column(String(240), nullable=False)
    problem_statement = Column(Text, default="")
    expected_content_json = Column(Text, default="[]")
    evaluation_criteria_json = Column(Text, default="[]")
    file_name = Column(String(240), default="")
    file_mime = Column(String(120), default="")
    storage_rel_path = Column(String(320), default="")
    slides_json = Column(Text, default="[]")
    slide_count = Column(Integer, default=0)
    explanation_transcript = Column(Text, default="")
    delivery_duration_sec = Column(Float, default=0.0)
    stage_fear_practice = Column(Boolean, default=False)
    status = Column(String(32), default="assigned")  # assigned | slides_ready | delivered | evaluated
    score = Column(Float, default=0.0)
    evaluation_json = Column(Text, default="{}")
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))
    updated_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))


class AssessmentIntegrityEventModel(Base):
    __tablename__ = "assessment_integrity_events"

    id = Column(String(64), primary_key=True, index=True)
    interview_id = Column(String(64), nullable=True, index=True)
    room_id = Column(String(64), nullable=True, index=True)
    round_id = Column(String(64), nullable=True, index=True)
    user_id = Column(String(64), nullable=False, index=True)
    event_type = Column(String(64), nullable=False)  # tab_switch | window_blur | fullscreen_exit | copy_attempt
    detail = Column(Text, default="")
    warning_count = Column(Integer, default=1)
    action_taken = Column(String(40), default="warned")  # logged | warned | flagged_for_review | assessment_locked
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))


class InterviewerProfileModel(Base):
    __tablename__ = "interviewer_profiles"

    user_id = Column(String(64), primary_key=True, index=True)
    account_role = Column(String(32), default="candidate")  # candidate | interviewer | hiring_manager | employer
    organization_name = Column(String(160), default="")
    headline = Column(String(200), default="")
    expertise_json = Column(Text, default="[]")
    availability_json = Column(Text, default="[]")
    verified_employer = Column(Boolean, default=False)
    bio = Column(Text, default="")
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))
    updated_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))


class HumanInterviewRoomModel(Base):
    __tablename__ = "human_interview_rooms"

    id = Column(String(64), primary_key=True, index=True)
    room_code = Column(String(24), unique=True, nullable=False, index=True)
    creator_user_id = Column(String(64), nullable=False, index=True)
    room_type = Column(String(40), nullable=False)  # technical_1on1 | hr_1on1 | group_discussion | presentation_panel
    title = Column(String(200), nullable=False)
    role = Column(String(120), default="Software Developer")
    topic = Column(Text, default="")
    description = Column(Text, default="")
    scheduled_for = Column(DateTime, nullable=True)
    duration_sec = Column(Integer, default=1800)
    status = Column(String(32), default="waiting", index=True)  # scheduled | waiting | live | ended
    is_public_open_room = Column(Boolean, default=False)
    max_participants = Column(Integer, default=8)
    strict_mode = Column(Boolean, default=False)
    allowed_emails_json = Column(Text, default="[]")
    active_speaker_user_id = Column(String(64), nullable=True)
    current_slide_index = Column(Integer, default=0)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))
    updated_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))


class HumanRoomParticipantModel(Base):
    __tablename__ = "human_room_participants"

    id = Column(String(64), primary_key=True, index=True)
    room_id = Column(String(64), ForeignKey("human_interview_rooms.id", ondelete="CASCADE"), nullable=False, index=True)
    user_id = Column(String(64), nullable=False, index=True)
    display_name = Column(String(120), nullable=False)
    participant_role = Column(String(40), default="candidate")  # candidate | interviewer | hr | moderator | panelist | gd_participant
    admission_status = Column(String(32), default="waiting")  # invited | waiting | admitted | rejected | left
    hand_raised = Column(Boolean, default=False)
    is_muted = Column(Boolean, default=False)
    camera_on = Column(Boolean, default=True)
    joined_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))
    updated_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))


class HumanRoomMessageModel(Base):
    __tablename__ = "human_room_messages"

    id = Column(String(64), primary_key=True, index=True)
    room_id = Column(String(64), ForeignKey("human_interview_rooms.id", ondelete="CASCADE"), nullable=False, index=True)
    user_id = Column(String(64), nullable=False, index=True)
    sender_name = Column(String(120), nullable=False)
    sender_role = Column(String(40), default="participant")
    message_type = Column(String(32), default="chat")  # chat | transcript | moderation | slide_sync | integrity
    content = Column(Text, nullable=False)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))


class HumanEvaluationModel(Base):
    __tablename__ = "human_evaluations"

    id = Column(String(64), primary_key=True, index=True)
    room_id = Column(String(64), ForeignKey("human_interview_rooms.id", ondelete="CASCADE"), nullable=False, index=True)
    interview_id = Column(String(64), nullable=True, index=True)
    evaluator_user_id = Column(String(64), nullable=False, index=True)
    candidate_user_id = Column(String(64), nullable=False, index=True)
    stage_type = Column(String(64), default="hr_interview")
    rubric_json = Column(Text, default="{}")
    overall_score = Column(Float, default=0.0)
    recommendation = Column(String(40), default="hold")  # strong_hire | hire | hold | no_hire | pass | needs_improvement
    strengths = Column(Text, default="")
    improvements = Column(Text, default="")
    detailed_feedback = Column(Text, default="")
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))


class RagDocumentModel(Base):
    __tablename__ = "rag_documents"

    id = Column(String(64), primary_key=True, index=True)
    user_id = Column(String(64), nullable=False, index=True)
    title = Column(String(200), nullable=False)
    source_type = Column(String(40), default="note")
    char_count = Column(Integer, default=0)
    chunk_count = Column(Integer, default=0)
    embedding_backend = Column(String(64), default="hashed-ngram-192d")
    metadata_json = Column(Text, default="{}")
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))


class RagDocumentChunkModel(Base):
    __tablename__ = "rag_document_chunks"

    id = Column(String(64), primary_key=True, index=True)
    document_id = Column(String(64), ForeignKey("rag_documents.id", ondelete="CASCADE"), nullable=False, index=True)
    user_id = Column(String(64), nullable=False, index=True)
    chunk_index = Column(Integer, default=0)
    content = Column(Text, nullable=False)
    token_count = Column(Integer, default=0)
    embedding_json = Column(Text, default="[]")
    metadata_json = Column(Text, default="{}")
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))


class BuildProjectModel(Base):
    __tablename__ = "build_projects"

    id = Column(String(64), primary_key=True, index=True)
    user_id = Column(String(64), nullable=False, index=True)
    title = Column(String(200), nullable=False)
    category = Column(String(48), default="workspace")  # workspace | api | database | system_design | git_sim | deployment | portfolio
    language = Column(String(32), default="python")
    summary = Column(Text, default="")
    payload_json = Column(Text, default="{}")
    status = Column(String(32), default="draft")
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))
    updated_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))


class LearnerAnalyticsSnapshotModel(Base):
    __tablename__ = "learner_analytics_snapshots"

    id = Column(String(64), primary_key=True, index=True)
    user_id = Column(String(64), nullable=False, unique=True, index=True)
    weakness_clusters_json = Column(Text, default="[]")
    recommended_paths_json = Column(Text, default="[]")
    mastery_scores_json = Column(Text, default="[]")
    updated_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))


def _migrate_missing_columns() -> None:
    """Safely add newly introduced columns to existing SQLite/Postgres tables without losing user data."""
    inspector = inspect(engine)
    migrations = {
        "learning_sessions": {
            "user_id": "VARCHAR(64)",
            "session_id": "VARCHAR(128)",
        },
        "bookmarks": {
            "user_id": "VARCHAR(64)",
            "session_id": "VARCHAR(128)",
        },
        "notes": {
            "user_id": "VARCHAR(64)",
            "session_id": "VARCHAR(128)",
            "lesson_id": "VARCHAR(128)",
            "code_line": "INTEGER",
            "updated_at": "TIMESTAMP",
        },
        "user_progress": {
            "user_id": "VARCHAR(64)",
            "completed_lessons_json": "TEXT DEFAULT '[]'",
            "quiz_results_json": "TEXT DEFAULT '{}'",
            "mistakes_json": "TEXT DEFAULT '[]'",
            "recent_topics_json": "TEXT DEFAULT '[]'",
            "last_position_json": "TEXT DEFAULT '{}'",
        },
        "conversations": {
            "user_id": "VARCHAR(64)",
            "category": "VARCHAR(64) DEFAULT 'general'",
            "notes": "TEXT DEFAULT ''",
            "is_pinned": "BOOLEAN DEFAULT 0",
        },
        "challenge_sessions": {
            "user_id": "VARCHAR(64)",
        },
        "auth_sessions": {
            "refresh_token_hash": "VARCHAR(128)",
            "refresh_expires_at": "TIMESTAMP",
        },
        "interview_turns": {
            "question_kind": "VARCHAR(32) DEFAULT 'open'",
            "mcq_options_json": "TEXT DEFAULT '[]'",
            "mcq_correct_index": "INTEGER",
            "mcq_selected_index": "INTEGER",
            "timestamp_offset_sec": "REAL DEFAULT 0.0",
            "interrupted_by_candidate": "BOOLEAN DEFAULT 0",
        },
        "interview_sessions": {
            "strict_mode": "BOOLEAN DEFAULT 0",
            "stage_fear_practice": "BOOLEAN DEFAULT 0",
            "room_id": "VARCHAR(64)",
            "selection_status": "VARCHAR(32) DEFAULT 'in_progress'",
        },
        "interview_rounds": {
            "passing_threshold": "REAL DEFAULT 60.0",
            "is_mandatory": "BOOLEAN DEFAULT 1",
            "attempt_count": "INTEGER DEFAULT 0",
            "max_attempts": "INTEGER DEFAULT 2",
            "duration_limit_sec": "INTEGER DEFAULT 900",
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


def create_sqlite_backup(backup_dir: Optional[Path] = None) -> Optional[Path]:
    """Create a timestamped snapshot copy when running on local SQLite for safe recovery."""
    if not _active_db_url.startswith("sqlite:///"):
        return None
    db_file = Path(_active_db_url.replace("sqlite:///", "", 1).split("?", 1)[0])
    if not db_file.is_file():
        return None
    target_dir = backup_dir or (db_file.parent / "backups")
    target_dir.mkdir(parents=True, exist_ok=True)
    stamp = datetime.now(timezone.utc).strftime("%Y%m%d-%H%M%S")
    dest = target_dir / f"codesight-{stamp}.db"
    shutil.copy2(db_file, dest)
    return dest


_db_init_lock = threading.Lock()
_db_initialized = False


def _ensure_case_insensitive_email_uniqueness() -> None:
    """Add a database-level guard for normalised, case-insensitive email uniqueness.

    Non-destructive by design: this only creates a unique functional index on
    lower(email). If legacy data already contains duplicates the index creation
    fails safely, is logged as a warning, and no records are modified or removed.
    """
    import logging

    try:
        with engine.begin() as conn:
            if engine.dialect.name in ("sqlite", "postgresql"):
                conn.execute(
                    text(
                        "CREATE UNIQUE INDEX IF NOT EXISTS ux_users_email_lower "
                        "ON users (lower(email))"
                    )
                )
    except Exception as exc:  # pragma: no cover - defensive migration guard
        logging.getLogger(__name__).warning(
            "Skipped case-insensitive email uniqueness index: %s", exc
        )


def init_db() -> None:
    global _db_initialized
    Base.metadata.create_all(bind=engine)
    _migrate_missing_columns()
    _ensure_case_insensitive_email_uniqueness()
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
