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


def _analyze_js_ts_file(path: str, content: str, language: str) -> Dict[str, Any]:
    lines = content.splitlines()
    imports: List[str] = []
    symbols: List[Dict[str, Any]] = []

    imp_re = re.compile(r"""import\s+.*?\s+from\s+['"]([^'"]+)['"]""")
    fn_re = re.compile(r"""(?:export\s+)?(?:async\s+)?function\s+([a-zA-Z_$][\w$]*)\s*\(([^)]*)\)""")
    cls_re = re.compile(r"""(?:export\s+)?class\s+([a-zA-Z_$][\w$]*)""")

    for idx, line in enumerate(lines, start=1):
        m_imp = imp_re.search(line)
        if m_imp:
            imports.append(m_imp.group(1))
        m_cls = cls_re.search(line)
        if m_cls:
            cname = m_cls.group(1)
            symbols.append({
                "id": f"{path}::{cname}",
                "name": cname,
                "kind": "class",
                "filePath": path,
                "startLine": idx,
                "endLine": min(len(lines), idx + 30),
                "signature": f"class {cname}",
                "calls": [],
                "calledBy": [],
                "complexityScore": 2,
                "beginnerSummary": f"Class `{cname}` defining reusable object structure.",
            })
        m_fn = fn_re.search(line)
        if m_fn:
            fname, params = m_fn.group(1), m_fn.group(2)
            body_slice = "\n".join(lines[idx - 1 : min(len(lines), idx + 25)])
            called = list(dict.fromkeys(re.findall(r"\b([a-zA-Z_$][\w$]*)\s*\(", body_slice)))
            called = [c for c in called if c not in (fname, "if", "for", "while", "switch", "return")]
            symbols.append({
                "id": f"{path}::{fname}",
                "name": fname,
                "kind": "function",
                "filePath": path,
                "startLine": idx,
                "endLine": min(len(lines), idx + 20),
                "signature": f"{fname}({params})",
                "calls": called[:8],
                "calledBy": [],
                "complexityScore": 1 + len(called),
                "beginnerSummary": f"Function `{fname}` processes ({params or 'no arguments'}) and coordinates logic.",
            })

    return {
        "path": path,
        "name": path.split("/")[-1],
        "language": language,
        "lineCount": len(lines),
        "imports": list(dict.fromkeys(imports)),
        "symbols": symbols,
        "previewSnippet": "\n".join(lines[:25]),
    }


def analyze_codebase(project_name: str, files: List[Dict[str, str]]) -> Dict[str, Any]:
    parsed_files: List[Dict[str, Any]] = []
    all_symbols_by_name: Dict[str, Dict[str, Any]] = {}
    total_lines = 0

    for f in files:
        path = f.get("path", "untitled.py").replace("\\", "/")
        content = f.get("content", "")
        ext = path.split(".")[-1].lower() if "." in path else "py"
        if ext == "py":
            parsed = _analyze_python_file(path, content)
        elif ext in ("js", "jsx", "mjs"):
            parsed = _analyze_js_ts_file(path, content, "javascript")
        elif ext in ("ts", "tsx"):
            parsed = _analyze_js_ts_file(path, content, "typescript")
        else:
            lines = content.splitlines()
            parsed = {
                "path": path,
                "name": path.split("/")[-1],
                "language": ext,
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

    # Dependency edges between files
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

    # Entry points (functions not called by others or named main/run/app)
    entry_points: List[str] = []
    for f in parsed_files:
        for sym in f["symbols"]:
            if sym["kind"] == "function" and (
                not sym["calledBy"] or sym["name"].lower() in ("main", "run", "start", "handler", "app")
            ):
                entry_points.append(sym["id"])

    # Ordered architecture flow
    architecture_flow: List[Dict[str, Any]] = []
    step_num = 1
    ordered_syms = sorted(
        [s for f in parsed_files for s in f["symbols"] if s["kind"] in ("function", "method")],
        key=lambda s: (0 if not s["calledBy"] else 1, s["filePath"], s["startLine"]),
    )
    for sym in ordered_syms[:12]:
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
            "Click any function in the map or file tree to inspect its lines and run it in isolation."
        ),
    }
