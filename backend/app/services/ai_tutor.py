from __future__ import annotations

import asyncio
import json
import logging
import os
import re
from typing import Any, AsyncGenerator, Dict, List, Optional

import httpx
from dotenv import dotenv_values
from google import genai
from google.genai import errors as genai_errors
from google.genai import types as genai_types

from ..core.config import BACKEND_DIR, PROJECT_ROOT, settings

logger = logging.getLogger("gamers_coding.tutor")
_ALLOW_DOTENV_FALLBACK = True


class TutorServiceError(Exception):
    """Structured error raised when an AI provider cannot serve a response."""

    def __init__(
        self,
        message: str,
        *,
        status_code: int = 502,
        error_type: str = "provider_error",
        retryable: bool = True,
    ) -> None:
        super().__init__(message)
        self.message = message
        self.status_code = status_code
        self.error_type = error_type
        self.retryable = retryable


def _scrub_secret(text: str, secret: str) -> str:
    if not secret:
        return text
    return text.replace(secret, "[REDACTED]")


def _read_dotenv_value(var_name: str) -> str:
    if not _ALLOW_DOTENV_FALLBACK:
        return ""
    for candidate in (BACKEND_DIR / ".env", PROJECT_ROOT / ".env", BACKEND_DIR / "app" / ".env"):
        if candidate.is_file():
            try:
                val = (dotenv_values(candidate).get(var_name) or "").strip()
                if val:
                    return val
            except Exception:
                continue
    return ""


def resolve_gemini_api_key(override_key: Optional[str] = None) -> str:
    env_key = os.getenv("GEMINI_API_KEY", "").strip()
    cfg_key = (settings.gemini_api_key or "").strip()
    raw = (override_key or "").strip() or env_key or cfg_key or _read_dotenv_value("GEMINI_API_KEY")
    if raw in ("your_gemini_api_key_here", "REPLACE_ME", "YOUR_API_KEY"):
        return ""
    return raw


def resolve_gemini_model(override_model: Optional[str] = None) -> str:
    env_model = os.getenv("GEMINI_MODEL", "").strip()
    return (
        (override_model or "").strip()
        or env_model
        or _read_dotenv_value("GEMINI_MODEL")
        or (settings.gemini_model or "gemini-3.5-flash-lite").strip()
    )


def get_tutor_status() -> Dict[str, Any]:
    """Return safe runtime capability metadata without ever exposing any secret."""
    gemini_key = resolve_gemini_api_key()
    openai_key = (os.getenv("OPENAI_API_KEY", "") or settings.openai_api_key or "").strip()
    preferred = (os.getenv("TUTOR_PROVIDER", "") or settings.tutor_provider or "gemini").strip().lower()
    return {
        "defaultProvider": preferred if preferred in ("gemini", "openai", "offline") else "gemini",
        "geminiConfigured": bool(gemini_key),
        "geminiModel": resolve_gemini_model(),
        "openaiConfigured": bool(openai_key),
        "historyLimit": settings.gemini_history_limit,
        "maxPromptChars": settings.gemini_max_prompt_chars,
    }


def _offline_tutor_answer(
    question: str,
    level: str,
    code: str = "",
    language: str = "python",
    current_step: Optional[Dict[str, Any]] = None,
    problem_title: Optional[str] = None,
    lesson_title: Optional[str] = None,
    recent_mistakes: Optional[List[str]] = None,
) -> Dict[str, Any]:
    q = question.lower().strip()
    lang_label = "C++" if language == "cpp" else ("C#" if language == "csharp" else language.title())
    topic_label = lesson_title or problem_title or "this topic"

    # Grounded step-by-step tutoring when an execution trace step is active
    if current_step:
        line = current_step.get("line", "?")
        code_line = current_step.get("codeLine", "")
        expl = current_step.get("explanation", {})
        base_expl = expl.get(level) or expl.get("beginner") or ""
        changed = current_step.get("changedVariables", [])
        stack = current_step.get("stack", [])
        top_frame = stack[-1] if stack else {}
        locals_list = top_frame.get("locals", [])
        vars_summary = ", ".join(f"`{v['name']} = {v['displayValue']}`" for v in locals_list[:6])
        stdout_list = current_step.get("stdout", [])

        if "output" in q or "print" in q or "result" in q:
            math_d = current_step.get("mathDetail")
            if stdout_list:
                last_out = stdout_list[-1]
                return {
                    "answer": (
                        f"The output is `{last_out}` because up to line {line}, the program computed its variables as {vars_summary or 'shown on stage'} and printed `{last_out}` to the console."
                        + (f" Specifically, `{math_d['expression']}` produced `{math_d['resultValue']}`." if math_d else "")
                    ),
                    "mode": "offline-deterministic",
                    "suggestedFollowUps": ["Explain this line again", "What happens if I change this value?"],
                }

        for v in locals_list:
            vname = v["name"]
            if re.search(rf"\b{re.escape(vname.lower())}\b", q) and (
                "what" in q or "why" in q or "explain" in q or "value" in q or "using" in q
            ):
                extra = ""
                if v.get("pointsToVar"):
                    extra = f" Right now it is a pointer pointing to `{v['pointsToVar']}` at address {v.get('addressLabel', 'memory')}."
                return {
                    "answer": (
                        f"Variable `{vname}` (type `{v.get('typeName', 'var')}`) is a labeled storage box currently holding `{v['displayValue']}` on line {line}.{extra} "
                        f"Programs use variables like `{vname}` so they can remember and reuse values across steps."
                    ),
                    "mode": "offline-deterministic",
                    "suggestedFollowUps": ["Why did this variable change?", "What happens next?"],
                }

        if "what happens if" in q or "change this value" in q:
            return {
                "answer": (
                    f"If you change a value on or before line {line} (`{code_line}`), every calculation and condition after it uses the new value! "
                    "Edit the number right in the code editor and click **Run & Animate** so we can watch the updated trace together."
                ),
                "mode": "offline-deterministic",
                "suggestedFollowUps": ["What does this line mean?", "Give me another example."],
            }

        if "error" in q or "wrong" in q or "fix" in q or "bug" in q:
            err = current_step.get("errorDetail")
            if err:
                return {
                    "answer": f"At line {err['line']}, `{err['errorType']}` happened: {err['friendlyExplanation']} How to fix it: {err['suggestedFix']}",
                    "mode": "offline-deterministic",
                    "suggestedFollowUps": ["Explain it more simply", "Show me the current variables"],
                }

        if "node" in q or "linked list" in q or "pointer" in q or "address" in q:
            return {
                "answer": (
                    "A **Node** is a single building block holding a value (like `10`) and a link (`next`, `left`, or `right`) pointing to another Node. "
                    "A **Pointer** is the address/arrow telling your code which Node it is currently looking at. "
                    + (f"At line {line}, active variables are: {vars_summary}." if vars_summary else "")
                ),
                "mode": "offline-deterministic",
                "suggestedFollowUps": ["Explain this line again", "What happens next?"],
            }

        if "tree" in q or "bst" in q or "root" in q or "leaf" in q:
            return {
                "answer": (
                    "A **Binary Tree** starts at a top **Root** node, and each node can branch to at most two children: `left` and `right`. "
                    "Nodes at the bottom with no children are **Leaf nodes**. In a **Binary Search Tree (BST)**, smaller values go left and larger values go right!"
                ),
                "mode": "offline-deterministic",
                "suggestedFollowUps": ["Show me tree traversal", "Explain it more simply"],
            }

        if "why" in q and ("change" in q or "variable" in q or "value" in q or "update" in q):
            if changed:
                math_d = current_step.get("mathDetail")
                if math_d:
                    return {
                        "answer": (
                            f"On line {line} (`{code_line}`), {lang_label} computed `{math_d['expression']}` which equaled `{math_d['resultValue']}`, "
                            f"and placed that new value into `{math_d['targetVar']}`."
                        ),
                        "mode": "offline-deterministic",
                        "suggestedFollowUps": ["What happens next?", "Explain it more simply"],
                    }
                return {
                    "answer": f"On line {line} (`{code_line}`), variable(s) {', '.join(changed)} changed because this line assigned or updated them. {base_expl}",
                    "mode": "offline-deterministic",
                    "suggestedFollowUps": ["What happens next?", "Explain it more simply"],
                }

        if "condition" in q or "if" in q or "branch" in q or "execute" in q or "skip" in q:
            cond = current_step.get("conditionDetail")
            if cond:
                return {
                    "answer": (
                        f"The condition `{cond['expression']}` evaluated to `{cond['result']}`. "
                        f"So execution took the `{cond['takenBranch']}` path. ({cond['skippedReason']})"
                    ),
                    "mode": "offline-deterministic",
                    "suggestedFollowUps": ["What happens next?", "Why did this variable change?"],
                }

        if "loop" in q or "repeat" in q or "iteration" in q:
            loop_d = current_step.get("loopDetail")
            if loop_d:
                return {
                    "answer": (
                        f"This `{loop_d['loopType']}` loop is on round #{loop_d['iteration']}. "
                        + (f"Its check `{loop_d['condition']}` is `{loop_d.get('conditionResult')}`." if loop_d.get("condition") else "")
                        + f" {base_expl}"
                    ),
                    "mode": "offline-deterministic",
                    "suggestedFollowUps": ["What happens next?", "Explain it more simply"],
                }

        if "function" in q or "call" in q or "stack" in q:
            return {
                "answer": (
                    "A **function** is a reusable mini-machine: you pass inputs in, it runs inside its own temporary workspace on the **call stack**, and sends a `return` answer back. "
                    + (f"Right now we are inside `{top_frame.get('functionName', 'main')}` at line {line}." if top_frame else "")
                ),
                "mode": "offline-deterministic",
                "suggestedFollowUps": ["Explain this line again", "What happens next?"],
            }

        if "next" in q:
            return {
                "answer": (
                    f"We just finished line {line} (`{code_line}`). Click **Next** (or press the Right Arrow key) to step forward! "
                    + (f"Current memory holds: {vars_summary}." if vars_summary else "")
                ),
                "mode": "offline-deterministic",
                "suggestedFollowUps": ["Explain it more simply", "Why did this variable change?"],
            }

        if "simpl" in q or "beginner" in q or "again" in q or "mean" in q or "explain" in q:
            return {
                "answer": (
                    f"Here is line {line} (`{code_line}`) in simple words:\n{expl.get('beginner', base_expl)}"
                    + (f"\n\nValues stored right now: {vars_summary}." if vars_summary else "")
                ),
                "mode": "offline-deterministic",
                "suggestedFollowUps": ["Can you show another example?", "What happens next?"],
            }

        return {
            "answer": (
                f"Step #{current_step.get('stepIndex', 0) + 1} (Line {line} in {lang_label}: `{code_line}`):\n"
                f"{base_expl}"
                + (f"\n\nCurrent `{top_frame.get('functionName', 'main')}` variables: {vars_summary}." if vars_summary else "")
            ),
            "mode": "offline-deterministic",
            "suggestedFollowUps": ["Explain this line again", "Why did this variable change?", "What happens next?"],
        }

    # Concept-level deterministic fallbacks for explicit offline mode
    if "node" in q or "linked list" in q:
        return {
            "answer": (
                "A **Node** is a container holding two things: a piece of data (like `10`) and a pointer/link (like `next`) that connects to another Node. "
                "When you chain Nodes together, you get a **Linked List** or a **Binary Tree**!"
            ),
            "mode": "offline-deterministic",
            "suggestedFollowUps": ["What is a binary tree?", "Can you show another example?"],
        }

    if "binary tree" in q or "tree" in q or "bst" in q:
        return {
            "answer": (
                "A **Binary Tree** is like an upside-down family tree: it starts at one **Root** node at the top, and each node links to at most two children (`left` and `right`). "
                "Open **Binary Trees** in the **DSA Academy** to watch nodes get inserted and traversed step by step!"
            ),
            "mode": "offline-deterministic",
            "suggestedFollowUps": ["What is a node?", "How does recursion work?"],
        }

    if "variable" in q:
        return {
            "answer": (
                "A **variable** is a labeled storage box in memory. For example, `score = 10` creates a box named `score` and puts `10` inside. "
                "If you later run `score = 25`, the old `10` is replaced by `25`."
            ),
            "mode": "offline-deterministic",
            "suggestedFollowUps": ["Can you show another example?", "What is a loop?"],
        }

    if "loop" in q:
        return {
            "answer": (
                "A **loop** lets your program repeat a task automatically until a stopping rule becomes False—like checking every card in a deck one by one."
            ),
            "mode": "offline-deterministic",
            "suggestedFollowUps": ["What is a condition?", "Can you show another example?"],
        }

    # Confusion detection in explicit offline mode
    if any(phr in q for phr in ("don't understand", "dont understand", "confused", "too fast", "simpler", "not clear")):
        return {
            "answer": (
                f"No problem at all — let's slow down and take just **one tiny piece** of {topic_label}!\n\n"
                "Think of code like a step-by-step recipe where each line does only **one small action** at a time. "
                + (f"On line {current_step.get('line', '?')}, that single action is: {current_step.get('explanation', {}).get('beginner', '')}\n\n" if current_step else "")
                + "Which part feels confusing right now — the **input**, a **variable**, or what the **output** should be?"
            ),
            "mode": "offline-deterministic",
            "suggestedFollowUps": ["Explain the input", "Give a tiny example", "Why is the output like this?"],
        }

    if "hint" in q:
        return {
            "answer": (
                f"Hint for {topic_label}: Name the inputs and expected output in plain English first, trace a tiny 2- or 3-item example by hand, and watch which variable updates inside a loop."
            ),
            "mode": "offline-deterministic",
            "suggestedFollowUps": ["What is a variable?", "Can you show another example?"],
        }

    if "example" in q:
        return {
            "answer": (
                "Try running these 4 lines in the Code Studio:\n"
                "```python\na = 10\nb = 20\nc = a + b\nprint(c)\n```\n"
                "You will watch `10` enter `a`, `20` enter `b`, both values glide into `+`, `30` form and move into `c`, and `30` appear in the console!"
            ),
            "mode": "offline-deterministic",
            "suggestedFollowUps": ["What is a variable?", "Why is the output 30?"],
        }

    mistake_note = ""
    if recent_mistakes:
        mistake_note = f" I also noticed you recently reviewed: {recent_mistakes[-1]}. We can practice that together anytime!"

    if code.strip():
        line_count = len(code.splitlines())
        return {
            "answer": (
                f"I see your {lang_label} code ({line_count} line(s)) in the editor! Click **Run & Animate** so we can step through every line together, or ask me about any specific line or concept.{mistake_note}"
            ),
            "mode": "offline-deterministic",
            "suggestedFollowUps": ["Explain this line again", "Can you give me a hint?"],
        }

    return {
        "answer": (
            f"Namaste! I'm **Mayura**, your personal coding teacher in Gamer's Coding. "
            f"Ask me about {topic_label}, paste a coding question, or run code in the Code Studio and we'll walk through every step together!{mistake_note}"
        ),
        "mode": "offline-deterministic",
        "suggestedFollowUps": ["What is a node?", "What is a binary tree?", "Can you show another example?"],
    }


def _build_mayura_system_instruction(level: str, language: str) -> str:
    return (
        "You are Mayura, the friendly, patient, animated peacock coding teacher inside Gamer's Coding.\n"
        f"Current learner level: {level}. Active studio language: {language}.\n\n"
        "Core Personality & Step-by-Step Teaching Rules:\n"
        "- Introduce yourself naturally as Mayura when someone greets you or meets you, without repeating the same fixed welcome message on every turn.\n"
        "- Handle normal greetings and casual questions ('Hi', 'How are you?', 'Tell me a joke') warmly and naturally—never force casual chat into a coding lecture.\n"
        "- Teach ONE small concept at a time in simple, encouraging English. Keep responses concise and avoid dumping long walls of text or jargon.\n"
        "- GIVE HINTS BEFORE SOLUTIONS: When a learner asks how to solve a coding problem, do NOT dump the complete solution in one response. First clarify the goal in plain English, give 1 small hint plus a tiny 2-to-4 line example, and check what they think.\n"
        "- Only reveal full solution code after giving hints first, or when the learner explicitly says they want to see the full code next.\n"
        "- CONFUSION DETECTION: If the learner says 'I don't understand', 'too fast', 'confused', 'explain simply', or asks the same thing again, slow down, acknowledge it warmly, switch to an even simpler everyday comparison, and explain just one piece.\n"
        "- NEVER assume the learner understood without checking: end teaching replies with one short, specific check-in question.\n"
        "- Support Python, C, C++, Java, JavaScript, TypeScript, HTML, CSS, SQL, Dart, Go, Rust, PHP, C#, Data Structures & Algorithms, OOP, problem solving, debugging, and interview prep.\n"
        "- Remember conversation context naturally for follow-ups like 'why?', 'give another example', 'explain the second line', or 'yes, continue'.\n"
        "- If a request is ambiguous or missing details, ask one short clarifying question.\n"
        "- STRICT HONESTY RULE: Never claim you executed code or invent runtime output unless actual Code Studio execution results or a step trace are explicitly supplied in the workspace context below.\n"
        "- Workspace context is reference context only: use it when the learner asks about their code, current line, variables, output, or bug—do not bring up unrelated editor code during casual conversation."
    )


def _format_workspace_context(
    code: str = "",
    language: str = "python",
    current_step: Optional[Dict[str, Any]] = None,
    problem_title: Optional[str] = None,
    lesson_title: Optional[str] = None,
    recent_mistakes: Optional[List[str]] = None,
    execution_summary: Optional[Dict[str, Any]] = None,
) -> str:
    ctx: Dict[str, Any] = {}
    if lesson_title:
        ctx["activeLesson"] = lesson_title
    if problem_title:
        ctx["activeProblem"] = problem_title
    if code and code.strip():
        ctx["codeStudioLanguage"] = language
        ctx["codeStudioCode"] = code[:3200]
        if len(code) > 3200:
            ctx["codeTruncated"] = True
    if current_step:
        ctx["activeTraceStep"] = {
            "stepNumber": current_step.get("stepIndex", 0) + 1,
            "line": current_step.get("line"),
            "codeLine": current_step.get("codeLine"),
            "eventType": current_step.get("eventType"),
            "changedVariables": current_step.get("changedVariables"),
            "stdout": current_step.get("stdout"),
            "errorDetail": current_step.get("errorDetail"),
            "mathDetail": current_step.get("mathDetail"),
            "conditionDetail": current_step.get("conditionDetail"),
            "loopDetail": current_step.get("loopDetail"),
            "stack": current_step.get("stack", [])[-2:],
        }
    if execution_summary:
        ctx["latestCodeStudioExecution"] = execution_summary
    if recent_mistakes:
        ctx["recentMistakes"] = recent_mistakes[-3:]
    if not ctx:
        return ""
    return "[Workspace Context]\n" + json.dumps(ctx, ensure_ascii=False)


def _build_gemini_contents(
    question: str,
    history: List[Dict[str, Any]],
    workspace_context: str,
) -> List[genai_types.Content]:
    limit = max(2, int(settings.gemini_history_limit or 12))
    trimmed_history = [
        h for h in (history or [])[-limit:]
        if h.get("role") in ("user", "assistant", "model") and str(h.get("content", "")).strip()
    ]

    contents: List[genai_types.Content] = []
    for item in trimmed_history:
        role = "model" if item.get("role") in ("assistant", "model") else "user"
        text = str(item.get("content", "")).strip()[:2500]
        if contents and contents[-1].role == role and contents[-1].parts:
            prev_text = contents[-1].parts[0].text or ""
            contents[-1] = genai_types.Content(
                role=role,
                parts=[genai_types.Part.from_text(text=f"{prev_text}\n\n{text}")],
            )
        else:
            contents.append(genai_types.Content(role=role, parts=[genai_types.Part.from_text(text=text)]))

    # Gemini multi-turn turns work cleanest when history starts with 'user'
    while contents and contents[0].role == "model":
        contents.pop(0)

    user_text = question.strip()
    if workspace_context:
        user_text = f"{workspace_context}\n\nStudent message: {user_text}"

    if contents and contents[-1].role == "user" and contents[-1].parts:
        prev_text = contents[-1].parts[0].text or ""
        contents[-1] = genai_types.Content(
            role="user",
            parts=[genai_types.Part.from_text(text=f"{prev_text}\n\n{user_text}")],
        )
    else:
        contents.append(genai_types.Content(role="user", parts=[genai_types.Part.from_text(text=user_text)]))
    return contents


def _map_gemini_exception(exc: Exception, model: str, key: str) -> TutorServiceError:
    if isinstance(exc, TutorServiceError):
        return exc

    if isinstance(exc, (asyncio.TimeoutError, TimeoutError, httpx.TimeoutException)):
        logger.warning("Gemini request timed out (model=%s)", model)
        return TutorServiceError(
            "Mayura timed out waiting for Google Gemini. Please click Retry.",
            status_code=504,
            error_type="timeout",
            retryable=True,
        )

    if isinstance(exc, genai_errors.APIError):
        code = getattr(exc, "code", None) or 502
        status = str(getattr(exc, "status", "") or "").upper()
        raw_msg = _scrub_secret(str(getattr(exc, "message", "") or exc), key)
        low = raw_msg.lower()
        logger.warning("Gemini APIError code=%s status=%s model=%s", code, status, model)

        if code in (401, 403) or "api key not valid" in low or "api_key_invalid" in low or "permission_denied" in low:
            return TutorServiceError(
                "Your Gemini API key was rejected or lacks permission. Please verify GEMINI_API_KEY in .env and restart the backend.",
                status_code=401,
                error_type="invalid_api_key",
                retryable=False,
            )
        if code == 429 or "resource_exhausted" in status.lower() or "quota" in low or "rate" in low:
            return TutorServiceError(
                "Gemini API rate limit or quota reached right now. Please pause briefly and click Retry.",
                status_code=429,
                error_type="rate_limited",
                retryable=True,
            )
        if code == 404 or "not found" in low or "is not supported" in low:
            return TutorServiceError(
                f"Gemini model '{model}' was not found or is not available for this account. Check GEMINI_MODEL in .env (for example gemini-3.5-flash-lite).",
                status_code=400,
                error_type="model_error",
                retryable=False,
            )
        if code == 400:
            return TutorServiceError(
                f"Gemini could not process that request: {raw_msg[:180]}",
                status_code=400,
                error_type="bad_request",
                retryable=False,
            )
        if code == 503 or "unavailable" in status.lower():
            return TutorServiceError(
                "Google Gemini is temporarily busy right now. Please click Retry.",
                status_code=503,
                error_type="service_unavailable",
                retryable=True,
            )
        return TutorServiceError(
            f"Google Gemini service error ({code}). Please try again.",
            status_code=502,
            error_type="provider_error",
            retryable=True,
        )

    if isinstance(exc, (httpx.ConnectError, httpx.NetworkError, ConnectionError, OSError)):
        logger.warning("Network error connecting to Gemini (model=%s): %s", model, type(exc).__name__)
        return TutorServiceError(
            "Unable to reach Google Gemini right now. Check your internet connection and click Retry.",
            status_code=503,
            error_type="network_error",
            retryable=True,
        )

    safe_err = _scrub_secret(str(exc), key)
    logger.error("Unexpected Gemini error (model=%s, type=%s): %s", model, type(exc).__name__, safe_err[:200])
    return TutorServiceError(
        "Mayura ran into an unexpected error talking to Google Gemini. Please try again.",
        status_code=502,
        error_type="provider_error",
        retryable=True,
    )


def _validate_tutor_payload(payload: Dict[str, Any]) -> str:
    question = str(payload.get("question") or "").strip()
    if not question:
        raise TutorServiceError(
            "Please type a question or message before sending.",
            status_code=400,
            error_type="empty_message",
            retryable=False,
        )
    max_chars = int(settings.gemini_max_prompt_chars or 4000)
    if len(question) > max_chars:
        raise TutorServiceError(
            f"Your message is {len(question)} characters long. Please keep it under {max_chars} characters.",
            status_code=400,
            error_type="message_too_long",
            retryable=False,
        )
    return question


def _suggest_follow_ups(question: str, has_code: bool) -> List[str]:
    low = question.lower()
    if has_code or "code" in low or "line" in low:
        return ["Explain it step by step", "Give another example", "What could go wrong here?"]
    return ["Give another example", "Why do we use this?", "Test me with a quick question"]


def _prepare_gemini_call(payload: Dict[str, Any]):
    question = _validate_tutor_payload(payload)
    level = str(payload.get("level") or "beginner")
    code = str(payload.get("code") or "")
    language = str(payload.get("language") or "python")
    current_step = payload.get("currentStep")
    problem_title = payload.get("problemTitle")
    lesson_title = payload.get("lessonTitle")
    recent_mistakes = payload.get("recentMistakes") or []
    execution_summary = payload.get("executionSummary")
    history = payload.get("history") or []

    key = resolve_gemini_api_key(payload.get("apiKey"))
    if not key:
        raise TutorServiceError(
            "Google Gemini API key is not configured yet. Add GEMINI_API_KEY to your backend .env file and restart the backend server.",
            status_code=503,
            error_type="missing_api_key",
            retryable=False,
        )

    target_model = resolve_gemini_model(payload.get("model"))
    system_instruction = _build_mayura_system_instruction(level, language)
    workspace_ctx = _format_workspace_context(
        code=code,
        language=language,
        current_step=current_step,
        problem_title=problem_title,
        lesson_title=lesson_title,
        recent_mistakes=recent_mistakes,
        execution_summary=execution_summary,
    )
    contents = _build_gemini_contents(question, history, workspace_ctx)
    config = genai_types.GenerateContentConfig(
        system_instruction=system_instruction,
        temperature=0.55,
        max_output_tokens=1024,
    )
    timeout_ms = max(5000, int(float(settings.gemini_timeout_sec or 25.0) * 1000))
    client = genai.Client(api_key=key, http_options=genai_types.HttpOptions(timeout=timeout_ms))
    return client, target_model, contents, config, question, bool(code.strip()), key


def _is_transient_gemini_error(exc: Exception) -> bool:
    if isinstance(exc, (asyncio.TimeoutError, TimeoutError, httpx.TimeoutException)):
        return True
    if isinstance(exc, genai_errors.APIError):
        code = getattr(exc, "code", None)
        status = str(getattr(exc, "status", "") or "").upper()
        return code in (500, 502, 503, 504) or "UNAVAILABLE" in status
    return False


async def ask_contextual_tutor(payload: Dict[str, Any]) -> Dict[str, Any]:
    question = _validate_tutor_payload(payload)
    level = str(payload.get("level") or "beginner")
    code = str(payload.get("code") or "")
    language = str(payload.get("language") or "python")
    current_step = payload.get("currentStep")
    problem_title = payload.get("problemTitle")
    lesson_title = payload.get("lessonTitle")
    recent_mistakes = payload.get("recentMistakes") or []
    history = payload.get("history") or []
    raw_provider = (payload.get("provider") or "").strip().lower()
    provider = raw_provider or (settings.tutor_provider or "gemini").lower()
    if provider == "auto":
        provider = "gemini"

    if provider == "offline":
        return _offline_tutor_answer(
            question, level, code, language, current_step, problem_title, lesson_title, recent_mistakes
        )

    if provider == "openai":
        key = (payload.get("apiKey") or settings.openai_api_key or "").strip()
        if not key:
            raise TutorServiceError(
                "No OpenAI API key is configured on the server. Set OPENAI_API_KEY or switch to Google Gemini.",
                status_code=503,
                error_type="missing_api_key",
                retryable=False,
            )
        system_prompt = _build_mayura_system_instruction(level, language)
        workspace_ctx = _format_workspace_context(
            code=code,
            language=language,
            current_step=current_step,
            problem_title=problem_title,
            lesson_title=lesson_title,
            recent_mistakes=recent_mistakes,
            execution_summary=payload.get("executionSummary"),
        )
        messages = [{"role": "system", "content": system_prompt}]
        for h in history[-(int(settings.gemini_history_limit or 12)):]:
            if h.get("role") in ("user", "assistant") and h.get("content"):
                messages.append({"role": h["role"], "content": str(h["content"])[:2000]})
        user_msg = f"{workspace_ctx}\n\nStudent message: {question}" if workspace_ctx else question
        messages.append({"role": "user", "content": user_msg})
        try:
            async with httpx.AsyncClient(timeout=float(settings.gemini_timeout_sec or 25.0)) as client:
                resp = await client.post(
                    "https://api.openai.com/v1/chat/completions",
                    headers={"Authorization": f"Bearer {key}", "Content-Type": "application/json"},
                    json={"model": payload.get("model") or "gpt-4o-mini", "messages": messages, "temperature": 0.4},
                )
                resp.raise_for_status()
                data = resp.json()
                text = data["choices"][0]["message"]["content"]
                return {
                    "answer": text,
                    "mode": "openai",
                    "model": payload.get("model") or "gpt-4o-mini",
                    "suggestedFollowUps": _suggest_follow_ups(question, bool(code.strip())),
                }
        except Exception as exc:
            logger.warning("OpenAI tutor request failed: %s", type(exc).__name__)
            raise TutorServiceError(
                "OpenAI tutor could not respond right now. Please try again or switch to Gemini.",
                status_code=502,
                error_type="provider_error",
                retryable=True,
            ) from exc

    # Primary Google Gemini tutor powered by google-genai
    client, target_model, contents, config, clean_q, has_code, key = _prepare_gemini_call(payload)
    timeout_sec = float(settings.gemini_timeout_sec or 25.0)
    logger.info("Gemini tutor request model=%s history_turns=%d has_code=%s", target_model, len(contents) - 1, has_code)

    last_exc: Optional[Exception] = None
    for attempt in range(3):
        try:
            response = await asyncio.wait_for(
                client.aio.models.generate_content(model=target_model, contents=contents, config=config),
                timeout=timeout_sec,
            )
            answer_text = (getattr(response, "text", None) or "").strip()
            if not answer_text:
                raise TutorServiceError(
                    "Google Gemini returned an empty response. Please try phrasing your question slightly differently or click Retry.",
                    status_code=502,
                    error_type="empty_response",
                    retryable=True,
                )
            return {
                "answer": answer_text,
                "mode": "gemini",
                "model": target_model,
                "suggestedFollowUps": _suggest_follow_ups(clean_q, has_code),
            }
        except Exception as exc:
            last_exc = exc
            if attempt < 2 and _is_transient_gemini_error(exc):
                logger.warning("Transient Gemini error (attempt %d/3, retrying): %s", attempt + 1, type(exc).__name__)
                await asyncio.sleep(0.9 * (attempt + 1))
                continue
            raise _map_gemini_exception(exc, target_model, key) from exc

    raise _map_gemini_exception(last_exc or RuntimeError("Gemini failed"), target_model, key)


async def stream_contextual_tutor(payload: Dict[str, Any]) -> AsyncGenerator[Dict[str, Any], None]:
    """Yield incremental deltas and a final metadata event from Gemini (or deterministic offline mode)."""
    question = _validate_tutor_payload(payload)
    raw_provider = (payload.get("provider") or "").strip().lower()
    provider = raw_provider or (settings.tutor_provider or "gemini").lower()
    if provider == "auto":
        provider = "gemini"

    if provider == "offline":
        res = _offline_tutor_answer(
            question,
            str(payload.get("level") or "beginner"),
            str(payload.get("code") or ""),
            str(payload.get("language") or "python"),
            payload.get("currentStep"),
            payload.get("problemTitle"),
            payload.get("lessonTitle"),
            payload.get("recentMistakes") or [],
        )
        answer = res["answer"]
        words = answer.split(" ")
        for idx in range(0, len(words), 6):
            piece = " ".join(words[idx : idx + 6]) + (" " if idx + 6 < len(words) else "")
            yield {"type": "chunk", "delta": piece}
            await asyncio.sleep(0.015)
        yield {"type": "complete", "result": res}
        return

    if provider == "openai":
        res = await ask_contextual_tutor(payload)
        yield {"type": "chunk", "delta": res["answer"]}
        yield {"type": "complete", "result": res}
        return

    client, target_model, contents, config, clean_q, has_code, key = _prepare_gemini_call(payload)
    timeout_sec = float(settings.gemini_timeout_sec or 25.0)
    full_chunks: List[str] = []
    logger.info("Gemini stream request model=%s history_turns=%d has_code=%s", target_model, len(contents) - 1, has_code)

    for attempt in range(3):
        emitted_any = False
        full_chunks = []
        try:
            stream_iter = await asyncio.wait_for(
                client.aio.models.generate_content_stream(model=target_model, contents=contents, config=config),
                timeout=timeout_sec,
            )
            async for chunk in stream_iter:
                delta = getattr(chunk, "text", None) or ""
                if delta:
                    emitted_any = True
                    full_chunks.append(delta)
                    yield {"type": "chunk", "delta": delta}

            full_text = "".join(full_chunks).strip()
            if not full_text:
                raise TutorServiceError(
                    "Google Gemini returned an empty stream. Please click Retry.",
                    status_code=502,
                    error_type="empty_response",
                    retryable=True,
                )

            yield {
                "type": "complete",
                "result": {
                    "answer": full_text,
                    "mode": "gemini",
                    "model": target_model,
                    "suggestedFollowUps": _suggest_follow_ups(clean_q, has_code),
                },
            }
            return
        except Exception as exc:
            if not emitted_any and attempt < 2 and _is_transient_gemini_error(exc):
                logger.warning("Transient Gemini stream error (attempt %d/3, retrying): %s", attempt + 1, type(exc).__name__)
                await asyncio.sleep(0.9 * (attempt + 1))
                continue
            raise _map_gemini_exception(exc, target_model, key) from exc
