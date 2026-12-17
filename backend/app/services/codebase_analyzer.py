from __future__ import annotations

import ast
import re
from typing import Any, Dict, List, Set


def _summarize_function_ast(node: ast.FunctionDef | ast.AsyncFunctionDef) -> Dict[str, Any]:
    calls: List[str] = []
    loops = 0
    branches = 0
    for child in ast.walk(node):
        if isinstance(child, (ast.For, ast.While, ast.AsyncFor)):
            loops += 1
        elif isinstance(child, ast.If):
            branches += 1
        elif isinstance(child, ast.Call):
            if isinstance(child.func, ast.Name):
                calls.append(child.func.id)
            elif isinstance(child.func, ast.Attribute):
                calls.append(child.func.attr)

    args = [a.arg for a in node.args.args]
    signature = f"{node.name}({', '.join(args)})"
    doc = ast.get_docstring(node) or ""
    complexity = 1 + loops * 2 + branches

    if doc:
        summary = doc.splitlines()[0].strip()
    else:
        parts = []
        if args:
            parts.append(f"takes {', '.join(args)}")
        if loops:
            parts.append(f"repeats work in {loops} loop(s)")
        if branches:
            parts.append(f"checks {branches} condition(s)")
        if calls:
            unique_calls = list(dict.fromkeys(calls))[:3]
            parts.append(f"calls {', '.join(unique_calls)}")
        summary = (
            f"Function `{node.name}` " + (", ".join(parts) if parts else "performs a focused task") + "."
        )

    return {
        "signature": signature,
        "docstring": doc,
        "calls": list(dict.fromkeys(calls)),
        "complexityScore": complexity,
        "beginnerSummary": summary,
    }


def _analyze_python_file(path: str, content: str) -> Dict[str, Any]:
    lines = content.splitlines()
    imports: List[str] = []
    symbols: List[Dict[str, Any]] = []

    try:
        tree = ast.parse(content)
    except SyntaxError:
        return {
            "path": path,
            "name": path.split("/")[-1],
            "language": "python",
            "lineCount": len(lines),
            "imports": [],
            "symbols": [],
            "previewSnippet": "\n".join(lines[:20]),
        }

    for node in tree.body:
        if isinstance(node, ast.Import):
            for alias in node.names:
                imports.append(alias.name)
        elif isinstance(node, ast.ImportFrom):
            if node.module:
                imports.append(node.module)
        elif isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef)):
            info = _summarize_function_ast(node)
            symbols.append({
                "id": f"{path}::{node.name}",
                "name": node.name,
                "kind": "function",
                "filePath": path,
                "startLine": node.lineno,
                "endLine": getattr(node, "end_lineno", node.lineno),
                "signature": info["signature"],
                "docstring": info["docstring"],
                "calls": info["calls"],
                "calledBy": [],
                "complexityScore": info["complexityScore"],
                "beginnerSummary": info["beginnerSummary"],
            })
        elif isinstance(node, ast.ClassDef):
            doc = ast.get_docstring(node) or ""
            symbols.append({
                "id": f"{path}::{node.name}",
                "name": node.name,
                "kind": "class",
                "filePath": path,
                "startLine": node.lineno,
                "endLine": getattr(node, "end_lineno", node.lineno),
                "signature": f"class {node.name}",
                "docstring": doc,
                "calls": [],
                "calledBy": [],
                "complexityScore": 1,
                "beginnerSummary": doc.splitlines()[0] if doc else f"Blueprint `{node.name}` grouping data and related methods.",
            })
            for item in node.body:
                if isinstance(item, (ast.FunctionDef, ast.AsyncFunctionDef)):
                    info = _summarize_function_ast(item)
                    symbols.append({
                        "id": f"{path}::{node.name}.{item.name}",
                        "name": f"{node.name}.{item.name}",
                        "kind": "method",
                        "filePath": path,
                        "startLine": item.lineno,
                        "endLine": getattr(item, "end_lineno", item.lineno),
                        "signature": f"{node.name}.{info['signature']}",
                        "docstring": info["docstring"],
                        "calls": info["calls"],
                        "calledBy": [],
                        "complexityScore": info["complexityScore"],
                        "beginnerSummary": info["beginnerSummary"],
                    })

    return {
        "path": path,
        "name": path.split("/")[-1],
        "language": "python",
        "lineCount": len(lines),
        "imports": list(dict.fromkeys(imports)),
        "symbols": symbols,
        "previewSnippet": "\n".join(lines[:25]),
    }


def _find_brace_end(lines: List[str], start_idx: int) -> int:
    depth = 0
    opened = False
    for idx in range(start_idx, len(lines)):
        for ch in lines[idx]:
            if ch == "{":
                depth += 1
                opened = True
            elif ch == "}":
                depth -= 1
                if opened and depth <= 0:
                    return idx + 1
    return min(len(lines), start_idx + 25)


def _analyze_brace_language_file(path: str, content: str, language: str) -> Dict[str, Any]:
    lines = content.splitlines()
    imports: List[str] = []
    symbols: List[Dict[str, Any]] = []

    imp_re = re.compile(r"""(?:import\s+.*?\s+from\s+['"]([^'"]+)['"]|#include\s+[<"]([^>"]+)[>"]|import\s+["']([^"']+)["']|using\s+([\w.]+);)""")
    cls_re = re.compile(r"""(?:export\s+|public\s+|private\s+)?(?:class|struct|interface)\s+([a-zA-Z_][\w]*)""")
    fn_patterns = [
        re.compile(r"""(?:export\s+)?(?:async\s+)?function\s+([a-zA-Z_$][\w$]*)\s*\(([^)]*)\)"""),
        re.compile(r"""^func\s+(?:\([^)]+\)\s+)?([a-zA-Z_]\w*)\s*\(([^)]*)\)"""),
        re.compile(r"""^(?:pub\s+)?fn\s+([a-zA-Z_]\w*)\s*\(([^)]*)\)"""),
        re.compile(r"""^(?:public\s+|private\s+|protected\s+)?(?:static\s+)?(?:async\s+)?(?:[\w<>\[\]*]+\s+)+([a-zA-Z_]\w*)\s*\(([^)]*)\)\s*(?:\{|$)"""),
    ]

    for idx, line in enumerate(lines, start=1):
        stripped = line.strip()
        m_imp = imp_re.search(stripped)
        if m_imp:
            mod = next((g for g in m_imp.groups() if g), None)
            if mod:
                imports.append(mod)

        m_cls = cls_re.search(stripped)
        if m_cls:
            cname = m_cls.group(1)
            symbols.append({
                "id": f"{path}::{cname}",
                "name": cname,
                "kind": "class",
                "filePath": path,
                "startLine": idx,
                "endLine": _find_brace_end(lines, idx - 1),
                "signature": f"class {cname}",
                "calls": [],
                "calledBy": [],
                "complexityScore": 2,
                "beginnerSummary": f"Type/blueprint `{cname}` organizing related data and behavior.",
            })
            continue

        if any(stripped.startswith(k) for k in ("if", "for", "while", "switch", "catch", "else")):
            continue

        for fn_re in fn_patterns:
            m_fn = fn_re.search(stripped)
            if m_fn:
                fname, params = m_fn.group(1), m_fn.group(2)
                if fname in ("if", "for", "while", "switch", "return", "sizeof"):
                    break
                end_line = _find_brace_end(lines, idx - 1)
                body_slice = "\n".join(lines[idx - 1 : end_line])
                called = list(dict.fromkeys(re.findall(r"\b([a-zA-Z_$][\w$]*)\s*\(", body_slice)))
                called = [c for c in called if c not in (fname, "if", "for", "while", "switch", "return", "printf", "println")]
                symbols.append({
                    "id": f"{path}::{fname}",
                    "name": fname,
                    "kind": "function",
                    "filePath": path,
                    "startLine": idx,
                    "endLine": end_line,
                    "signature": f"{fname}({params})",
                    "calls": called[:8],
                    "calledBy": [],
                    "complexityScore": 1 + len(called),
                    "beginnerSummary": f"Function `{fname}` takes ({params or 'no inputs'}) and runs its step-by-step logic.",
                })
                break

    return {
        "path": path,
        "name": path.split("/")[-1],
        "language": language,
        "lineCount": len(lines),
        "imports": list(dict.fromkeys(imports)),
        "symbols": symbols,
        "previewSnippet": "\n".join(lines[:25]),
    }


def _analyze_sql_file(path: str, content: str) -> Dict[str, Any]:
    lines = content.splitlines()
    symbols: List[Dict[str, Any]] = []
    for idx, line in enumerate(lines, start=1):
        s = line.strip()
        if re.match(r"^(CREATE|INSERT|SELECT|UPDATE|DELETE)\b", s, re.IGNORECASE):
            op = s.split()[0].upper()
            symbols.append({
                "id": f"{path}::sql_{idx}",
                "name": f"{op} (line {idx})",
                "kind": "query",
                "filePath": path,
                "startLine": idx,
                "endLine": idx,
                "signature": s[:60],
                "calls": [],
                "calledBy": [],
                "complexityScore": 1,
                "beginnerSummary": f"SQL {op} statement on line {idx}.",
            })
    return {
        "path": path,
        "name": path.split("/")[-1],
        "language": "sql",
        "lineCount": len(lines),
        "imports": [],
        "symbols": symbols,
        "previewSnippet": "\n".join(lines[:25]),
    }


def _analyze_web_file(path: str, content: str, language: str) -> Dict[str, Any]:
    lines = content.splitlines()
    symbols: List[Dict[str, Any]] = []
    if language == "css":
        for idx, line in enumerate(lines, start=1):
            m = re.match(r"^\s*([.#a-zA-Z][^{]+)\{", line)
            if m:
                sel = m.group(1).strip()
                symbols.append({
                    "id": f"{path}::{sel}_{idx}",
                    "name": sel,
                    "kind": "selector",
                    "filePath": path,
                    "startLine": idx,
                    "endLine": _find_brace_end(lines, idx - 1),
                    "signature": f"{sel} {{ ... }}",
                    "calls": [],
                    "calledBy": [],
                    "complexityScore": 1,
                    "beginnerSummary": f"CSS rule styling `{sel}` elements.",
                })
    else:
        for idx, line in enumerate(lines, start=1):
            m = re.search(r"<([a-zA-Z][a-zA-Z0-9]*)\b", line)
            if m:
                tag = m.group(1).lower()
                symbols.append({
                    "id": f"{path}::{tag}_{idx}",
                    "name": f"<{tag}>",
                    "kind": "tag",
                    "filePath": path,
                    "startLine": idx,
                    "endLine": idx,
                    "signature": f"<{tag}>",
                    "calls": [],
                    "calledBy": [],
                    "complexityScore": 1,
                    "beginnerSummary": f"HTML `<{tag}>` element on line {idx}.",
                })
    return {
        "path": path,
        "name": path.split("/")[-1],
        "language": language,
        "lineCount": len(lines),
        "imports": [],
        "symbols": symbols[:40],
        "previewSnippet": "\n".join(lines[:25]),
    }


EXT_LANG_MAP = {
    "py": "python",
    "js": "javascript",
    "jsx": "javascript",
    "mjs": "javascript",
    "ts": "typescript",
    "tsx": "typescript",
    "c": "c",
    "h": "c",
    "cpp": "cpp",
    "cc": "cpp",
    "cxx": "cpp",
    "hpp": "cpp",
    "java": "java",
    "cs": "csharp",
    "go": "go",
    "rs": "rust",
    "php": "php",
    "dart": "dart",
    "sql": "sql",
    "html": "html",
    "htm": "html",
    "css": "css",
}


def analyze_codebase(project_name: str, files: List[Dict[str, str]]) -> Dict[str, Any]:
    parsed_files: List[Dict[str, Any]] = []
    all_symbols_by_name: Dict[str, Dict[str, Any]] = {}
    total_lines = 0

    for f in files:
        path = f.get("path", "untitled.py").replace("\\", "/")
        content = f.get("content", "")
        ext = path.split(".")[-1].lower() if "." in path else "py"
        lang = EXT_LANG_MAP.get(ext, ext)

        if lang == "python":
            parsed = _analyze_python_file(path, content)
        elif lang == "sql":
            parsed = _analyze_sql_file(path, content)
        elif lang in ("html", "css"):
            parsed = _analyze_web_file(path, content, lang)
        elif lang in ("javascript", "typescript", "c", "cpp", "java", "csharp", "go", "rust", "php", "dart"):
            parsed = _analyze_brace_language_file(path, content, lang)
        else:
            lines = content.splitlines()
            parsed = {
                "path": path,
                "name": path.split("/")[-1],
                "language": lang,
                "lineCount": len(lines),
                "imports": [],
                "symbols": [],
                "previewSnippet": "\n".join(lines[:25]),
            }
        total_lines += parsed["lineCount"]
        parsed_files.append(parsed)
        for sym in parsed["symbols"]:
            short_name = sym["name"].split(".")[-1]
            all_symbols_by_name[sym["name"]] = sym
            all_symbols_by_name.setdefault(short_name, sym)

    call_graph_edges: List[Dict[str, str]] = []
    seen_edges: Set[tuple] = set()
    for f in parsed_files:
        for sym in f["symbols"]:
            for target_call in sym["calls"]:
                target_sym = all_symbols_by_name.get(target_call)
                if target_sym and target_sym["id"] != sym["id"]:
                    if sym["name"] not in target_sym["calledBy"]:
                        target_sym["calledBy"].append(sym["name"])
                    key = (sym["name"], target_sym["name"], f["path"], target_sym["filePath"])
                    if key not in seen_edges:
                        seen_edges.add(key)
                        call_graph_edges.append({
                            "from": sym["name"],
                            "to": target_sym["name"],
                            "fromFile": f["path"],
                            "toFile": target_sym["filePath"],
                        })

    file_names = {f["path"].rsplit(".", 1)[0].split("/")[-1]: f["path"] for f in parsed_files}
    dependency_edges: List[Dict[str, str]] = []
    for f in parsed_files:
        for imp in f["imports"]:
            mod = imp.split(".")[-1].split("/")[-1]
            if mod in file_names and file_names[mod] != f["path"]:
                dependency_edges.append({
                    "from": f["path"],
                    "to": file_names[mod],
                    "label": f"imports {imp}",
                })

    entry_points: List[str] = []
    for f in parsed_files:
        for sym in f["symbols"]:
            if sym["kind"] == "function" and (
                not sym["calledBy"] or sym["name"].lower() in ("main", "run", "start", "handler", "app")
            ):
                entry_points.append(sym["id"])

    architecture_flow: List[Dict[str, Any]] = []
    step_num = 1
    ordered_syms = sorted(
        [s for f in parsed_files for s in f["symbols"] if s["kind"] in ("function", "method", "query", "selector")],
        key=lambda s: (0 if not s["calledBy"] else 1, s["filePath"], s["startLine"]),
    )
    for sym in ordered_syms[:14]:
        architecture_flow.append({
            "step": step_num,
            "label": sym["name"],
            "symbolId": sym["id"],
            "filePath": sym["filePath"],
            "description": sym["beginnerSummary"],
        })
        step_num += 1

    return {
        "projectName": project_name,
        "totalFiles": len(parsed_files),
        "totalLines": total_lines,
        "files": parsed_files,
        "architectureFlow": architecture_flow,
        "dependencyEdges": dependency_edges,
        "callGraphEdges": call_graph_edges,
        "entryPoints": entry_points[:8],
        "overviewSummary": (
            f"Scanned {len(parsed_files)} file(s) totaling {total_lines} lines, discovering "
            f"{sum(len(f['symbols']) for f in parsed_files)} symbols and {len(call_graph_edges)} call connections. "
            "Click any symbol in the map or file tree to inspect its lines and run it in isolation."
        ),
    }
