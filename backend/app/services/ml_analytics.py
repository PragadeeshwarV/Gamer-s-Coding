from __future__ import annotations

from collections import defaultdict
from datetime import datetime, timezone
import json
import math
import uuid
from typing import Any, Dict, List

from sqlalchemy.orm import Session

from ..core.database import (
    ChallengeSessionModel,
    CodeProgramModel,
    InterviewReportModel,
    LearnerAnalyticsSnapshotModel,
    RoadmapProgressModel,
    UserProgressModel,
)
from .challenges_bank import CHALLENGES_BANK


def compute_learner_analytics(db: Session, user_id: str) -> Dict[str, Any]:
    """Compute real deterministic weakness clustering, topic mastery, and spaced-repetition priorities."""
    progress = db.query(UserProgressModel).filter(UserProgressModel.user_id == user_id).first()
    roadmaps = db.query(RoadmapProgressModel).filter(RoadmapProgressModel.user_id == user_id).all()
    challenges = db.query(ChallengeSessionModel).filter(ChallengeSessionModel.user_id == user_id).all()
    reports = db.query(InterviewReportModel).filter(InterviewReportModel.user_id == user_id).all()
    programs = db.query(CodeProgramModel).filter(CodeProgramModel.user_id == user_id).all()

    topic_stats: Dict[str, Dict[str, float]] = defaultdict(
        lambda: {"attempts": 0.0, "correct": 0.0, "mistakes": 0.0}
    )

    challenge_lookup = {c["id"]: c for c in CHALLENGES_BANK}
    for ch in challenges:
        meta = challenge_lookup.get(ch.challenge_id, {})
        topic = str(meta.get("topic") or "fundamentals")
        topic_stats[topic]["attempts"] += max(1, ch.attempts or 1)
        if ch.solved:
            topic_stats[topic]["correct"] += 1.0
        else:
            topic_stats[topic]["mistakes"] += 1.0

    # Parse recent mistake logs from progress
    raw_mistakes: List[str] = []
    if progress and progress.mistakes_json:
        try:
            raw_mistakes = json.loads(progress.mistakes_json) or []
        except Exception:
            raw_mistakes = []

    for m in raw_mistakes:
        low = str(m).lower()
        tag = "syntax"
        if "loop" in low or "index" in low or "range" in low:
            tag = "loops-and-arrays"
        elif "tree" in low or "graph" in low or "recurs" in low:
            tag = "recursion-and-trees"
        elif "sql" in low or "join" in low or "query" in low:
            tag = "databases"
        elif "type" in low or "null" in low or "pointer" in low:
            tag = "memory-and-types"
        topic_stats[tag]["mistakes"] += 1.0
        topic_stats[tag]["attempts"] += 1.0

    # Interview weak signals
    for rep in reports:
        try:
            scores = json.loads(rep.category_scores_json or "{}")
            for cat, sc in scores.items():
                val = float(sc)
                topic_stats[cat]["attempts"] += 1.0
                if val >= 65.0:
                    topic_stats[cat]["correct"] += 1.0
                else:
                    topic_stats[cat]["mistakes"] += 1.0
        except Exception:
            pass

    # Compute mastery vector per topic + cluster (struggling, developing, proficient)
    mastery_scores: List[Dict[str, Any]] = []
    for topic, st in topic_stats.items():
        att = max(1.0, st["attempts"])
        accuracy = max(0.0, min(1.0, (st["correct"] + 0.2) / (att + 0.4)))
        penalty = min(0.45, st["mistakes"] * 0.08)
        mastery = round(max(0.05, min(0.99, accuracy - penalty)) * 100.0, 1)
        cluster = "proficient" if mastery >= 75 else ("developing" if mastery >= 48 else "needs_focus")
        mastery_scores.append(
            {
                "topic": topic,
                "masteryScore": mastery,
                "attempts": int(st["attempts"]),
                "mistakes": int(st["mistakes"]),
                "cluster": cluster,
            }
        )

    mastery_scores.sort(key=lambda x: x["masteryScore"])
    weakness_clusters = [m for m in mastery_scores if m["cluster"] in ("needs_focus", "developing")][:6]

    recommendations: List[Dict[str, Any]] = []
    for wk in weakness_clusters[:4]:
        recommendations.append(
            {
                "topic": wk["topic"],
                "priority": "high" if wk["cluster"] == "needs_focus" else "medium",
                "action": f"Practice targeted drills and trace examples in {wk['topic'].replace('-', ' ').title()}",
                "targetView": "learn",
            }
        )
    if not recommendations:
        recommendations.append(
            {
                "topic": "python",
                "priority": "starter",
                "action": "Start your first Python Roadmap lesson and trace a program step-by-step",
                "targetView": "learn",
            }
        )

    roadmap_completion = []
    for rm in roadmaps:
        try:
            done = len(json.loads(rm.completed_topics_json or "[]"))
        except Exception:
            done = 0
        roadmap_completion.append({"roadmapId": rm.roadmap_id, "completedTopics": done})

    snapshot_payload = {
        "masteryScores": mastery_scores,
        "weaknessClusters": weakness_clusters,
        "recommendations": recommendations,
        "activitySummary": {
            "xp": int(progress.xp) if progress else 0,
            "streakDays": int(progress.streak_days) if progress else 0,
            "savedPrograms": len(programs),
            "challengesLogged": len(challenges),
            "interviewsEvaluated": len(reports),
            "roadmapsStarted": len(roadmap_completion),
        },
        "updatedAt": datetime.now(timezone.utc).isoformat(),
    }

    existing = (
        db.query(LearnerAnalyticsSnapshotModel)
        .filter(LearnerAnalyticsSnapshotModel.user_id == user_id)
        .first()
    )
    if existing:
        existing.weakness_clusters_json = json.dumps(weakness_clusters)
        existing.recommended_paths_json = json.dumps(recommendations)
        existing.mastery_scores_json = json.dumps(mastery_scores)
        existing.updated_at = datetime.now(timezone.utc)
    else:
        db.add(
            LearnerAnalyticsSnapshotModel(
                id=str(uuid.uuid4()),
                user_id=user_id,
                weakness_clusters_json=json.dumps(weakness_clusters),
                recommended_paths_json=json.dumps(recommendations),
                mastery_scores_json=json.dumps(mastery_scores),
                updated_at=datetime.now(timezone.utc),
            )
        )
    db.commit()
    return snapshot_payload


def simulate_ml_algorithm(
    *,
    algorithm: str,
    learning_rate: float = 0.08,
    iterations: int = 12,
    k_clusters: int = 2,
) -> Dict[str, Any]:
    """Deterministic step-by-step ML algorithm simulator for AI & Data Science education."""
    algo = (algorithm or "linear_regression").strip().lower()
    steps: List[Dict[str, Any]] = []

    if algo == "kmeans":
        pts = [(1.2, 1.4), (1.8, 1.9), (2.1, 1.3), (6.5, 6.2), (7.1, 6.8), (6.2, 7.3)]
        k = max(2, min(3, k_clusters))
        centroids = [(1.0, 5.0), (5.5, 2.0), (4.0, 4.0)][:k]
        for step_i in range(min(8, max(2, iterations))):
            groups: List[List[int]] = [[] for _ in range(k)]
            inertia = 0.0
            for idx, (px, py) in enumerate(pts):
                dists = [((px - cx) ** 2 + (py - cy) ** 2) for cx, cy in centroids]
                best = min(range(k), key=lambda i: dists[i])
                groups[best].append(idx)
                inertia += dists[best]
            steps.append(
                {
                    "step": step_i + 1,
                    "centroids": [[round(c[0], 3), round(c[1], 3)] for c in centroids],
                    "assignments": groups,
                    "inertia": round(inertia, 4),
                }
            )
            new_centroids = []
            for gi, members in enumerate(groups):
                if members:
                    mx = sum(pts[m][0] for m in members) / len(members)
                    my = sum(pts[m][1] for m in members) / len(members)
                    new_centroids.append((mx, my))
                else:
                    new_centroids.append(centroids[gi])
            if new_centroids == centroids:
                break
            centroids = new_centroids
        return {
            "algorithm": "kmeans",
            "title": "K-Means Centroid Convergence",
            "points": pts,
            "steps": steps,
        }

    # Default: Gradient Descent Linear Regression y = w*x + b
    xs = [1.0, 2.0, 3.0, 4.0, 5.0]
    ys = [3.1, 5.0, 7.2, 8.9, 11.1]
    w = 0.2
    b = 0.0
    lr = max(0.005, min(0.15, float(learning_rate)))
    n = float(len(xs))
    for it in range(1, min(30, max(3, int(iterations))) + 1):
        preds = [w * x + b for x in xs]
        mse = sum((p - y) ** 2 for p, y in zip(preds, ys)) / n
        dw = (2.0 / n) * sum((p - y) * x for p, y, x in zip(preds, ys, xs))
        db = (2.0 / n) * sum((p - y) for p, y in zip(preds, ys))
        steps.append(
            {
                "iteration": it,
                "weight": round(w, 4),
                "bias": round(b, 4),
                "mseLoss": round(mse, 4),
                "gradW": round(dw, 4),
            }
        )
        w -= lr * dw
        b -= lr * db
    return {
        "algorithm": "linear_regression",
        "title": "Gradient Descent Linear Regression (Target ~ y = 2x + 1)",
        "points": list(zip(xs, ys)),
        "steps": steps,
    }
