from __future__ import annotations

import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import time
from typing import Any, Dict, List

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
    "ruby": "ruby",
    "rb": "ruby",
    "kotlin": "kotlin",
    "kt": "kotlin",
    "kts": "kotlin",
    "swift": "swift",
    "sql": "sql",
    "html": "html",
    "htm": "html",
    "css": "css",
}

POLYGLOT_LANGUAGES = {"c", "cpp", "csharp", "go", "rust", "php", "dart"}
HOST_BINARY_LANGUAGES = {
    "ruby": ("ruby", ".rb"),
    "kotlin": ("kotlinc", ".kt"),
    "swift": ("swift", ".swift"),
}


def get_language_runtime_catalog() -> List[Dict[str, Any]]:
    has_node = bool(shutil.which("node"))
    has_javac = bool(shutil.which("javac") and shutil.which("java"))
    has_gcc = bool(shutil.which("gcc"))
    has_gpp = bool(shutil.which("g++"))
    has_go = bool(shutil.which("go"))
    has_rust = bool(shutil.which("rustc"))
    has_php = bool(shutil.which("php"))
    has_dart = bool(shutil.which("dart"))
    has_dotnet = bool(shutil.which("dotnet"))
    has_ruby = bool(shutil.which("ruby"))
    has_kotlin = bool(shutil.which("kotlinc") and shutil.which("java"))
    has_swift = bool(shutil.which("swift"))

    return [
        {"id": "python", "label": "Python 3", "category": "executable", "executionSupported": True, "mode": "native_vm", "runtimeLabel": "Python 3 AST Sandbox"},
        {"id": "javascript", "label": "JavaScript", "category": "executable", "executionSupported": has_node, "mode": "native_vm" if has_node else "runtime_unavailable", "runtimeLabel": "Node.js VM" if has_node else "Node.js Missing"},
        {"id": "typescript", "label": "TypeScript", "category": "executable", "executionSupported": has_node, "mode": "native_vm" if has_node else "runtime_unavailable", "runtimeLabel": "TS + Node.js VM" if has_node else "Node.js Missing"},
        {"id": "java", "label": "Java", "category": "executable", "executionSupported": True, "mode": "native_compiler" if has_javac else "educational_interpreter", "runtimeLabel": "JDK javac Sandbox" if has_javac else "Core Java Tracer"},
        {"id": "c", "label": "C", "category": "executable", "executionSupported": True, "mode": "native_compiler" if has_gcc else "educational_interpreter", "runtimeLabel": "GCC Sandbox" if has_gcc else "Core C Tracer (Subset)"},
        {"id": "cpp", "label": "C++", "category": "executable", "executionSupported": True, "mode": "native_compiler" if has_gpp else "educational_interpreter", "runtimeLabel": "G++ Sandbox" if has_gpp else "Core C++ Tracer (Subset)"},
        {"id": "csharp", "label": "C#", "category": "executable", "executionSupported": True, "mode": "educational_interpreter", "runtimeLabel": ".NET Host + Core Tracer" if has_dotnet else "Core C# Tracer (Subset)"},
        {"id": "go", "label": "Go", "category": "executable", "executionSupported": True, "mode": "educational_interpreter", "runtimeLabel": "Go Toolchain / Core Tracer" if has_go else "Core Go Tracer (Subset)"},
        {"id": "rust", "label": "Rust", "category": "executable", "executionSupported": True, "mode": "educational_interpreter", "runtimeLabel": "Rustc / Core Tracer" if has_rust else "Core Rust Tracer (Subset)"},
        {"id": "php", "label": "PHP", "category": "executable", "executionSupported": True, "mode": "educational_interpreter", "runtimeLabel": "PHP CLI / Core Tracer" if has_php else "Core PHP Tracer (Subset)"},
        {"id": "dart", "label": "Dart", "category": "executable", "executionSupported": True, "mode": "educational_interpreter", "runtimeLabel": "Dart SDK / Core Tracer" if has_dart else "Core Dart Tracer (Subset)"},
        {"id": "ruby", "label": "Ruby", "category": "executable", "executionSupported": has_ruby, "mode": "native_vm" if has_ruby else "runtime_unavailable", "runtimeLabel": "Ruby MRI Sandbox" if has_ruby else "Runtime Not Installed"},
        {"id": "kotlin", "label": "Kotlin", "category": "executable", "executionSupported": has_kotlin, "mode": "native_compiler" if has_kotlin else "runtime_unavailable", "runtimeLabel": "kotlinc JVM Sandbox" if has_kotlin else "Runtime Not Installed"},
        {"id": "swift", "label": "Swift", "category": "executable", "executionSupported": has_swift, "mode": "native_compiler" if has_swift else "runtime_unavailable", "runtimeLabel": "Swift CLI Sandbox" if has_swift else "Runtime Not Installed"},
        {"id": "sql", "label": "SQL (SQLite Practice DB)", "category": "query", "executionSupported": True, "mode": "sqlite_memory", "runtimeLabel": "In-Memory SQLite DB"},
        {"id": "html", "label": "HTML", "category": "markup_style", "executionSupported": True, "mode": "dom_preview", "runtimeLabel": "DOM Tree + Live Preview"},
        {"id": "css", "label": "CSS", "category": "markup_style", "executionSupported": True, "mode": "dom_preview", "runtimeLabel": "Box Model + Live Preview"},
    ]


def _run_host_binary_isolated(lang: str, binary_name: str, ext: str, code: str, timeout_sec: float) -> Dict[str, Any]:
    binary_path = shutil.which(binary_name)
    if not binary_path or (lang == "kotlin" and not shutil.which("java")):
        return {
            "success": False,
            "language": lang,
            "totalSteps": 0,
            "events": [],
            "callGraph": {"nodes": [], "edges": []},
            "complexityEstimate": {"time": "N/A", "space": "N/A", "rationale": f"{binary_name} runtime unavailable."},
            "detectedConcepts": [],
            "error": {
                "errorType": "RuntimeUnavailable",
                "message": f"Execution runtime for '{lang.title()}' ({binary_name}) is not installed on this server.",
                "line": 1,
                "friendlyExplanation": f"Editing, syntax highlighting, and saving {lang.title()} code works, but executing requires '{binary_name}' on the host.",
                "suggestedFix": "Switch to Python, JavaScript, TypeScript, Java, C, C++, SQL, HTML, or CSS for live execution here.",
            },
            "executionTimeMs": 0.0,
        }

    safe_env = {
        "PATH": os.environ.get("PATH", ""),
        "SYSTEMROOT": os.environ.get("SYSTEMROOT", ""),
        "TEMP": os.environ.get("TEMP", ""),
        "TMP": os.environ.get("TMP", ""),
        "TMPDIR": os.environ.get("TMPDIR", "/tmp" if os.name != "nt" else os.environ.get("TEMP", "")),
    }
    t0 = time.perf_counter()
    with tempfile.TemporaryDirectory(prefix="gc_iso_") as tmpdir:
        src = Path(tmpdir) / f"Main{ext}"
        src.write_text(code, encoding="utf-8")
        try:
            if lang == "kotlin":
                jar_path = Path(tmpdir) / "main.jar"
                comp = subprocess.run(
                    [binary_path, str(src), "-include-runtime", "-d", str(jar_path)],
                    capture_output=True,
                    text=True,
                    timeout=max(timeout_sec, 10.0),
                    env=safe_env,
                    cwd=tmpdir,
                )
                if comp.returncode != 0:
                    return {
                        "success": False,
                        "language": lang,
                        "totalSteps": 0,
                        "events": [],
                        "callGraph": {"nodes": [], "edges": []},
                        "complexityEstimate": {"time": "N/A", "space": "N/A", "rationale": "Compilation failed."},
                        "detectedConcepts": [],
                        "error": {
                            "errorType": "CompileError",
                            "message": (comp.stderr or comp.stdout or "Kotlin compile error.").strip(),
                            "line": 1,
                            "friendlyExplanation": "Kotlin compiler reported a syntax or type issue.",
                            "suggestedFix": "Review the compiler diagnostic above.",
                        },
                        "executionTimeMs": round((time.perf_counter() - t0) * 1000, 2),
                    }
                proc = subprocess.run(
                    [shutil.which("java") or "java", "-jar", str(jar_path)],
                    capture_output=True,
                    text=True,
                    timeout=timeout_sec,
                    env=safe_env,
                    cwd=tmpdir,
                )
            else:
                proc = subprocess.run(
                    [binary_path, str(src)],
                    capture_output=True,
                    text=True,
                    timeout=timeout_sec,
                    env=safe_env,
                    cwd=tmpdir,
                )
        except subprocess.TimeoutExpired:
            return {
                "success": False,
                "language": lang,
                "totalSteps": 0,
                "events": [],
                "callGraph": {"nodes": [], "edges": []},
                "complexityEstimate": {"time": "Timeout", "space": "N/A", "rationale": "Execution timed out."},
                "detectedConcepts": [],
                "error": {
                    "errorType": "TimeoutError",
                    "message": f"Execution stopped after {timeout_sec}s timeout.",
                    "line": 1,
                    "friendlyExplanation": "Your program exceeded the sandbox time limit.",
                    "suggestedFix": "Check for infinite loops or long-running computations.",
                },
                "executionTimeMs": round(timeout_sec * 1000, 2),
            }

        elapsed_ms = round((time.perf_counter() - t0) * 1000, 2)
        out_lines = proc.stdout.splitlines() if proc.stdout else []
        if proc.returncode != 0:
            return {
                "success": False,
                "language": lang,
                "totalSteps": 0,
                "events": [],
                "callGraph": {"nodes": [], "edges": []},
                "complexityEstimate": {"time": "N/A", "space": "N/A", "rationale": "Runtime error."},
                "detectedConcepts": [],
                "error": {
                    "errorType": "RuntimeError",
                    "message": (proc.stderr or proc.stdout or f"Process exited with code {proc.returncode}").strip(),
                    "line": 1,
                    "friendlyExplanation": f"The {lang.title()} runtime exited with an error.",
                    "suggestedFix": "Inspect the error message above.",
                },
                "executionTimeMs": elapsed_ms,
            }

        return {
            "success": True,
            "language": lang,
            "executionMode": "native_compiler" if lang in ("kotlin", "swift") else "native_vm",
            "capabilityNote": f"Isolated {lang.title()} Host Runtime",
            "totalSteps": 1,
            "events": [
                {
                    "stepIndex": 0,
                    "eventType": "print_output",
                    "line": 1,
                    "codeLine": code.splitlines()[0] if code.splitlines() else "",
                    "timestampMs": elapsed_ms,
                    "explanation": {
                        "beginner": f"Executed {lang.title()} program cleanly in an isolated temporary directory.",
                        "intermediate": f"{lang.title()} stdout captured.",
                        "advanced": f"{binary_name} exited 0 in {elapsed_ms} ms.",
                    },
                    "conceptTag": "output",
                    "stack": [],
                    "heap": [],
                    "linkedLists": [],
                    "stdout": out_lines,
                    "changedVariables": [],
                    "animationMetadata": {"durationMs": 500, "emphasis": "none", "soundCue": "tick"},
                }
            ],
            "callGraph": {"nodes": [], "edges": []},
            "complexityEstimate": {"time": "Measured", "space": "Measured", "rationale": f"Executed via {binary_name}."},
            "detectedConcepts": [],
            "executionTimeMs": elapsed_ms,
        }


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
    elif lang in HOST_BINARY_LANGUAGES:
        bin_name, ext = HOST_BINARY_LANGUAGES[lang]
        return _run_host_binary_isolated(lang, bin_name, ext, code, settings.execution_timeout_sec)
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
                "friendlyExplanation": "Pick one of the supported languages from the searchable selector.",
                "suggestedFix": "Choose Python, C, C++, Java, JavaScript, TypeScript, C#, Go, Rust, PHP, Ruby, Kotlin, Swift, Dart, SQL, HTML, or CSS.",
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
    timeout_sec = max(settings.execution_timeout_sec, 16.0) if lang == "java" else settings.execution_timeout_sec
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
