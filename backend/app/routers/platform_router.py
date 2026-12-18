from __future__ import annotations

from datetime import datetime, timezone
import json
import secrets
import uuid
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, Header, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import or_
from sqlalchemy.orm import Session

from ..core.database import (
    BattleSubmissionModel,
    CodeProgramModel,
    CodeRevisionModel,
    CodingBattleModel,
    NotificationModel,
    OfflineSyncRecordModel,
    ReviewFeedbackModel,
    RoadmapProgressModel,
    get_db,
)
from ..services.achievements_service import (
    build_achievements_payload,
    create_notification,
    evaluate_and_unlock_achievements,
    get_or_create_progress,
)
from ..services.auth_service import require_user_from_bearer
from ..services.battles_service import (
    BATTLE_PROBLEMS,
    evaluate_sandbox_test_cases,
    get_battle_problem,
)
from ..services.executor import get_language_runtime_catalog
from ..services.glossary_service import query_glossary
from ..services.roadmaps_catalog import get_roadmap_by_id, list_roadmaps_summary

router = APIRouter(prefix="/api", tags=["platform-features"])


def _resolve_identity(
    authorization: Optional[str],
    x_session_id: Optional[str],
    db: Session,
):
    user = require_user_from_bearer(db, authorization)
    sid = "default-session"
    if x_session_id and x_session_id.strip():
        clean = "".join(ch for ch in x_session_id.strip() if ch.isalnum() or ch in "-_")
        if clean:
            sid = clean[:120]
    return user, user.id, sid


def _owner_filter(model: Any, uid: str, sid: str):
    return model.user_id == uid


# ----------------- Feature 1: Code Playground -----------------


class PlaygroundRunRequest(BaseModel):
    programId: Optional[str] = None
    title: str = Field(default="Playground Run", max_length=200)
    language: str = Field(default="python", max_length=32)
    code: str = Field(..., min_length=1, max_length=200000)
    customInput: str = Field(default="", max_length=20000)
    testCases: List[Dict[str, Any]] = Field(default_factory=list)


class ProgramSaveRequest(BaseModel):
    title: str = Field(..., min_length=1, max_length=200)
    language: str = Field(default="python", max_length=32)
    code: str = Field(..., min_length=1, max_length=200000)
    customInput: str = Field(default="", max_length=20000)
    testCases: List[Dict[str, Any]] = Field(default_factory=list)
    lastOutput: str = Field(default="")
    lastError: str = Field(default="")
    isProject: bool = Field(default=False)


@router.get("/playground/languages")
def list_playground_languages(
    authorization: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    require_user_from_bearer(db, authorization)
    return {"languages": get_language_runtime_catalog()}


@router.post("/playground/run")
def run_playground_code(
    req: PlaygroundRunRequest,
    authorization: Optional[str] = Header(default=None),
    x_session_id: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    _user, uid, sid = _resolve_identity(authorization, x_session_id, db)
    eval_res = evaluate_sandbox_test_cases(
        code=req.code,
        language=req.language,
        test_cases=req.testCases,
        custom_input=req.customInput,
    )
    out_text = "\n".join(str(x) for x in eval_res.get("stdout", []))
    err_obj = eval_res.get("error")
    err_text = err_obj.get("message", "") if isinstance(err_obj, dict) else (str(err_obj) if err_obj else "")

    rev = CodeRevisionModel(
        id=f"rev_{uuid.uuid4().hex[:10]}",
        program_id=req.programId,
        user_id=uid,
        session_id=sid,
        title=req.title.strip() or "Playground Run",
        language=req.language,
        code=req.code,
        custom_input=req.customInput,
        output_text=out_text,
        error_text=err_text,
        test_results_json=json.dumps(eval_res.get("testResults", [])),
        passed_count=eval_res.get("passedCount", 0),
        total_count=eval_res.get("totalCount", 0),
        execution_time_ms=float(eval_res.get("executionTimeMs", 0.0) or 0.0),
    )
    db.add(rev)

    if req.programId:
        prog_row = (
            db.query(CodeProgramModel)
            .filter(CodeProgramModel.id == req.programId, CodeProgramModel.user_id == uid)
            .first()
        )
        if not prog_row:
            raise HTTPException(status_code=404, detail="Program not found.")
        prog_row.code = req.code
        prog_row.custom_input = req.customInput
        prog_row.last_output = out_text
        prog_row.last_error = err_text
        prog_row.updated_at = datetime.now(timezone.utc)

    prog = get_or_create_progress(db, uid)
    prog.traces_run = (prog.traces_run or 0) + 1
    prog.xp = (prog.xp or 0) + (15 if eval_res.get("passedCount", 0) > 0 else 5)
    db.commit()
    newly_unlocked = evaluate_and_unlock_achievements(db, uid, sid)
    return {**eval_res, "revisionId": rev.id, "newlyUnlocked": newly_unlocked}


@router.get("/playground/programs")
def list_playground_programs(
    authorization: Optional[str] = Header(default=None),
    x_session_id: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    _user, uid, sid = _resolve_identity(authorization, x_session_id, db)
    rows = (
        db.query(CodeProgramModel)
        .filter(_owner_filter(CodeProgramModel, uid, sid))
        .order_by(CodeProgramModel.updated_at.desc())
        .limit(60)
        .all()
    )
    return {
        "programs": [
            {
                "id": r.id,
                "title": r.title,
                "language": r.language,
                "code": r.code,
                "customInput": r.custom_input or "",
                "testCases": json.loads(r.test_cases_json or "[]"),
                "lastOutput": r.last_output or "",
                "lastError": r.last_error or "",
                "isProject": bool(r.is_project),
                "createdAt": r.created_at.isoformat() if r.created_at else None,
                "updatedAt": r.updated_at.isoformat() if r.updated_at else None,
            }
            for r in rows
        ]
    }


@router.post("/playground/programs")
def save_playground_program(
    req: ProgramSaveRequest,
    authorization: Optional[str] = Header(default=None),
    x_session_id: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    _user, uid, sid = _resolve_identity(authorization, x_session_id, db)
    pid = f"prg_{uuid.uuid4().hex[:10]}"
    now = datetime.now(timezone.utc)
    row = CodeProgramModel(
        id=pid,
        user_id=uid,
        session_id=sid,
        title=req.title.strip(),
        language=req.language,
        code=req.code,
        custom_input=req.customInput,
        test_cases_json=json.dumps(req.testCases),
        last_output=req.lastOutput,
        last_error=req.lastError,
        is_project=req.isProject,
        created_at=now,
        updated_at=now,
    )
    db.add(row)
    rev = CodeRevisionModel(
        id=f"rev_{uuid.uuid4().hex[:10]}",
        program_id=pid,
        user_id=uid,
        session_id=sid,
        title=req.title.strip(),
        language=req.language,
        code=req.code,
        custom_input=req.customInput,
        output_text=req.lastOutput,
        error_text=req.lastError,
    )
    db.add(rev)
    db.commit()
    newly_unlocked = evaluate_and_unlock_achievements(db, uid, sid)
    return {"id": pid, "title": row.title, "newlyUnlocked": newly_unlocked}


@router.put("/playground/programs/{program_id}")
def update_playground_program(
    program_id: str,
    req: ProgramSaveRequest,
    authorization: Optional[str] = Header(default=None),
    x_session_id: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    _user, uid, sid = _resolve_identity(authorization, x_session_id, db)
    row = db.query(CodeProgramModel).filter(CodeProgramModel.id == program_id, _owner_filter(CodeProgramModel, uid, sid)).first()
    if not row:
        raise HTTPException(status_code=404, detail="Saved program not found.")
    row.title = req.title.strip()
    row.language = req.language
    row.code = req.code
    row.custom_input = req.customInput
    row.test_cases_json = json.dumps(req.testCases)
    row.last_output = req.lastOutput
    row.last_error = req.lastError
    row.updated_at = datetime.now(timezone.utc)
    rev = CodeRevisionModel(
        id=f"rev_{uuid.uuid4().hex[:10]}",
        program_id=row.id,
        user_id=uid,
        session_id=sid,
        title=row.title,
        language=row.language,
        code=row.code,
        custom_input=row.custom_input,
        output_text=row.last_output,
        error_text=row.last_error,
    )
    db.add(rev)
    db.commit()
    return {"id": row.id, "title": row.title, "updatedAt": row.updated_at.isoformat()}


@router.delete("/playground/programs/{program_id}")
def delete_playground_program(
    program_id: str,
    authorization: Optional[str] = Header(default=None),
    x_session_id: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    _user, uid, sid = _resolve_identity(authorization, x_session_id, db)
    row = db.query(CodeProgramModel).filter(CodeProgramModel.id == program_id, _owner_filter(CodeProgramModel, uid, sid)).first()
    if not row:
        raise HTTPException(status_code=404, detail="Program not found.")
    db.delete(row)
    db.commit()
    return {"deleted": True}


@router.get("/playground/revisions")
def list_playground_revisions(
    programId: Optional[str] = None,
    authorization: Optional[str] = Header(default=None),
    x_session_id: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    _user, uid, sid = _resolve_identity(authorization, x_session_id, db)
    q = db.query(CodeRevisionModel).filter(_owner_filter(CodeRevisionModel, uid, sid))
    if programId:
        q = q.filter(CodeRevisionModel.program_id == programId)
    rows = q.order_by(CodeRevisionModel.created_at.desc()).limit(40).all()
    return {
        "revisions": [
            {
                "id": r.id,
                "programId": r.program_id,
                "title": r.title,
                "language": r.language,
                "code": r.code,
                "customInput": r.custom_input or "",
                "outputText": r.output_text or "",
                "errorText": r.error_text or "",
                "testResults": json.loads(r.test_results_json or "[]"),
                "passedCount": r.passed_count or 0,
                "totalCount": r.total_count or 0,
                "executionTimeMs": r.execution_time_ms or 0.0,
                "createdAt": r.created_at.isoformat() if r.created_at else None,
            }
            for r in rows
        ]
    }


# ----------------- Feature 7: Learning Roadmaps -----------------


class RoadmapProgressUpdateRequest(BaseModel):
    lessonId: str = Field(..., min_length=1, max_length=128)
    completed: bool = Field(default=True)
    exerciseChoice: Optional[int] = None


@router.get("/roadmaps")
def get_all_roadmaps(
    authorization: Optional[str] = Header(default=None),
    x_session_id: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    _user, uid, sid = _resolve_identity(authorization, x_session_id, db)
    progress_rows = db.query(RoadmapProgressModel).filter(_owner_filter(RoadmapProgressModel, uid, sid)).all()
    progress_map = {r.roadmap_id: r for r in progress_rows}

    items = []
    for rm in list_roadmaps_summary():
        pr = progress_map.get(rm["id"])
        completed = json.loads(pr.completed_lessons_json or "[]") if pr else []
        exercises = json.loads(pr.exercise_results_json or "{}") if pr else {}
        items.append({
            **rm,
            "completedLessonIds": completed,
            "exerciseResults": exercises,
            "lastLessonId": pr.last_lesson_id if pr else (rm["lessons"][0]["id"] if rm["lessons"] else None),
            "progressPercent": pr.progress_percent if pr else 0,
        })
    return {"roadmaps": items}


@router.post("/roadmaps/{roadmap_id}/progress")
def update_roadmap_progress(
    roadmap_id: str,
    req: RoadmapProgressUpdateRequest,
    authorization: Optional[str] = Header(default=None),
    x_session_id: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    rm = get_roadmap_by_id(roadmap_id)
    if not rm:
        raise HTTPException(status_code=404, detail="Roadmap not found.")
    lesson = next((l for l in rm["lessons"] if l["id"] == req.lessonId), None)
    if not lesson:
        raise HTTPException(status_code=404, detail="Lesson not found in roadmap.")

    _user, uid, sid = _resolve_identity(authorization, x_session_id, db)
    pr = (
        db.query(RoadmapProgressModel)
        .filter(_owner_filter(RoadmapProgressModel, uid, sid), RoadmapProgressModel.roadmap_id == roadmap_id)
        .first()
    )
    if not pr:
        pr = RoadmapProgressModel(
            id=f"rmp_{uuid.uuid4().hex[:10]}",
            user_id=uid,
            session_id=sid,
            roadmap_id=roadmap_id,
            completed_lessons_json="[]",
            exercise_results_json="{}",
        )
        db.add(pr)

    completed = json.loads(pr.completed_lessons_json or "[]")
    exercises = json.loads(pr.exercise_results_json or "{}")

    exercise_correct = None
    if req.exerciseChoice is not None:
        exercise_correct = req.exerciseChoice == lesson["exercise"]["correctIndex"]
        exercises[req.lessonId] = exercise_correct

    newly_completed_lesson = False
    if req.completed and req.lessonId not in completed:
        completed.append(req.lessonId)
        newly_completed_lesson = True

    total_lessons = max(1, len(rm["lessons"]))
    pct = min(100, round((len(completed) / total_lessons) * 100))

    pr.completed_lessons_json = json.dumps(completed)
    pr.exercise_results_json = json.dumps(exercises)
    pr.last_lesson_id = req.lessonId
    pr.progress_percent = pct
    pr.updated_at = datetime.now(timezone.utc)

    prog = get_or_create_progress(db, uid)
    if newly_completed_lesson:
        prog.xp = (prog.xp or 0) + 30
        create_notification(
            db,
            uid,
            sid,
            "lesson",
            f"Completed: {lesson['title']}",
            f"You progressed to {pct}% in the {rm['title']} roadmap.",
            link_view="roadmaps",
        )
    if exercise_correct:
        prog.quizzes_passed = (prog.quizzes_passed or 0) + 1
        prog.xp = (prog.xp or 0) + 15
    prog.last_position_json = json.dumps({"roadmapId": roadmap_id, "lessonId": req.lessonId, "title": lesson["title"]})
    db.commit()
    newly_unlocked = evaluate_and_unlock_achievements(db, uid, sid)
    return {
        "roadmapId": roadmap_id,
        "completedLessonIds": completed,
        "exerciseResults": exercises,
        "exerciseCorrect": exercise_correct,
        "explanation": lesson["exercise"]["explanation"] if req.exerciseChoice is not None else None,
        "lastLessonId": pr.last_lesson_id,
        "progressPercent": pct,
        "newlyUnlocked": newly_unlocked,
    }


# ----------------- Feature 19 & 21: Achievements & Mayura Unlocks -----------------


@router.get("/achievements")
def get_achievements(
    authorization: Optional[str] = Header(default=None),
    x_session_id: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    _user, uid, sid = _resolve_identity(authorization, x_session_id, db)
    return build_achievements_payload(db, uid, sid)


# ----------------- Feature 22: Coding Battle Mode -----------------


class CreateBattleRequest(BaseModel):
    problemId: str = Field(default="battle-two-sum")
    language: str = Field(default="python")
    opponentType: str = Field(default="ai_practice", pattern="^(ai_practice|open_invite)$")
    participantName: str = Field(default="Player", max_length=120)
    durationSec: int = Field(default=600, ge=120, le=1800)


class SubmitBattleRequest(BaseModel):
    code: str = Field(..., min_length=1, max_length=200000)
    language: str = Field(default="python")
    participantName: str = Field(default="Player", max_length=120)


def _serialize_battle(b: CodingBattleModel, db: Session) -> Dict[str, Any]:
    prob = get_battle_problem(b.problem_id) or BATTLE_PROBLEMS[0]
    subs = (
        db.query(BattleSubmissionModel)
        .filter(BattleSubmissionModel.battle_id == b.id)
        .order_by(BattleSubmissionModel.score.desc(), BattleSubmissionModel.created_at.asc())
        .all()
    )
    return {
        "id": b.id,
        "inviteCode": b.invite_code,
        "opponentType": b.opponent_type,
        "opponentLabel": "AI Practice Challenger (Simulated)" if b.opponent_type == "ai_practice" else "Open Invite Match",
        "title": b.title,
        "problem": prob,
        "difficulty": b.difficulty,
        "language": b.language,
        "status": b.status,
        "durationSec": b.duration_sec,
        "participants": json.loads(b.participants_json or "[]"),
        "results": json.loads(b.results_json or "{}"),
        "submissions": [
            {
                "id": s.id,
                "participantName": s.participant_name,
                "isAi": bool(s.is_ai),
                "language": s.language,
                "passedCount": s.passed_count,
                "totalCount": s.total_count,
                "score": s.score,
                "executionTimeMs": s.execution_time_ms,
                "testResults": json.loads(s.results_json or "[]"),
                "createdAt": s.created_at.isoformat() if s.created_at else None,
            }
            for s in subs
        ],
        "startedAt": b.started_at.isoformat() if b.started_at else None,
        "endedAt": b.ended_at.isoformat() if b.ended_at else None,
    }


@router.get("/battles/problems")
def list_battle_problems(
    authorization: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    require_user_from_bearer(db, authorization)
    return {"problems": BATTLE_PROBLEMS}


@router.get("/battles")
def list_battles(
    authorization: Optional[str] = Header(default=None),
    x_session_id: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    _user, uid, _sid = _resolve_identity(authorization, x_session_id, db)
    rows = (
        db.query(CodingBattleModel)
        .filter(
            or_(
                CodingBattleModel.creator_user_id == uid,
                CodingBattleModel.opponent_type == "open_invite",
            )
        )
        .order_by(CodingBattleModel.created_at.desc())
        .limit(25)
        .all()
    )
    # Build real leaderboard from persisted submissions
    top_subs = (
        db.query(BattleSubmissionModel)
        .filter(BattleSubmissionModel.is_ai.is_(False))
        .order_by(BattleSubmissionModel.score.desc(), BattleSubmissionModel.created_at.desc())
        .limit(20)
        .all()
    )
    leaderboard_map: Dict[str, Dict[str, Any]] = {}
    for s in top_subs:
        key = s.participant_name
        entry = leaderboard_map.setdefault(
            key, {"participantName": key, "totalScore": 0, "matches": 0, "bestScore": 0}
        )
        entry["totalScore"] += s.score or 0
        entry["matches"] += 1
        entry["bestScore"] = max(entry["bestScore"], s.score or 0)
    leaderboard = sorted(leaderboard_map.values(), key=lambda x: (-x["totalScore"], -x["bestScore"]))[:10]
    return {
        "battles": [_serialize_battle(b, db) for b in rows],
        "leaderboard": leaderboard,
    }


@router.post("/battles")
def create_battle(
    req: CreateBattleRequest,
    authorization: Optional[str] = Header(default=None),
    x_session_id: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    prob = get_battle_problem(req.problemId)
    if not prob:
        raise HTTPException(status_code=404, detail="Battle problem not found.")
    user, uid, sid = _resolve_identity(authorization, x_session_id, db)
    pname = (user.full_name if user else req.participantName).strip() or "Player"
    bid = f"bat_{uuid.uuid4().hex[:10]}"
    invite = secrets.token_hex(3).upper()
    participants = [{"name": pname, "isAi": False}]
    if req.opponentType == "ai_practice":
        participants.append({"name": "Fox AI Challenger (Practice)", "isAi": True})

    row = CodingBattleModel(
        id=bid,
        creator_user_id=uid,
        session_id=sid,
        opponent_type=req.opponentType,
        invite_code=invite,
        title=f"{prob['title']} ({'AI Practice' if req.opponentType == 'ai_practice' else 'Open Invite'})",
        problem_id=prob["id"],
        difficulty=prob["difficulty"],
        language=req.language,
        status="active",
        duration_sec=req.durationSec,
        participants_json=json.dumps(participants),
    )
    db.add(row)
    create_notification(
        db,
        uid,
        sid,
        "battle",
        f"Battle Created: {prob['title']}",
        f"Invite code: {invite}" if req.opponentType == "open_invite" else "AI Practice Battle ready.",
        link_view="battles",
    )
    db.commit()
    return _serialize_battle(row, db)


@router.post("/battles/join/{invite_code}")
def join_battle_by_invite(
    invite_code: str,
    participantName: str = "Challenger",
    authorization: Optional[str] = Header(default=None),
    x_session_id: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    row = db.query(CodingBattleModel).filter(CodingBattleModel.invite_code == invite_code.strip().upper()).first()
    if not row:
        raise HTTPException(status_code=404, detail="Invalid battle invite code.")
    user, _uid, _sid = _resolve_identity(authorization, x_session_id, db)
    pname = (user.full_name if user else participantName).strip() or "Challenger"
    participants = json.loads(row.participants_json or "[]")
    if not any(p.get("name") == pname for p in participants):
        participants.append({"name": pname, "isAi": False})
        row.participants_json = json.dumps(participants)
        db.commit()
    return _serialize_battle(row, db)


@router.get("/battles/{battle_id}")
def get_battle_detail(
    battle_id: str,
    authorization: Optional[str] = Header(default=None),
    x_session_id: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    _user, uid, _sid = _resolve_identity(authorization, x_session_id, db)
    row = db.query(CodingBattleModel).filter(CodingBattleModel.id == battle_id).first()
    if not row:
        raise HTTPException(status_code=404, detail="Battle not found.")
    if row.creator_user_id != uid and row.opponent_type != "open_invite":
        raise HTTPException(status_code=403, detail="Not authorized to view this battle.")
    return _serialize_battle(row, db)


@router.post("/battles/{battle_id}/submit")
def submit_battle_solution(
    battle_id: str,
    req: SubmitBattleRequest,
    authorization: Optional[str] = Header(default=None),
    x_session_id: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    user, uid, sid = _resolve_identity(authorization, x_session_id, db)
    row = db.query(CodingBattleModel).filter(CodingBattleModel.id == battle_id).first()
    if not row:
        raise HTTPException(status_code=404, detail="Battle not found.")
    if row.creator_user_id != uid and row.opponent_type != "open_invite":
        raise HTTPException(status_code=403, detail="Not authorized to submit to this battle.")
    prob = get_battle_problem(row.problem_id) or BATTLE_PROBLEMS[0]
    pname = (user.full_name if user else req.participantName).strip() or "Player"

    eval_res = evaluate_sandbox_test_cases(req.code, req.language, prob["testCases"])
    passed = eval_res["passedCount"]
    total = max(1, eval_res["totalCount"])
    elapsed_sec = max(1, (datetime.now(timezone.utc) - (row.started_at.replace(tzinfo=timezone.utc) if row.started_at and row.started_at.tzinfo is None else (row.started_at or datetime.now(timezone.utc)))).total_seconds())
    speed_bonus = max(0, round((1.0 - min(1.0, elapsed_sec / max(60, row.duration_sec))) * 25)) if passed == total else 0
    score = round((passed / total) * 100) + speed_bonus

    sub = BattleSubmissionModel(
        id=f"bsub_{uuid.uuid4().hex[:10]}",
        battle_id=row.id,
        user_id=uid,
        session_id=sid,
        participant_name=pname,
        is_ai=False,
        language=req.language,
        code=req.code,
        passed_count=passed,
        total_count=total,
        score=score,
        execution_time_ms=float(eval_res.get("executionTimeMs", 0.0) or 0.0),
        results_json=json.dumps(eval_res["testResults"]),
    )
    db.add(sub)

    # In AI Practice mode, record an explicitly labeled AI Practice submission for comparison
    if row.opponent_type == "ai_practice":
        existing_ai = (
            db.query(BattleSubmissionModel)
            .filter(BattleSubmissionModel.battle_id == row.id, BattleSubmissionModel.is_ai.is_(True))
            .first()
        )
        if not existing_ai:
            ai_code = prob["aiReferenceSolution"].get("python", "")
            ai_eval = evaluate_sandbox_test_cases(ai_code, "python", prob["testCases"])
            ai_sub = BattleSubmissionModel(
                id=f"bsub_{uuid.uuid4().hex[:10]}",
                battle_id=row.id,
                user_id=None,
                session_id=row.session_id,
                participant_name="Fox AI Challenger (Practice)",
                is_ai=True,
                language="python",
                code=ai_code,
                passed_count=ai_eval["passedCount"],
                total_count=max(1, ai_eval["totalCount"]),
                score=108,
                execution_time_ms=float(ai_eval.get("executionTimeMs", 0.0) or 0.0),
                results_json=json.dumps(ai_eval["testResults"]),
            )
            db.add(ai_sub)

    if passed == total:
        row.status = "completed"
        row.ended_at = datetime.now(timezone.utc)
        prog = get_or_create_progress(db, uid)
        prog.xp = (prog.xp or 0) + 40
        create_notification(
            db,
            uid,
            sid,
            "battle",
            f"Battle Result: {prob['title']}",
            f"Scored {score} pts ({passed}/{total} tests passed).",
            link_view="battles",
        )

    db.commit()
    newly_unlocked = evaluate_and_unlock_achievements(db, uid, sid)
    return {
        "submission": {
            "id": sub.id,
            "passedCount": passed,
            "totalCount": total,
            "score": score,
            "testResults": eval_res["testResults"],
            "error": eval_res.get("error"),
        },
        "battle": _serialize_battle(row, db),
        "newlyUnlocked": newly_unlocked,
    }


# ----------------- Feature 23: Offline Learning Packs & Sync -----------------


class OfflineSyncEvent(BaseModel):
    packId: str = Field(..., max_length=128)
    action: str = Field(..., max_length=64)
    payload: Dict[str, Any] = Field(default_factory=dict)
    clientUpdatedAt: str = Field(..., max_length=64)


class OfflineSyncBatchRequest(BaseModel):
    events: List[OfflineSyncEvent] = Field(default_factory=list, max_length=100)


@router.get("/offline/packs")
def get_offline_learning_packs(
    authorization: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    require_user_from_bearer(db, authorization)
    roadmaps = list_roadmaps_summary()
    glossary = query_glossary()
    packs = [
        {
            "id": f"pack-roadmap-{rm['id']}",
            "kind": "roadmap",
            "title": rm["title"],
            "description": rm["description"],
            "lessonCount": rm["lessonCount"],
            "data": rm,
            "sizeBytes": len(json.dumps(rm).encode("utf-8")),
        }
        for rm in roadmaps
    ]
    packs.append({
        "id": "pack-glossary-core",
        "kind": "glossary",
        "title": "Coding & DSA Glossary Pack",
        "description": "Complete beginner-friendly programming glossary with examples.",
        "lessonCount": len(glossary.get("terms", [])),
        "data": glossary,
        "sizeBytes": len(json.dumps(glossary).encode("utf-8")),
    })
    return {
        "packs": packs,
        "offlineCapabilities": {
            "supportedOffline": [
                "Downloaded Roadmaps & Lesson Explanations",
                "Downloaded Glossary & Examples",
                "Local Notes & Offline Progress Queue (synced on reconnect)",
            ],
            "requiresBackend": [
                "Live Cloud Gemini AI Responses",
                "Multi-language Server Sandbox Execution",
                "Open Invite Coding Battles & Cross-Device Sync",
            ],
        },
    }


@router.post("/offline/sync")
def sync_offline_events(
    req: OfflineSyncBatchRequest,
    authorization: Optional[str] = Header(default=None),
    x_session_id: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    _user, uid, sid = _resolve_identity(authorization, x_session_id, db)
    applied = 0
    conflicts_resolved = 0

    for ev in req.events:
        existing = (
            db.query(OfflineSyncRecordModel)
            .filter(
                _owner_filter(OfflineSyncRecordModel, uid, sid),
                OfflineSyncRecordModel.pack_id == ev.packId,
                OfflineSyncRecordModel.action == ev.action,
                OfflineSyncRecordModel.client_updated_at == ev.clientUpdatedAt,
            )
            .first()
        )
        if existing:
            conflicts_resolved += 1
            continue

        rec = OfflineSyncRecordModel(
            id=f"sync_{uuid.uuid4().hex[:10]}",
            user_id=uid,
            session_id=sid,
            pack_id=ev.packId,
            action=ev.action,
            payload_json=json.dumps(ev.payload),
            client_updated_at=ev.clientUpdatedAt,
        )
        db.add(rec)

        if ev.action == "roadmap_lesson_completed":
            rm_id = ev.payload.get("roadmapId")
            lesson_id = ev.payload.get("lessonId")
            rm = get_roadmap_by_id(str(rm_id)) if rm_id else None
            if rm and lesson_id:
                pr = (
                    db.query(RoadmapProgressModel)
                    .filter(_owner_filter(RoadmapProgressModel, uid, sid), RoadmapProgressModel.roadmap_id == rm["id"])
                    .first()
                )
                if not pr:
                    pr = RoadmapProgressModel(
                        id=f"rmp_{uuid.uuid4().hex[:10]}",
                        user_id=uid,
                        session_id=sid,
                        roadmap_id=rm["id"],
                        completed_lessons_json="[]",
                        exercise_results_json="{}",
                    )
                    db.add(pr)
                completed = json.loads(pr.completed_lessons_json or "[]")
                if lesson_id not in completed:
                    completed.append(lesson_id)
                pr.completed_lessons_json = json.dumps(completed)
                pr.last_lesson_id = lesson_id
                pr.progress_percent = min(100, round((len(completed) / max(1, len(rm["lessons"]))) * 100))
                pr.updated_at = datetime.now(timezone.utc)
        applied += 1

    db.commit()
    newly_unlocked = evaluate_and_unlock_achievements(db, uid, sid)
    return {
        "syncedCount": applied,
        "deduplicatedCount": conflicts_resolved,
        "newlyUnlocked": newly_unlocked,
    }


# ----------------- Reviews, Feedback & Notifications -----------------


class FeedbackCreateRequest(BaseModel):
    category: str = Field(default="app", pattern="^(app|lesson|mayura|interview|bug|feature)$")
    targetId: Optional[str] = Field(default=None, max_length=128)
    rating: int = Field(default=5, ge=1, le=5)
    title: str = Field(..., min_length=2, max_length=200)
    comment: str = Field(..., min_length=3, max_length=5000)


@router.get("/feedback")
def list_feedback(
    authorization: Optional[str] = Header(default=None),
    x_session_id: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    _user, uid, sid = _resolve_identity(authorization, x_session_id, db)
    rows = (
        db.query(ReviewFeedbackModel)
        .filter(_owner_filter(ReviewFeedbackModel, uid, sid))
        .order_by(ReviewFeedbackModel.created_at.desc())
        .limit(50)
        .all()
    )
    return {
        "feedback": [
            {
                "id": r.id,
                "category": r.category,
                "targetId": r.target_id,
                "rating": r.rating,
                "title": r.title,
                "comment": r.comment,
                "status": r.status,
                "responseText": r.response_text or "",
                "createdAt": r.created_at.isoformat() if r.created_at else None,
            }
            for r in rows
        ]
    }


@router.post("/feedback")
def submit_feedback(
    req: FeedbackCreateRequest,
    authorization: Optional[str] = Header(default=None),
    x_session_id: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    _user, uid, sid = _resolve_identity(authorization, x_session_id, db)
    row = ReviewFeedbackModel(
        id=f"fb_{uuid.uuid4().hex[:10]}",
        user_id=uid,
        session_id=sid,
        category=req.category,
        target_id=req.targetId,
        rating=req.rating,
        title=req.title.strip(),
        comment=req.comment.strip(),
        status="saved",
        response_text="Thank you! Your feedback has been saved to your permanent history for review.",
    )
    db.add(row)
    create_notification(
        db,
        uid,
        sid,
        "update",
        "Feedback Recorded",
        f"Saved your {req.category} feedback: {row.title}",
        link_view="dashboard",
    )
    db.commit()
    return {
        "id": row.id,
        "category": row.category,
        "rating": row.rating,
        "title": row.title,
        "comment": row.comment,
        "status": row.status,
        "responseText": row.response_text,
        "createdAt": row.created_at.isoformat() if row.created_at else None,
    }


@router.get("/notifications")
def list_notifications(
    authorization: Optional[str] = Header(default=None),
    x_session_id: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    _user, uid, sid = _resolve_identity(authorization, x_session_id, db)
    rows = (
        db.query(NotificationModel)
        .filter(_owner_filter(NotificationModel, uid, sid))
        .order_by(NotificationModel.created_at.desc())
        .limit(50)
        .all()
    )
    unread = sum(1 for r in rows if not r.is_read)
    return {
        "unreadCount": unread,
        "notifications": [
            {
                "id": r.id,
                "type": r.type,
                "title": r.title,
                "body": r.body,
                "linkView": r.link_view,
                "isRead": bool(r.is_read),
                "metadata": json.loads(r.metadata_json or "{}"),
                "createdAt": r.created_at.isoformat() if r.created_at else None,
            }
            for r in rows
        ],
    }


@router.post("/notifications/{notification_id}/read")
def mark_notification_read(
    notification_id: str,
    authorization: Optional[str] = Header(default=None),
    x_session_id: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    _user, uid, sid = _resolve_identity(authorization, x_session_id, db)
    row = (
        db.query(NotificationModel)
        .filter(NotificationModel.id == notification_id, _owner_filter(NotificationModel, uid, sid))
        .first()
    )
    if not row:
        raise HTTPException(status_code=404, detail="Notification not found.")
    row.is_read = True
    db.commit()
    return {"read": True}


@router.post("/notifications/read-all")
def mark_all_notifications_read(
    authorization: Optional[str] = Header(default=None),
    x_session_id: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    _user, uid, sid = _resolve_identity(authorization, x_session_id, db)
    db.query(NotificationModel).filter(_owner_filter(NotificationModel, uid, sid), NotificationModel.is_read.is_(False)).update(
        {"is_read": True}, synchronize_session=False
    )
    db.commit()
    return {"readAll": True}
