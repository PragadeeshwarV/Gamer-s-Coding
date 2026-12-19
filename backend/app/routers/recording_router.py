from __future__ import annotations

from datetime import datetime, timedelta, timezone
import json
import os
import uuid
from pathlib import Path
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, File, Form, Header, HTTPException, Query, Request, UploadFile
from fastapi.responses import FileResponse, JSONResponse, Response
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from ..core.config import settings
from ..core.database import (
    InterviewRecordingModel,
    InterviewSessionModel,
    get_db,
)
from ..services.auth_service import require_user_from_bearer
from ..services.recording_service import (
    assemble_recording_chunks,
    create_signed_media_token,
    delete_recording_media_now,
    notify_recording_ready,
    purge_expired_recordings,
    record_audit,
    resolve_private_recordings_dir,
    serialize_recording,
    verify_signed_media_token,
)

router = APIRouter(prefix="/api/interviews/recordings", tags=["interview-recordings"])


def _resolve_identity(authorization: Optional[str], x_session_id: Optional[str], db: Session):
    user = require_user_from_bearer(db, authorization)
    sid = "default-session"
    if x_session_id and x_session_id.strip():
        clean = "".join(ch for ch in x_session_id.strip() if ch.isalnum() or ch in "-_")
        if clean:
            sid = clean[:120]
    return user, user.id, sid


def _owner_filter(uid: Optional[str], sid: str):
    return InterviewRecordingModel.user_id == uid


def _get_owned_recording(db: Session, rec_id: str, uid: Optional[str], sid: str) -> InterviewRecordingModel:
    row = (
        db.query(InterviewRecordingModel)
        .filter(InterviewRecordingModel.id == rec_id, _owner_filter(uid, sid))
        .first()
    )
    if not row:
        raise HTTPException(status_code=404, detail="Recording not found.")
    return row


class CreateRecordingSessionRequest(BaseModel):
    interviewId: Optional[str] = None
    mode: str = Field(default="simulator", pattern="^(simulator|preparation|real_world)$")
    title: str = Field(default="Interview Session Recording", min_length=2, max_length=200)
    role: str = Field(default="Software Developer", max_length=120)
    mimeType: str = Field(default="video/webm", max_length=80)
    cameraConsented: bool = Field(default=False)
    micConsented: bool = Field(default=False)
    recordingConsented: bool = Field(default=False)
    aiTrainingOptedIn: bool = Field(default=False)
    thirdPartyConsentConfirmed: bool = Field(default=False)
    consentStatement: str = Field(default="", max_length=1000)


class UpdateMarkersRequest(BaseModel):
    durationSec: float = Field(default=0.0, ge=0.0, le=21600.0)
    timelineMarkers: List[Dict[str, Any]] = Field(default_factory=list)


class FinalizeRecordingRequest(BaseModel):
    durationSec: float = Field(default=0.0, ge=0.0, le=21600.0)
    timelineMarkers: List[Dict[str, Any]] = Field(default_factory=list)
    mimeType: Optional[str] = Field(default=None, max_length=80)


class AccessTokenRequest(BaseModel):
    purpose: str = Field(default="stream", pattern="^(stream|download)$")


@router.get("")
def list_recordings(
    interviewId: Optional[str] = None,
    authorization: Optional[str] = Header(default=None),
    x_session_id: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    _user, uid, sid = _resolve_identity(authorization, x_session_id, db)
    purge_expired_recordings(db)
    q = db.query(InterviewRecordingModel).filter(_owner_filter(uid, sid))
    if interviewId:
        q = q.filter(InterviewRecordingModel.interview_id == interviewId)
    rows = q.order_by(InterviewRecordingModel.created_at.desc()).limit(30).all()
    return {
        "retentionMinutes": max(1, round(settings.interview_recording_retention_sec / 60)),
        "recordings": [serialize_recording(r, db) for r in rows],
    }


@router.post("/sessions")
def create_recording_session(
    req: CreateRecordingSessionRequest,
    authorization: Optional[str] = Header(default=None),
    x_session_id: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    _user, uid, sid = _resolve_identity(authorization, x_session_id, db)
    purge_expired_recordings(db)

    if not req.recordingConsented:
        raise HTTPException(status_code=400, detail="Explicit recording consent is required before starting a recording.")
    if not (req.cameraConsented or req.micConsented):
        raise HTTPException(status_code=400, detail="At least camera or microphone consent is required to record.")
    if req.mode == "real_world" and not req.thirdPartyConsentConfirmed:
        raise HTTPException(
            status_code=400,
            detail="Real-world face-to-face recording requires confirmation that all identifiable participants were informed and explicitly consented.",
        )

    if req.interviewId:
        owner_int_filter = (
            InterviewSessionModel.user_id == uid if uid else InterviewSessionModel.session_id == sid
        )
        iv = (
            db.query(InterviewSessionModel)
            .filter(InterviewSessionModel.id == req.interviewId, owner_int_filter)
            .first()
        )
        if not iv:
            raise HTTPException(status_code=404, detail="Referenced interview session not found.")

    rec_id = f"rec_{uuid.uuid4().hex[:12]}"
    now = datetime.now(timezone.utc)
    rec = InterviewRecordingModel(
        id=rec_id,
        interview_id=req.interviewId,
        user_id=uid,
        session_id=sid,
        mode=req.mode,
        title=req.title.strip(),
        role=req.role.strip(),
        status="recording",
        mime_type=req.mimeType.strip() or "video/webm",
        camera_consented=req.cameraConsented,
        mic_consented=req.micConsented,
        recording_consented=True,
        ai_training_opted_in=bool(req.aiTrainingOptedIn),
        third_party_consent_confirmed=bool(req.thirdPartyConsentConfirmed),
        consent_statement=req.consentStatement.strip()
        or "Explicit candidate consent under 30-minute temporary private retention policy.",
        consented_at=now,
        started_at=now,
        deletion_status="active",
        created_at=now,
        updated_at=now,
    )
    db.add(rec)
    db.flush()
    record_audit(
        db,
        recording_id=rec_id,
        uid=uid,
        sid=sid,
        event_type="consent_granted_and_started",
        detail=f"mode={req.mode}; cam={req.cameraConsented}; mic={req.micConsented}; thirdParty={req.thirdPartyConsentConfirmed}",
    )
    db.commit()
    return {"recording": serialize_recording(rec, db)}


@router.get("/{rec_id}")
def get_recording_detail(
    rec_id: str,
    authorization: Optional[str] = Header(default=None),
    x_session_id: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    _user, uid, sid = _resolve_identity(authorization, x_session_id, db)
    purge_expired_recordings(db)
    rec = _get_owned_recording(db, rec_id, uid, sid)
    return {"recording": serialize_recording(rec, db)}


@router.post("/{rec_id}/chunks")
async def upload_recording_chunk(
    rec_id: str,
    chunkIndex: int = Form(...),
    durationSec: float = Form(default=0.0),
    timelineMarkersJson: Optional[str] = Form(default=None),
    file: UploadFile = File(...),
    authorization: Optional[str] = Header(default=None),
    x_session_id: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    _user, uid, sid = _resolve_identity(authorization, x_session_id, db)
    rec = _get_owned_recording(db, rec_id, uid, sid)
    if rec.withdrawn_at is not None or rec.status in ("deleted", "finalized", "expired_pending_delete"):
        raise HTTPException(status_code=409, detail="Recording session is closed or consent was withdrawn.")
    if chunkIndex < 0 or chunkIndex > 10000:
        raise HTTPException(status_code=400, detail="Invalid chunk index.")

    payload = await file.read()
    if len(payload) > settings.interview_recording_max_chunk_bytes:
        raise HTTPException(status_code=413, detail="Recording chunk exceeds maximum allowed size.")
    if not payload:
        raise HTTPException(status_code=400, detail="Empty media chunk received.")

    root = resolve_private_recordings_dir()
    chunk_dir = (root / "chunks" / rec.id).resolve()
    chunk_dir.mkdir(parents=True, exist_ok=True)
    part_path = chunk_dir / f"chunk_{chunkIndex:06d}.part"
    part_path.write_bytes(payload)

    rec.status = "uploading"
    rec.chunk_count = max(rec.chunk_count or 0, chunkIndex + 1)
    rec.total_bytes = sum(p.stat().st_size for p in chunk_dir.glob("chunk_*.part"))
    rec.duration_sec = max(rec.duration_sec or 0.0, float(durationSec or 0.0))
    if timelineMarkersJson:
        try:
            parsed = json.loads(timelineMarkersJson)
            if isinstance(parsed, list):
                rec.timeline_markers_json = json.dumps(parsed[:200])
        except json.JSONDecodeError:
            pass
    rec.updated_at = datetime.now(timezone.utc)
    db.commit()
    return {
        "accepted": True,
        "chunkIndex": chunkIndex,
        "chunkCount": rec.chunk_count,
        "totalBytes": rec.total_bytes,
    }


@router.post("/{rec_id}/markers")
def update_recording_markers(
    rec_id: str,
    req: UpdateMarkersRequest,
    authorization: Optional[str] = Header(default=None),
    x_session_id: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    _user, uid, sid = _resolve_identity(authorization, x_session_id, db)
    rec = _get_owned_recording(db, rec_id, uid, sid)
    rec.duration_sec = max(rec.duration_sec or 0.0, req.durationSec)
    rec.timeline_markers_json = json.dumps(req.timelineMarkers[:250])
    rec.updated_at = datetime.now(timezone.utc)
    db.commit()
    return {"recording": serialize_recording(rec, db)}


@router.post("/{rec_id}/finalize")
def finalize_recording(
    rec_id: str,
    req: FinalizeRecordingRequest,
    authorization: Optional[str] = Header(default=None),
    x_session_id: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    _user, uid, sid = _resolve_identity(authorization, x_session_id, db)
    rec = _get_owned_recording(db, rec_id, uid, sid)
    if rec.withdrawn_at is not None:
        raise HTTPException(status_code=409, detail="Consent was withdrawn for this recording.")
    if rec.status == "finalized":
        return {"recording": serialize_recording(rec, db)}

    if req.mimeType:
        rec.mime_type = req.mimeType
    if req.timelineMarkers:
        rec.timeline_markers_json = json.dumps(req.timelineMarkers[:250])
    rec.duration_sec = max(rec.duration_sec or 0.0, req.durationSec)

    ok, err, _total = assemble_recording_chunks(rec)
    now = datetime.now(timezone.utc)
    if not ok:
        rec.status = "failed"
        rec.error_message = err
        rec.updated_at = now
        record_audit(
            db,
            recording_id=rec.id,
            uid=uid,
            sid=sid,
            event_type="finalization_failed",
            detail=err,
        )
        db.commit()
        raise HTTPException(status_code=400, detail=err)

    retention = max(5, int(settings.interview_recording_retention_sec or 1800))
    rec.status = "finalized"
    rec.deletion_status = "active"
    rec.error_message = ""
    rec.finalized_at = now
    rec.expires_at = now + timedelta(seconds=retention)
    rec.updated_at = now

    record_audit(
        db,
        recording_id=rec.id,
        uid=uid,
        sid=sid,
        event_type="finalized",
        detail=f"bytes={rec.total_bytes}; expires_at={rec.expires_at.isoformat()}",
    )
    notify_recording_ready(db, rec)
    db.commit()
    return {"recording": serialize_recording(rec, db)}


@router.post("/{rec_id}/withdraw")
def withdraw_consent_and_stop(
    rec_id: str,
    reason: str = Query(default="Candidate withdrew recording consent"),
    authorization: Optional[str] = Header(default=None),
    x_session_id: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    _user, uid, sid = _resolve_identity(authorization, x_session_id, db)
    rec = _get_owned_recording(db, rec_id, uid, sid)
    now = datetime.now(timezone.utc)
    rec.withdrawn_at = now
    rec.recording_consented = False
    record_audit(
        db,
        recording_id=rec.id,
        uid=uid,
        sid=sid,
        event_type="consent_withdrawn",
        detail=reason[:200],
    )
    delete_recording_media_now(db, rec, reason="consent_withdrawn")
    db.commit()
    return {"recording": serialize_recording(rec, db)}


@router.post("/{rec_id}/access-token")
def issue_recording_access_token(
    rec_id: str,
    req: AccessTokenRequest,
    authorization: Optional[str] = Header(default=None),
    x_session_id: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    _user, uid, sid = _resolve_identity(authorization, x_session_id, db)
    purge_expired_recordings(db)
    rec = _get_owned_recording(db, rec_id, uid, sid)

    if rec.status != "finalized":
        raise HTTPException(status_code=410 if rec.status == "deleted" else 400, detail="Recording media is no longer available.")

    now = datetime.now(timezone.utc)
    exp = rec.expires_at
    if exp is not None:
        if exp.tzinfo is None:
            exp = exp.replace(tzinfo=timezone.utc)
        if now >= exp:
            delete_recording_media_now(db, rec, reason="30_minute_retention_expired")
            db.commit()
            raise HTTPException(status_code=410, detail="Recording 30-minute availability window has expired and media was deleted.")

    token, token_exp = create_signed_media_token(
        recording_id=rec.id,
        uid=rec.user_id,
        sid=rec.session_id,
        purpose=req.purpose,
    )
    record_audit(
        db,
        recording_id=rec.id,
        uid=uid,
        sid=sid,
        event_type=f"{req.purpose}_token_issued",
        detail=f"token_exp={token_exp.isoformat()}",
    )
    db.commit()
    dl_flag = "1" if req.purpose == "download" else "0"
    return {
        "token": token,
        "purpose": req.purpose,
        "tokenExpiresAt": token_exp.isoformat(),
        "mediaPath": f"/api/interviews/recordings/{rec.id}/media?token={token}&download={dl_flag}",
        "recording": serialize_recording(rec, db),
    }


@router.get("/{rec_id}/media")
def stream_or_download_recording_media(
    rec_id: str,
    request: Request,
    token: str = Query(...),
    download: int = Query(default=0),
    db: Session = Depends(get_db),
):
    rec = db.query(InterviewRecordingModel).filter(InterviewRecordingModel.id == rec_id).first()
    if not rec:
        raise HTTPException(status_code=404, detail="Recording not found.")

    purpose_needed = "download" if download == 1 else "stream"
    if not verify_signed_media_token(token=token, recording=rec, purpose_required=purpose_needed):
        raise HTTPException(status_code=403, detail="Invalid or expired signed recording access link.")

    now = datetime.now(timezone.utc)
    exp = rec.expires_at
    if exp is not None:
        if exp.tzinfo is None:
            exp = exp.replace(tzinfo=timezone.utc)
        if now >= exp:
            delete_recording_media_now(db, rec, reason="30_minute_retention_expired")
            db.commit()
            raise HTTPException(status_code=410, detail="Recording 30-minute download window has expired.")

    if rec.status != "finalized" or not rec.storage_rel_path:
        raise HTTPException(status_code=410, detail="Recording media unavailable.")

    root = resolve_private_recordings_dir().resolve()
    media_path = (root / rec.storage_rel_path).resolve()
    try:
        media_path.relative_to(root)
    except ValueError:
        raise HTTPException(status_code=403, detail="Forbidden path.")
    if not media_path.is_file():
        raise HTTPException(status_code=404, detail="Recording file not found on disk.")

    if download == 1:
        rec.download_count = (rec.download_count or 0) + 1
        rec.last_downloaded_at = now
        record_audit(
            db,
            recording_id=rec.id,
            uid=rec.user_id,
            sid=rec.session_id,
            event_type="recording_downloaded",
            detail=f"download_count={rec.download_count}",
        )
        db.commit()
        ext = media_path.suffix or ".webm"
        return FileResponse(
            path=str(media_path),
            media_type=rec.mime_type or "video/webm",
            filename=f"gamers-coding-interview-{rec.id}{ext}",
            headers={"Cache-Control": "no-store, private"},
        )

    # Support HTTP Range requests for smooth video seeking in browser & mobile WebView
    file_size = media_path.stat().st_size
    range_header = request.headers.get("range")
    if range_header and range_header.startswith("bytes="):
        parts = range_header.replace("bytes=", "", 1).split("-", 1)
        start = int(parts[0]) if parts[0] else 0
        end = int(parts[1]) if parts[1] else file_size - 1
        start = max(0, min(start, file_size - 1))
        end = max(start, min(end, file_size - 1))
        length = end - start + 1
        with media_path.open("rb") as fh:
            fh.seek(start)
            data = fh.read(length)
        return Response(
            content=data,
            status_code=206,
            media_type=rec.mime_type or "video/webm",
            headers={
                "Content-Range": f"bytes {start}-{end}/{file_size}",
                "Accept-Ranges": "bytes",
                "Content-Length": str(length),
                "Cache-Control": "no-store, private",
            },
        )

    return FileResponse(
        path=str(media_path),
        media_type=rec.mime_type or "video/webm",
        headers={
            "Accept-Ranges": "bytes",
            "Cache-Control": "no-store, private",
        },
    )


@router.delete("/{rec_id}")
def delete_recording_manually(
    rec_id: str,
    authorization: Optional[str] = Header(default=None),
    x_session_id: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    _user, uid, sid = _resolve_identity(authorization, x_session_id, db)
    rec = _get_owned_recording(db, rec_id, uid, sid)
    ok = delete_recording_media_now(db, rec, reason="candidate_manual_delete")
    db.commit()
    if not ok:
        raise HTTPException(status_code=500, detail=rec.deletion_error or "Failed deleting recording files.")
    return {"deleted": True, "recording": serialize_recording(rec, db)}


@router.post("/purge-expired")
def trigger_purge_expired(
    authorization: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    user = require_user_from_bearer(db, authorization)
    # Scope a user-triggered purge to that user's own recordings; the scheduled
    # retention job still performs an unscoped global purge.
    stats = purge_expired_recordings(db, user_id=user.id)
    return {"status": "ok", **stats}
