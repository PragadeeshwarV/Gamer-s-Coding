from __future__ import annotations

from datetime import datetime, timedelta, timezone
import hashlib
import hmac
import json
import os
from pathlib import Path
import shutil
import uuid
from typing import Any, Dict, List, Optional, Tuple

from sqlalchemy.orm import Session

from ..core.config import DEFAULT_DB_PATH, _is_vercel_runtime, settings
from ..core.database import (
    InterviewRecordingAuditModel,
    InterviewRecordingModel,
)
from .achievements_service import create_notification

_EPHEMERAL_FALLBACK_KEY = hashlib.sha256(
    f"gc-rec-{os.getpid()}-{datetime.now(timezone.utc).isoformat()}".encode("utf-8")
).hexdigest()


def _signing_secret() -> bytes:
    secret = (
        settings.interview_recording_signing_secret
        or os.getenv("INTERVIEW_RECORDING_SIGNING_SECRET", "")
        or os.getenv("JWT_SECRET", "")
        or os.getenv("SECRET_KEY", "")
    ).strip()
    if not secret:
        # Derive a deterministic host/DB-bound secret when no env override is supplied
        seed = f"{settings.database_url}|{_EPHEMERAL_FALLBACK_KEY}"
        secret = hashlib.sha256(seed.encode("utf-8")).hexdigest()
    return secret.encode("utf-8")


def resolve_private_recordings_dir() -> Path:
    explicit = os.getenv("GAMERS_CODING_RECORDING_DIR", "").strip()
    if explicit:
        root = Path(explicit)
    elif os.getenv("SQLITE_DB_PATH", "").strip():
        root = Path(os.getenv("SQLITE_DB_PATH", "").strip()).resolve().parent / "private_recordings"
    elif _is_vercel_runtime():
        root = Path("/tmp/gc_private_recordings")
    else:
        db_url = settings.database_url
        if db_url.startswith("sqlite:///"):
            db_part = db_url.replace("sqlite:///", "", 1).split("?", 1)[0]
            if db_part and db_part != ":memory:":
                root = Path(db_part).resolve().parent / "private_recordings"
            else:
                root = DEFAULT_DB_PATH.parent / "private_recordings"
        else:
            root = DEFAULT_DB_PATH.parent / "private_recordings"
    try:
        root.mkdir(parents=True, exist_ok=True)
    except OSError:
        root = Path("/tmp/gc_private_recordings")
        root.mkdir(parents=True, exist_ok=True)
    return root


def _safe_under_root(root: Path, rel_path: str) -> Optional[Path]:
    if not rel_path:
        return None
    resolved_root = root.resolve()
    target = (resolved_root / rel_path).resolve()
    try:
        target.relative_to(resolved_root)
    except ValueError:
        return None
    return target


def owner_key_for(uid: Optional[str], sid: str) -> str:
    return f"u:{uid}" if uid else f"s:{sid}"


def record_audit(
    db: Session,
    *,
    recording_id: str,
    uid: Optional[str],
    sid: str,
    event_type: str,
    detail: str = "",
) -> None:
    db.add(
        InterviewRecordingAuditModel(
            id=f"raud_{uuid.uuid4().hex[:12]}",
            recording_id=recording_id,
            user_id=uid,
            session_id=sid,
            event_type=event_type,
            detail=detail[:500],
            created_at=datetime.now(timezone.utc),
        )
    )


def create_signed_media_token(
    *,
    recording_id: str,
    uid: Optional[str],
    sid: str,
    purpose: str = "stream",
    ttl_sec: Optional[int] = None,
) -> Tuple[str, datetime]:
    ttl = max(30, min(600, int(ttl_sec or settings.interview_recording_access_ttl_sec or 180)))
    exp_dt = datetime.now(timezone.utc) + timedelta(seconds=ttl)
    exp_ts = int(exp_dt.timestamp())
    okey = owner_key_for(uid, sid)
    payload = f"{recording_id}|{okey}|{purpose}|{exp_ts}"
    sig = hmac.new(_signing_secret(), payload.encode("utf-8"), hashlib.sha256).hexdigest()
    return f"{exp_ts}.{purpose}.{sig}", exp_dt


def verify_signed_media_token(
    *,
    token: str,
    recording: InterviewRecordingModel,
    purpose_required: Optional[str] = None,
) -> bool:
    parts = (token or "").split(".")
    if len(parts) != 3:
        return False
    exp_raw, purpose, sig = parts
    if purpose not in ("stream", "download"):
        return False
    if purpose_required and purpose != purpose_required:
        return False
    try:
        exp_ts = int(exp_raw)
    except ValueError:
        return False
    if int(datetime.now(timezone.utc).timestamp()) > exp_ts:
        return False

    rec_owner = owner_key_for(recording.user_id, recording.session_id)
    payload = f"{recording.id}|{rec_owner}|{purpose}|{exp_ts}"
    expected_sig = hmac.new(_signing_secret(), payload.encode("utf-8"), hashlib.sha256).hexdigest()
    return hmac.compare_digest(sig, expected_sig)


def _as_utc(dt: Optional[datetime]) -> Optional[datetime]:
    if dt is None:
        return None
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def _remove_recording_files_strict(rec: InterviewRecordingModel) -> Tuple[bool, str]:
    root = resolve_private_recordings_dir()
    errors: List[str] = []

    if rec.storage_rel_path:
        media_file = _safe_under_root(root, rec.storage_rel_path)
        if media_file and media_file.exists():
            try:
                media_file.unlink()
            except OSError as exc:
                errors.append(f"Failed removing finalized media file: {exc}")

    # Remove chunk staging folder and any derived temp artifacts (thumbnails, fragments)
    chunk_dir = _safe_under_root(root, f"chunks/{rec.id}")
    if chunk_dir and chunk_dir.exists():
        try:
            shutil.rmtree(chunk_dir)
        except OSError as exc:
            errors.append(f"Failed removing chunk staging directory: {exc}")

    thumb_dir = _safe_under_root(root, f"tmp/{rec.id}")
    if thumb_dir and thumb_dir.exists():
        try:
            shutil.rmtree(thumb_dir)
        except OSError as exc:
            errors.append(f"Failed removing temp directory: {exc}")

    # Double-check finalized file does not remain on disk
    if rec.storage_rel_path:
        check_file = _safe_under_root(root, rec.storage_rel_path)
        if check_file and check_file.exists():
            errors.append("Finalized media file still present after deletion attempt.")

    if errors:
        return False, "; ".join(errors)
    return True, ""


def delete_recording_media_now(
    db: Session,
    rec: InterviewRecordingModel,
    *,
    reason: str = "expired_auto_cleanup",
) -> bool:
    ok, err = _remove_recording_files_strict(rec)
    now = datetime.now(timezone.utc)
    if ok:
        rec.status = "deleted"
        rec.deletion_status = "deleted"
        rec.deletion_error = ""
        rec.deleted_at = now
        rec.updated_at = now
        record_audit(
            db,
            recording_id=rec.id,
            uid=rec.user_id,
            sid=rec.session_id,
            event_type="recording_deleted",
            detail=f"Media permanently deleted ({reason}). Interview history and report preserved.",
        )
        return True

    rec.status = "deletion_failed"
    rec.deletion_status = "failed"
    rec.deletion_error = err[:500]
    rec.delete_retry_count = (rec.delete_retry_count or 0) + 1
    rec.updated_at = now
    record_audit(
        db,
        recording_id=rec.id,
        uid=rec.user_id,
        sid=rec.session_id,
        event_type="recording_deletion_failed",
        detail=err[:500],
    )
    return False


def purge_expired_recordings(db: Session, user_id: Optional[str] = None) -> Dict[str, int]:
    """Purge expired recordings.

    The background retention loop calls this without a user_id (global cleanup).
    The user-triggered API must pass a user_id so one account cannot trigger a
    global purge of other users' records.
    """
    now = datetime.now(timezone.utc)
    owner_filter = (
        [InterviewRecordingModel.user_id == user_id] if user_id is not None else []
    )
    candidates = (
        db.query(InterviewRecordingModel)
        .filter(
            *owner_filter,
            InterviewRecordingModel.status.in_(["finalized", "expired_pending_delete", "deletion_failed"]),
            InterviewRecordingModel.expires_at.isnot(None),
        )
        .all()
    )
    cleaned = 0
    failed = 0
    for rec in candidates:
        exp = _as_utc(rec.expires_at)
        if exp is None or now < exp:
            continue
        if rec.deletion_status == "deleted":
            continue
        if delete_recording_media_now(db, rec, reason="30_minute_retention_expired"):
            cleaned += 1
        else:
            failed += 1
    # Also clean stale incomplete recordings older than retention + 10 min so fragments never linger
    stale_cutoff = now - timedelta(seconds=max(600, settings.interview_recording_retention_sec) + 600)
    stale_rows = (
        db.query(InterviewRecordingModel)
        .filter(
            *owner_filter,
            InterviewRecordingModel.status.in_(["recording", "uploading", "failed"]),
            InterviewRecordingModel.updated_at < stale_cutoff,
            InterviewRecordingModel.deletion_status != "deleted",
        )
        .all()
    )
    for stale in stale_rows:
        if delete_recording_media_now(db, stale, reason="stale_incomplete_cleanup"):
            cleaned += 1
    if cleaned or failed:
        db.commit()
    return {"cleaned": cleaned, "failed": failed}


def assemble_recording_chunks(rec: InterviewRecordingModel) -> Tuple[bool, str, int]:
    root = resolve_private_recordings_dir()
    chunk_dir = _safe_under_root(root, f"chunks/{rec.id}")
    if not chunk_dir or not chunk_dir.is_dir():
        return False, "No uploaded media chunks were received by the server.", 0

    parts = sorted(chunk_dir.glob("chunk_*.part"))
    if not parts:
        return False, "Recording contains zero uploaded media chunks.", 0

    ext = ".webm"
    mime_l = (rec.mime_type or "").lower()
    if "mp4" in mime_l:
        ext = ".mp4"
    elif "ogg" in mime_l:
        ext = ".ogg"
    elif "wav" in mime_l:
        ext = ".wav"

    final_dir = root / "final"
    final_dir.mkdir(parents=True, exist_ok=True)
    rel_final = f"final/{rec.id}{ext}"
    final_path = _safe_under_root(root, rel_final)
    if not final_path:
        return False, "Unsafe target recording path.", 0

    total_written = 0
    try:
        with final_path.open("wb") as out_fh:
            for part in parts:
                data = part.read_bytes()
                out_fh.write(data)
                total_written += len(data)
        shutil.rmtree(chunk_dir, ignore_errors=True)
    except OSError as exc:
        return False, f"Failed finalising recording file: {exc}", 0

    if total_written <= 0:
        return False, "Finalised recording file was empty (0 bytes).", 0

    rec.storage_rel_path = rel_final
    rec.total_bytes = total_written
    return True, "", total_written


def serialize_recording(rec: InterviewRecordingModel, db: Optional[Session] = None) -> Dict[str, Any]:
    now = datetime.now(timezone.utc)
    exp = _as_utc(rec.expires_at)
    remaining_sec = 0
    is_expired = False
    if exp is not None:
        diff = int((exp - now).total_seconds())
        remaining_sec = max(0, diff)
        is_expired = diff <= 0

    file_exists = False
    if rec.storage_rel_path and rec.status == "finalized" and not is_expired:
        fp = _safe_under_root(resolve_private_recordings_dir(), rec.storage_rel_path)
        file_exists = bool(fp and fp.is_file())

    available_for_replay = bool(rec.status == "finalized" and not is_expired and file_exists)

    audits: List[Dict[str, Any]] = []
    if db is not None:
        rows = (
            db.query(InterviewRecordingAuditModel)
            .filter(InterviewRecordingAuditModel.recording_id == rec.id)
            .order_by(InterviewRecordingAuditModel.created_at.desc())
            .limit(12)
            .all()
        )
        audits = [
            {
                "id": a.id,
                "eventType": a.event_type,
                "detail": a.detail,
                "createdAt": _as_utc(a.created_at).isoformat() if a.created_at else None,
            }
            for a in rows
        ]

    return {
        "id": rec.id,
        "interviewId": rec.interview_id,
        "mode": rec.mode,
        "title": rec.title,
        "role": rec.role,
        "status": rec.status,
        "mimeType": rec.mime_type,
        "chunkCount": rec.chunk_count or 0,
        "totalBytes": rec.total_bytes or 0,
        "durationSec": round(rec.duration_sec or 0.0, 1),
        "cameraConsented": bool(rec.camera_consented),
        "micConsented": bool(rec.mic_consented),
        "recordingConsented": bool(rec.recording_consented),
        "aiTrainingOptedIn": bool(rec.ai_training_opted_in),
        "thirdPartyConsentConfirmed": bool(rec.third_party_consent_confirmed),
        "consentedAt": _as_utc(rec.consented_at).isoformat() if rec.consented_at else None,
        "withdrawnAt": _as_utc(rec.withdrawn_at).isoformat() if rec.withdrawn_at else None,
        "startedAt": _as_utc(rec.started_at).isoformat() if rec.started_at else None,
        "finalizedAt": _as_utc(rec.finalized_at).isoformat() if rec.finalized_at else None,
        "expiresAt": exp.isoformat() if exp else None,
        "remainingSeconds": remaining_sec,
        "isExpired": is_expired,
        "availableForReplay": available_for_replay,
        "deletedAt": _as_utc(rec.deleted_at).isoformat() if rec.deleted_at else None,
        "deletionStatus": rec.deletion_status,
        "deletionError": rec.deletion_error or "",
        "downloadCount": rec.download_count or 0,
        "timelineMarkers": json.loads(rec.timeline_markers_json or "[]"),
        "errorMessage": rec.error_message or "",
        "retentionPolicyMinutes": max(1, round(settings.interview_recording_retention_sec / 60)),
        "audits": audits,
    }


def notify_recording_ready(db: Session, rec: InterviewRecordingModel) -> None:
    create_notification(
        db,
        rec.user_id,
        rec.session_id,
        "interview",
        "Interview Recording Ready (30-Min Window)",
        (
            "Your latest interview recording is ready. You can watch and download your complete interview "
            "for the next 30 minutes. After that, the recording will be automatically deleted. "
            "Your interview results and performance report will remain available in your account."
        ),
        link_view="interview",
        metadata={"recordingId": rec.id, "interviewId": rec.interview_id},
    )
