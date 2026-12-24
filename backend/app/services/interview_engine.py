from __future__ import annotations

from datetime import datetime, timezone
import hashlib
import json
import re
import uuid
from typing import Any, Dict, List, Optional, Set, Tuple

from google import genai
from google.genai import types as genai_types
from sqlalchemy import or_
from sqlalchemy.orm import Session

from ..core.database import (
    AssessmentIntegrityEventModel,
    InterviewPresentationModel,
    InterviewReportModel,
    InterviewRoundModel,
    InterviewSessionModel,
    InterviewTurnModel,
    QuestionExposureModel,
)
from .ai_tutor import resolve_gemini_api_key, resolve_gemini_model
from .battles_service import BATTLE_PROBLEMS, evaluate_sandbox_test_cases

INTERVIEWER_PERSONAS: Dict[str, Dict[str, str]] = {
    "mayura": {
        "id": "mayura",
        "name": "Aria Coordinator",
        "title": "AI Interview Coordinator (Simulation Guide)",
        "style": "Guides rounds, explains the practice process, clarifies prompts, and helps you review your performance — never represents a real employer.",
    },
    "lion": {
        "id": "lion",
        "name": "Marcus Vance",
        "title": "AI Systems & Technical Simulation Lead",
        "style": "Simulates technical depth, edge-case probing, and architecture follow-up questions for practice.",
    },
    "owl": {
        "id": "owl",
        "name": "Dr. Elena Chen",
        "title": "AI Analytical & Conceptual Simulation Lead",
        "style": "Simulates analytical reasoning, conceptual trade-offs, and diagnostic follow-up questions.",
    },
    "fox": {
        "id": "fox",
        "name": "Devon Rao",
        "title": "AI Coding & Problem-Solving Simulation Lead",
        "style": "Simulates practical coding exercises, debugging walkthroughs, and algorithmic thinking.",
    },
    "elephant": {
        "id": "elephant",
        "name": "Nadia Kapoor",
        "title": "AI Managerial & Workplace Simulation Lead",
        "style": "Simulates ownership, teamwork, communication, and workplace scenario questions.",
    },
}

ROLE_DEFINITIONS: Dict[str, Dict[str, Any]] = {
    "Software Developer": {"track": "coding", "core": ["fundamentals", "dsa", "live_coding", "project", "system_design"]},
    "Python Developer": {"track": "coding", "core": ["fundamentals", "technical", "live_coding", "sql_db", "project"]},
    "Java Developer": {"track": "coding", "core": ["fundamentals", "technical", "live_coding", "sql_db", "system_design"]},
    "Frontend Developer": {"track": "coding", "core": ["fundamentals", "technical", "live_coding", "role_practical", "project"]},
    "Backend Developer": {"track": "coding", "core": ["technical", "sql_db", "live_coding", "system_design", "scenario"]},
    "Full Stack Developer": {"track": "coding", "core": ["technical", "live_coding", "sql_db", "project", "system_design"]},
    "AI/ML Engineer": {"track": "ai", "core": ["fundamentals", "technical", "live_coding", "project", "scenario"]},
    "Generative AI Engineer": {"track": "ai", "core": ["technical", "role_practical", "live_coding", "project", "system_design"]},
    "Data Analyst": {"track": "data", "core": ["aptitude", "sql_db", "logical", "role_practical", "scenario"]},
    "Data Scientist": {"track": "data", "core": ["aptitude", "technical", "sql_db", "live_coding", "project"]},
    "Customer Experience Engineer": {"track": "non_coding_tech", "core": ["scenario", "role_practical", "technical", "behavioural", "hr"]},
    "Technical Support Engineer": {"track": "non_coding_tech", "core": ["scenario", "role_practical", "technical", "sql_db", "behavioural"]},
    "Cloud Engineer": {"track": "infra", "core": ["technical", "scenario", "system_design", "role_practical", "project"]},
    "DevOps Engineer": {"track": "infra", "core": ["technical", "scenario", "system_design", "role_practical", "project"]},
    "Cybersecurity Analyst": {"track": "security", "core": ["technical", "scenario", "role_practical", "logical", "behavioural"]},
    "Product Manager": {"track": "product", "core": ["aptitude", "scenario", "role_practical", "group_discussion", "managerial"]},
    "Business Analyst": {"track": "product", "core": ["aptitude", "logical", "sql_db", "scenario", "behavioural"]},
}

COMPANY_STYLE_NOTES: Dict[str, str] = {
    "General Tech": "Balanced industry simulation based on common public technical and behavioral patterns (not affiliated with any specific employer).",
    "Product Startup": "Fast-paced practical ownership, debugging, trade-offs, and product impact (public pattern simulation).",
    "Enterprise Engineering": "Structured rounds covering fundamentals, reliability, database integrity, and collaboration (public pattern simulation).",
    "Cloud & SaaS": "API reliability, incident triage, observability, and customer empathy (public pattern simulation).",
    "Analytics & AI": "Data interpretation, SQL/ML reasoning, evaluation rigor, and business clarity (public pattern simulation).",
}

STOPWORDS = {
    "the", "a", "an", "is", "are", "was", "were", "to", "of", "in", "on", "for", "and", "or",
    "with", "you", "your", "how", "what", "why", "when", "where", "which", "would", "could",
    "can", "do", "does", "did", "have", "has", "had", "be", "been", "this", "that", "it",
    "as", "at", "by", "from", "about", "into", "if", "then", "than", "their", "them",
}


def normalize_question_tokens(text: str) -> Set[str]:
    words = re.findall(r"[a-z0-9]+", (text or "").lower())
    return {w for w in words if len(w) > 2 and w not in STOPWORDS}


def question_fingerprint(text: str) -> str:
    tokens = sorted(normalize_question_tokens(text))
    joined = " ".join(tokens[:24]) if tokens else (text or "").strip().lower()
    return hashlib.sha256(joined.encode("utf-8")).hexdigest()[:32]


def is_question_too_similar(candidate: str, existing_questions: List[str], threshold: float = 0.52) -> bool:
    cand_fp = question_fingerprint(candidate)
    cand_tokens = normalize_question_tokens(candidate)
    for old in existing_questions:
        if question_fingerprint(old) == cand_fp:
            return True
        old_tokens = normalize_question_tokens(old)
        if not cand_tokens or not old_tokens:
            continue
        inter = len(cand_tokens & old_tokens)
        union = len(cand_tokens | old_tokens)
        if union > 0 and (inter / union) >= threshold:
            return True
    return False


def build_rounds_for_config(
    role: str,
    experience_level: str,
    include_gd: bool = True,
    include_presentation: bool = True,
) -> List[Dict[str, Any]]:
    role_meta = ROLE_DEFINITIONS.get(role, ROLE_DEFINITIONS["Software Developer"])
    track = role_meta["track"]
    lvl = (experience_level or "fresher").lower()
    base_threshold = 65.0 if lvl == "experienced" else 58.0

    rounds: List[Dict[str, Any]] = []
    if lvl in ("beginner", "fresher", "internship"):
        rounds.append(
            {
                "roundType": "aptitude",
                "interviewer": "owl",
                "title": "Aptitude & Analytical Reasoning",
                "categories": ["aptitude", "logical"],
                "passingThreshold": base_threshold,
                "maxAttempts": 2,
                "durationLimitSec": 600,
            }
        )
    rounds.append(
        {
            "roundType": "screening",
            "interviewer": "mayura",
            "title": "Application, Background & Screening",
            "categories": ["introduction", "resume"],
            "passingThreshold": 55.0,
            "maxAttempts": 2,
            "durationLimitSec": 600,
        }
    )

    if track == "coding":
        rounds.append(
            {
                "roundType": "technical_fundamentals",
                "interviewer": "owl",
                "title": "Programming Fundamentals & CS Core",
                "categories": ["fundamentals", "technical", "dsa"],
            }
        )
        rounds.append(
            {
                "roundType": "live_coding",
                "interviewer": "fox",
                "title": "Live Coding & Problem Solving",
                "categories": ["live_coding"],
            }
        )
        rounds.append(
            {
                "roundType": "project_panel",
                "interviewer": "lion",
                "title": "Projects, Databases & Architecture",
                "categories": ["project", "sql_db", "system_design" if lvl == "experienced" else "scenario"],
            }
        )
    elif track == "ai":
        rounds.append(
            {
                "roundType": "technical_fundamentals",
                "interviewer": "owl",
                "title": "AI / ML Concepts & Evaluation",
                "categories": ["technical", "fundamentals", "role_practical"],
            }
        )
        rounds.append(
            {
                "roundType": "live_coding",
                "interviewer": "fox",
                "title": "Practical Python & Algorithm Assessment",
                "categories": ["live_coding"],
            }
        )
        rounds.append(
            {
                "roundType": "project_panel",
                "interviewer": "lion",
                "title": "Applied AI Systems & Failure Modes",
                "categories": ["project", "system_design", "scenario"],
            }
        )
    elif track == "data":
        rounds.append(
            {
                "roundType": "sql_analytics",
                "interviewer": "owl",
                "title": "SQL, Data Interpretation & Logic",
                "categories": ["sql_db", "logical", "role_practical"],
            }
        )
        rounds.append(
            {
                "roundType": "practical_case",
                "interviewer": "fox",
                "title": "Dataset & Business Insight Case",
                "categories": ["role_practical", "scenario"],
            }
        )
        rounds.append(
            {
                "roundType": "project_panel",
                "interviewer": "lion",
                "title": "Analytics Projects & Metric Integrity",
                "categories": ["project", "technical"],
            }
        )
    elif track == "non_coding_tech":
        rounds.append(
            {
                "roundType": "technical_diagnostics",
                "interviewer": "owl",
                "title": "Technical Troubleshooting & Tools",
                "categories": ["technical", "sql_db"],
            }
        )
        rounds.append(
            {
                "roundType": "customer_scenarios",
                "interviewer": "lion",
                "title": "Customer Escalation & Incident Scenarios",
                "categories": ["role_practical", "scenario"],
            }
        )
        rounds.append(
            {
                "roundType": "project_panel",
                "interviewer": "fox",
                "title": "Root-Cause Analysis & Prioritization",
                "categories": ["scenario", "project"],
            }
        )
    elif track in ("infra", "security"):
        rounds.append(
            {
                "roundType": "technical_fundamentals",
                "interviewer": "lion",
                "title": "Infrastructure, Security & Reliability",
                "categories": ["technical", "role_practical"],
            }
        )
        rounds.append(
            {
                "roundType": "incident_design",
                "interviewer": "owl",
                "title": "Production Incidents & System Design",
                "categories": ["scenario", "system_design"],
            }
        )
        rounds.append(
            {
                "roundType": "project_panel",
                "interviewer": "fox",
                "title": "Hands-On Automation & Trade-Offs",
                "categories": ["project", "role_practical"],
            }
        )
    else:
        # Product / Business Analyst
        rounds.append(
            {
                "roundType": "product_analytics",
                "interviewer": "owl",
                "title": "Product Sense, Metrics & SQL Logic",
                "categories": ["role_practical", "sql_db", "logical"],
            }
        )
        rounds.append(
            {
                "roundType": "stakeholder_scenarios",
                "interviewer": "lion",
                "title": "Prioritization & Execution Scenarios",
                "categories": ["scenario", "project"],
            }
        )

    if include_gd:
        rounds.append(
            {
                "roundType": "group_discussion",
                "interviewer": "owl",
                "title": "Panel Group Discussion",
                "categories": ["group_discussion"],
                "passingThreshold": base_threshold,
                "maxAttempts": 2,
                "durationLimitSec": 720,
            }
        )

    if include_presentation:
        pres_title = (
            "Business Case Presentation & Q&A"
            if track in ("data", "product")
            else "Project Presentation & Panel Q&A"
        )
        rounds.append(
            {
                "roundType": "presentation",
                "interviewer": "lion",
                "title": pres_title,
                "categories": ["project", "presentation"],
                "passingThreshold": 60.0,
                "maxAttempts": 2,
                "durationLimitSec": 420 if lvl == "experienced" else 300,
            }
        )

    if lvl == "experienced" or track in ("product", "non_coding_tech"):
        rounds.append(
            {
                "roundType": "managerial",
                "interviewer": "elephant",
                "title": "Managerial Ownership & Decision-Making",
                "categories": ["managerial", "behavioural"],
                "passingThreshold": base_threshold,
                "maxAttempts": 2,
                "durationLimitSec": 900,
            }
        )

    rounds.append(
        {
            "roundType": "final_hr",
            "interviewer": "elephant",
            "title": "Conversational HR Interview",
            "categories": ["behavioural", "hr"],
            "passingThreshold": 58.0,
            "maxAttempts": 2,
            "durationLimitSec": 900,
        }
    )
    for r in rounds:
        r.setdefault("passingThreshold", base_threshold)
        r.setdefault("isMandatory", True)
        r.setdefault("maxAttempts", 2)
        r.setdefault("durationLimitSec", 900)
    return rounds


# Rich multi-category question bank (used as seed prompts & deterministic non-repeating fallback)
CATEGORY_QUESTION_SEEDS: Dict[str, List[Dict[str, Any]]] = {
    "aptitude": [
        {
            "q": "A service handles 240 requests per minute on average, and a sudden campaign doubles traffic for 15 minutes while each instance handles 80 req/min safely. Minimum baseline instances for peak + what buffer would you choose?",
            "why": "Checks quick quantitative capacity reasoning and operational margin thinking.",
            "competencies": ["Quantitative reasoning", "Capacity awareness"],
            "kind": "mcq",
            "options": [
                "3 instances — sufficient for average traffic only",
                "6 instances baseline for 480 req/min peak, plus +1–2 headroom instances (7–8 total)",
                "12 instances permanently regardless of autoscaling",
                "1 instance with larger heap size",
            ],
            "correctIndex": 1,
        },
        {
            "q": "In 1,000 support tickets, 60% resolve in under 2 hours, 30% take 2–12 hours, and 10% take 48 hours. Why does reporting only the arithmetic mean mislead stakeholders?",
            "why": "Tests numerical interpretation and awareness of skewed distributions.",
            "competencies": ["Data interpretation", "Analytical clarity"],
            "kind": "mcq",
            "options": [
                "The 10% tail outliers inflate the mean above what most users experience; median and P90 show the true shape",
                "Arithmetic mean cannot be computed on percentages",
                "Mean always equals the mode for ticket data",
                "Resolution time is categorical rather than numeric",
            ],
            "correctIndex": 0,
        },
        {
            "q": "Team A reduces page load time from 4.0s to 2.0s; Team B reduces checkout steps from 5 to 3. What baseline data should decide which delivered higher business value?",
            "why": "Evaluates structured analytical prioritization under ambiguity.",
            "competencies": ["Critical thinking", "Metric framing"],
            "kind": "mcq",
            "options": [
                "Whichever team touched more files in Git",
                "Conversion drop-off rate before/after each change and total traffic exposed to each funnel stage",
                "Server CPU idle percentage only",
                "Total lines of JavaScript deleted",
            ],
            "correctIndex": 1,
        },
    ],
    "logical": [
        {
            "q": "Dashboard queries slowed down 3x this morning, and a batch import ran 1 hour longer overnight. How do you distinguish correlation from the root cause?",
            "why": "Assesses logical deduction and hypothesis isolation.",
            "competencies": ["Logical reasoning", "Root-cause isolation"],
            "kind": "mcq",
            "options": [
                "Restart the dashboard immediately without checking metrics",
                "Check whether the batch job still holds locks, table bloat, or IO contention overlapping the morning query window",
                "Assume morning user count caused it without query logs",
                "Delete indexes created during the last quarter",
            ],
            "correctIndex": 1,
        },
        {
            "q": "Three services A -> B -> C each have 99% uptime in series. Without redundancy, what happens to end-to-end availability?",
            "why": "Tests probabilistic reasoning about dependent components.",
            "competencies": ["Logical modeling", "Reliability reasoning"],
            "kind": "mcq",
            "options": [
                "It multiplies (~0.99^3 = 97.03%), making end-to-end reliability lower than any single service unless B/others have failover",
                "It stays 99% automatically",
                "It averages to 99.5%",
                "End-to-end availability reaches 100% if cached once",
            ],
            "correctIndex": 0,
        },
    ],
    "introduction": [
        {
            "q": "Tell me about yourself, your core technical or analytical strengths, and the most meaningful project or experience you want us to focus on today for this {role} role.",
            "why": "Establishes background context so subsequent technical and project questions adapt to your claims.",
            "competencies": ["Self-presentation", "Role alignment", "Clarity"],
        },
        {
            "q": "Walk me through your background and what drew you specifically toward {role} work at a {company_style} pace.",
            "why": "Evaluates motivation, clarity, and preparation.",
            "competencies": ["Communication", "Career focus"],
        },
    ],
    "resume": [
        {
            "q": "Looking at the skills you highlighted ({skills}), pick one technology you feel strongest in and describe a real bug or design constraint you solved with it.",
            "why": "Verifies real hands-on depth behind listed skills rather than buzzword familiarity.",
            "competencies": ["Authenticity", "Technical ownership"],
        },
    ],
    "fundamentals": [
        {
            "q": "Explain the difference between passing a mutable object versus an immutable value to a function in your primary language, and give a bug that happens when developers overlook this.",
            "why": "Tests core memory/reference semantics that cause subtle production bugs.",
            "competencies": ["Language semantics", "Debugging awareness"],
        },
        {
            "q": "When should a program use a hash-based lookup structure versus a sorted structure or array, and what hidden cost does hashing carry?",
            "why": "Checks understanding of fundamental time/space trade-offs beyond memorized Big-O.",
            "competencies": ["Data structures", "Trade-off reasoning"],
        },
        {
            "q": "Explain how structured error handling (`try/catch` or explicit error returns) differs from letting exceptions bubble silently, and where you would log vs recover.",
            "why": "Evaluates defensive programming discipline.",
            "competencies": ["Error handling", "Reliability"],
        },
    ],
    "technical": [
        {
            "q": "Suppose an API endpoint that previously returned in 120ms suddenly starts timing out or returning 502 errors in production. Walk me through your step-by-step investigation.",
            "why": "Tests practical systems, HTTP, logging, and dependency debugging under pressure.",
            "competencies": ["Diagnostics", "HTTP/API knowledge", "Systematic debugging"],
        },
        {
            "q": "For a {role}, how do you validate untrusted user inputs safely across client, API boundary, and database layers?",
            "why": "Checks security, schema validation, and defensive engineering.",
            "competencies": ["Security hygiene", "API design"],
        },
        {
            "q": "When designing a feature that uses caching to reduce database load, what problems arise when the underlying data changes, and how do you handle stale reads?",
            "why": "Tests practical architectural reasoning on cache invalidation.",
            "competencies": ["Performance", "Data consistency"],
        },
    ],
    "dsa": [
        {
            "q": "How would you detect whether a large stream of incoming event IDs contains duplicates when memory is limited, and how would your approach change if exact accuracy is mandatory vs approximate?",
            "why": "Connects hashing/sets/bloom concepts to realistic constraints.",
            "competencies": ["Algorithmic trade-offs", "Memory constraints"],
        },
        {
            "q": "When traversing a hierarchical menu or dependency graph, why might you choose BFS over DFS, and what edge case can break a naive recursive DFS?",
            "why": "Evaluates graph/tree traversal reasoning and cycle/stack-overflow awareness.",
            "competencies": ["Graph/Tree traversal", "Edge-case thinking"],
        },
    ],
    "sql_db": [
        {
            "q": "You have `users(id, name)` and `orders(id, user_id, amount, created_at)`. How would you write a query showing every user including those with zero orders, and why can putting a filter on `orders` inside `WHERE` accidentally break a `LEFT JOIN`?",
            "why": "Tests genuine SQL join semantics rather than rote syntax.",
            "competencies": ["SQL joins", "Null/edge-case accuracy"],
        },
        {
            "q": "A reporting query filtering by `(status, created_at)` is scanning millions of rows slowly. How would you inspect its execution plan and choose an index without hurting writes unnecessarily?",
            "why": "Assesses practical database indexing and query optimization.",
            "competencies": ["Indexing", "Query optimization"],
        },
    ],
    "project": [
        {
            "q": "Pick your strongest project: what problem did it solve, what specific part did you personally build end-to-end, and what happened when something failed or behaved unexpectedly?",
            "why": "Separates personal engineering contribution from team/tutorial boilerplate.",
            "competencies": ["Ownership", "Architecture clarity", "Failure handling"],
        },
        {
            "q": "Think of a technology choice you made in a recent project. Why did you choose it over an alternative, and what would you redesign if user traffic grew 20x?",
            "why": "Evaluates engineering judgment, trade-offs, and iterative reflection.",
            "competencies": ["Technology judgment", "Scalability mindset"],
        },
    ],
    "scenario": [
        {
            "q": "You are 2 hours from a release deadline and discover a reproducible bug affecting roughly 5% of users on a secondary workflow. Fix vs ship vs rollback — how do you decide and communicate?",
            "why": "Tests risk assessment, ownership, and stakeholder communication.",
            "competencies": ["Judgment under pressure", "Incident communication"],
        },
        {
            "q": "A user or teammate reports 'the app feels slow today', with no error message or screenshot. What clarifying checks do you run first to turn a vague report into an actionable diagnosis?",
            "why": "Assesses structured triage and investigative questioning.",
            "competencies": ["Triage", "Clarification", "Practical problem-solving"],
        },
    ],
    "role_practical": [
        {
            "q": "Walk through a realistic {role} scenario: a high-priority workflow is failing intermittently in production while staging looks healthy. What environment differences and telemetry signals do you check first?",
            "why": "Tests real-world environment parity and role-specific troubleshooting.",
            "competencies": ["Role execution", "Production readiness"],
        },
        {
            "q": "For a {role}, describe how you verify that a fix or new insight actually solved the root issue without introducing regressions elsewhere.",
            "why": "Checks verification discipline and quality mindset.",
            "competencies": ["Verification", "Quality assurance"],
        },
    ],
    "system_design": [
        {
            "q": "Design a notification and activity feed service supporting Web, Desktop, and Mobile clients with offline catch-up. How do you model storage, idempotent delivery, and rate spikes?",
            "why": "Evaluates multi-client architecture, persistence, and failure resilience.",
            "competencies": ["System design", "Sync & reliability", "API contracts"],
        },
    ],
    "group_discussion": [
        {
            "q": "Group Discussion Topic: 'Should engineering teams adopt AI coding assistants aggressively across production codebases, or enforce strict human-verified gates first?' Share your opening stance with concrete reasoning.",
            "why": "Evaluates structured persuasion, balanced risk thinking, and collaborative communication.",
            "competencies": ["Critical reasoning", "Balanced perspective", "Communication"],
        },
    ],
    "behavioural": [
        {
            "q": "Tell me about a time you disagreed with a teammate or received critical feedback on your work. How did you respond, and what changed afterward?",
            "why": "Assesses emotional maturity, coachability, and conflict resolution.",
            "competencies": ["Collaboration", "Coachability", "Conflict resolution"],
        },
        {
            "q": "Describe a mistake or missed deadline you owned. How did you communicate it and prevent it from recurring?",
            "why": "Evaluates accountability and learning from failure.",
            "competencies": ["Accountability", "Self-reflection"],
        },
    ],
    "managerial": [
        {
            "q": "You have three urgent requests: a security patch, an angry key customer bug, and a planned roadmap milestone. Walk through how you prioritize, delegate or sequence, and align expectations.",
            "why": "Tests managerial triage, ownership, and stakeholder clarity.",
            "competencies": ["Prioritization", "Ownership", "Leadership"],
        },
    ],
    "hr": [
        {
            "q": "Why does this {role} path align with your next 1–2 years of growth, and what environment helps you do your sharpest work?",
            "why": "Checks role alignment, self-awareness, and mutual fit.",
            "competencies": ["Role fit", "Career clarity"],
        },
        {
            "q": "Imagine we are 90 days into your onboarding in this {role} role — what concrete outcomes would make you feel proud of your ramp-up?",
            "why": "Evaluates initiative, goal orientation, and realistic expectations.",
            "competencies": ["Initiative", "Goal clarity"],
        },
    ],
}

ROLE_PRACTICAL_OVERRIDES: Dict[str, List[Dict[str, Any]]] = {
    "Customer Experience Engineer": [
        {
            "q": "An enterprise customer writes in frustrated because their scheduled sync failed right before a board demo, and they blame your platform. How do you de-escalate, investigate the failure, and restore trust?",
            "why": "Directly tests customer empathy, technical triage, and calm communication.",
            "competencies": ["Customer empathy", "Incident triage", "Clear communication"],
        },
        {
            "q": "A customer keeps hitting a 403/CORS error integrating your API into their frontend. How do you diagnose whether it is their browser origin config, auth header, or your server policy, and explain the fix clearly?",
            "why": "Checks practical web/API debugging paired with non-condescending customer explanation.",
            "competencies": ["API troubleshooting", "Customer-facing clarity"],
        },
    ],
    "Technical Support Engineer": [
        {
            "q": "A customer reports intermittent 504 timeouts on a single endpoint during peak morning hours, while health checks stay green. What logs, headers, database timings, and payload patterns do you collect first?",
            "why": "Tests real production support diagnostics and evidence gathering.",
            "competencies": ["Log analysis", "Timeout triage", "Reproducibility"],
        },
    ],
    "Data Analyst": [
        {
            "q": "Weekly active users jumped 18% this week, yet completed conversions dropped 9%. Walk through how you segment the funnel data to explain what actually happened.",
            "why": "Tests metric decomposition, cohort thinking, and business insight.",
            "competencies": ["Funnel analysis", "Segmentation", "Business insight"],
        },
    ],
    "Generative AI Engineer": [
        {
            "q": "Your RAG assistant answers accurately 80% of the time, but on unfamiliar internal questions it confidently fabricates policy clauses. How do you redesign retrieval, prompting, abstention, and automated evaluation?",
            "why": "Evaluates real GenAI engineering: RAG grounding, evals, and hallucination mitigation.",
            "competencies": ["RAG architecture", "Hallucination control", "LLM evaluation"],
        },
    ],
    "Frontend Developer": [
        {
            "q": "Users on 360px portrait mobile report horizontal scrolling and clipped modals on a dashboard that looked fine on your 1440px laptop. How do you diagnose and fix responsive layout and WebView keyboard issues?",
            "why": "Checks CSS layout debugging, viewport units, and mobile ergonomics.",
            "competencies": ["Responsive CSS", "Cross-device debugging", "Accessibility"],
        },
    ],
    "Backend Developer": [
        {
            "q": "A payment or submission endpoint was accidentally called twice by a retrying mobile client, creating duplicate records. How do you redesign the API and database schema to make it safely idempotent?",
            "why": "Tests real backend engineering: idempotency keys, transactions, and unique constraints.",
            "competencies": ["Idempotency", "Transactions", "API resilience"],
        },
    ],
}


def _extract_candidate_signals(answer: str) -> Dict[str, Any]:
    text = (answer or "").strip()
    lower = text.lower()
    words = re.findall(r"[a-z0-9_+#.-]+", lower)
    tech_terms = [
        t for t in (
            "python", "java", "javascript", "typescript", "c++", "react", "fastapi", "django", "flask",
            "node", "sql", "postgres", "postgresql", "sqlite", "mysql", "redis", "docker", "kubernetes",
            "aws", "gcp", "azure", "rag", "embedding", "llm", "gemini", "pytorch", "tensorflow",
            "index", "transaction", "acid", "cache", "timeout", "log", "logs", "502", "504", "403",
            "401", "cors", "idempotent", "retry", "queue", "async", "oauth", "hash", "pbkdf2",
            "test", "unit", "benchmark", "latency", "throughput", "cohort", "precision", "recall",
        )
        if t in words or (len(t) > 3 and t in lower)
    ]
    has_reasoning = any(k in lower for k in ("because", "since", "therefore", "tradeoff", "trade-off", "instead", "so that", "otherwise", "measure", "verify"))
    has_metrics = bool(re.search(r"\b\d+(\.\d+)?\s*(%|ms|s|x|kb|mb|gb|req|users|rows|hours|min)\b", lower))
    has_error_handling = any(k in lower for k in ("error", "exception", "fail", "fallback", "timeout", "retry", "log", "rollback", "validate"))
    return {
        "wordCount": len(words),
        "techTerms": tech_terms,
        "hasReasoning": has_reasoning,
        "hasMetrics": has_metrics,
        "hasErrorHandling": has_error_handling,
        "isVeryShort": len(words) < 14,
    }


def _deterministic_evaluate_and_followup(
    *,
    role: str,
    experience_level: str,
    difficulty: str,
    category: str,
    question_text: str,
    candidate_answer: str,
    existing_questions: List[str],
    code_eval: Optional[Dict[str, Any]] = None,
) -> Tuple[Dict[str, Any], Optional[Dict[str, Any]]]:
    sig = _extract_candidate_signals(candidate_answer)
    wc = sig["wordCount"]

    # Transparent multi-criteria scoring
    clarity = min(92, 42 + min(30, wc) + (12 if sig["hasReasoning"] else 0))
    reasoning = min(94, 38 + (24 if sig["hasReasoning"] else 8) + min(18, wc // 2) + (10 if sig["hasMetrics"] else 0))
    practical = min(94, 40 + (18 if sig["hasErrorHandling"] else 4) + min(20, len(sig["techTerms"]) * 7) + (10 if sig["hasMetrics"] else 0))
    tech_acc = min(95, 42 + min(26, len(sig["techTerms"]) * 8) + (14 if sig["hasReasoning"] else 0) + (8 if wc >= 25 else 0))

    if code_eval is not None:
        total = max(1, code_eval.get("totalCount", 0))
        passed = code_eval.get("passedCount", 0)
        code_ratio = passed / total if code_eval.get("totalCount") else (1.0 if code_eval.get("success") else 0.0)
        tech_acc = round(tech_acc * 0.4 + (code_ratio * 95) * 0.6)
        practical = round(practical * 0.45 + (code_ratio * 95) * 0.55)

    if wc < 5:
        tech_acc = min(tech_acc, 28)
        reasoning = min(reasoning, 25)
        clarity = min(clarity, 30)
        practical = min(practical, 25)

    overall = round((tech_acc + reasoning + clarity + practical) / 4, 1)

    strengths: List[str] = []
    gaps: List[str] = []
    if sig["techTerms"]:
        strengths.append(f"Referenced concrete concepts/tools ({', '.join(sig['techTerms'][:4])}).")
    if sig["hasReasoning"]:
        strengths.append("Explained cause-and-effect or trade-offs rather than only naming keywords.")
    if sig["hasErrorHandling"]:
        strengths.append("Considered failure modes, validation, or diagnostics.")
    if sig["hasMetrics"]:
        strengths.append("Included concrete numbers or measurable constraints.")

    if sig["isVeryShort"]:
        gaps.append("Response was brief; expand with concrete steps, reasoning, and an example.")
    if not sig["hasReasoning"]:
        gaps.append("Explain *why* you chose that approach and what trade-offs or alternatives exist.")
    if not sig["hasErrorHandling"] and category in ("technical", "project", "scenario", "role_practical", "system_design"):
        gaps.append("Address edge cases, failure recovery, logging, or validation.")
    if code_eval is not None and code_eval.get("passedCount", 0) < code_eval.get("totalCount", 0):
        gaps.append(f"Code passed {code_eval.get('passedCount', 0)}/{code_eval.get('totalCount', 0)} test cases; trace failing inputs.")

    # Adaptive Follow-up Generation strictly conditioned on the candidate's actual answer
    followup_candidates: List[Dict[str, Any]] = []
    terms = sig["techTerms"]
    lower_ans = candidate_answer.lower()

    if "python" in terms:
        followup_candidates.extend([
            {
                "q": "You mentioned Python — why was Python the right fit over alternatives there, which specific libraries or built-in structures did you rely on, and how did you handle runtime exceptions or input validation?",
                "why": "Probes whether 'Python' was a reasoned engineering choice with real implementation ownership.",
                "competencies": ["Python depth", "Error handling", "Trade-offs"],
                "move": "probe_deeper",
            },
            {
                "q": "In that Python implementation, what bottleneck or subtle edge case (such as mutable defaults, memory growth, or blocking I/O) could appear at 10x input size, and how would you mitigate it?",
                "why": "Tests scaling and Python internals awareness based on your answer.",
                "competencies": ["Performance", "Edge-case thinking"],
                "move": "escalate_difficulty" if overall >= 68 else "probe_deeper",
            },
        ])
    if any(t in terms for t in ("sql", "postgres", "postgresql", "sqlite", "mysql", "index")):
        followup_candidates.append({
            "q": "You referenced SQL/database work — how would you inspect why a query slowed down as table size grew, and what trade-off would you weigh before adding an index or changing transaction isolation?",
            "why": "Follows up directly on your database claim to check execution-plan and concurrency depth.",
            "competencies": ["Query plans", "Indexing trade-offs"],
            "move": "probe_deeper",
        })
    if any(t in terms for t in ("react", "frontend", "css", "javascript", "typescript")):
        followup_candidates.append({
            "q": "Following up on your frontend/JS experience: how do you prevent stale state, unnecessary re-renders, or layout overflow when moving between desktop and narrow mobile screens?",
            "why": "Connects your mentioned stack to real browser and state edge cases.",
            "competencies": ["State correctness", "Responsive UI"],
            "move": "probe_deeper",
        })
    if any(t in terms for t in ("rag", "llm", "embedding", "gemini", "ai")):
        followup_candidates.append({
            "q": "You brought up AI/LLM concepts — if retrieved context is missing or contradictory, how do you detect unsupported claims automatically and prevent the model from guessing?",
            "why": "Tests practical grounding and evaluation rigor on your claimed AI stack.",
            "competencies": ["Faithfulness", "Evaluation"],
            "move": "escalate_difficulty",
        })
    if "restart" in lower_ans or ("api" in lower_ans and not sig["hasErrorHandling"]):
        followup_candidates.append({
            "q": "Restarting or retrying can mask symptoms briefly — before restarting, which HTTP status codes, server logs, upstream timeouts, or dependency checks would tell you *why* the API stopped responding?",
            "why": "Addresses missing diagnostic rigor in your incident answer.",
            "competencies": ["Root-cause diagnostics", "Observability"],
            "move": "clarify_gap",
        })
    if not followup_candidates:
        if overall < 58:
            followup_candidates.append({
                "q": f"Let's unpack that further for a {role}: what concrete first diagnostic step or assumption check would you perform, and how would you verify your fix worked?",
                "why": "Gives a structured opportunity to clarify reasoning and practical verification.",
                "competencies": ["Clarity", "Verification"],
                "move": "clarify_gap",
            })
        elif overall >= 72:
            followup_candidates.append({
                "q": f"Solid reasoning. Raising the bar for a {experience_level} {role}: if traffic tripled or a key downstream dependency began failing intermittently under that design, what breaks first and how do you contain blast radius?",
                "why": "Escalates difficulty after a strong answer to test resilience and trade-offs.",
                "competencies": ["Resilience", "Systems thinking"],
                "move": "escalate_difficulty",
            })
        else:
            followup_candidates.append({
                "q": "Good start. What specific alternative approach did you rule out there, and what concrete metric or test case proves your choice holds up on edge cases?",
                "why": "Pushes beyond surface explanation into alternatives and verification.",
                "competencies": ["Trade-off analysis", "Testing rigor"],
                "move": "probe_deeper",
            })

    picked_followup = None
    for cand in followup_candidates:
        if not is_question_too_similar(cand["q"], existing_questions):
            picked_followup = cand
            break

    evaluation = {
        "overallScore": overall,
        "criteria": {
            "technicalAccuracy": tech_acc,
            "reasoning": reasoning,
            "clarity": clarity,
            "practicalUnderstanding": practical,
        },
        "strengths": strengths or ["Attempted the question directly."],
        "gaps": gaps or ["Good coverage; continue backing points with measurable outcomes."],
        "adaptiveMove": picked_followup["move"] if picked_followup else "advance_topic",
        "summary": (
            "Strong, well-reasoned response."
            if overall >= 75
            else "Solid foundation with room for deeper trade-offs or error handling."
            if overall >= 58
            else "Needs sharper specifics, reasoning, and verification details."
        ),
        "aiProvider": "adaptive-engine",
    }
    return evaluation, picked_followup


def _try_gemini_adaptive_turn(
    *,
    role: str,
    company_style: str,
    experience_level: str,
    category: str,
    question_text: str,
    candidate_answer: str,
    existing_questions: List[str],
) -> Optional[Tuple[Dict[str, Any], Optional[Dict[str, Any]]]]:
    api_key = resolve_gemini_api_key()
    if not api_key:
        return None
    try:
        client = genai.Client(api_key=api_key)
        model_name = resolve_gemini_model()
        avoid_list = "\n".join(f"- {q}" for q in existing_questions[-18:])
        prompt = (
            f"You are an expert AI interviewer evaluating a {experience_level} candidate for {role} ({company_style}).\n"
            f"Current category: {category}\n"
            f"Question asked: {question_text}\n"
            f"Candidate answer: {candidate_answer}\n\n"
            "Tasks:\n"
            "1. Score 0-100 on technicalAccuracy, reasoning, clarity, practicalUnderstanding, and compute overallScore.\n"
            "2. List 1-3 concrete strengths and 1-3 specific gaps based strictly on what they actually wrote.\n"
            "3. Generate ONE adaptive follow-up question that reacts directly to their answer "
            "(if brief/vague -> probe specifics; if incomplete -> ask about missing diagnostics/edge cases; if strong -> raise difficulty).\n"
            "4. NEVER repeat or closely paraphrase any question below:\n"
            f"{avoid_list}\n\n"
            'Respond strictly as JSON with keys: overallScore, criteria {technicalAccuracy, reasoning, clarity, practicalUnderstanding}, '
            'strengths (string[]), gaps (string[]), adaptiveMove (probe_deeper|clarify_gap|escalate_difficulty), summary (string), '
            'followupQuestion (string), whyAsked (string), competencies (string[]).'
        )
        resp = client.models.generate_content(
            model=model_name,
            contents=prompt,
            config=genai_types.GenerateContentConfig(
                temperature=0.45,
                response_mime_type="application/json",
            ),
        )
        data = json.loads((resp.text or "").strip())
        fq = (data.get("followupQuestion") or "").strip()
        if not fq or is_question_too_similar(fq, existing_questions):
            return None
        crit = data.get("criteria") or {}
        evaluation = {
            "overallScore": round(float(data.get("overallScore", 68)), 1),
            "criteria": {
                "technicalAccuracy": int(crit.get("technicalAccuracy", 68)),
                "reasoning": int(crit.get("reasoning", 68)),
                "clarity": int(crit.get("clarity", 70)),
                "practicalUnderstanding": int(crit.get("practicalUnderstanding", 66)),
            },
            "strengths": list(data.get("strengths") or [])[:4],
            "gaps": list(data.get("gaps") or [])[:4],
            "adaptiveMove": data.get("adaptiveMove", "probe_deeper"),
            "summary": str(data.get("summary") or "Evaluated against role rubric."),
            "aiProvider": f"gemini:{model_name}",
        }
        followup = {
            "q": fq,
            "why": str(data.get("whyAsked") or "Adaptive follow-up probing depth and practical reasoning."),
            "competencies": list(data.get("competencies") or ["Depth", "Reasoning"])[:4],
            "move": evaluation["adaptiveMove"],
        }
        return evaluation, followup
    except Exception:
        return None


def pick_unique_question_for_category(
    *,
    role: str,
    company_style: str,
    experience_level: str,
    category: str,
    skills: List[str],
    existing_questions: List[str],
    job_description: str = "",
) -> Dict[str, Any]:
    pool: List[Dict[str, Any]] = []
    if category == "role_practical" and role in ROLE_PRACTICAL_OVERRIDES:
        pool.extend(ROLE_PRACTICAL_OVERRIDES[role])
    pool.extend(CATEGORY_QUESTION_SEEDS.get(category, CATEGORY_QUESTION_SEEDS["technical"]))

    skills_label = ", ".join(skills[:5]) if skills else role
    for item in pool:
        rendered = item["q"].format(
            role=role,
            company_style=company_style,
            experience_level=experience_level,
            skills=skills_label,
        )
        if not is_question_too_similar(rendered, existing_questions):
            return {
                "question": rendered,
                "whyAsked": item["why"],
                "competencies": item["competencies"],
                "category": category,
                "questionKind": item.get("kind", "open"),
                "mcqOptions": item.get("options", []),
                "mcqCorrectIndex": item.get("correctIndex"),
            }

    # Dynamic unseen synthesis when seed variants were already seen in history
    salt_idx = len(existing_questions) + 1
    if category in ("aptitude", "logical"):
        base_rpm = 120 + (salt_idx % 5) * 60
        peak_rpm = base_rpm * 2
        per_worker = 60
        exact_needed = peak_rpm // per_worker
        wrong_low = max(1, base_rpm // per_worker)
        wrong_high = exact_needed * 3
        return {
            "question": (
                f"[Aptitude #{salt_idx}] A {role} service averages {base_rpm} req/min and spikes 2x during campaigns "
                f"({peak_rpm} req/min peak). If each worker handles {per_worker} req/min safely, what capacity plan fits best?"
            ),
            "whyAsked": "Synthesizes a fresh unseen quantitative capacity estimation problem.",
            "competencies": ["Quantitative reasoning", "Capacity awareness"],
            "category": category,
            "questionKind": "mcq",
            "mcqOptions": [
                f"{wrong_low} workers (average traffic only)",
                f"{exact_needed} workers baseline + 1–2 headroom workers ({exact_needed + 1}–{exact_needed + 2} total)",
                f"{wrong_high} workers statically with zero autoscaling",
                "1 worker regardless of throughput",
            ],
            "mcqCorrectIndex": 1,
        }

    focus_hint = ""
    if job_description.strip():
        jd_tokens = sorted(normalize_question_tokens(job_description))[:4]
        if jd_tokens:
            focus_hint = f" focusing on {', '.join(jd_tokens)}"
    synthesized = (
        f"[Scenario #{salt_idx}] As a {experience_level} {role}{focus_hint}, imagine a critical workflow degrades silently "
        f"without throwing a visible crash. How do you detect it early, isolate the cause across layers, and prove your fix holds?"
    )
    return {
        "question": synthesized,
        "whyAsked": "Tests unfamiliar scenario reasoning and end-to-end verification without memorized prompts.",
        "competencies": ["Unfamiliar problem-solving", "Observability", "Verification"],
        "category": category,
        "questionKind": "open",
        "mcqOptions": [],
        "mcqCorrectIndex": None,
    }


def evaluate_mcq_turn(
    *,
    options: List[str],
    correct_index: int,
    selected_index: int,
    reasoning_note: str,
) -> Dict[str, Any]:
    is_correct = 0 <= selected_index < len(options) and selected_index == correct_index
    sig = _extract_candidate_signals(reasoning_note)
    base_score = 84.0 if is_correct else 34.0
    if sig["wordCount"] >= 8 and sig["hasReasoning"]:
        base_score = min(98.0, base_score + 10.0)
    correct_label = options[correct_index] if 0 <= correct_index < len(options) else "Expected option"
    selected_label = options[selected_index] if 0 <= selected_index < len(options) else "No option selected"
    return {
        "overallScore": round(base_score, 1),
        "criteria": {
            "technicalAccuracy": int(90 if is_correct else 32),
            "reasoning": int(86 if (is_correct or sig["hasReasoning"]) else 42),
            "clarity": int(84 if is_correct else 58),
            "practicalUnderstanding": int(85 if is_correct else 38),
        },
        "strengths": (
            [f"Selected the accurate choice: '{selected_label}'."]
            if is_correct
            else (["Included brief reasoning with your selection."] if sig["wordCount"] >= 6 else ["Attempted the assessment promptly."])
        ),
        "gaps": (
            []
            if is_correct
            else [f"Selected '{selected_label}', whereas the stronger principle is: '{correct_label}'."]
        ),
        "adaptiveMove": "escalate_difficulty" if is_correct else "clarify_gap",
        "summary": "Accurate assessment answer." if is_correct else f"Incorrect choice — review why '{correct_label}' fits best.",
        "mcqCorrect": is_correct,
        "mcqSelectedIndex": selected_index,
        "mcqCorrectIndex": correct_index,
        "aiProvider": "adaptive-engine",
    }


def generate_interviewer_clarification(
    *,
    role: str,
    persona_name: str,
    question_text: str,
    why_asked: str,
    intent: str,
    candidate_utterance: str,
) -> Dict[str, Any]:
    """Respond naturally when a candidate interrupts, asks to repeat, or requests clarification."""
    if intent == "repeat":
        reply = f"Of course — let me repeat that clearly: {question_text}"
        return {"reply": reply, "aiProvider": "adaptive-engine"}

    api_key = resolve_gemini_api_key()
    if api_key and candidate_utterance.strip():
        try:
            client = genai.Client(api_key=api_key)
            model_name = resolve_gemini_model()
            prompt = (
                f"You are {persona_name}, a realistic professional AI interviewer for {role}. "
                f"You asked the candidate: \"{question_text}\".\n"
                f"The candidate interrupted to ask/clarify: \"{candidate_utterance}\".\n"
                "Respond concisely in 2-3 natural sentences clarifying scope without giving away the solution, "
                "then invite them to proceed when ready."
            )
            resp = client.models.generate_content(model=model_name, contents=prompt)
            txt = (resp.text or "").strip()
            if txt:
                return {"reply": txt, "aiProvider": f"gemini:{model_name}"}
        except Exception:
            pass

    lower = candidate_utterance.lower()
    if any(k in lower for k in ("example", "hint", "context", "scale", "constraint")):
        reply = (
            f"Sure — to clarify the scope without giving away the answer: focus on realistic production constraints "
            f"(data volume, failure edge cases, and verification). Specifically: {why_asked or 'walk through your reasoning step by step.'}"
        )
    else:
        reply = (
            f"Good question — in short, I'm assessing: {why_asked or 'how you structure trade-offs and validate your answer.'} "
            "Feel free to state any reasonable assumptions aloud and continue."
        )
    return {"reply": reply, "aiProvider": "adaptive-engine"}


def record_question_exposure(
    db: Session,
    user_id: Optional[str],
    role: str,
    category: str,
    question_text: str,
) -> None:
    if not user_id or not question_text.strip():
        return
    fp = question_fingerprint(question_text)
    exists = (
        db.query(QuestionExposureModel.id)
        .filter(QuestionExposureModel.user_id == user_id, QuestionExposureModel.question_fingerprint == fp)
        .first()
    )
    if exists:
        return
    db.add(
        QuestionExposureModel(
            id=f"qexp_{uuid.uuid4().hex[:12]}",
            user_id=user_id,
            category=category,
            role=role,
            question_fingerprint=fp,
            question_text=question_text,
        )
    )


def get_user_historical_questions(db: Session, user_id: Optional[str], session_id: str, limit: int = 120) -> List[str]:
    seen: List[str] = []
    if user_id:
        exp_rows = (
            db.query(QuestionExposureModel.question_text)
            .filter(QuestionExposureModel.user_id == user_id)
            .order_by(QuestionExposureModel.created_at.desc())
            .limit(limit)
            .all()
        )
        seen.extend(r[0] for r in exp_rows if r[0])

    q = db.query(InterviewTurnModel.question_text)
    if user_id:
        q = q.filter(InterviewTurnModel.user_id == user_id)
    else:
        q = q.filter(InterviewTurnModel.session_id == session_id)
    rows = q.order_by(InterviewTurnModel.created_at.desc()).limit(limit).all()
    for r in rows:
        if r[0] and r[0] not in seen:
            seen.append(r[0])
    return seen


def generate_group_discussion_responses(
    topic: str,
    user_message: str,
    existing_turns: List[Dict[str, Any]],
) -> Dict[str, Any]:
    sig = _extract_candidate_signals(user_message)
    words = re.findall(r"[A-Za-z0-9']+", user_message or "")
    unique_ratio = len({w.lower() for w in words}) / max(1, len(words))
    is_spam = len(words) > 12 and unique_ratio < 0.35

    if len(words) < 8 or is_spam:
        owl_reply = (
            "Moderator note (AI Practice): Please share a concise, reasoned point addressing the group discussion topic "
            "directly rather than repeating words or filler."
        )
        return {
            "panelTurns": [{"speaker": "owl", "speakerName": "Owl (Moderator · AI Practice)", "message": owl_reply}],
            "evaluation": {
                "overallScore": 36.0,
                "criteria": {"technicalAccuracy": 35, "reasoning": 32, "clarity": 38, "practicalUnderstanding": 35},
                "strengths": [],
                "gaps": ["Present a focused argument with reasoning, respect previous viewpoints, or synthesize a trade-off."],
                "summary": "Group discussion contribution was too brief or repetitive to satisfy constructive participation criteria.",
                "aiProvider": "adaptive-engine",
            },
        }

    api_key = resolve_gemini_api_key()
    if api_key:
        try:
            client = genai.Client(api_key=api_key)
            model_name = resolve_gemini_model()
            prior = "\n".join(f"{t.get('speakerName', 'Panelist')}: {t.get('message', '')}" for t in existing_turns[-4:])
            prompt = (
                f"You are simulating a realistic Group Discussion PRACTICE session (never pretend panelists are real humans).\n"
                f"Topic: {topic}\n"
                f"Previous turns:\n{prior}\n\n"
                f"Candidate just said: \"{user_message}\"\n\n"
                "Generate 2-3 natural, realistic responses from distinct AI Practice Panelists "
                "('Owl (Analytical · AI Practice)', 'Fox (Engineering · AI Practice)', 'Elephant (Moderator · AI Practice)') "
                "where at least one builds on or constructively challenges a specific phrase from the candidate, "
                "and return an objective evaluation JSON.\n"
                "Strict JSON: {\"panelTurns\":[{\"speaker\":\"owl\",\"speakerName\":\"...\",\"message\":\"...\"}],\"evaluation\":{\"overallScore\":0-100,\"criteria\":{\"technicalAccuracy\":0-100,\"reasoning\":0-100,\"clarity\":0-100,\"practicalUnderstanding\":0-100},\"strengths\":[\"...\"],\"gaps\":[\"...\"],\"summary\":\"...\"}}"
            )
            resp = client.models.generate_content(model=model_name, contents=prompt)
            raw = (resp.text or "").strip().strip("`")
            if raw.lower().startswith("json"):
                raw = raw[4:].strip()
            parsed = json.loads(raw)
            if isinstance(parsed.get("panelTurns"), list) and parsed.get("evaluation"):
                ev = parsed["evaluation"]
                ev["aiProvider"] = f"gemini:{model_name}"
                return {"panelTurns": parsed["panelTurns"][:3], "evaluation": ev}
        except Exception:
            pass

    lower = user_message.lower()
    mentions_risk = any(k in lower for k in ("test", "review", "security", "bug", "hallucinat", "risk", "verify", "quality"))
    mentions_speed = any(k in lower for k in ("fast", "speed", "productiv", "boilerplate", "ship", "automate", "scale"))

    owl_reply = (
        "Building on your caution about verification: unreviewed assumptions in auth, SQL, or concurrency paths "
        "compound debt rapidly unless automated regression suites catch them."
        if mentions_risk
        else "Looking closely at the reasoning gap in what was just raised: speed only improves outcomes when correctness is measurable. What concrete verification gate keeps defects bounded?"
    )
    fox_reply = (
        "Taking the opposing trade-off: deterministic scaffolding and fast iteration let small teams ship and test earlier, provided engineers own every line."
        if mentions_speed
        else "Adding an engineering angle: automating repetitive scaffolding frees time for harder system boundaries, as long as code review stays strict."
    )
    elephant_reply = (
        "Moderator check-in: we have heard both velocity and risk perspectives. How would you summarize a balanced team standard everyone can follow?"
    )

    score = min(92, 48 + min(20, sig["wordCount"] // 2) + (14 if sig["hasReasoning"] else 4) + (10 if (mentions_risk or mentions_speed) else 2))
    return {
        "panelTurns": [
            {"speaker": "owl", "speakerName": "Owl (Analytical · AI Practice)", "message": owl_reply},
            {"speaker": "fox", "speakerName": "Fox (Engineering · AI Practice)", "message": fox_reply},
            {"speaker": "elephant", "speakerName": "Elephant (Moderator · AI Practice)", "message": elephant_reply},
        ],
        "evaluation": {
            "overallScore": float(score),
            "criteria": {
                "technicalAccuracy": score,
                "reasoning": min(95, score + (5 if sig["hasReasoning"] else -4)),
                "clarity": min(95, 55 + min(30, int(unique_ratio * 40))),
                "practicalUnderstanding": score,
            },
            "strengths": ["Responded constructively to the group discussion prompt."],
            "gaps": [] if sig["hasReasoning"] else ["Support your stance with a concrete trade-off or team example."],
            "summary": "Evaluated reasoning quality, listening relevance, and clarity in Group Discussion (AI Practice).",
            "aiProvider": "adaptive-engine",
        },
    }


def compile_interview_report(db: Session, interview: InterviewSessionModel) -> InterviewReportModel:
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

    completed_scores = [r.score for r in rounds if r.status in ("passed", "failed") and r.score > 0]
    if not completed_scores:
        turn_scores = [t.score for t in turns if t.score > 0]
        overall = round(sum(turn_scores) / len(turn_scores), 1) if turn_scores else 0.0
    else:
        overall = round(sum(completed_scores) / len(completed_scores), 1)

    pass_threshold = 65.0 if (interview.experience_level or "").lower() == "experienced" else 58.0
    mandatory_incomplete = any(
        (r.is_mandatory if r.is_mandatory is not None else True) and r.status in ("locked", "active", "failed")
        for r in rounds
    )
    passed = overall >= pass_threshold and not mandatory_incomplete and all(r.status != "failed" for r in rounds)

    integrity_events = (
        db.query(AssessmentIntegrityEventModel)
        .filter(AssessmentIntegrityEventModel.interview_id == interview.id)
        .order_by(AssessmentIntegrityEventModel.created_at.asc())
        .all()
    )
    presentations = (
        db.query(InterviewPresentationModel)
        .filter(InterviewPresentationModel.interview_id == interview.id)
        .all()
    )

    strengths: List[str] = []
    weaknesses: List[str] = []
    comm_notes: List[str] = []
    for t in turns:
        ev = json.loads(t.evaluation_json or "{}")
        for s in ev.get("strengths", []):
            if s not in strengths:
                strengths.append(s)
        for g in ev.get("gaps", []):
            if g not in weaknesses:
                weaknesses.append(g)
        crit = ev.get("criteria") or {}
        if crit.get("clarity", 100) < 60:
            comm_notes.append("Structure answers with Context -> Action -> Result and explicit reasoning.")

    recommended_roadmaps = ["dsa", "python", "sql"]
    role_lower = interview.role.lower()
    if "frontend" in role_lower:
        recommended_roadmaps = ["javascript", "web-dev", "dsa"]
    elif "backend" in role_lower:
        recommended_roadmaps = ["backend-dev", "sql", "dbms"]
    elif "ai" in role_lower or "ml" in role_lower or "gen" in role_lower:
        recommended_roadmaps = ["genai", "ml", "ai"]
    elif "data" in role_lower:
        recommended_roadmaps = ["sql", "dbms", "python"]
    elif "customer" in role_lower or "support" in role_lower:
        recommended_roadmaps = ["backend-dev", "sql", "web-dev"]

    report_data = {
        "interviewId": interview.id,
        "mode": interview.mode,
        "role": interview.role,
        "companyStyle": interview.company_style,
        "domain": interview.domain,
        "experienceLevel": interview.experience_level,
        "difficulty": interview.difficulty,
        "strictMode": bool(interview.strict_mode),
        "stageFearPractice": bool(interview.stage_fear_practice),
        "selectionStatus": (
            "practice_completed"
            if interview.stage_fear_practice
            else ("passed_all_stages" if passed else "needs_improvement")
        ),
        "overallScore": overall,
        "passed": passed,
        "disclaimer": (
            "Practice Simulation Notice: All interviewers in AI Practice Mode are AI personas and scores are practice "
            "assessments designed to improve readiness — not official employer decisions or job offers."
        ),
        "rounds": [
            {
                "id": r.id,
                "roundIndex": r.round_index,
                "title": r.title,
                "roundType": r.round_type,
                "interviewer": INTERVIEWER_PERSONAS.get(r.interviewer_animal, INTERVIEWER_PERSONAS["mayura"]),
                "status": r.status,
                "score": round(r.score or 0.0, 1),
                "passingThreshold": round(r.passing_threshold or pass_threshold, 1),
                "isMandatory": bool(r.is_mandatory if r.is_mandatory is not None else True),
                "attemptCount": int(r.attempt_count or 0),
                "maxAttempts": int(r.max_attempts or 2),
                "feedback": r.feedback or "",
            }
            for r in rounds
        ],
        "integritySummary": {
            "totalEvents": len(integrity_events),
            "events": [
                {
                    "id": ev.id,
                    "eventType": ev.event_type,
                    "detail": ev.detail,
                    "warningCount": ev.warning_count,
                    "actionTaken": ev.action_taken,
                    "createdAt": ev.created_at.isoformat() if ev.created_at else None,
                }
                for ev in integrity_events[:30]
            ],
        },
        "presentations": [
            {
                "id": p.id,
                "topic": p.topic,
                "fileName": p.file_name,
                "slideCount": p.slide_count,
                "score": round(p.score or 0.0, 1),
                "status": p.status,
            }
            for p in presentations
        ],
        "transcript": [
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
                "whyAsked": t.why_asked,
                "candidateAnswer": t.candidate_answer,
                "codeSubmission": t.code_submission,
                "codeLanguage": t.code_language or "python",
                "executionResult": json.loads(t.execution_result_json or "{}"),
                "timestampOffsetSec": round(t.timestamp_offset_sec or 0.0, 1),
                "score": round(t.score or 0.0, 1),
                "evaluation": json.loads(t.evaluation_json or "{}"),
                "createdAt": t.created_at.isoformat() if t.created_at else None,
            }
            for t in turns
        ],
        "strengths": strengths[:6] or ["Completed structured interview turns."],
        "weaknesses": weaknesses[:6] or ["Continue practicing unfamiliar edge-case scenarios."],
        "technicalGaps": weaknesses[:4],
        "communicationFeedback": comm_notes[:3] or ["Clear, professional communication across responses."],
        "recommendedRoadmaps": recommended_roadmaps,
        "generatedAt": datetime.now(timezone.utc).isoformat(),
    }

    existing = db.query(InterviewReportModel).filter(InterviewReportModel.interview_id == interview.id).first()
    if existing:
        existing.overall_score = overall
        existing.passed = passed
        existing.report_json = json.dumps(report_data)
        report_row = existing
    else:
        report_row = InterviewReportModel(
            id=str(uuid.uuid4())[:12],
            interview_id=interview.id,
            user_id=interview.user_id,
            session_id=interview.session_id,
            role=interview.role,
            overall_score=overall,
            passed=passed,
            report_json=json.dumps(report_data),
        )
        db.add(report_row)

    interview.overall_score = overall
    interview.selection_status = report_data["selectionStatus"]
    interview.status = "completed" if passed else "failed"
    interview.updated_at = datetime.now(timezone.utc)
    db.commit()
    return report_row
