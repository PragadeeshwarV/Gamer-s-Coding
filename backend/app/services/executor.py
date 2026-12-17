from __future__ import annotations

import json
import os
import shutil
import subprocess
import sys
from typing import Any, Dict

from ..core.config import EXECUTION_ENGINE_DIR, settings


def execute_visual_trace(code: str, language: str = "python") -> Dict[str, Any]:
    """
    Execute user code inside an isolated subprocess with strict timeout,
    minimal environment, and language-specific sandboxed tracer.
    """
    if not isinstance(code, str) or not code.strip():
        return {
            "success": False,
            "language": language,
            "totalSteps": 0,
            "events": [],
            "callGraph": {"nodes": [], "edges": []},
            "complexityEstimate": {"time": "O(1)", "space": "O(1)", "rationale": "Empty input."},
            "detectedConcepts": [],
            "error": {
                "errorType": "EmptyInputError",
                "message": "No code was provided to execute.",
                "line": 1,
                "friendlyExplanation": "Paste or write at least one line of code before running the visualizer.",
                "suggestedFix": "Try `a = 10` or load one of the beginner examples.",
            },
            "executionTimeMs": 0.0,
        }

    if len(code.encode("utf-8")) > settings.max_code_bytes:
        return {
            "success": False,
            "language": language,
            "totalSteps": 0,
            "events": [],
            "callGraph": {"nodes": [], "edges": []},
            "complexityEstimate": {"time": "N/A", "space": "N/A", "rationale": "Input exceeded size cap."},
            "detectedConcepts": [],
            "error": {
                "errorType": "PayloadTooLarge",
                "message": f"Code exceeds the {settings.max_code_bytes} byte execution sandbox limit.",
                "line": 1,
                "friendlyExplanation": "For large files, open the Large Codebase Explorer to inspect and run individual functions on demand.",
                "suggestedFix": "Isolate the specific function you want to trace.",
            },
            "executionTimeMs": 0.0,
        }

    lang = language.lower().strip()
    if lang == "python":
        cmd = [sys.executable, "-I", str(EXECUTION_ENGINE_DIR / "python_tracer.py")]
    elif lang in ("javascript", "js"):
        node_bin = shutil.which("node")
        if not node_bin:
            return {
                "success": False,
                "language": "javascript",
                "totalSteps": 0,
                "events": [],
                "callGraph": {"nodes": [], "edges": []},
                "complexityEstimate": {"time": "N/A", "space": "N/A", "rationale": "Node runtime unavailable."},
                "detectedConcepts": [],
                "error": {
                    "errorType": "RuntimeUnavailable",
                    "message": "Node.js binary was not found on the server.",
                    "line": 1,
                    "friendlyExplanation": "JavaScript tracing requires Node.js on the host.",
                    "suggestedFix": "Install Node.js or switch the language selector to Python.",
                },
                "executionTimeMs": 0.0,
            }
        cmd = [node_bin, str(EXECUTION_ENGINE_DIR / "js_runner.mjs")]
    else:
        return {
            "success": False,
            "language": lang,
            "totalSteps": 0,
            "events": [],
            "callGraph": {"nodes": [], "edges": []},
            "complexityEstimate": {"time": "N/A", "space": "N/A", "rationale": "Unsupported language."},
            "detectedConcepts": [],
            "error": {
                "errorType": "UnsupportedLanguage",
                "message": f"Language '{language}' is not supported for live tracing. Supported: python, javascript.",
                "line": 1,
                "friendlyExplanation": f"Currently live execution supports Python and JavaScript.",
                "suggestedFix": "Switch to Python or JavaScript.",
            },
            "executionTimeMs": 0.0,
        }

    # Minimal clean environment without host secrets
    safe_env = {
        "PATH": os.environ.get("PATH", ""),
        "SYSTEMROOT": os.environ.get("SYSTEMROOT", ""),
        "PYTHONIOENCODING": "utf-8",
    }

    payload = json.dumps({"code": code})
    try:
        proc = subprocess.run(
            cmd,
            input=payload,
            capture_output=True,
            text=True,
            timeout=settings.execution_timeout_sec,
            env=safe_env,
            cwd=str(EXECUTION_ENGINE_DIR),
        )
    except subprocess.TimeoutExpired:
        return {
            "success": False,
            "language": lang,
            "totalSteps": 0,
            "events": [],
            "callGraph": {"nodes": [], "edges": []},
            "complexityEstimate": {"time": "Timeout", "space": "N/A", "rationale": "Execution timed out."},
            "detectedConcepts": ["loop"],
            "error": {
                "errorType": "TimeoutError",
                "message": f"Execution stopped after {settings.execution_timeout_sec}s timeout.",
                "line": 1,
                "friendlyExplanation": "Your code took too long to finish—usually caused by an infinite loop whose exit condition never becomes False.",
                "suggestedFix": "Make sure your `while` loop counter updates on every pass or reduce input size.",
            },
            "executionTimeMs": settings.execution_timeout_sec * 1000,
        }

    if not proc.stdout.strip():
        return {
            "success": False,
            "language": lang,
            "totalSteps": 0,
            "events": [],
            "callGraph": {"nodes": [], "edges": []},
            "complexityEstimate": {"time": "N/A", "space": "N/A", "rationale": "No trace output produced."},
            "detectedConcepts": [],
            "error": {
                "errorType": "TracerError",
                "message": proc.stderr.strip() or "Execution process returned no output.",
                "line": 1,
                "friendlyExplanation": "The execution sandbox could not parse or run the snippet.",
                "suggestedFix": "Check syntax and try again.",
            },
            "executionTimeMs": 0.0,
        }

    try:
        return json.loads(proc.stdout)
    except json.JSONDecodeError:
        return {
            "success": False,
            "language": lang,
            "totalSteps": 0,
            "events": [],
            "callGraph": {"nodes": [], "edges": []},
            "complexityEstimate": {"time": "N/A", "space": "N/A", "rationale": "Malformed trace output."},
            "detectedConcepts": [],
            "error": {
                "errorType": "ParseError",
                "message": "Failed to decode tracer JSON output.",
                "line": 1,
                "friendlyExplanation": "Internal tracer output formatting error.",
                "suggestedFix": "Check if print output contains unusual control characters.",
            },
            "executionTimeMs": 0.0,
        }
