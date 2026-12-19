from __future__ import annotations

from datetime import datetime, timezone
import json
from pathlib import Path
import re
import uuid
import xml.etree.ElementTree as ET
import zipfile
from typing import Any, Dict, List, Optional

from google import genai
import pymupdf
from sqlalchemy.orm import Session

from ..core.config import DEFAULT_DB_PATH
from ..core.database import InterviewPresentationModel
from .ai_tutor import resolve_gemini_api_key, resolve_gemini_model

ALLOWED_PRESENTATION_EXTENSIONS = {".pdf", ".pptx", ".ppt"}
MAX_PRESENTATION_BYTES = 15 * 1024 * 1024

STAGE_FEAR_DRILLS: List[Dict[str, Any]] = [
    {
        "level": 1,
        "id": "sf-elevator-90",
        "title": "Level 1 — 90-Second Problem Summary",
        "durationSec": 90,
        "prompt": "Explain one problem you solved in a project using 3 simple parts: Problem -> What You Built -> Result.",
        "expectedContent": ["Problem context in 1-2 sentences", "Your direct action or solution", "Measurable outcome"],
    },
    {
        "level": 2,
        "id": "sf-walkthrough-180",
        "title": "Level 2 — 3-Minute Solution & Trade-off Walkthrough",
        "durationSec": 180,
        "prompt": "Present a technical or workplace solution with 3 slides, focusing on why you chose one option over alternatives.",
        "expectedContent": ["Goal & constraints", "Chosen design vs alternative", "One challenge and how you resolved it"],
    },
    {
        "level": 3,
        "id": "sf-panel-300",
        "title": "Level 3 — 5-Minute Panel Presentation + Cross-Questioning",
        "durationSec": 300,
        "prompt": "Deliver a complete 5-slide project presentation and handle follow-up panel questions calmly and clearly.",
        "expectedContent": ["Architecture & workflow", "Failure handling / edge cases", "Performance results & next steps"],
    },
]


def resolve_private_presentations_dir() -> Path:
    base = DEFAULT_DB_PATH.parent / "private_presentations"
    base.mkdir(parents=True, exist_ok=True)
    return base


def build_presentation_assignment(
    role: str,
    company_style: str = "General Tech",
    experience_level: str = "fresher",
    stage_fear_practice: bool = False,
    drill_level: int = 1,
) -> Dict[str, Any]:
    if stage_fear_practice:
        drill = STAGE_FEAR_DRILLS[max(0, min(len(STAGE_FEAR_DRILLS) - 1, drill_level - 1))]
        return {
            "topic": f"Stage-Fear Practice: {drill['title']} ({role})",
            "problemStatement": drill["prompt"],
            "expectedContent": drill["expectedContent"],
            "durationSec": drill["durationSec"],
            "evaluationCriteria": [
                "Clear logical structure (intro -> core point -> takeaway)",
                "Technical or domain accuracy",
                "Explanation clarity without rushing",
                "Calm handling of follow-up questions",
            ],
            "defaultSlides": [
                {
                    "index": idx + 1,
                    "title": item,
                    "bullets": [f"Explain: {item}", "Include one concrete example from your own experience."],
                    "speakerNotes": "",
                }
                for idx, item in enumerate(drill["expectedContent"])
            ],
        }

    role_l = (role or "").lower()
    if "data analyst" in role_l or "business analyst" in role_l:
        topic = f"{role} Business Case & Data Story Presentation"
        statement = (
            "Present an end-to-end analysis workflow: business question, SQL/data cleaning approach, "
            "key metric anomalies discovered, and actionable recommendations for stakeholders."
        )
        expected = [
            "Business problem & stakeholder KPIs",
            "Dataset structure, joins, and data-quality fixes",
            "Core insights & trade-offs supported by numbers",
            "Risks, assumptions & measurable next actions",
        ]
    elif "ai" in role_l or "ml" in role_l or "gen" in role_l:
        topic = f"{role} Applied System Architecture & Evaluation Presentation"
        statement = (
            "Present an ML or Generative AI project/design: problem formulation, baseline vs chosen approach, "
            "evaluation metrics (accuracy, latency, hallucination/error analysis), and production safeguards."
        )
        expected = [
            "Problem formulation & baseline comparison",
            "Data pipeline / RAG / model architecture",
            "Offline & online evaluation metrics + failure cases",
            "Safety, cost/latency trade-offs & future roadmap",
        ]
    elif "customer" in role_l or "support" in role_l:
        topic = f"{role} Incident Postmortem & Customer Resolution Plan"
        statement = (
            "Walk a hiring panel through a recurring high-priority customer issue: root cause discovery, "
            "customer communication strategy, SLA triage, and permanent process/tooling fix."
        )
        expected = [
            "Customer impact & urgency triage",
            "Diagnostic investigation & root cause",
            "Clear empathetic customer communication",
            "Preventive engineering / documentation fix",
        ]
    else:
        topic = f"{role} Project Architecture & Engineering Decisions ({company_style})"
        statement = (
            "Present a software engineering project you built or designed: core user workflow, system architecture, "
            "data schema/API boundaries, hardest bug or bottleneck resolved, and how you would scale it further."
        )
        expected = [
            "Problem statement & user flow",
            "Architecture, API contracts & data storage choices",
            "Key engineering challenge solved & testing approach",
            "Known limitations, failure handling & future improvements",
        ]

    duration_sec = 420 if (experience_level or "").lower() == "experienced" else 300
    return {
        "topic": topic,
        "problemStatement": statement,
        "expectedContent": expected,
        "durationSec": duration_sec,
        "evaluationCriteria": [
            "Topic understanding & technical accuracy",
            "Logical slide flow & time management",
            "Verbal clarity in explaining personal decisions",
            "Depth when answering Q&A follow-up questions",
        ],
        "defaultSlides": [
            {
                "index": i + 1,
                "title": section,
                "bullets": [f"Key point for {section}", "Add real implementation details and trade-offs."],
                "speakerNotes": "",
            }
            for i, section in enumerate(expected)
        ],
    }


def extract_slides_from_file(raw_bytes: bytes, filename: str) -> List[Dict[str, Any]]:
    ext = Path(filename).suffix.lower()
    if ext == ".pdf":
        doc = pymupdf.open(stream=raw_bytes, filetype="pdf")
        slides: List[Dict[str, Any]] = []
        for idx, page in enumerate(doc):
            if idx >= 40:
                break
            text = (page.get_text("text") or "").strip()
            lines = [ln.strip() for ln in text.splitlines() if ln.strip()]
            title = lines[0][:120] if lines else f"Slide {idx + 1}"
            bullets = lines[1:8] if len(lines) > 1 else (["Visual / diagram slide"] if not text else [])
            slides.append(
                {
                    "index": idx + 1,
                    "title": title,
                    "bullets": bullets,
                    "rawText": text[:2500],
                }
            )
        doc.close()
        return slides or [{"index": 1, "title": Path(filename).stem, "bullets": ["PDF loaded"], "rawText": ""}]

    if ext == ".pptx":
        slides_out: List[Dict[str, Any]] = []
        with zipfile.ZipFile(Path_or_Bytes(raw_bytes)) as zf:
            slide_names = [
                n for n in zf.namelist()
                if re.match(r"^ppt/slides/slide(\d+)\.xml$", n)
            ]
            slide_names.sort(key=lambda n: int(re.search(r"slide(\d+)\.xml$", n).group(1)))
            for idx, name in enumerate(slide_names[:50]):
                xml_bytes = zf.read(name)
                root = ET.fromstring(xml_bytes)
                texts: List[str] = []
                for elem in root.iter():
                    if elem.tag.endswith("}t") and elem.text and elem.text.strip():
                        texts.append(elem.text.strip())
                title = texts[0][:120] if texts else f"Slide {idx + 1}"
                bullets = texts[1:9]
                slides_out.append(
                    {
                        "index": idx + 1,
                        "title": title,
                        "bullets": bullets,
                        "rawText": " ".join(texts)[:2500],
                    }
                )
        return slides_out or [{"index": 1, "title": Path(filename).stem, "bullets": ["PPTX loaded"], "rawText": ""}]

    # Legacy binary .ppt fallback
    printable = re.findall(rb"[A-Za-z0-9 ,.;:()\-_]{6,}", raw_bytes)
    snippets = [p.decode("latin-1", errors="ignore").strip() for p in printable[:24]]
    return [
        {
            "index": 1,
            "title": Path(filename).stem[:120],
            "bullets": snippets[:6] or ["Legacy .ppt uploaded (recommend .pptx or .pdf for full per-slide preview)"],
            "rawText": " ".join(snippets)[:2000],
        }
    ]


def Path_or_Bytes(raw_bytes: bytes):
    import io

    return io.BytesIO(raw_bytes)


def save_uploaded_presentation_file(
    pres: InterviewPresentationModel,
    raw_bytes: bytes,
    filename: str,
    mime_type: str,
) -> List[Dict[str, Any]]:
    ext = Path(filename).suffix.lower()
    if ext not in ALLOWED_PRESENTATION_EXTENSIONS:
        raise ValueError("Upload a valid .pdf, .pptx, or .ppt presentation file.")
    if not raw_bytes or len(raw_bytes) < 64:
        raise ValueError("Uploaded presentation file is empty or unreadable.")
    if len(raw_bytes) > MAX_PRESENTATION_BYTES:
        raise ValueError("Presentation exceeds the 15 MB upload limit.")

    try:
        slides = extract_slides_from_file(raw_bytes, filename)
    except Exception as exc:
        raise ValueError(f"Could not parse {ext} presentation file: {exc}") from exc

    rel_dir = Path(pres.user_id) / pres.id
    target_dir = resolve_private_presentations_dir() / rel_dir
    target_dir.mkdir(parents=True, exist_ok=True)
    safe_name = re.sub(r"[^A-Za-z0-9._-]", "_", Path(filename).name)[:120] or f"slides{ext}"
    dest = target_dir / safe_name
    dest.write_bytes(raw_bytes)

    pres.file_name = safe_name
    pres.file_mime = mime_type or "application/octet-stream"
    pres.storage_rel_path = (rel_dir / safe_name).as_posix()
    pres.slides_json = json.dumps(slides)
    pres.slide_count = len(slides)
    pres.status = "slides_ready"
    pres.updated_at = datetime.now(timezone.utc)
    return slides


def generate_presentation_qa_question(
    role: str,
    topic: str,
    slides: List[Dict[str, Any]],
    explanation_transcript: str,
) -> Dict[str, Any]:
    slides_summary = "\n".join(
        f"Slide {s.get('index', i + 1)}: {s.get('title', '')} — {', '.join((s.get('bullets') or [])[:3])}"
        for i, s in enumerate(slides[:8])
    )
    api_key = resolve_gemini_api_key()
    if api_key:
        try:
            client = genai.Client(api_key=api_key)
            model_name = resolve_gemini_model()
            prompt = (
                f"You are an engineering panelist evaluating a candidate's presentation for '{role}'.\n"
                f"Topic: {topic}\n"
                f"Slides:\n{slides_summary}\n\n"
                f"Candidate's verbal explanation transcript:\n{explanation_transcript[:2500]}\n\n"
                "Ask ONE sharp, grounded presentation Q&A question referencing an actual detail, design choice, "
                "assumption, or gap from their slides/explanation. Focus on architecture, limitations, trade-offs, "
                "or how it behaves under failure. Do NOT ask a generic question or evaluate appearance. "
                "Return strict JSON: {\"question\":\"...\",\"whyAsked\":\"...\",\"competencies\":[\"...\"]}"
            )
            resp = client.models.generate_content(model=model_name, contents=prompt)
            raw = (resp.text or "").strip().strip("`")
            if raw.lower().startswith("json"):
                raw = raw[4:].strip()
            parsed = json.loads(raw)
            if parsed.get("question"):
                return {
                    "question": parsed["question"],
                    "whyAsked": parsed.get("whyAsked", "Evaluates genuine ownership and technical depth of your presentation."),
                    "competencies": parsed.get("competencies", ["Technical Accuracy", "Presentation Q&A"]),
                    "aiProvider": f"gemini:{model_name}",
                }
        except Exception:
            pass

    first_slide = slides[0]["title"] if slides else topic
    second_slide = slides[min(1, len(slides) - 1)]["title"] if slides else "Architecture"
    lower_exp = explanation_transcript.lower()
    if "database" in lower_exp or "sql" in lower_exp or "api" in lower_exp:
        q = (
            f"In your slide '{second_slide}' and explanation, you mentioned APIs or data storage. "
            "What specific bottleneck or failure mode would occur if traffic tripled, and how would you isolate and fix it?"
        )
    else:
        q = (
            f"Referring back to '{first_slide}' and '{second_slide}' in your presentation: "
            "why did you choose this approach over an alternative, what is its biggest current limitation, "
            "and what measurable result proves it works?"
        )
    return {
        "question": q,
        "whyAsked": "Verifies you genuinely understand the decisions, limitations, and results behind your own slides.",
        "competencies": ["Architecture & Decisions", "Limitations Analysis", "Clear Q&A Defense"],
        "aiProvider": "adaptive-engine",
    }


def evaluate_presentation_delivery(
    pres: InterviewPresentationModel,
    slides: List[Dict[str, Any]],
    transcript: str,
    duration_sec: float,
    role: str,
) -> Dict[str, Any]:
    words = [w for w in re.findall(r"[A-Za-z0-9']+", transcript or "")]
    word_count = len(words)
    unique_words = len({w.lower() for w in words})
    has_slides = len(slides) >= 2
    reasoning_hits = sum(
        1 for kw in ("because", "therefore", "trade", "latency", "accuracy", "challenge", "result", "tested", "scale", "database", "api", "metric")
        if kw in (transcript or "").lower()
    )

    # Uploading slides without explaining must NOT pass
    if word_count < 25:
        return {
            "passed": False,
            "overallScore": float(min(42, 18 + word_count)),
            "criteria": {
                "topicUnderstanding": 35,
                "technicalAccuracy": 35,
                "clarityAndStructure": 30,
                "timeManagement": 45 if duration_sec >= 20 else 25,
            },
            "strengths": ["Slide deck prepared cleanly."] if has_slides else [],
            "gaps": [
                "Uploading slides alone is insufficient — deliver a clear verbal explanation covering the problem, design choices, challenges, and results (at least 25-40+ meaningful words)."
            ],
            "summary": "Presentation incomplete: verbal explanation was too brief to evaluate topic mastery.",
        }

    # Check lexical diversity so repeated spam words are penalized
    diversity = unique_words / max(1, word_count)
    if diversity < 0.32 and word_count > 30:
        return {
            "passed": False,
            "overallScore": 44.0,
            "criteria": {
                "topicUnderstanding": 45,
                "technicalAccuracy": 42,
                "clarityAndStructure": 40,
                "timeManagement": 55,
            },
            "strengths": [],
            "gaps": ["Explanation contained heavy word repetition; focus on distinct, concrete engineering facts and decisions."],
            "summary": "Presentation lacked substantive variety and concrete technical reasoning.",
        }

    structure_score = 72 + (10 if has_slides else 0) + min(12, reasoning_hits * 4)
    clarity_score = min(94, 60 + min(20, word_count // 4) + (10 if diversity >= 0.48 else 0))
    depth_score = min(95, 58 + min(24, reasoning_hits * 6) + (8 if word_count >= 55 else 0))
    time_score = 88 if 30 <= duration_sec <= 600 else 70
    overall = round((structure_score * 0.25) + (clarity_score * 0.25) + (depth_score * 0.35) + (time_score * 0.15), 1)

    return {
        "passed": overall >= 60.0,
        "overallScore": overall,
        "criteria": {
            "topicUnderstanding": depth_score,
            "technicalAccuracy": depth_score,
            "clarityAndStructure": clarity_score,
            "timeManagement": time_score,
        },
        "strengths": [
            f"Delivered structured {len(slides)}-slide walkthrough for {role}.",
            "Supported explanation with concrete reasoning and outcomes." if reasoning_hits >= 2 else "Coherent end-to-end delivery.",
        ],
        "gaps": [] if reasoning_hits >= 3 else ["Quantify results and explicitly state one limitation or alternative considered."],
        "summary": (
            "Presentation delivery evaluated on structure, technical depth, clarity, and Q&A readiness "
            "(delivery/appearance biases excluded)."
        ),
    }


def serialize_presentation(row: InterviewPresentationModel) -> Dict[str, Any]:
    return {
        "id": row.id,
        "interviewId": row.interview_id,
        "roundId": row.round_id,
        "role": row.role,
        "title": row.title,
        "topic": row.topic,
        "problemStatement": row.problem_statement,
        "expectedContent": json.loads(row.expected_content_json or "[]"),
        "evaluationCriteria": json.loads(row.evaluation_criteria_json or "[]"),
        "fileName": row.file_name or "",
        "fileMime": row.file_mime or "",
        "slides": json.loads(row.slides_json or "[]"),
        "slideCount": row.slide_count or 0,
        "explanationTranscript": row.explanation_transcript or "",
        "deliveryDurationSec": round(row.delivery_duration_sec or 0.0, 1),
        "stageFearPractice": bool(row.stage_fear_practice),
        "status": row.status,
        "score": round(row.score or 0.0, 1),
        "evaluation": json.loads(row.evaluation_json or "{}"),
        "createdAt": row.created_at.isoformat() if row.created_at else None,
        "updatedAt": row.updated_at.isoformat() if row.updated_at else None,
    }
