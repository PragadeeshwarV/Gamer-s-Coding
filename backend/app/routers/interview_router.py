from __future__ import annotations

from datetime import datetime, timezone
import json
import uuid
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, Header, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import or_
from sqlalchemy.orm import Session

from ..core.database import (
    InterviewRecordingModel,
    InterviewReportModel,
    InterviewRoundModel,
    InterviewSessionModel,
    InterviewTurnModel,
    get_db,
)
from ..services.achievements_service import (
    create_notification,
    evaluate_and_unlock_achievements,
    get_or_create_progress,
)
from ..services.auth_service import require_user_from_bearer
from ..services.battles_service import BATTLE_PROBLEMS, evaluate_sandbox_test_cases, get_battle_problem
from ..services.interview_engine import (
    COMPANY_STYLE_NOTES,
    INTERVIEWER_PERSONAS,
    ROLE_DEFINITIONS,
    _deterministic_evaluate_and_followup,
    _try_gemini_adaptive_turn,
    build_rounds_for_config,
    compile_interview_report,
    evaluate_mcq_turn,
    generate_group_discussion_responses,
    generate_interviewer_clarification,
    get_user_historical_questions,
    pick_unique_question_for_category,
    question_fingerprint,
)
from ..services.recording_service import purge_expired_recordings, serialize_recording

router = APIRouter(prefix="/api/interviews", tags=["interviews"])


def _resolve_identity(authorization: Optional[str], x_session_id: Optional[str], db: Session):
    user = require_user_from_bearer(db, authorization)
    sid = "default-session"
    if x_session_id and x_session_id.strip():
        clean = "".join(ch for ch in x_session_id.strip() if ch.isalnum() or ch in "-_")
        if clean:
            sid = clean[:120]
    return user, user.id, sid


def _owner_filter(model: Any, uid: Optional[str], sid: str):
    return model.user_id == uid


class StartInterviewRequest(BaseModel):
    mode: str = Field(default="simulation", pattern="^(simulation|preparation)$")
    role: str = Field(default="Software Developer", min_length=2, max_length=120)
    companyStyle: str = Field(default="General Tech", max_length=120)
    domain: str = Field(default="Software Engineering", max_length=120)
    experienceLevel: str = Field(default="fresher", pattern="^(beginner|fresher|internship|experienced)$")
    difficulty: str = Field(default="adaptive", pattern="^(easy|medium|hard|adaptive)$")
    language: str = Field(default="python", max_length=32)
    jobDescription: str = Field(default="", max_length=6000)
    skills: List[str] = Field(default_factory=list)
    includeGroupDiscussion: bool = Field(default=True)
    topicFocus: str = Field(default="mixed", max_length=64)


class SubmitAnswerRequest(BaseModel):
    turnId: Optional[str] = None
    answer: str = Field(default="", max_length=15000)
    codeSubmission: str = Field(default="", max_length=200000)
    codeLanguage: str = Field(default="python", max_length=32)
    voiceTranscriptConsent: bool = Field(default=False)
    mcqSelectedIndex: Optional[int] = Field(default=None, ge=0, le=10)
    timestampOffsetSec: Optional[float] = Field(default=None, ge=0.0, le=21600.0)


class ClarifyTurnRequest(BaseModel):
    turnId: Optional[str] = None
    intent: str = Field(default="clarify", pattern="^(clarify|repeat)$")
    utterance: str = Field(default="", max_length=2000)


def _serialize_interview(interview: InterviewSessionModel, db: Session) -> Dict[str, Any]:
    rounds = (
        db.query(InterviewRoundModel)
        .filter(InterviewRoundModel.interview_id == interview.id)
        .order_by(InterviewRoundModel.round_index.asc())
        .all()
    )
    turns = (
        db.query(InterviewTurnModel)
        .filter(InterviewTurnModel.interview_id == interview.id)
        .order_by(InterviewTurnModel.turn_index.asc())
        .all()
    )
    report = db.query(InterviewReportModel).filter(InterviewReportModel.interview_id == interview.id).first()
    latest_rec = (
        db.query(InterviewRecordingModel)
        .filter(InterviewRecordingModel.interview_id == interview.id)
        .order_by(InterviewRecordingModel.created_at.desc())
        .first()
    )
    cfg = json.loads(interview.config_json or "{}")
    active_round = next((r for r in rounds if r.status == "active"), None)
    coding_problem = None
    if active_round and active_round.round_type == "live_coding":
        prob_id = cfg.get("codingProblemId") or BATTLE_PROBLEMS[0]["id"]
        coding_problem = get_battle_problem(prob_id) or BATTLE_PROBLEMS[0]

    return {
        "id": interview.id,
        "mode": interview.mode,
        "role": interview.role,
        "companyStyle": interview.company_style,
        "companyStyleNotice": COMPANY_STYLE_NOTES.get(
            interview.company_style,
            "Public-pattern interview simulation (not affiliated with any specific employer).",
        ),
        "domain": interview.domain,
        "experienceLevel": interview.experience_level,
        "difficulty": interview.difficulty,
        "language": interview.language,
        "jobDescription": interview.job_description or "",
        "skills": json.loads(interview.skills_json or "[]"),
        "status": interview.status,
        "currentRoundIndex": interview.current_round_index,
        "overallScore": round(interview.overall_score or 0.0, 1),
        "codingProblem": coding_problem,
        "latestRecording": serialize_recording(latest_rec, db) if latest_rec else None,
        "rounds": [
            {
                "id": r.id,
                "roundIndex": r.round_index,
                "roundType": r.round_type,
                "interviewer": INTERVIEWER_PERSONAS.get(r.interviewer_animal, INTERVIEWER_PERSONAS["mayura"]),
                "title": r.title,
                "status": r.status,
                "score": round(r.score or 0.0, 1),
                "feedback": r.feedback or "",
            }
            for r in rounds
        ],
        "turns": [
            {
                "id": t.id,
                "roundId": t.round_id,
                "turnIndex": t.turn_index,
                "speaker": t.speaker,
                "speakerName": t.speaker_name,
                "category": t.category,
                "questionKind": t.question_kind or "open",
                "mcqOptions": json.loads(t.mcq_options_json or "[]"),
                "mcqCorrectIndex": t.mcq_correct_index,
                "mcqSelectedIndex": t.mcq_selected_index,
                "questionText": t.question_text,
                "whyAsked": t.why_asked or "",
                "competencies": json.loads(t.competencies_json or "[]"),
                "candidateAnswer": t.candidate_answer or "",
                "codeSubmission": t.code_submission or "",
                "codeLanguage": t.code_language or "python",
                "executionResult": json.loads(t.execution_result_json or "{}"),
                "voiceTranscriptConsent": bool(t.voice_transcript_consent),
                "timestampOffsetSec": round(t.timestamp_offset_sec or 0.0, 1),
                "interruptedByCandidate": bool(t.interrupted_by_candidate),
                "evaluation": json.loads(t.evaluation_json or "{}"),
                "score": round(t.score or 0.0, 1),
                "createdAt": t.created_at.isoformat() if t.created_at else None,
            }
            for t in turns
        ],
        "report": json.loads(report.report_json) if report else None,
        "createdAt": interview.created_at.isoformat() if interview.created_at else None,
        "updatedAt": interview.updated_at.isoformat() if interview.updated_at else None,
    }


@router.get("/catalog")
def get_interview_catalog(
    authorization: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    require_user_from_bearer(db, authorization)
    return {
        "roles": list(ROLE_DEFINITIONS.keys()),
        "companyStyles": [
            {"id": k, "note": v} for k, v in COMPANY_STYLE_NOTES.items()
        ],
        "experienceLevels": ["beginner", "fresher", "internship", "experienced"],
        "difficulties": ["adaptive", "easy", "medium", "hard"],
        "personas": list(INTERVIEWER_PERSONAS.values()),
        "prepTopics": [
            "mixed", "fundamentals", "technical", "dsa", "sql_db", "project",
            "scenario", "role_practical", "system_design", "behavioural", "aptitude", "hr",
        ],
    }


@router.get("")
def list_interviews(
    authorization: Optional[str] = Header(default=None),
    x_session_id: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    _user, uid, sid = _resolve_identity(authorization, x_session_id, db)
    purge_expired_recordings(db)
    rows = (
        db.query(InterviewSessionModel)
        .filter(_owner_filter(InterviewSessionModel, uid, sid))
        .order_by(InterviewSessionModel.updated_at.desc())
        .limit(30)
        .all()
    )
    reports = (
        db.query(InterviewReportModel)
        .filter(_owner_filter(InterviewReportModel, uid, sid))
        .order_by(InterviewReportModel.created_at.desc())
        .limit(30)
        .all()
    )
    # Aggregate weak areas across saved prep/simulation turns for Preparation Mode guidance
    recent_turns = (
        db.query(InterviewTurnModel)
        .filter(_owner_filter(InterviewTurnModel, uid, sid))
        .order_by(InterviewTurnModel.created_at.desc())
        .limit(40)
        .all()
    )
    weak_categories: Dict[str, List[float]] = {}
    for t in recent_turns:
        if t.candidate_answer and (t.score or 0) > 0:
            weak_categories.setdefault(t.category, []).append(float(t.score))
    weak_areas = [
        {"category": cat, "avgScore": round(sum(vals) / len(vals), 1), "attempts": len(vals)}
        for cat, vals in weak_categories.items()
        if (sum(vals) / len(vals)) < 70
    ]
    weak_areas.sort(key=lambda x: x["avgScore"])

    rec_rows = (
        db.query(InterviewRecordingModel)
        .filter(_owner_filter(InterviewRecordingModel, uid, sid))
        .order_by(InterviewRecordingModel.created_at.desc())
        .limit(40)
        .all()
    )
    rec_by_interview: Dict[str, Dict[str, Any]] = {}
    for rr in rec_rows:
        if rr.interview_id and rr.interview_id not in rec_by_interview:
            rec_by_interview[rr.interview_id] = serialize_recording(rr, None)

    return {
        "interviews": [
            {
                "id": r.id,
                "mode": r.mode,
                "role": r.role,
                "companyStyle": r.company_style,
                "experienceLevel": r.experience_level,
                "status": r.status,
                "overallScore": round(r.overall_score or 0.0, 1),
                "latestRecording": rec_by_interview.get(r.id),
                "createdAt": r.created_at.isoformat() if r.created_at else None,
            }
            for r in rows
        ],
        "reports": [
            {
                "id": rep.id,
                "interviewId": rep.interview_id,
                "role": rep.role,
                "overallScore": round(rep.overall_score or 0.0, 1),
                "passed": bool(rep.passed),
                "createdAt": rep.created_at.isoformat() if rep.created_at else None,
            }
            for rep in reports
        ],
        "weakAreas": weak_areas,
    }


@router.post("")
def start_interview(
    req: StartInterviewRequest,
    authorization: Optional[str] = Header(default=None),
    x_session_id: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    _user, uid, sid = _resolve_identity(authorization, x_session_id, db)
    iid = f"int_{uuid.uuid4().hex[:10]}"
    prob_idx = abs(hash(iid)) % len(BATTLE_PROBLEMS)
    chosen_prob = BATTLE_PROBLEMS[prob_idx]
    now = datetime.now(timezone.utc)

    interview = InterviewSessionModel(
        id=iid,
        user_id=uid,
        session_id=sid,
        mode=req.mode,
        role=req.role.strip(),
        company_style=req.companyStyle.strip() or "General Tech",
        domain=req.domain.strip() or "Software Engineering",
        experience_level=req.experienceLevel,
        difficulty=req.difficulty,
        language=req.language,
        job_description=req.jobDescription,
        skills_json=json.dumps([s.strip() for s in req.skills if s.strip()][:20]),
        config_json=json.dumps(
            {
                "includeGroupDiscussion": req.includeGroupDiscussion,
                "topicFocus": req.topicFocus,
                "codingProblemId": chosen_prob["id"],
            }
        ),
        status="active",
        current_round_index=0,
        created_at=now,
        updated_at=now,
    )
    db.add(interview)
    db.flush()

    history_questions = get_user_historical_questions(db, uid, sid)

    if req.mode == "preparation":
        round_row = InterviewRoundModel(
            id=f"rnd_{uuid.uuid4().hex[:10]}",
            interview_id=iid,
            round_index=0,
            round_type="preparation",
            interviewer_animal="mayura",
            title=f"Interview Readiness Practice ({req.role})",
            status="active",
            started_at=now,
        )
        db.add(round_row)
        db.flush()

        cat = req.topicFocus if req.topicFocus != "mixed" else (
            ROLE_DEFINITIONS.get(req.role, ROLE_DEFINITIONS["Software Developer"])["core"][0]
        )
        q_data = pick_unique_question_for_category(
            role=req.role,
            company_style=req.companyStyle,
            experience_level=req.experienceLevel,
            category=cat,
            skills=req.skills,
            existing_questions=history_questions,
            job_description=req.jobDescription,
        )
        turn = InterviewTurnModel(
            id=f"trn_{uuid.uuid4().hex[:10]}",
            interview_id=iid,
            round_id=round_row.id,
            user_id=uid,
            session_id=sid,
            turn_index=0,
            speaker="interviewer",
            speaker_name="Mayura (AI Prep Coach)",
            category=q_data["category"],
            question_kind=q_data.get("questionKind", "open"),
            mcq_options_json=json.dumps(q_data.get("mcqOptions") or []),
            mcq_correct_index=q_data.get("mcqCorrectIndex"),
            question_text=q_data["question"],
            question_fingerprint=question_fingerprint(q_data["question"]),
            why_asked=q_data["whyAsked"],
            competencies_json=json.dumps(q_data["competencies"]),
        )
        db.add(turn)
    else:
        blueprint = build_rounds_for_config(
            role=req.role,
            experience_level=req.experienceLevel,
            include_gd=req.includeGroupDiscussion,
        )
        round_rows: List[InterviewRoundModel] = []
        for idx, spec in enumerate(blueprint):
            rr = InterviewRoundModel(
                id=f"rnd_{uuid.uuid4().hex[:10]}",
                interview_id=iid,
                round_index=idx,
                round_type=spec["roundType"],
                interviewer_animal=spec["interviewer"],
                title=spec["title"],
                status="active" if idx == 0 else "locked",
                started_at=now if idx == 0 else None,
            )
            db.add(rr)
            round_rows.append(rr)
        db.flush()

        first_spec = blueprint[0]
        first_round = round_rows[0]
        persona = INTERVIEWER_PERSONAS[first_spec["interviewer"]]
        q_data = pick_unique_question_for_category(
            role=req.role,
            company_style=req.companyStyle,
            experience_level=req.experienceLevel,
            category=first_spec["categories"][0],
            skills=req.skills,
            existing_questions=history_questions,
            job_description=req.jobDescription,
        )
        turn = InterviewTurnModel(
            id=f"trn_{uuid.uuid4().hex[:10]}",
            interview_id=iid,
            round_id=first_round.id,
            user_id=uid,
            session_id=sid,
            turn_index=0,
            speaker="interviewer",
            speaker_name=f"{persona['name']} ({persona['title']})",
            category=q_data["category"],
            question_kind=q_data.get("questionKind", "open"),
            mcq_options_json=json.dumps(q_data.get("mcqOptions") or []),
            mcq_correct_index=q_data.get("mcqCorrectIndex"),
            question_text=q_data["question"],
            question_fingerprint=question_fingerprint(q_data["question"]),
            why_asked=q_data["whyAsked"],
            competencies_json=json.dumps(q_data["competencies"]),
        )
        db.add(turn)

    db.commit()
    return _serialize_interview(interview, db)


@router.get("/{interview_id}")
def get_interview_detail(
    interview_id: str,
    authorization: Optional[str] = Header(default=None),
    x_session_id: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    _user, uid, sid = _resolve_identity(authorization, x_session_id, db)
    row = (
        db.query(InterviewSessionModel)
        .filter(InterviewSessionModel.id == interview_id, _owner_filter(InterviewSessionModel, uid, sid))
        .first()
    )
    if not row:
        raise HTTPException(status_code=404, detail="Interview session not found.")
    return _serialize_interview(row, db)


@router.post("/{interview_id}/answer")
def submit_interview_answer(
    interview_id: str,
    req: SubmitAnswerRequest,
    authorization: Optional[str] = Header(default=None),
    x_session_id: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    _user, uid, sid = _resolve_identity(authorization, x_session_id, db)
    interview = (
        db.query(InterviewSessionModel)
        .filter(InterviewSessionModel.id == interview_id, _owner_filter(InterviewSessionModel, uid, sid))
        .first()
    )
    if not interview:
        raise HTTPException(status_code=404, detail="Interview session not found.")

    rounds = (
        db.query(InterviewRoundModel)
        .filter(InterviewRoundModel.interview_id == interview.id)
        .order_by(InterviewRoundModel.round_index.asc())
        .all()
    )
    active_round = next((r for r in rounds if r.status == "active"), None)
    if not active_round:
        raise HTTPException(status_code=400, detail="No active round in this interview.")

    all_turns = (
        db.query(InterviewTurnModel)
        .filter(InterviewTurnModel.interview_id == interview.id)
        .order_by(InterviewTurnModel.turn_index.asc())
        .all()
    )
    target_turn = None
    if req.turnId:
        target_turn = next((t for t in all_turns if t.id == req.turnId), None)
    if target_turn is None:
        target_turn = next((t for t in reversed(all_turns) if not (t.candidate_answer or "").strip()), None)
    if target_turn is None:
        raise HTTPException(status_code=400, detail="All questions in the current round are already answered.")

    if not req.answer.strip() and not req.codeSubmission.strip() and req.mcqSelectedIndex is None:
        raise HTTPException(status_code=400, detail="Please enter an answer, select an MCQ option, or submit code.")

    cfg = json.loads(interview.config_json or "{}")
    skills = json.loads(interview.skills_json or "[]")

    # Execute live code if provided or live_coding round
    code_eval = None
    if req.codeSubmission.strip():
        prob = get_battle_problem(cfg.get("codingProblemId") or BATTLE_PROBLEMS[0]["id"]) or BATTLE_PROBLEMS[0]
        code_eval = evaluate_sandbox_test_cases(req.codeSubmission, req.codeLanguage, prob["testCases"])
        target_turn.code_submission = req.codeSubmission
        target_turn.code_language = req.codeLanguage
        target_turn.execution_result_json = json.dumps(code_eval)

    if req.timestampOffsetSec is not None:
        target_turn.timestamp_offset_sec = float(req.timestampOffsetSec)

    mcq_opts = json.loads(target_turn.mcq_options_json or "[]")
    if (target_turn.question_kind == "mcq") and req.mcqSelectedIndex is not None and mcq_opts:
        target_turn.mcq_selected_index = int(req.mcqSelectedIndex)
        chosen_text = mcq_opts[req.mcqSelectedIndex] if 0 <= req.mcqSelectedIndex < len(mcq_opts) else ""
        target_turn.candidate_answer = (
            f"[Selected Option {req.mcqSelectedIndex + 1}] {chosen_text}"
            + (f" — Reasoning: {req.answer.strip()}" if req.answer.strip() else "")
        )
    else:
        target_turn.candidate_answer = req.answer.strip() or f"[Submitted {req.codeLanguage} code solution]"
    target_turn.voice_transcript_consent = req.voiceTranscriptConsent

    session_questions = [t.question_text for t in all_turns]
    historical_questions = get_user_historical_questions(db, uid, sid)
    avoid_questions = list(dict.fromkeys(session_questions + historical_questions))

    gd_panels: List[Dict[str, Any]] = []
    followup: Optional[Dict[str, Any]] = None

    if target_turn.question_kind == "mcq" and req.mcqSelectedIndex is not None and target_turn.mcq_correct_index is not None:
        evaluation = evaluate_mcq_turn(
            options=mcq_opts,
            correct_index=int(target_turn.mcq_correct_index),
            selected_index=int(req.mcqSelectedIndex),
            reasoning_note=req.answer.strip(),
        )
    elif active_round.round_type == "group_discussion":
        gd_res = generate_group_discussion_responses(
            topic=target_turn.question_text,
            user_message=target_turn.candidate_answer,
            existing_turns=[],
        )
        evaluation = gd_res["evaluation"]
        gd_panels = gd_res["panelTurns"]
    else:
        gemini_res = _try_gemini_adaptive_turn(
            role=interview.role,
            company_style=interview.company_style,
            experience_level=interview.experience_level,
            category=target_turn.category,
            question_text=target_turn.question_text,
            candidate_answer=target_turn.candidate_answer,
            existing_questions=avoid_questions,
        )
        if gemini_res is not None:
            evaluation, followup = gemini_res
        else:
            evaluation, followup = _deterministic_evaluate_and_followup(
                role=interview.role,
                experience_level=interview.experience_level,
                difficulty=interview.difficulty,
                category=target_turn.category,
                question_text=target_turn.question_text,
                candidate_answer=target_turn.candidate_answer,
                existing_questions=avoid_questions,
                code_eval=code_eval,
            )

    target_turn.evaluation_json = json.dumps(evaluation)
    target_turn.score = float(evaluation.get("overallScore", 65.0))
    db.flush()

    next_turn_idx = (all_turns[-1].turn_index + 1) if all_turns else 1

    # Store GD panelist comments as transcript turns for complete history
    for gp in gd_panels:
        db.add(
            InterviewTurnModel(
                id=f"trn_{uuid.uuid4().hex[:10]}",
                interview_id=interview.id,
                round_id=active_round.id,
                user_id=uid,
                session_id=sid,
                turn_index=next_turn_idx,
                speaker="gd_participant",
                speaker_name=gp["speakerName"],
                category="group_discussion",
                question_text=gp["message"],
                question_fingerprint=question_fingerprint(gp["message"]),
                candidate_answer="[panelist comment]",
                score=target_turn.score,
            )
        )
        next_turn_idx += 1

    # Decide next turn or round transition
    round_turns = [t for t in all_turns if t.round_id == active_round.id and t.speaker == "interviewer"]
    answered_in_round = [t for t in round_turns if (t.candidate_answer or "").strip()]

    if interview.mode == "preparation":
        # Continuous unseen adaptive practice: ask either follow-up or rotate to another category
        if followup and len(answered_in_round) % 2 == 1:
            next_q = {
                "question": followup["q"],
                "whyAsked": followup["why"],
                "competencies": followup["competencies"],
                "category": target_turn.category,
            }
        else:
            core_cats = ROLE_DEFINITIONS.get(interview.role, ROLE_DEFINITIONS["Software Developer"])["core"]
            next_cat = (
                cfg.get("topicFocus")
                if cfg.get("topicFocus") and cfg.get("topicFocus") != "mixed"
                else core_cats[len(answered_in_round) % len(core_cats)]
            )
            next_q = pick_unique_question_for_category(
                role=interview.role,
                company_style=interview.company_style,
                experience_level=interview.experience_level,
                category=next_cat,
                skills=skills,
                existing_questions=avoid_questions,
                job_description=interview.job_description or "",
            )
        db.add(
            InterviewTurnModel(
                id=f"trn_{uuid.uuid4().hex[:10]}",
                interview_id=interview.id,
                round_id=active_round.id,
                user_id=uid,
                session_id=sid,
                turn_index=next_turn_idx,
                speaker="interviewer",
                speaker_name="Mayura (AI Prep Coach)",
                category=next_q["category"],
                question_kind=next_q.get("questionKind", "open"),
                mcq_options_json=json.dumps(next_q.get("mcqOptions") or []),
                mcq_correct_index=next_q.get("mcqCorrectIndex"),
                question_text=next_q["question"],
                question_fingerprint=question_fingerprint(next_q["question"]),
                why_asked=next_q["whyAsked"],
                competencies_json=json.dumps(next_q["competencies"]),
            )
        )
        active_round.score = round(sum(t.score or 0 for t in answered_in_round) / max(1, len(answered_in_round)), 1)
        interview.overall_score = active_round.score
    else:
        max_turns_for_round = 1 if active_round.round_type in ("live_coding", "group_discussion") else 2
        if len(answered_in_round) < max_turns_for_round:
            persona = INTERVIEWER_PERSONAS.get(active_round.interviewer_animal, INTERVIEWER_PERSONAS["owl"])
            if followup:
                next_q = {
                    "question": followup["q"],
                    "whyAsked": followup["why"],
                    "competencies": followup["competencies"],
                    "category": target_turn.category,
                }
            else:
                blueprint = build_rounds_for_config(interview.role, interview.experience_level, cfg.get("includeGroupDiscussion", True))
                cats = blueprint[min(active_round.round_index, len(blueprint) - 1)]["categories"]
                next_cat = cats[len(answered_in_round) % len(cats)]
                next_q = pick_unique_question_for_category(
                    role=interview.role,
                    company_style=interview.company_style,
                    experience_level=interview.experience_level,
                    category=next_cat,
                    skills=skills,
                    existing_questions=avoid_questions,
                    job_description=interview.job_description or "",
                )
            db.add(
                InterviewTurnModel(
                    id=f"trn_{uuid.uuid4().hex[:10]}",
                    interview_id=interview.id,
                    round_id=active_round.id,
                    user_id=uid,
                    session_id=sid,
                    turn_index=next_turn_idx,
                    speaker="interviewer",
                    speaker_name=f"{persona['name']} ({persona['title']})",
                    category=next_q["category"],
                    question_kind=next_q.get("questionKind", "open"),
                    mcq_options_json=json.dumps(next_q.get("mcqOptions") or []),
                    mcq_correct_index=next_q.get("mcqCorrectIndex"),
                    question_text=next_q["question"],
                    question_fingerprint=question_fingerprint(next_q["question"]),
                    why_asked=next_q["whyAsked"],
                    competencies_json=json.dumps(next_q["competencies"]),
                )
            )
        else:
            # Evaluate round pass/fail gate
            round_avg = round(sum(t.score or 0 for t in answered_in_round) / max(1, len(answered_in_round)), 1)
            pass_threshold = 64.0 if (interview.experience_level or "").lower() == "experienced" else 58.0
            active_round.score = round_avg
            active_round.completed_at = datetime.now(timezone.utc)

            if round_avg >= pass_threshold:
                active_round.status = "passed"
                active_round.feedback = f"Passed {active_round.title} ({round_avg}/100)."
                next_round = next((r for r in rounds if r.round_index == active_round.round_index + 1), None)
                if next_round:
                    next_round.status = "active"
                    next_round.started_at = datetime.now(timezone.utc)
                    interview.current_round_index = next_round.round_index
                    blueprint = build_rounds_for_config(interview.role, interview.experience_level, cfg.get("includeGroupDiscussion", True))
                    next_cats = blueprint[min(next_round.round_index, len(blueprint) - 1)]["categories"]
                    next_persona = INTERVIEWER_PERSONAS.get(next_round.interviewer_animal, INTERVIEWER_PERSONAS["owl"])
                    if next_round.round_type == "live_coding":
                        prob = get_battle_problem(cfg.get("codingProblemId") or BATTLE_PROBLEMS[0]["id"]) or BATTLE_PROBLEMS[0]
                        q_text = f"Live Coding Challenge — {prob['title']}: {prob['description']} Write your solution in the code editor and explain your time/space approach."
                        next_q = {
                            "question": q_text,
                            "whyAsked": "Tests live implementation, edge cases, and automated test-case verification.",
                            "competencies": ["Live coding", "Algorithmic correctness", "Complexity"],
                            "category": "live_coding",
                        }
                    else:
                        next_q = pick_unique_question_for_category(
                            role=interview.role,
                            company_style=interview.company_style,
                            experience_level=interview.experience_level,
                            category=next_cats[0],
                            skills=skills,
                            existing_questions=avoid_questions,
                            job_description=interview.job_description or "",
                        )
                    db.add(
                        InterviewTurnModel(
                            id=f"trn_{uuid.uuid4().hex[:10]}",
                            interview_id=interview.id,
                            round_id=next_round.id,
                            user_id=uid,
                            session_id=sid,
                            turn_index=next_turn_idx,
                            speaker="interviewer",
                            speaker_name=f"{next_persona['name']} ({next_persona['title']})",
                            category=next_q["category"],
                            question_kind="coding" if next_round.round_type == "live_coding" else next_q.get("questionKind", "open"),
                            mcq_options_json=json.dumps(next_q.get("mcqOptions") or []),
                            mcq_correct_index=next_q.get("mcqCorrectIndex"),
                            question_text=next_q["question"],
                            question_fingerprint=question_fingerprint(next_q["question"]),
                            why_asked=next_q["whyAsked"],
                            competencies_json=json.dumps(next_q["competencies"]),
                        )
                    )
                else:
                    # Final round completed!
                    compile_interview_report(db, interview)
                    prog = get_or_create_progress(db, uid)
                    prog.xp = (prog.xp or 0) + 80
                    create_notification(
                        db,
                        uid,
                        sid,
                        "interview",
                        f"Interview Complete: {interview.role}",
                        f"Overall score: {interview.overall_score}/100. View your detailed report.",
                        link_view="interview",
                    )
            else:
                active_round.status = "failed"
                weaknesses = "; ".join(evaluation.get("gaps", [])) or "Insufficient depth or missing verification."
                active_round.feedback = (
                    f"Score {round_avg}/100 did not meet the {pass_threshold} threshold for {active_round.title}. "
                    f"Focus areas: {weaknesses}"
                )
                interview.status = "failed"

    interview.updated_at = datetime.now(timezone.utc)
    db.commit()
    newly_unlocked = evaluate_and_unlock_achievements(db, uid, sid)
    return {
        "evaluation": evaluation,
        "codeEvaluation": code_eval,
        "newlyUnlocked": newly_unlocked,
        "interview": _serialize_interview(interview, db),
    }


@router.post("/{interview_id}/retake-round")
def retake_failed_round(
    interview_id: str,
    authorization: Optional[str] = Header(default=None),
    x_session_id: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    _user, uid, sid = _resolve_identity(authorization, x_session_id, db)
    interview = (
        db.query(InterviewSessionModel)
        .filter(InterviewSessionModel.id == interview_id, _owner_filter(InterviewSessionModel, uid, sid))
        .first()
    )
    if not interview:
        raise HTTPException(status_code=404, detail="Interview session not found.")

    failed_round = (
        db.query(InterviewRoundModel)
        .filter(InterviewRoundModel.interview_id == interview.id, InterviewRoundModel.status == "failed")
        .first()
    )
    if not failed_round:
        raise HTTPException(status_code=400, detail="No failed round to retake.")

    failed_round.status = "active"
    failed_round.feedback = ""
    interview.status = "active"
    cfg = json.loads(interview.config_json or "{}")
    skills = json.loads(interview.skills_json or "[]")
    all_turns = db.query(InterviewTurnModel).filter(InterviewTurnModel.interview_id == interview.id).all()
    avoid = list(dict.fromkeys([t.question_text for t in all_turns] + get_user_historical_questions(db, uid, sid)))

    blueprint = build_rounds_for_config(interview.role, interview.experience_level, cfg.get("includeGroupDiscussion", True))
    cats = blueprint[min(failed_round.round_index, len(blueprint) - 1)]["categories"]
    persona = INTERVIEWER_PERSONAS.get(failed_round.interviewer_animal, INTERVIEWER_PERSONAS["owl"])
    next_q = pick_unique_question_for_category(
        role=interview.role,
        company_style=interview.company_style,
        experience_level=interview.experience_level,
        category=cats[-1],
        skills=skills,
        existing_questions=avoid,
        job_description=interview.job_description or "",
    )
    next_idx = max((t.turn_index for t in all_turns), default=0) + 1
    db.add(
        InterviewTurnModel(
            id=f"trn_{uuid.uuid4().hex[:10]}",
            interview_id=interview.id,
            round_id=failed_round.id,
            user_id=uid,
            session_id=sid,
            turn_index=next_idx,
            speaker="interviewer",
            speaker_name=f"{persona['name']} ({persona['title']})",
            category=next_q["category"],
            question_kind=next_q.get("questionKind", "open"),
            mcq_options_json=json.dumps(next_q.get("mcqOptions") or []),
            mcq_correct_index=next_q.get("mcqCorrectIndex"),
            question_text=next_q["question"],
            question_fingerprint=question_fingerprint(next_q["question"]),
            why_asked=next_q["whyAsked"],
            competencies_json=json.dumps(next_q["competencies"]),
        )
    )
    db.commit()
    return _serialize_interview(interview, db)


@router.post("/{interview_id}/clarify")
def clarify_or_repeat_question(
    interview_id: str,
    req: ClarifyTurnRequest,
    authorization: Optional[str] = Header(default=None),
    x_session_id: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    _user, uid, sid = _resolve_identity(authorization, x_session_id, db)
    interview = (
        db.query(InterviewSessionModel)
        .filter(InterviewSessionModel.id == interview_id, _owner_filter(InterviewSessionModel, uid, sid))
        .first()
    )
    if not interview:
        raise HTTPException(status_code=404, detail="Interview session not found.")

    turns = (
        db.query(InterviewTurnModel)
        .filter(InterviewTurnModel.interview_id == interview.id)
        .order_by(InterviewTurnModel.turn_index.asc())
        .all()
    )
    target = (
        next((t for t in turns if t.id == req.turnId), None)
        if req.turnId
        else next((t for t in reversed(turns) if t.speaker == "interviewer" and not (t.candidate_answer or "").strip()), None)
    )
    if not target:
        raise HTTPException(status_code=400, detail="No active question to clarify or repeat.")

    target.interrupted_by_candidate = True
    db.commit()
    res = generate_interviewer_clarification(
        role=interview.role,
        persona_name=target.speaker_name,
        question_text=target.question_text,
        why_asked=target.why_asked or "",
        intent=req.intent,
        candidate_utterance=req.utterance,
    )
    return {"reply": res["reply"], "aiProvider": res["aiProvider"], "turnId": target.id}


@router.post("/{interview_id}/finish")
def finish_interview_early(
    interview_id: str,
    authorization: Optional[str] = Header(default=None),
    x_session_id: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    _user, uid, sid = _resolve_identity(authorization, x_session_id, db)
    interview = (
        db.query(InterviewSessionModel)
        .filter(InterviewSessionModel.id == interview_id, _owner_filter(InterviewSessionModel, uid, sid))
        .first()
    )
    if not interview:
        raise HTTPException(status_code=404, detail="Interview session not found.")
    report_row = compile_interview_report(db, interview)
    prog = get_or_create_progress(db, uid)
    prog.xp = (prog.xp or 0) + 40
    create_notification(
        db,
        uid,
        sid,
        "interview",
        f"Interview Report Saved: {interview.role}",
        f"Overall score: {report_row.overall_score}/100.",
        link_view="interview",
    )
    db.commit()
    newly_unlocked = evaluate_and_unlock_achievements(db, uid, sid)
    return {
        "report": json.loads(report_row.report_json),
        "newlyUnlocked": newly_unlocked,
        "interview": _serialize_interview(interview, db),
    }


@router.get("/{interview_id}/report")
def get_interview_report(
    interview_id: str,
    authorization: Optional[str] = Header(default=None),
    x_session_id: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    _user, uid, sid = _resolve_identity(authorization, x_session_id, db)
    interview = (
        db.query(InterviewSessionModel)
        .filter(InterviewSessionModel.id == interview_id, _owner_filter(InterviewSessionModel, uid, sid))
        .first()
    )
    if not interview:
        raise HTTPException(status_code=404, detail="Interview session not found.")
    report_row = db.query(InterviewReportModel).filter(InterviewReportModel.interview_id == interview.id).first()
    if not report_row:
        report_row = compile_interview_report(db, interview)
    return {"report": json.loads(report_row.report_json)}
