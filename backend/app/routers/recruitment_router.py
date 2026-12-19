
from __future__ import annotations

from collections import defaultdict
from datetime import datetime, timezone
import json
import os
import secrets
import uuid
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, Header, HTTPException, WebSocket
from pydantic import BaseModel, Field
from sqlalchemy import or_
from sqlalchemy.orm import Session

from ..core.database import (
    AssessmentIntegrityEventModel,
    HumanEvaluationModel,
    HumanInterviewRoomModel,
    HumanRoomMessageModel,
    HumanRoomParticipantModel,
    InterviewerProfileModel,
    UserModel,
    get_db,
)
from ..services.achievements_service import create_notification
from ..services.auth_service import require_user_from_bearer

router = APIRouter(prefix="/api/recruitment", tags=["human-recruitment"])


class InterviewerProfileUpdateRequest(BaseModel):
    organizationName: str = Field(default="", max_length=160)
    headline: str = Field(default="", max_length=200)
    expertise: List[str] = Field(default_factory=list, max_length=25)
    availabilitySlots: List[str] = Field(default_factory=list, max_length=20)
    bio: str = Field(default="", max_length=2500)


class CreateHumanRoomRequest(BaseModel):
    roomType: str = Field(
        default="technical_1on1",
        pattern="^(technical_1on1|hr_1on1|group_discussion|presentation_panel)$",
    )
    title: str = Field(..., min_length=3, max_length=200)
    role: str = Field(default="Software Developer", min_length=2, max_length=120)
    topic: str = Field(default="", max_length=1000)
    description: str = Field(default="", max_length=3000)
    scheduledFor: Optional[str] = Field(default=None, max_length=64)
    durationSec: int = Field(default=1800, ge=300, le=7200)
    maxParticipants: int = Field(default=8, ge=2, le=20)
    strictMode: bool = Field(default=False)
    isPublicOpenRoom: bool = Field(default=False)
    allowedEmails: List[str] = Field(default_factory=list, max_length=30)


class JoinRoomRequest(BaseModel):
    pass


class AdmitParticipantRequest(BaseModel):
    decision: str = Field(..., pattern="^(admitted|rejected)$")


class UpdateRoomStateRequest(BaseModel):
    status: Optional[str] = Field(default=None, pattern="^(scheduled|waiting|live|ended)$")
    currentSlideIndex: Optional[int] = Field(default=None, ge=0, le=200)
    activeSpeakerUserId: Optional[str] = None


class HandRaiseRequest(BaseModel):
    handRaised: Optional[bool] = None
    isMuted: Optional[bool] = None
    cameraOn: Optional[bool] = None


class RoomMessageRequest(BaseModel):
    messageType: str = Field(default="chat", pattern="^(chat|transcript|moderation)$")
    content: str = Field(..., min_length=1, max_length=4000)


class HumanEvaluationRequest(BaseModel):
    candidateUserId: str = Field(..., min_length=1, max_length=64)
    interviewId: Optional[str] = Field(default=None, max_length=64)
    stageType: str = Field(default="hr_interview", max_length=64)
    rubricScores: Dict[str, float] = Field(default_factory=dict)
    overallScore: float = Field(..., ge=0.0, le=100.0)
    recommendation: str = Field(
        default="hold",
        pattern="^(strong_hire|hire|hold|no_hire|pass|needs_improvement)$",
    )
    strengths: str = Field(default="", max_length=3000)
    improvements: str = Field(default="", max_length=3000)
    detailedFeedback: str = Field(..., min_length=5, max_length=5000)


class RoomIntegrityRequest(BaseModel):
    eventType: str = Field(..., pattern="^(tab_switch|window_blur|fullscreen_exit|copy_attempt)$")
    detail: str = Field(default="", max_length=500)


class RoomSignalHub:
    """In-memory async WebSocket connection registry for WebRTC signaling and room chat."""

    def __init__(self) -> None:
        self._rooms: Dict[str, Dict[str, WebSocket]] = defaultdict(dict)

    async def connect(self, room_id: str, user_id: str, ws: WebSocket) -> None:
        await ws.accept()
        self._rooms[room_id][user_id] = ws

    def disconnect(self, room_id: str, user_id: str, ws: WebSocket) -> None:
        room_map = self._rooms.get(room_id)
        if not room_map:
            return
        if room_map.get(user_id) is ws:
            room_map.pop(user_id, None)
        if not room_map:
            self._rooms.pop(room_id, None)

    async def broadcast(
        self,
        room_id: str,
        payload: Dict[str, Any],
        exclude_user_id: Optional[str] = None,
    ) -> None:
        room_map = dict(self._rooms.get(room_id, {}))
        for uid, sock in room_map.items():
            if exclude_user_id and uid == exclude_user_id:
                continue
            try:
                await sock.send_json(payload)
            except Exception:
                self.disconnect(room_id, uid, sock)

    async def send_to_user(
        self,
        room_id: str,
        target_user_id: str,
        payload: Dict[str, Any],
    ) -> bool:
        sock = self._rooms.get(room_id, {}).get(target_user_id)
        if not sock:
            return False
        try:
            await sock.send_json(payload)
            return True
        except Exception:
            self.disconnect(room_id, target_user_id, sock)
            return False

    async def close_room(self, room_id: str) -> None:
        """Notify and disconnect every active WebSocket in a closed room."""
        room_map = dict(self._rooms.get(room_id, {}))
        for uid, sock in room_map.items():
            try:
                await sock.send_json({
                    "type": "room_closed",
                    "detail": "The room has been closed by its creator.",
                })
                await sock.close(code=4409, reason="Interview room closed")
            except Exception:
                pass
            finally:
                self.disconnect(room_id, uid, sock)

    def connected_user_ids(self, room_id: str) -> List[str]:
        return list(self._rooms.get(room_id, {}).keys())


room_signal_hub = RoomSignalHub()


def _serialize_interviewer_profile(
    p: Optional[InterviewerProfileModel],
    user: UserModel,
) -> Dict[str, Any]:
    if not p:
        return {
            "userId": user.id,
            "fullName": user.full_name,
            "accountRole": "candidate",
            "organizationName": "",
            "headline": "",
            "expertise": [],
            "availabilitySlots": [],
            "verifiedEmployer": False,
            "bio": "",
        }
    return {
        "userId": user.id,
        "fullName": user.full_name,
        "accountRole": p.account_role or "candidate",
        "organizationName": p.organization_name or "",
        "headline": p.headline or "",
        "expertise": json.loads(p.expertise_json or "[]"),
        "availabilitySlots": json.loads(p.availability_json or "[]"),
        "verifiedEmployer": bool(p.verified_employer),
        "bio": p.bio or "",
    }


def _can_moderate_room(
    room: HumanInterviewRoomModel,
    participant: Optional[HumanRoomParticipantModel],
    uid: str,
) -> bool:
    return room.creator_user_id == uid


def _ensure_room_open(room: HumanInterviewRoomModel) -> None:
    if room.status == "ended":
        raise HTTPException(
            status_code=409,
            detail="This interview room is closed.",
        )


def _serialize_room(
    room: HumanInterviewRoomModel,
    db: Session,
    viewer_uid: str,
) -> Dict[str, Any]:
    parts = (
        db.query(HumanRoomParticipantModel)
        .filter(HumanRoomParticipantModel.room_id == room.id)
        .order_by(HumanRoomParticipantModel.joined_at.asc())
        .all()
    )
    me_part = next((p for p in parts if p.user_id == viewer_uid), None)
    is_mod = _can_moderate_room(room, me_part, viewer_uid)
    admitted_or_mod = bool(
        is_mod or (me_part and me_part.admission_status == "admitted")
    )

    messages: List[HumanRoomMessageModel] = []
    if admitted_or_mod:
        messages = (
            db.query(HumanRoomMessageModel)
            .filter(HumanRoomMessageModel.room_id == room.id)
            .order_by(HumanRoomMessageModel.created_at.asc())
            .limit(120)
            .all()
        )

    evals_q = db.query(HumanEvaluationModel).filter(
        HumanEvaluationModel.room_id == room.id
    )
    if not is_mod:
        evals_q = evals_q.filter(
            HumanEvaluationModel.candidate_user_id == viewer_uid
        )
    evals = evals_q.order_by(HumanEvaluationModel.created_at.desc()).all()

    integrity_rows: List[AssessmentIntegrityEventModel] = []
    if admitted_or_mod:
        iq = db.query(AssessmentIntegrityEventModel).filter(
            AssessmentIntegrityEventModel.room_id == room.id
        )
        if not is_mod:
            iq = iq.filter(
                AssessmentIntegrityEventModel.user_id == viewer_uid
            )
        integrity_rows = (
            iq.order_by(AssessmentIntegrityEventModel.created_at.desc())
            .limit(30)
            .all()
        )

    online_ids = set(room_signal_hub.connected_user_ids(room.id))
    return {
        "id": room.id,
        "roomCode": room.room_code,
        "creatorUserId": room.creator_user_id,
        "roomType": room.room_type,
        "title": room.title,
        "role": room.role,
        "topic": room.topic or "",
        "description": room.description or "",
        "scheduledFor": room.scheduled_for.isoformat() if room.scheduled_for else None,
        "durationSec": room.duration_sec,
        "status": room.status,
        "isPublicOpenRoom": bool(room.is_public_open_room),
        "maxParticipants": room.max_participants,
        "strictMode": bool(room.strict_mode),
        "allowedEmails": json.loads(room.allowed_emails_json or "[]") if is_mod else [],
        "activeSpeakerUserId": room.active_speaker_user_id,
        "currentSlideIndex": room.current_slide_index or 0,
        "isModerator": is_mod,
        "myAdmissionStatus": me_part.admission_status if me_part else None,
        "myParticipantRole": me_part.participant_role if me_part else None,
        "participants": [
            {
                "id": p.id,
                "userId": p.user_id,
                "displayName": p.display_name,
                "participantRole": p.participant_role,
                "admissionStatus": p.admission_status,
                "handRaised": bool(p.hand_raised),
                "isMuted": bool(p.is_muted),
                "cameraOn": bool(p.camera_on),
                "online": p.user_id in online_ids,
                "joinedAt": p.joined_at.isoformat() if p.joined_at else None,
            }
            for p in parts
            if (
                is_mod
                or p.admission_status == "admitted"
                or p.user_id == viewer_uid
            )
        ],
        "messages": [
            {
                "id": m.id,
                "userId": m.user_id,
                "senderName": m.sender_name,
                "senderRole": m.sender_role,
                "messageType": m.message_type,
                "content": m.content,
                "createdAt": m.created_at.isoformat() if m.created_at else None,
            }
            for m in messages
        ],
        "evaluations": [
            {
                "id": e.id,
                "roomId": e.room_id,
                "evaluatorUserId": e.evaluator_user_id,
                "candidateUserId": e.candidate_user_id,
                "stageType": e.stage_type,
                "rubricScores": json.loads(e.rubric_json or "{}"),
                "overallScore": round(e.overall_score or 0.0, 1),
                "recommendation": e.recommendation,
                "strengths": e.strengths,
                "improvements": e.improvements,
                "detailedFeedback": e.detailed_feedback,
                "createdAt": e.created_at.isoformat() if e.created_at else None,
            }
            for e in evals
        ],
        "integrityEvents": [
            {
                "id": ev.id,
                "userId": ev.user_id,
                "eventType": ev.event_type,
                "detail": ev.detail,
                "warningCount": ev.warning_count,
                "actionTaken": ev.action_taken,
                "createdAt": ev.created_at.isoformat() if ev.created_at else None,
            }
            for ev in integrity_rows
        ],
        "humanPresenceNotice": (
            "Real Human Interview Mode: Only genuine authenticated humans appear here. "
            "If no interviewer or co-participant has joined yet, you will see an honest waiting state — zero simulated users."
        ),
        "createdAt": room.created_at.isoformat() if room.created_at else None,
    }


@router.get("/rtc-config")
def get_rtc_config(
    authorization: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    require_user_from_bearer(db, authorization)
    ice_servers: List[Dict[str, Any]] = [
        {"urls": "stun:stun.l.google.com:19302"},
        {"urls": "stun:stun1.l.google.com:19302"},
    ]
    turn_url = os.getenv("TURN_SERVER_URL", "").strip()
    turn_user = os.getenv("TURN_USERNAME", "").strip()
    turn_pass = os.getenv("TURN_CREDENTIAL", "").strip()
    turn_configured = bool(turn_url)
    if turn_configured:
        entry: Dict[str, Any] = {"urls": turn_url}
        if turn_user:
            entry["username"] = turn_user
        if turn_pass:
            entry["credential"] = turn_pass
        ice_servers.append(entry)
    return {
        "iceServers": ice_servers,
        "turnConfigured": turn_configured,
        "requiredEnvForTurn": [
            "TURN_SERVER_URL",
            "TURN_USERNAME",
            "TURN_CREDENTIAL",
        ],
        "note": (
            "TURN relay configured for strict firewalls."
            if turn_configured
            else "Using STUN peer-to-peer NAT traversal. For restrictive corporate firewalls, configure TURN_SERVER_URL."
        ),
    }


@router.get("/profile")
def get_interviewer_profile(
    authorization: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    user = require_user_from_bearer(db, authorization)
    prof = (
        db.query(InterviewerProfileModel)
        .filter(InterviewerProfileModel.user_id == user.id)
        .first()
    )
    return {"profile": _serialize_interviewer_profile(prof, user)}


@router.put("/profile")
def update_interviewer_profile(
    req: InterviewerProfileUpdateRequest,
    authorization: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    user = require_user_from_bearer(db, authorization)
    prof = (
        db.query(InterviewerProfileModel)
        .filter(InterviewerProfileModel.user_id == user.id)
        .first()
    )
    now = datetime.now(timezone.utc)
    if not prof:
        prof = InterviewerProfileModel(
            user_id=user.id,
            verified_employer=False,
            created_at=now,
        )
        db.add(prof)
    prof.organization_name = req.organizationName.strip()
    prof.headline = req.headline.strip()
    prof.expertise_json = json.dumps(
        [e.strip() for e in req.expertise if e.strip()]
    )
    prof.availability_json = json.dumps(
        [s.strip() for s in req.availabilitySlots if s.strip()]
    )
    prof.bio = req.bio.strip()
    prof.updated_at = now
    db.commit()
    return {"profile": _serialize_interviewer_profile(prof, user)}


@router.get("/rooms")
def list_human_rooms(
    authorization: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    user = require_user_from_bearer(db, authorization)
    participant_room_ids = [
        r[0]
        for r in db.query(HumanRoomParticipantModel.room_id)
        .filter(HumanRoomParticipantModel.user_id == user.id)
        .all()
    ]
    rooms = (
        db.query(HumanInterviewRoomModel)
        .filter(
            or_(
                HumanInterviewRoomModel.creator_user_id == user.id,
                (
                    HumanInterviewRoomModel.id.in_(participant_room_ids)
                    if participant_room_ids
                    else False
                ),
                HumanInterviewRoomModel.is_public_open_room.is_(True),
            )
        )
        .order_by(HumanInterviewRoomModel.created_at.desc())
        .limit(40)
        .all()
    )
    return {
        "rooms": [
            {
                "id": r.id,
                "roomCode": r.room_code,
                "roomType": r.room_type,
                "title": r.title,
                "role": r.role,
                "topic": r.topic,
                "status": r.status,
                "strictMode": bool(r.strict_mode),
                "isPublicOpenRoom": bool(r.is_public_open_room),
                "isCreator": r.creator_user_id == user.id,
                "scheduledFor": r.scheduled_for.isoformat() if r.scheduled_for else None,
                "participantCount": db.query(HumanRoomParticipantModel)
                .filter(
                    HumanRoomParticipantModel.room_id == r.id,
                    HumanRoomParticipantModel.admission_status.in_(
                        ["admitted", "waiting"]
                    ),
                )
                .count(),
                "createdAt": r.created_at.isoformat() if r.created_at else None,
            }
            for r in rooms
        ]
    }


@router.post("/rooms")
def create_human_room(
    req: CreateHumanRoomRequest,
    authorization: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    user = require_user_from_bearer(db, authorization)
    now = datetime.now(timezone.utc)
    sched_dt = None
    if req.scheduledFor and req.scheduledFor.strip():
        try:
            sched_dt = datetime.fromisoformat(
                req.scheduledFor.replace("Z", "+00:00")
            )
        except ValueError as exc:
            raise HTTPException(
                status_code=400,
                detail="Invalid ISO date format for scheduledFor.",
            ) from exc

    rid = f"hrm_{uuid.uuid4().hex[:10]}"
    code = f"GC-{secrets.token_hex(3).upper()}"
    clean_emails = [
        e.strip().lower() for e in req.allowedEmails if "@" in e
    ]

    room = HumanInterviewRoomModel(
        id=rid,
        room_code=code,
        creator_user_id=user.id,
        room_type=req.roomType,
        title=req.title.strip(),
        role=req.role.strip(),
        topic=req.topic.strip(),
        description=req.description.strip(),
        scheduled_for=sched_dt,
        duration_sec=req.durationSec,
        status="scheduled" if sched_dt else "waiting",
        is_public_open_room=req.isPublicOpenRoom,
        max_participants=req.maxParticipants,
        strict_mode=req.strictMode,
        allowed_emails_json=json.dumps(clean_emails),
        created_at=now,
        updated_at=now,
    )
    db.add(room)
    db.flush()

    creator_part = HumanRoomParticipantModel(
        id=f"hpt_{uuid.uuid4().hex[:10]}",
        room_id=rid,
        user_id=user.id,
        display_name=user.full_name,
        participant_role="candidate",
        admission_status="admitted",
        joined_at=now,
        updated_at=now,
    )
    db.add(creator_part)

    for em in clean_emails:
        invited_user = (
            db.query(UserModel)
            .filter(UserModel.email == em)
            .first()
        )
        if invited_user and invited_user.id != user.id:
            create_notification(
                db,
                invited_user.id,
                "invite",
                "interview",
                f"Live Interview Invitation: {room.title}",
                f"{user.full_name} invited you to join room {code} ({room.role}).",
                link_view="interview",
                metadata={"roomId": rid, "roomCode": code},
            )

    db.commit()
    return _serialize_room(room, db, user.id)


def _get_room_or_404(
    room_id: str,
    db: Session,
) -> HumanInterviewRoomModel:
    room = (
        db.query(HumanInterviewRoomModel)
        .filter(HumanInterviewRoomModel.id == room_id)
        .first()
    )
    if not room:
        raise HTTPException(
            status_code=404,
            detail="Human interview room not found.",
        )
    return room


@router.post("/rooms/join/{room_code}")
async def join_room_by_code(
    room_code: str,
    req: JoinRoomRequest,
    authorization: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    user = require_user_from_bearer(db, authorization)
    room = (
        db.query(HumanInterviewRoomModel)
        .filter(
            HumanInterviewRoomModel.room_code
            == room_code.strip().upper()
        )
        .first()
    )
    if not room:
        raise HTTPException(
            status_code=404,
            detail="Invalid room invitation code.",
        )
    _ensure_room_open(room)

    allowed = [
        e.lower()
        for e in json.loads(room.allowed_emails_json or "[]")
    ]
    if (
        allowed
        and user.email.lower() not in allowed
        and user.id != room.creator_user_id
    ):
        raise HTTPException(
            status_code=403,
            detail="Your account email is not on this private room's invitation list.",
        )

    existing = (
        db.query(HumanRoomParticipantModel)
        .filter(
            HumanRoomParticipantModel.room_id == room.id,
            HumanRoomParticipantModel.user_id == user.id,
        )
        .first()
    )
    if existing:
        if existing.admission_status == "rejected":
            raise HTTPException(
                status_code=403,
                detail="Room creator declined your entry.",
            )
        return _serialize_room(room, db, user.id)

    admitted_count = (
        db.query(HumanRoomParticipantModel)
        .filter(
            HumanRoomParticipantModel.room_id == room.id,
            HumanRoomParticipantModel.admission_status == "admitted",
        )
        .count()
    )
    if admitted_count >= room.max_participants:
        raise HTTPException(
            status_code=400,
            detail="Interview room has reached maximum participant capacity.",
        )

    now = datetime.now(timezone.utc)
    part = HumanRoomParticipantModel(
        id=f"hpt_{uuid.uuid4().hex[:10]}",
        room_id=room.id,
        user_id=user.id,
        display_name=user.full_name,
        participant_role="candidate",
        admission_status="waiting",
        joined_at=now,
        updated_at=now,
    )
    db.add(part)
    db.commit()

    await room_signal_hub.broadcast(
        room.id,
        {
            "type": "waiting_room_update",
            "userId": user.id,
            "displayName": user.full_name,
            "participantRole": "candidate",
            "admissionStatus": "waiting",
        },
    )
    return _serialize_room(room, db, user.id)


@router.get("/rooms/{room_id}")
def get_human_room_detail(
    room_id: str,
    authorization: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    user = require_user_from_bearer(db, authorization)
    room = _get_room_or_404(room_id, db)
    part = (
        db.query(HumanRoomParticipantModel)
        .filter(
            HumanRoomParticipantModel.room_id == room.id,
            HumanRoomParticipantModel.user_id == user.id,
        )
        .first()
    )
    allowed = [
        e.lower()
        for e in json.loads(room.allowed_emails_json or "[]")
    ]
    if (
        room.creator_user_id != user.id
        and not part
        and not room.is_public_open_room
        and user.email.lower() not in allowed
    ):
        raise HTTPException(
            status_code=403,
            detail="You do not have access to this interview room.",
        )
    return _serialize_room(room, db, user.id)


@router.post("/rooms/{room_id}/admit/{participant_id}")
async def decide_waiting_participant(
    room_id: str,
    participant_id: str,
    req: AdmitParticipantRequest,
    authorization: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    user = require_user_from_bearer(db, authorization)
    room = _get_room_or_404(room_id, db)
    _ensure_room_open(room)

    me_part = (
        db.query(HumanRoomParticipantModel)
        .filter(
            HumanRoomParticipantModel.room_id == room.id,
            HumanRoomParticipantModel.user_id == user.id,
        )
        .first()
    )
    if not _can_moderate_room(room, me_part, user.id):
        raise HTTPException(
            status_code=403,
            detail="Only the room creator can admit or reject participants.",
        )

    target = (
        db.query(HumanRoomParticipantModel)
        .filter(
            HumanRoomParticipantModel.id == participant_id,
            HumanRoomParticipantModel.room_id == room.id,
        )
        .first()
    )
    if not target:
        raise HTTPException(
            status_code=404,
            detail="Participant not found.",
        )

    target.admission_status = req.decision
    target.updated_at = datetime.now(timezone.utc)
    if req.decision == "admitted" and room.status in ("scheduled", "waiting"):
        room.status = "live"
        room.updated_at = datetime.now(timezone.utc)
    db.commit()

    await room_signal_hub.broadcast(
        room.id,
        {
            "type": "admission_update",
            "participantId": target.id,
            "userId": target.user_id,
            "displayName": target.display_name,
            "admissionStatus": target.admission_status,
            "roomStatus": room.status,
        },
    )
    return _serialize_room(room, db, user.id)


@router.post("/rooms/{room_id}/state")
async def update_room_state(
    room_id: str,
    req: UpdateRoomStateRequest,
    authorization: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    user = require_user_from_bearer(db, authorization)
    room = _get_room_or_404(room_id, db)
    _ensure_room_open(room)

    me_part = (
        db.query(HumanRoomParticipantModel)
        .filter(
            HumanRoomParticipantModel.room_id == room.id,
            HumanRoomParticipantModel.user_id == user.id,
        )
        .first()
    )
    is_mod = _can_moderate_room(room, me_part, user.id)
    if req.status is not None and not is_mod:
        raise HTTPException(
            status_code=403,
            detail="Only the room creator can change room lifecycle state.",
        )
    if not is_mod and (
        not me_part or me_part.admission_status != "admitted"
    ):
        raise HTTPException(
            status_code=403,
            detail="Must be admitted to update presentation state.",
        )

    if req.status is not None:
        room.status = req.status
    if req.currentSlideIndex is not None:
        room.current_slide_index = req.currentSlideIndex
    if req.activeSpeakerUserId is not None and is_mod:
        room.active_speaker_user_id = req.activeSpeakerUserId
    room.updated_at = datetime.now(timezone.utc)
    db.commit()

    await room_signal_hub.broadcast(
        room.id,
        {
            "type": "room_state_changed",
            "status": room.status,
            "currentSlideIndex": room.current_slide_index,
            "activeSpeakerUserId": room.active_speaker_user_id,
        },
    )
    return _serialize_room(room, db, user.id)


@router.post("/rooms/{room_id}/close")
async def close_human_room(
    room_id: str,
    authorization: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    user = require_user_from_bearer(db, authorization)
    room = _get_room_or_404(room_id, db)

    if room.creator_user_id != user.id:
        raise HTTPException(
            status_code=403,
            detail="Only the room creator can close this interview room.",
        )

    if room.status != "ended":
        room.status = "ended"
        room.updated_at = datetime.now(timezone.utc)
        db.commit()

    await room_signal_hub.broadcast(
        room.id,
        {
            "type": "room_state_changed",
            "status": "ended",
            "currentSlideIndex": room.current_slide_index,
            "activeSpeakerUserId": room.active_speaker_user_id,
        },
    )
    await room_signal_hub.close_room(room.id)

    return {
        "success": True,
        "roomId": room.id,
        "status": "ended",
        "message": "Interview room closed.",
    }


@router.delete("/rooms/{room_id}")
async def delete_human_room(
    room_id: str,
    authorization: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    user = require_user_from_bearer(db, authorization)
    room = _get_room_or_404(room_id, db)

    if room.creator_user_id != user.id:
        raise HTTPException(
            status_code=403,
            detail="Only the room creator can delete this interview room.",
        )

    await room_signal_hub.close_room(room.id)

    # Integrity events do not have a room foreign key, so remove them explicitly.
    db.query(AssessmentIntegrityEventModel).filter(
        AssessmentIntegrityEventModel.room_id == room.id
    ).delete(synchronize_session=False)

    db.delete(room)
    db.commit()

    return {
        "success": True,
        "roomId": room_id,
        "message": "Interview room deleted.",
    }


@router.post("/rooms/{room_id}/hand")
async def update_participant_controls(
    room_id: str,
    req: HandRaiseRequest,
    authorization: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    user = require_user_from_bearer(db, authorization)
    room = _get_room_or_404(room_id, db)
    _ensure_room_open(room)

    part = (
        db.query(HumanRoomParticipantModel)
        .filter(
            HumanRoomParticipantModel.room_id == room.id,
            HumanRoomParticipantModel.user_id == user.id,
            HumanRoomParticipantModel.admission_status == "admitted",
        )
        .first()
    )
    if not part:
        raise HTTPException(
            status_code=403,
            detail="You must be admitted to update participant controls.",
        )
    if req.handRaised is not None:
        part.hand_raised = req.handRaised
    if req.isMuted is not None:
        part.is_muted = req.isMuted
    if req.cameraOn is not None:
        part.camera_on = req.cameraOn
    part.updated_at = datetime.now(timezone.utc)
    db.commit()

    await room_signal_hub.broadcast(
        room.id,
        {
            "type": "participant_controls",
            "userId": user.id,
            "handRaised": bool(part.hand_raised),
            "isMuted": bool(part.is_muted),
            "cameraOn": bool(part.camera_on),
        },
    )
    return _serialize_room(room, db, user.id)


@router.post("/rooms/{room_id}/messages")
async def post_room_message(
    room_id: str,
    req: RoomMessageRequest,
    authorization: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    user = require_user_from_bearer(db, authorization)
    room = _get_room_or_404(room_id, db)
    _ensure_room_open(room)

    part = (
        db.query(HumanRoomParticipantModel)
        .filter(
            HumanRoomParticipantModel.room_id == room.id,
            HumanRoomParticipantModel.user_id == user.id,
            HumanRoomParticipantModel.admission_status == "admitted",
        )
        .first()
    )
    if not part:
        raise HTTPException(
            status_code=403,
            detail="Only admitted participants can send room messages.",
        )

    msg = HumanRoomMessageModel(
        id=f"hmsg_{uuid.uuid4().hex[:10]}",
        room_id=room.id,
        user_id=user.id,
        sender_name=user.full_name,
        sender_role=part.participant_role,
        message_type=req.messageType,
        content=req.content.strip(),
    )
    db.add(msg)
    db.commit()

    payload = {
        "id": msg.id,
        "userId": msg.user_id,
        "senderName": msg.sender_name,
        "senderRole": msg.sender_role,
        "messageType": msg.message_type,
        "content": msg.content,
        "createdAt": msg.created_at.isoformat() if msg.created_at else None,
    }
    await room_signal_hub.broadcast(
        room.id,
        {"type": "chat_message", "message": payload},
    )
    return {"message": payload}


@router.post("/rooms/{room_id}/evaluations")
def submit_human_evaluation(
    room_id: str,
    req: HumanEvaluationRequest,
    authorization: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    user = require_user_from_bearer(db, authorization)
    room = _get_room_or_404(room_id, db)
    _ensure_room_open(room)

    part = (
        db.query(HumanRoomParticipantModel)
        .filter(
            HumanRoomParticipantModel.room_id == room.id,
            HumanRoomParticipantModel.user_id == user.id,
        )
        .first()
    )
    if not _can_moderate_room(room, part, user.id):
        raise HTTPException(
            status_code=403,
            detail="Only the room creator can submit evaluations.",
        )
    if req.candidateUserId == user.id:
        raise HTTPException(
            status_code=400,
            detail="An interviewer cannot submit an evaluation for their own account.",
        )

    cand_part = (
        db.query(HumanRoomParticipantModel)
        .filter(
            HumanRoomParticipantModel.room_id == room.id,
            HumanRoomParticipantModel.user_id == req.candidateUserId,
        )
        .first()
    )
    if not cand_part:
        raise HTTPException(
            status_code=404,
            detail="Target candidate is not a participant in this room.",
        )

    ev = HumanEvaluationModel(
        id=f"heval_{uuid.uuid4().hex[:10]}",
        room_id=room.id,
        interview_id=req.interviewId,
        evaluator_user_id=user.id,
        candidate_user_id=req.candidateUserId,
        stage_type=req.stageType,
        rubric_json=json.dumps(req.rubricScores),
        overall_score=float(req.overallScore),
        recommendation=req.recommendation,
        strengths=req.strengths.strip(),
        improvements=req.improvements.strip(),
        detailed_feedback=req.detailedFeedback.strip(),
    )
    db.add(ev)
    create_notification(
        db,
        req.candidateUserId,
        room.id,
        "interview",
        f"Interviewer Evaluation Submitted: {room.title}",
        f"{user.full_name} posted your assessment ({round(req.overallScore, 1)}/100 · {req.recommendation}).",
        link_view="interview",
        metadata={"roomId": room.id, "evaluationId": ev.id},
    )
    db.commit()

    return {
        "evaluation": {
            "id": ev.id,
            "roomId": ev.room_id,
            "evaluatorUserId": ev.evaluator_user_id,
            "candidateUserId": ev.candidate_user_id,
            "stageType": ev.stage_type,
            "rubricScores": req.rubricScores,
            "overallScore": round(ev.overall_score, 1),
            "recommendation": ev.recommendation,
            "strengths": ev.strengths,
            "improvements": ev.improvements,
            "detailedFeedback": ev.detailed_feedback,
            "createdAt": ev.created_at.isoformat() if ev.created_at else None,
        }
    }


@router.post("/rooms/{room_id}/integrity")
async def report_room_integrity_event(
    room_id: str,
    req: RoomIntegrityRequest,
    authorization: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    user = require_user_from_bearer(db, authorization)
    room = _get_room_or_404(room_id, db)
    _ensure_room_open(room)

    part = (
        db.query(HumanRoomParticipantModel)
        .filter(
            HumanRoomParticipantModel.room_id == room.id,
            HumanRoomParticipantModel.user_id == user.id,
            HumanRoomParticipantModel.admission_status == "admitted",
        )
        .first()
    )
    if not part:
        raise HTTPException(
            status_code=403,
            detail="Only admitted participants can report room integrity events.",
        )

    prev_count = (
        db.query(AssessmentIntegrityEventModel)
        .filter(
            AssessmentIntegrityEventModel.room_id == room.id,
            AssessmentIntegrityEventModel.user_id == user.id,
        )
        .count()
    )
    next_count = prev_count + 1
    action = "warned" if next_count == 1 else "flagged_for_review"
    ev = AssessmentIntegrityEventModel(
        id=f"ieg_{uuid.uuid4().hex[:10]}",
        room_id=room.id,
        user_id=user.id,
        event_type=req.eventType,
        detail=req.detail,
        warning_count=next_count,
        action_taken=action,
    )
    db.add(ev)
    db.commit()

    await room_signal_hub.broadcast(
        room.id,
        {
            "type": "integrity_alert",
            "userId": user.id,
            "displayName": user.full_name,
            "eventType": req.eventType,
            "warningCount": next_count,
            "actionTaken": action,
        },
        exclude_user_id=user.id,
    )
    return {
        "id": ev.id,
        "warningCount": next_count,
        "actionTaken": action,
    }
