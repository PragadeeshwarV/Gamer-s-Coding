from __future__ import annotations

import json
from typing import Any, Dict, Optional
import httpx

from ..core.config import settings


def _offline_tutor_answer(
    question: str,
    level: str,
    code: str = "",
    current_step: Optional[Dict[str, Any]] = None,
    problem_title: Optional[str] = None,
) -> Dict[str, Any]:
    q = question.lower().strip()

    # Deterministic, step-grounded tutoring without inventing variable values
    if current_step:
        line = current_step.get("line", "?")
        code_line = current_step.get("codeLine", "")
        event_type = current_step.get("eventType", "")
        expl = current_step.get("explanation", {})
        base_expl = expl.get(level) or expl.get("beginner") or ""
        changed = current_step.get("changedVariables", [])
        stack = current_step.get("stack", [])
        top_frame = stack[-1] if stack else {}
        locals_list = top_frame.get("locals", [])
        vars_summary = ", ".join(f"`{v['name']} = {v['displayValue']}`" for v in locals_list[:6])

        if "error" in q or "wrong" in q or "fix" in q:
            err = current_step.get("errorDetail")
            if err:
                return {
                    "answer": f"At line {err['line']}, `{err['errorType']}` happened: {err['friendlyExplanation']} Suggested fix: {err['suggestedFix']}",
                    "mode": "offline-deterministic",
                    "suggestedFollowUps": ["How do I fix this line?", "Show me the variable values before the error"],
                }

        if "why" in q and ("change" in q or "variable" in q or "value" in q):
            if changed:
                math_d = current_step.get("mathDetail")
                if math_d:
                    return {
                        "answer": (
                            f"On line {line} (`{code_line}`), Python computed `{math_d['expression']}` which equaled `{math_d['resultValue']}`, "
                            f"and placed that new value into `{math_d['targetVar']}`."
                        ),
                        "mode": "offline-deterministic",
                        "suggestedFollowUps": ["What happens next?", "Explain this more simply"],
                    }
                return {
                    "answer": f"On line {line} (`{code_line}`), variable(s) {', '.join(changed)} changed because this statement assigned or mutated them. {base_expl}",
                    "mode": "offline-deterministic",
                    "suggestedFollowUps": ["What happens on the next line?", "Show all current variables"],
                }

        if "condition" in q or "if" in q or "branch" in q or "execute" in q:
            cond = current_step.get("conditionDetail")
            if cond:
                return {
                    "answer": (
                        f"The condition `{cond['expression']}` evaluated to `{cond['result']}`. "
                        f"Therefore it took the `{cond['takenBranch']}` path. ({cond['skippedReason']})"
                    ),
                    "mode": "offline-deterministic",
                    "suggestedFollowUps": ["What variables were checked?", "What happens next?"],
                }

        if "function" in q:
            return {
                "answer": (
                    "A function is a named reusable mini-machine: you pass inputs (arguments) in, it runs its steps inside its own temporary workspace (stack frame), and sends a `return` value back. "
                    + (f"Right now we are inside `{top_frame.get('functionName', 'main')}` at line {line}." if top_frame else "")
                ),
                "mode": "offline-deterministic",
                "suggestedFollowUps": ["What is the call stack?", "What does this line mean?"],
            }

        if "next" in q:
            return {
                "answer": (
                    f"We just completed line {line} (`{code_line}`). Click **Step Forward** (or press the Right Arrow key) to advance to the next traced instruction! "
                    + (f"Current variables in memory: {vars_summary}." if vars_summary else "")
                ),
                "mode": "offline-deterministic",
                "suggestedFollowUps": ["Explain this line more simply", "Why did this variable change?"],
            }

        if "simpl" in q or "beginner" in q or "what does this line" in q or "mean" in q:
            return {
                "answer": (
                    f"**Line {line}** (`{code_line}`): {expl.get('beginner', base_expl)}"
                    + (f"\n\nActive variables right now: {vars_summary}." if vars_summary else "")
                ),
                "mode": "offline-deterministic",
                "suggestedFollowUps": ["Give me another example", "What happens next?"],
            }

        return {
            "answer": (
                f"At step #{current_step.get('stepIndex', 0) + 1} (line {line}: `{code_line}` — `{event_type}`):\n"
                f"{base_expl}"
                + (f"\n\nCurrent scope `{top_frame.get('functionName', 'main')}` holds: {vars_summary}." if vars_summary else "")
            ),
            "mode": "offline-deterministic",
            "suggestedFollowUps": ["What does this line mean?", "Why did this variable change?", "What happens next?"],
        }

    # Problem-level or general beginner question without active trace step
    if "hint" in q:
        return {
            "answer": (
                f"Hint for {problem_title or 'this problem'}: Start by naming the inputs and outputs in plain English, trace the smallest example by hand (like 2 or 3 items), and watch which variable needs to update inside a loop."
            ),
            "mode": "offline-deterministic",
            "suggestedFollowUps": ["What data structure fits best?", "Explain the terminology"],
        }

    if "example" in q:
        return {
            "answer": "Try this tiny 3-line example in the editor: `x = 4`, `y = 6`, `total = x + y` — watch `4` and `6` travel into `total` to become `10`!",
            "mode": "offline-deterministic",
            "suggestedFollowUps": ["What is a variable?", "What is a loop?"],
        }

    return {
        "answer": (
            "I'm your visual coding tutor! Run or step through any code snippet on the left, then ask me about the active line, why a variable changed, why a condition branched, or how a concept like Node/Pointer works."
        ),
        "mode": "offline-deterministic",
        "suggestedFollowUps": ["What does this line mean?", "What is a function?", "Can you give me a hint?"],
    }


async def ask_contextual_tutor(payload: Dict[str, Any]) -> Dict[str, Any]:
    question = payload.get("question", "")
    level = payload.get("level", "beginner")
    code = payload.get("code", "")
    current_step = payload.get("currentStep")
    problem_title = payload.get("problemTitle")
    provider = (payload.get("provider") or "offline").lower()
    api_key = payload.get("apiKey") or ""
    model = payload.get("model") or ""

    if provider == "openai":
        key = api_key or settings.openai_api_key
        if not key:
            res = _offline_tutor_answer(question, level, code, current_step, problem_title)
            res["notice"] = "No OpenAI API key configured; answered using deterministic offline trace tutor."
            return res

        system_prompt = (
            f"You are an encouraging visual programming tutor for a {level}-level learner. "
            "Never fabricate variable values or execution order. Ground your explanation strictly in the supplied trace state."
        )
        context_blob = json.dumps({
            "problemTitle": problem_title,
            "currentStep": current_step,
            "codeSnippet": code[:2000],
        })
        try:
            async with httpx.AsyncClient(timeout=15.0) as client:
                resp = await client.post(
                    "https://api.openai.com/v1/chat/completions",
                    headers={"Authorization": f"Bearer {key}", "Content-Type": "application/json"},
                    json={
                        "model": model or "gpt-4o-mini",
                        "messages": [
                            {"role": "system", "content": system_prompt},
                            {"role": "user", "content": f"Execution context: {context_blob}\n\nStudent question: {question}"},
                        ],
                        "temperature": 0.3,
                    },
                )
                resp.raise_for_status()
                data = resp.json()
                text = data["choices"][0]["message"]["content"]
                return {
                    "answer": text,
                    "mode": "openai",
                    "suggestedFollowUps": ["Explain this more simply", "What happens next?"],
                }
        except Exception:
            res = _offline_tutor_answer(question, level, code, current_step, problem_title)
            res["notice"] = "External AI provider unreachable; fell back seamlessly to offline trace tutor."
            return res

    if provider == "gemini":
        key = api_key or settings.gemini_api_key
        if not key:
            res = _offline_tutor_answer(question, level, code, current_step, problem_title)
            res["notice"] = "No Gemini API key configured; answered using deterministic offline trace tutor."
            return res
        target_model = model or "gemini-2.5-flash"
        url = f"https://generativelanguage.googleapis.com/v1beta/models/{target_model}:generateContent?key={key}"
        prompt_text = (
            f"Level: {level}. Never invent variable values; rely on the provided execution step.\n"
            f"Step Context: {json.dumps(current_step)}\nCode:\n{code[:2000]}\n\nQuestion: {question}"
        )
        try:
            async with httpx.AsyncClient(timeout=15.0) as client:
                resp = await client.post(
                    url,
                    json={"contents": [{"parts": [{"text": prompt_text}]}]},
                )
                resp.raise_for_status()
                data = resp.json()
                text = data["candidates"][0]["content"]["parts"][0]["text"]
                return {
                    "answer": text,
                    "mode": "gemini",
                    "suggestedFollowUps": ["Give me another example", "What happens next?"],
                }
        except Exception:
            res = _offline_tutor_answer(question, level, code, current_step, problem_title)
            res["notice"] = "Gemini API request fell back to deterministic offline trace tutor."
            return res

    return _offline_tutor_answer(question, level, code, current_step, problem_title)
