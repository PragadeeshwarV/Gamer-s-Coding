from __future__ import annotations

import json
import os
import shutil
import subprocess
import sys
from typing import Any, Dict

from ..core.config import EXECUTION_ENGINE_DIR, settings

LANGUAGE_ALIASES = {
    "py": "python",
    "python": "python",
    "python3": "python",
    "js": "javascript",
    "javascript": "javascript",
    "ts": "typescript",
    "typescript": "typescript",
    "c": "c",
    "cpp": "cpp",
    "c++": "cpp",
    "cc": "cpp",
    "java": "java",
    "dart": "dart",
    "go": "go",
    "golang": "go",
    "rust": "rust",
    "rs": "rust",
    "php": "php",
    "csharp": "csharp",
    "c#": "csharp",
    "cs": "csharp",
    "sql": "sql",
    "html": "html",
    "htm": "html",
    "css": "css",
}

POLYGLOT_LANGUAGES = {"c", "cpp", "csharp", "go", "rust", "php", "dart"}


def execute_visual_trace(code: str, language: str = "python") -> Dict[str, Any]:
    """
    Execute user code inside an isolated subprocess with strict timeout,
    minimal environment, and language-specific sandboxed tracer.
    """
    lang = LANGUAGE_ALIASES.get(language.lower().strip(), language.lower().strip())

    if not isinstance(code, str) or not code.strip():
        return {
            "success": False,
            "language": lang,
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
                "suggestedFix": "Try loading one of the beginner examples above.",
            },
            "executionTimeMs": 0.0,
        }

    if len(code.encode("utf-8")) > settings.max_code_bytes:
        return {
            "success": False,
            "language": lang,
            "totalSteps": 0,
            "events": [],
            "callGraph": {"nodes": [], "edges": []},
            "complexityEstimate": {"time": "N/A", "space": "N/A", "rationale": "Input exceeded size cap."},
            "detectedConcepts": [],
            "error": {
                "errorType": "PayloadTooLarge",
                "message": f"Code exceeds the {settings.max_code_bytes} byte execution sandbox limit.",
                "line": 1,
                "friendlyExplanation": "For large files, switch to Project Explorer to inspect and run individual functions on demand.",
                "suggestedFix": "Isolate the specific function you want to trace.",
            },
            "executionTimeMs": 0.0,
        }

    def _py_cmd(script_name: str, isolated: bool = True) -> list[str]:
        script_path = str(EXECUTION_ENGINE_DIR / script_name)
        if getattr(sys, "frozen", False):
            return [sys.executable, "--engine-script", script_path]
        return [sys.executable, "-I", script_path] if isolated else [sys.executable, script_path]

    if lang == "python":
        cmd = _py_cmd("python_tracer.py", isolated=True)
    elif lang in ("javascript", "typescript"):
        node_bin = shutil.which("node")
        if not node_bin:
            return {
                "success": False,
                "language": lang,
                "totalSteps": 0,
                "events": [],
                "callGraph": {"nodes": [], "edges": []},
                "complexityEstimate": {"time": "N/A", "space": "N/A", "rationale": "Node runtime unavailable."},
                "detectedConcepts": [],
                "error": {
                    "errorType": "RuntimeUnavailable",
                    "message": "Node.js binary was not found on the server.",
                    "line": 1,
                    "friendlyExplanation": f"{lang.title()} tracing requires Node.js on the host.",
                    "suggestedFix": "Install Node.js or switch the language selector to Python.",
                },
                "executionTimeMs": 0.0,
            }
        cmd = [node_bin, str(EXECUTION_ENGINE_DIR / "js_runner.mjs")]
    elif lang == "sql":
        cmd = _py_cmd("sql_tracer.py", isolated=True)
    elif lang in ("html", "css"):
        cmd = _py_cmd("web_tracer.py", isolated=True)
    elif lang == "java":
        cmd = _py_cmd("java_tracer.py", isolated=False)
    elif lang in POLYGLOT_LANGUAGES:
        cmd = _py_cmd("polyglot_tracer.py", isolated=True)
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
                "message": f"Language '{language}' is not supported.",
                "line": 1,
                "friendlyExplanation": "Pick one of the 14 supported languages from the dropdown.",
                "suggestedFix": "Choose Python, C, C++, Java, JS, TS, Dart, Go, Rust, PHP, C#, SQL, HTML, or CSS.",
            },
            "executionTimeMs": 0.0,
        }

    # Minimal clean environment without host secrets
    safe_env = {
        "PATH": os.environ.get("PATH", ""),
        "SYSTEMROOT": os.environ.get("SYSTEMROOT", ""),
        "PYTHONIOENCODING": "utf-8",
        "TEMP": os.environ.get("TEMP", ""),
        "TMP": os.environ.get("TMP", ""),
        "TMPDIR": os.environ.get("TMPDIR", "/tmp" if os.name != "nt" else os.environ.get("TEMP", "")),
    }

    payload = json.dumps({"code": code, "language": lang})
    timeout_sec = max(settings.execution_timeout_sec, 8.0) if lang == "java" else settings.execution_timeout_sec
    try:
        proc = subprocess.run(
            cmd,
            input=payload,
            capture_output=True,
            text=True,
            timeout=timeout_sec,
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
                "message": f"Execution stopped after {timeout_sec}s timeout.",
                "line": 1,
                "friendlyExplanation": "Your code took too long to finish—usually caused by an infinite loop whose exit condition never stops.",
                "suggestedFix": "Make sure your loop counter updates on every pass or reduce input size.",
            },
            "executionTimeMs": timeout_sec * 1000,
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
        return json.loads(proc.stdout, parse_constant=str)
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
