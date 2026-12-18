from __future__ import annotations

from datetime import datetime, timezone
import json
import uuid
from typing import Any, Dict, List, Optional

from sqlalchemy import or_
from sqlalchemy.orm import Session

from ..core.database import (
    BattleSubmissionModel,
    CodeProgramModel,
    CodeRevisionModel,
    InterviewReportModel,
    NotificationModel,
    RoadmapProgressModel,
    UserProfileModel,
    UserProgressModel,
)

ACHIEVEMENT_CATALOG: List[Dict[str, Any]] = [
    {
        "id": "first_spark",
        "title": "First Spark",
        "description": "Started your Gamer's Coding journey with Mayura.",
        "category": "onboarding",
        "mayuraUnlock": "none",
    },
    {
        "id": "first_trace",
        "title": "Execution Explorer",
        "description": "Ran your first visual step-by-step code trace.",
        "category": "coding",
        "mayuraUnlock": None,
    },
    {
        "id": "first_lesson",
        "title": "First Lesson",
        "description": "Completed your first DSA or Roadmap lesson.",
        "category": "learning",
        "mayuraUnlock": "scholar_glasses",
    },
    {
        "id": "first_program",
        "title": "First Program",
        "description": "Saved or executed a program in the Code Playground.",
        "category": "coding",
        "mayuraUnlock": "emerald_aura",
    },
    {
        "id": "dsa_beginner",
        "title": "DSA Beginner",
        "description": "Completed at least 3 structured lessons.",
        "category": "learning",
        "mayuraUnlock": None,
    },
    {
        "id": "problem_solver",
        "title": "Problem Solver",
        "description": "Passed 3+ coding challenges or playground test suites.",
        "category": "challenges",
        "mayuraUnlock": "golden_crest",
    },
    {
        "id": "consistent_learner",
        "title": "Consistent Learner",
        "description": "Earned 150+ XP across coding, lessons, and practice.",
        "category": "consistency",
        "mayuraUnlock": "starlight_backdrop",
    },
    {
        "id": "roadmap_completed",
        "title": "Roadmap Completed",
        "description": "Completed 100% of any Learning Roadmap.",
        "category": "learning",
        "mayuraUnlock": None,
    },
    {
        "id": "coding_battle_winner",
        "title": "Coding Battle Winner",
        "description": "Won a Coding Battle match with verified test cases.",
        "category": "battles",
        "mayuraUnlock": None,
    },
    {
        "id": "interview_ready",
        "title": "Interview Ready",
        "description": "Completed a full Adaptive Interview or Preparation evaluation.",
        "category": "interview",
        "mayuraUnlock": "interview_bowtie",
    },
    {
        "id": "interview_champion",
        "title": "Interview Champion",
        "description": "Passed an Adaptive Multi-Round Interview with 75%+ overall score.",
        "category": "interview",
        "mayuraUnlock": "champion_crown",
    },
    {
        "id": "question_decoder",
        "title": "Question Decoder",
        "description": "Analyzed a coding question step by step.",
        "category": "problem_solving",
        "mayuraUnlock": None,
    },
    {
        "id": "pointer_explorer",
        "title": "Pointer Explorer",
        "description": "Visualized Linked List or pointer references.",
        "category": "dsa",
        "mayuraUnlock": None,
    },
    {
        "id": "recursion_climber",
        "title": "Recursion Climber",
        "description": "Traced recursive call stack frames.",
        "category": "dsa",
        "mayuraUnlock": None,
    },
]

MAYURA_CUSTOMIZATION_ITEMS: List[Dict[str, Any]] = [
    {"id": "none", "slot": "accessory", "label": "Classic Mayura", "requirement": "Default appearance"},
    {"id": "scholar_glasses", "slot": "accessory", "label": "Scholar Glasses", "requirement": "Unlock 'First Lesson' badge"},
    {"id": "golden_crest", "slot": "accessory", "label": "Golden Crest Jewel", "requirement": "Unlock 'Problem Solver' badge"},
    {"id": "interview_bowtie", "slot": "accessory", "label": "Atelier Bowtie", "requirement": "Unlock 'Interview Ready' badge"},
    {"id": "champion_crown", "slot": "accessory", "label": "Champion Tiara", "requirement": "Unlock 'Interview Champion' badge"},
    {"id": "emerald_aura", "slot": "effect", "label": "Emerald Spark Aura", "requirement": "Unlock 'First Program' badge"},
    {"id": "starlight_backdrop", "slot": "background", "label": "Starlight Halo", "requirement": "Unlock 'Consistent Learner' badge"},
]


def _owner_filter(model: Any, user_id: Optional[str], session_id: str):
    if user_id:
        return model.user_id == user_id
    return model.session_id == session_id


def get_or_create_progress(db: Session, user_id: Optional[str]) -> UserProgressModel:
    if user_id:
        prog = db.query(UserProgressModel).filter(UserProgressModel.user_id == user_id).first()
        if not prog:
            prog = UserProgressModel(
                user_id=user_id,
                xp=40,
                streak_days=1,
                completed_concepts_json='["variables"]',
                completed_lessons_json="[]",
                achievements_json='["first_spark"]',
                quiz_results_json="{}",
                mistakes_json="[]",
                recent_topics_json="[]",
                last_position_json="{}",
            )
            db.add(prog)
            db.flush()
        return prog

    prog = db.query(UserProgressModel).filter(UserProgressModel.id == 1).first()
    if not prog:
        prog = UserProgressModel(
            id=1,
            xp=40,
            streak_days=1,
            completed_concepts_json='["variables"]',
            completed_lessons_json="[]",
            achievements_json='["first_spark"]',
            quiz_results_json="{}",
            mistakes_json="[]",
            recent_topics_json="[]",
            last_position_json="{}",
        )
        db.add(prog)
        db.flush()
    return prog


def create_notification(
    db: Session,
    user_id: Optional[str],
    session_id: str,
    ntype: str,
    title: str,
    body: str,
    link_view: Optional[str] = None,
    metadata: Optional[Dict[str, Any]] = None,
) -> NotificationModel:
    row = NotificationModel(
        id=str(uuid.uuid4())[:12],
        user_id=user_id,
        session_id=session_id,
        type=ntype,
        title=title[:200],
        body=body,
        link_view=link_view,
        is_read=False,
        metadata_json=json.dumps(metadata or {}),
    )
    db.add(row)
    return row


def evaluate_and_unlock_achievements(
    db: Session,
    user_id: Optional[str],
    session_id: str,
) -> List[str]:
    prog = get_or_create_progress(db, user_id)
    current = set(json.loads(prog.achievements_json or "[]"))
    completed_lessons = json.loads(prog.completed_lessons_json or "[]")
    roadmap_rows = db.query(RoadmapProgressModel).filter(_owner_filter(RoadmapProgressModel, user_id, session_id)).all()
    roadmap_lessons_count = sum(len(json.loads(r.completed_lessons_json or "[]")) for r in roadmap_rows)
    roadmap_completed = any((r.progress_percent or 0) >= 100 for r in roadmap_rows)

    programs_count = db.query(CodeProgramModel).filter(_owner_filter(CodeProgramModel, user_id, session_id)).count()
    revisions_count = db.query(CodeRevisionModel).filter(_owner_filter(CodeRevisionModel, user_id, session_id)).count()
    passed_revisions = (
        db.query(CodeRevisionModel)
        .filter(_owner_filter(CodeRevisionModel, user_id, session_id), CodeRevisionModel.passed_count > 0)
        .count()
    )

    reports = db.query(InterviewReportModel).filter(_owner_filter(InterviewReportModel, user_id, session_id)).all()
    passed_interviews = [r for r in reports if r.passed and (r.overall_score or 0) >= 75]

    won_battles = (
        db.query(BattleSubmissionModel)
        .filter(
            _owner_filter(BattleSubmissionModel, user_id, session_id),
            BattleSubmissionModel.is_ai.is_(False),
            BattleSubmissionModel.passed_count >= BattleSubmissionModel.total_count,
            BattleSubmissionModel.total_count > 0,
        )
        .count()
    )

    earned: List[str] = ["first_spark"]
    if (prog.traces_run or 0) >= 1:
        earned.append("first_trace")
    if len(completed_lessons) + roadmap_lessons_count >= 1:
        earned.append("first_lesson")
    if len(completed_lessons) + roadmap_lessons_count >= 3:
        earned.append("dsa_beginner")
    if programs_count + revisions_count >= 1:
        earned.append("first_program")
    if (prog.quizzes_passed or 0) + passed_revisions >= 3:
        earned.append("problem_solver")
    if (prog.xp or 0) >= 150:
        earned.append("consistent_learner")
    if roadmap_completed:
        earned.append("roadmap_completed")
    if won_battles >= 1:
        earned.append("coding_battle_winner")
    if len(reports) >= 1:
        earned.append("interview_ready")
    if len(passed_interviews) >= 1:
        earned.append("interview_champion")

    newly_unlocked = [b for b in earned if b not in current]
    if newly_unlocked:
        for b in newly_unlocked:
            current.add(b)
            spec = next((a for a in ACHIEVEMENT_CATALOG if a["id"] == b), None)
            if spec:
                create_notification(
                    db,
                    user_id,
                    session_id,
                    "achievement",
                    f"Achievement Unlocked: {spec['title']}",
                    spec["description"],
                    link_view="dashboard",
                    metadata={"badgeId": b},
                )
        prog.achievements_json = json.dumps(sorted(current))
        prog.updated_at = datetime.now(timezone.utc)

        # Unlock corresponding Mayura customization items on authenticated profile
        if user_id:
            profile = db.query(UserProfileModel).filter(UserProfileModel.user_id == user_id).first()
            if profile:
                cfg = json.loads(
                    profile.mayura_config_json
                    or '{"accessory":"none","effect":"none","background":"default","unlocked":["none"]}'
                )
                unlocked_items = set(cfg.get("unlocked", ["none"]))
                for b in current:
                    spec = next((a for a in ACHIEVEMENT_CATALOG if a["id"] == b), None)
                    if spec and spec.get("mayuraUnlock"):
                        unlocked_items.add(spec["mayuraUnlock"])
                cfg["unlocked"] = sorted(unlocked_items)
                profile.mayura_config_json = json.dumps(cfg)

    db.commit()
    return newly_unlocked


def build_achievements_payload(db: Session, user_id: Optional[str], session_id: str) -> Dict[str, Any]:
    evaluate_and_unlock_achievements(db, user_id, session_id)
    prog = get_or_create_progress(db, user_id)
    unlocked = set(json.loads(prog.achievements_json or "[]"))
    badges = [{**item, "unlocked": item["id"] in unlocked} for item in ACHIEVEMENT_CATALOG]
    unlocked_mayura = {"none"}
    for item in ACHIEVEMENT_CATALOG:
        if item["id"] in unlocked and item.get("mayuraUnlock"):
            unlocked_mayura.add(item["mayuraUnlock"])
    return {
        "badges": badges,
        "unlockedIds": sorted(unlocked),
        "unlockedMayuraItems": sorted(unlocked_mayura),
        "mayuraCatalog": MAYURA_CUSTOMIZATION_ITEMS,
    }
