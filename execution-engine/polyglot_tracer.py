"""
Educational Multi-Language Parser & Step-by-Step Interpreter
Supports core imperative constructs across C, C++, C#, Go, Rust, PHP, Dart (and Java fallback).
Produces full ExecutionEvent traces with variables, pointers (&/*), arrays, math,
conditions, loops, function call stacks, stdout, and beginner-friendly error diagnosis.
"""

from __future__ import annotations

import json
import re
import sys
import time
from typing import Any, Dict, List, Optional, Set, Tuple

MAX_STEPS = 300


class TracerRuntimeError(Exception):
    def __init__(self, error_type: str, message: str, line: int, friendly: str, fix: str):
        super().__init__(message)
        self.error_type = error_type
        self.message = message
        self.line = line
        self.friendly = friendly
        self.fix = fix


def _strip_comments(line: str, lang: str) -> str:
    in_str: Optional[str] = None
    out: List[str] = []
    i = 0
    while i < len(line):
        ch = line[i]
        nxt = line[i + 1] if i + 1 < len(line) else ""
        if in_str:
            out.append(ch)
            if ch == in_str and (i == 0 or line[i - 1] != "\\"):
                in_str = None
            i += 1
            continue
        if ch in ('"', "'"):
            in_str = ch
            out.append(ch)
            i += 1
            continue
        if ch == "/" and nxt == "/":
            break
        if lang == "php" and ch == "#":
            break
        out.append(ch)
        i += 1
    return "".join(out).strip()


def _check_brackets(source: str) -> Optional[Tuple[int, str]]:
    stack: List[Tuple[str, int]] = []
    pairs = {"(": ")", "{": "}", "[": "]"}
    closing = {v: k for k, v in pairs.items()}
    in_str: Optional[str] = None
    for lineno, raw in enumerate(source.splitlines(), start=1):
        i = 0
        while i < len(raw):
            ch = raw[i]
            if in_str:
                if ch == in_str and (i == 0 or raw[i - 1] != "\\"):
                    in_str = None
                i += 1
                continue
            if ch in ('"', "'"):
                in_str = ch
            elif ch == "/" and i + 1 < len(raw) and raw[i + 1] == "/":
                break
            elif ch in pairs:
                stack.append((ch, lineno))
            elif ch in closing:
                if not stack or stack[-1][0] != closing[ch]:
                    return lineno, f"Unexpected closing `{ch}` on line {lineno}."
                stack.pop()
            i += 1
    if stack:
        ch, ln = stack[-1]
        return ln, f"Unclosed `{ch}` opened on line {ln} (missing matching `{pairs[ch]}`)."
    return None


def _safe_repr(val: Any) -> str:
    if isinstance(val, dict) and "__ptr__" in val:
        return f"->{val['__ptr__']} ({val.get('__addr__', '0x1000')})"
    if val is None:
        return "null"
    if isinstance(val, bool):
        return "true" if val else "false"
    if isinstance(val, str):
        return json.dumps(val[:120])
    if isinstance(val, list):
        return "[" + ", ".join(_safe_repr(x) for x in val[:20]) + ("]" if len(val) <= 20 else ", ...]")
    return str(val)


def _type_label(val: Any, lang: str) -> str:
    if isinstance(val, dict) and "__ptr__" in val:
        return "pointer*"
    if isinstance(val, bool):
        return "bool"
    if isinstance(val, int):
        return "i32" if lang == "rust" else "int"
    if isinstance(val, float):
        return "f64" if lang == "rust" else "float"
    if isinstance(val, str):
        return "String" if lang in ("java", "rust", "dart") else "string"
    if isinstance(val, list):
        return "slice" if lang == "go" else ("Vec" if lang == "rust" else "array")
    return "var"


def _expand_statements_with_lines(clean_lines: List[str]) -> List[Tuple[int, str]]:
    """Split multi-statement lines (outside strings and for(...) headers) while keeping original line numbers."""
    expanded: List[Tuple[int, str]] = []
    for lineno, line in enumerate(clean_lines, start=1):
        s = line.strip()
        if not s:
            continue
        # Keep preprocessor/import/for(...) headers intact on one line
        if s.startswith(("#", "using ", "package ", "import ", "for ", "for(")):
            expanded.append((lineno, s))
            continue
        buf: List[str] = []
        in_str: Optional[str] = None
        paren_depth = 0
        brace_expr_depth = 0
        for i, ch in enumerate(s):
            if in_str:
                buf.append(ch)
                if ch == in_str and (i == 0 or s[i - 1] != "\\"):
                    in_str = None
                continue
            if ch in ('"', "'"):
                in_str = ch
                buf.append(ch)
                continue
            if ch == "(":
                paren_depth += 1
                buf.append(ch)
                continue
            if ch == ")":
                paren_depth = max(0, paren_depth - 1)
                buf.append(ch)
                continue
            if ch == "{" and paren_depth == 0:
                cur_text = "".join(buf)
                if "=" in cur_text:
                    # Array/struct initializer literal like `int scores[] = {10, 25};`
                    brace_expr_depth += 1
                    buf.append(ch)
                else:
                    buf.append(ch)
                    part = "".join(buf).strip()
                    if part:
                        expanded.append((lineno, part))
                    buf = []
                continue
            if ch == "}" and paren_depth == 0:
                if brace_expr_depth > 0:
                    brace_expr_depth -= 1
                    buf.append(ch)
                else:
                    part = "".join(buf).strip()
                    if part:
                        expanded.append((lineno, part))
                    expanded.append((lineno, "}"))
                    buf = []
                continue
            if ch == ";" and paren_depth == 0 and brace_expr_depth == 0:
                buf.append(ch)
                part = "".join(buf).strip()
                if part:
                    expanded.append((lineno, part))
                buf = []
                continue
            buf.append(ch)
        rem = "".join(buf).strip()
        if rem:
            expanded.append((lineno, rem))
    return expanded


def _parse_block_items(lines: List[Tuple[int, str]], start_idx: int) -> Tuple[List[Dict[str, Any]], int]:
    """Parse brace-delimited statements into a small AST."""
    nodes: List[Dict[str, Any]] = []
    i = start_idx
    n = len(lines)
    while i < n:
        lineno, text = lines[i]
        text = text.strip()
        if not text:
            i += 1
            continue
        if text == "}" or text.startswith("}"):
            return nodes, i
        # Skip preprocessor / imports / boilerplate
        if (
            text.startswith("#include")
            or text.startswith("using ")
            or text.startswith("package ")
            or text.startswith("import ")
            or text in ("<?php", "?>")
        ):
            i += 1
            continue

        # Class wrapper in Java / C#
        if re.match(r"^(?:public\s+)?class\s+\w+\s*\{?$", text):
            if "{" not in text and i + 1 < n and lines[i + 1][1].strip() == "{":
                i += 1
            body, end_i = _parse_block_items(lines, i + 1)
            nodes.extend(body)
            i = end_i + 1
            continue

        # Function definition
        fn_match = (
            re.match(r"^(?:public\s+|private\s+)?(?:static\s+)?(?:inline\s+)?([a-zA-Z_][\w<>\[\]*\s]*)\s+([a-zA-Z_]\w*)\s*\(([^)]*)\)\s*\{$", text)
            or re.match(r"^func\s+([a-zA-Z_]\w*)\s*\(([^)]*)\)(?:\s*[^{]+)?\s*\{$", text)
            or re.match(r"^fn\s+([a-zA-Z_]\w*)\s*\(([^)]*)\)(?:\s*->\s*[^{]+)?\s*\{$", text)
            or re.match(r"^function\s+([a-zA-Z_]\w*)\s*\(([^)]*)\)\s*\{$", text)
        )
        if fn_match and not text.startswith("if") and not text.startswith("for") and not text.startswith("while"):
            groups = fn_match.groups()
            if len(groups) == 3:
                _, fname, params_raw = groups
            else:
                fname, params_raw = groups[0], groups[1]
            params = []
            for p in params_raw.split(","):
                p = p.strip()
                if not p:
                    continue
                if ":" in p:
                    pname = p.split(":")[0].replace("mut", "").strip()
                else:
                    tokens = p.replace("&", "").replace("*", "").split()
                    pname = tokens[0] if len(tokens) >= 2 and tokens[0].startswith("$") else (tokens[-1] if len(tokens) >= 2 else tokens[0])
                params.append(pname.lstrip("$"))
            body, end_i = _parse_block_items(lines, i + 1)
            nodes.append({"type": "func_def", "name": fname, "params": params, "body": body, "line": lineno, "code": text})
            i = end_i + 1
            continue

        # If / Else if / Else chain
        if_match = re.match(r"^if\s*(?:\((.+)\)|(.+?))\s*\{$", text)
        if if_match:
            cond = (if_match.group(1) or if_match.group(2) or "").strip()
            then_body, end_i = _parse_block_items(lines, i + 1)
            branches = [{"cond": cond, "body": then_body, "line": lineno, "code": text}]
            else_body: List[Dict[str, Any]] = []
            j = end_i
            while j < n:
                j_ln, end_line = lines[j]
                end_line = end_line.strip()
                elif_m = re.match(r"^\}?\s*else\s+if\s*(?:\((.+)\)|(.+?))\s*\{$", end_line)
                else_m = re.match(r"^\}?\s*else\s*\{$", end_line)
                if not elif_m and not else_m and j + 1 < n:
                    nxt_ln, nxt_line = lines[j + 1]
                    nxt_line = nxt_line.strip()
                    if nxt_line.startswith("else if"):
                        j += 1
                        j_ln = nxt_ln
                        elif_m = re.match(r"^else\s+if\s*(?:\((.+)\)|(.+?))\s*\{$", nxt_line)
                    elif nxt_line.startswith("else"):
                        j += 1
                        j_ln = nxt_ln
                        else_m = re.match(r"^else\s*\{$", nxt_line)
                if elif_m:
                    c2 = (elif_m.group(1) or elif_m.group(2) or "").strip()
                    b2, j = _parse_block_items(lines, j + 1)
                    branches.append({"cond": c2, "body": b2, "line": j_ln, "code": end_line})
                    continue
                if else_m:
                    else_body, j = _parse_block_items(lines, j + 1)
                break
            nodes.append({"type": "if", "branches": branches, "else_body": else_body, "line": lineno, "code": text})
            i = j + 1
            continue

        # For loop
        for_c = re.match(r"^for\s*\(\s*([^;]+);\s*([^;]+);\s*([^)]+)\)\s*\{$", text)
        for_go = re.match(r"^for\s+([^;]+);\s*([^;]+);\s*([^{]+)\s*\{$", text)
        for_range = re.match(r"^for\s+(?:let\s+|var\s+|val\s+)?([a-zA-Z_$]\w*)\s+in\s+([^{]+)\s*\{$", text)
        if for_c or for_go:
            m = for_c or for_go
            body, end_i = _parse_block_items(lines, i + 1)
            nodes.append(
                {
                    "type": "for_c",
                    "init": m.group(1).strip(),
                    "cond": m.group(2).strip(),
                    "step": m.group(3).strip(),
                    "body": body,
                    "line": lineno,
                    "code": text,
                }
            )
            i = end_i + 1
            continue
        if for_range:
            body, end_i = _parse_block_items(lines, i + 1)
            nodes.append(
                {
                    "type": "for_range",
                    "var": for_range.group(1).lstrip("$"),
                    "iter": for_range.group(2).strip(),
                    "body": body,
                    "line": lineno,
                    "code": text,
                }
            )
            i = end_i + 1
            continue

        # While loop
        while_m = re.match(r"^while\s*(?:\((.+)\)|(.+?))\s*\{$", text)
        if while_m:
            cond = (while_m.group(1) or while_m.group(2) or "").strip()
            body, end_i = _parse_block_items(lines, i + 1)
            nodes.append({"type": "while", "cond": cond, "body": body, "line": lineno, "code": text})
            i = end_i + 1
            continue

        nodes.append({"type": "stmt", "text": text, "line": lineno, "code": text})
        i += 1

    return nodes, i


class PolyglotInterpreter:
    def __init__(self, source: str, language: str):
        self.source = source
        self.language = language.lower().strip()
        self.raw_lines = source.splitlines()
        self.clean_lines = [_strip_comments(ln, self.language) for ln in self.raw_lines]
        self.functions: Dict[str, Dict[str, Any]] = {}
        self.frames: List[Dict[str, Any]] = [
            {"functionName": "main", "line": 1, "args": {}, "vars": {}, "addresses": {}}
        ]
        self.next_addr = 0x1000
        self.events: List[Dict[str, Any]] = []
        self.stdout: List[str] = []
        self.detected: Set[str] = set()
        self.call_graph_nodes: Dict[str, Dict[str, Any]] = {
            "main": {"id": "main", "label": "main", "calls": 1, "maxDepth": 1}
        }
        self.call_graph_edges: Dict[Tuple[str, str], int] = {}
        self.start_time = time.perf_counter()

    def _alloc_addr(self) -> str:
        addr = f"0x{self.next_addr:04x}"
        self.next_addr += 4
        return addr

    def _cur_frame(self) -> Dict[str, Any]:
        return self.frames[-1]

    def _lookup_var(self, name: str) -> Tuple[Optional[Dict[str, Any]], str]:
        clean = name.lstrip("$")
        for fr in reversed(self.frames):
            if clean in fr["vars"]:
                return fr, clean
        return None, clean

    def _snapshot(self) -> Tuple[List[Dict[str, Any]], List[Dict[str, Any]]]:
        stack = []
        heap = []
        heap_idx = 1
        for depth, fr in enumerate(self.frames):
            locals_list = []
            for k, v in fr["vars"].items():
                ref_id = None
                if isinstance(v, list):
                    self.detected.add("array")
                    ref_id = f"obj_{heap_idx}"
                    heap_idx += 1
                    heap.append(
                        {
                            "id": ref_id,
                            "kind": "list",
                            "typeName": _type_label(v, self.language),
                            "label": k,
                            "value": [_safe_repr(x) for x in v[:30]],
                            "elements": [{"index": i, "display": _safe_repr(x)} for i, x in enumerate(v[:30])],
                        }
                    )
                pts_to = v["__ptr__"] if isinstance(v, dict) and "__ptr__" in v else None
                locals_list.append(
                    {
                        "name": k,
                        "value": _safe_repr(v),
                        "displayValue": _safe_repr(v),
                        "typeName": _type_label(v, self.language),
                        "scope": fr["functionName"],
                        "heapRefId": ref_id,
                        "pointsToVar": pts_to,
                        "addressLabel": fr["addresses"].get(k),
                    }
                )
            stack.append(
                {
                    "frameId": f"frame_{depth}_{fr['functionName']}",
                    "functionName": fr["functionName"],
                    "line": fr["line"],
                    "depth": depth,
                    "args": fr["args"],
                    "locals": locals_list,
                    "isActive": depth == len(self.frames) - 1,
                }
            )
        return stack, heap

    def _emit(
        self,
        event_type: str,
        line: int,
        code_line: str,
        beginner: str,
        concept_tag: str,
        changed: Optional[List[str]] = None,
        math_detail: Optional[Dict[str, Any]] = None,
        condition_detail: Optional[Dict[str, Any]] = None,
        loop_detail: Optional[Dict[str, Any]] = None,
        array_detail: Optional[Dict[str, Any]] = None,
        sound_cue: str = "update",
    ) -> None:
        if len(self.events) >= MAX_STEPS:
            raise TracerRuntimeError(
                "StepLimitError",
                f"Reached {MAX_STEPS} step limit.",
                line,
                "Your loop ran more than 300 steps, so Gamer's Coding paused it to avoid an infinite loop.",
                "Check your loop condition to make sure the counter moves toward stopping.",
            )
        self._cur_frame()["line"] = line
        stack, heap = self._snapshot()
        self.events.append(
            {
                "stepIndex": len(self.events),
                "eventType": event_type,
                "line": line,
                "codeLine": code_line,
                "timestampMs": round((time.perf_counter() - self.start_time) * 1000, 2),
                "explanation": {
                    "beginner": beginner,
                    "intermediate": f"{self.language.upper()} {event_type} at line {line}: {code_line}",
                    "advanced": f"[{self.language}] line {line} -> {event_type}",
                },
                "conceptTag": concept_tag,
                "stack": stack,
                "heap": heap,
                "linkedLists": [],
                "stdout": list(self.stdout),
                "changedVariables": changed or [],
                "mathDetail": math_detail,
                "conditionDetail": condition_detail,
                "loopDetail": loop_detail,
                "arrayDetail": array_detail,
                "animationMetadata": {
                    "durationMs": 1400,
                    "emphasis": "highlight" if changed or math_detail or condition_detail else "normal",
                    "soundCue": sound_cue,
                },
            }
        )

    def _eval_expr(self, expr: str, line: int) -> Any:
        expr = expr.strip().rstrip(";")
        if not expr:
            return None

        # Pointer dereference *ptr
        if re.match(r"^\*\s*([a-zA-Z_]\w*)$", expr):
            pname = expr.lstrip("*").strip()
            fr, key = self._lookup_var(pname)
            if fr and isinstance(fr["vars"][key], dict) and "__ptr__" in fr["vars"][key]:
                target_name = fr["vars"][key]["__ptr__"]
                t_fr, t_key = self._lookup_var(target_name)
                if t_fr:
                    return t_fr["vars"][t_key]
            raise TracerRuntimeError(
                "PointerError",
                f"Cannot dereference `{pname}`",
                line,
                f"Pointer `{pname}` is not pointing to a valid variable.",
                "Assign an address like `int *ptr = &hp;` before reading `*ptr`.",
            )

        # Address-of &var
        if re.match(r"^&\s*([a-zA-Z_]\w*)$", expr):
            target = expr.lstrip("&").strip()
            fr, key = self._lookup_var(target)
            if not fr:
                raise TracerRuntimeError(
                    "NameError",
                    f"Undefined variable `{target}`",
                    line,
                    f"Variable `{target}` has not been declared yet.",
                    f"Declare `{target}` before taking its address `&{target}`.",
                )
            addr = fr["addresses"].setdefault(key, self._alloc_addr())
            self.detected.add("pointer")
            return {"__ptr__": key, "__addr__": addr}

        # Array literals: {1, 2, 3} or [1, 2, 3] or vec![1, 2, 3] or []int{1, 2, 3}
        arr_m = re.match(r"^(?:vec!|\[\]\w+)?\s*[\{\[](.*)[\}\]]$", expr)
        if arr_m and "," in expr or (expr.startswith("{") and expr.endswith("}")) or (expr.startswith("[") and expr.endswith("]")):
            inner = arr_m.group(1).strip() if arr_m else expr[1:-1].strip()
            if not inner:
                return []
            return [self._eval_expr(part, line) for part in inner.split(",")]

        # Range literal: 1..4 or 1..=4
        range_m = re.match(r"^(\d+)\s*\.\.(=?)\s*(\d+)$", expr)
        if range_m:
            s_v = int(range_m.group(1))
            e_v = int(range_m.group(3)) + (1 if range_m.group(2) == "=" else 0)
            return list(range(s_v, e_v))

        # Function call: fname(arg1, arg2)
        call_m = re.match(r"^([a-zA-Z_]\w*)\s*\((.*)\)$", expr)
        if call_m and call_m.group(1) in self.functions:
            fname = call_m.group(1)
            args_raw = call_m.group(2).strip()
            arg_vals = [self._eval_expr(a, line) for a in args_raw.split(",")] if args_raw else []
            return self._call_function(fname, arg_vals, line)

        # Array indexing: arr[idx]
        idx_m = re.match(r"^([a-zA-Z_$]\w*)\[([^\]]+)\]$", expr)
        if idx_m:
            aname = idx_m.group(1).lstrip("$")
            idx_val = self._eval_expr(idx_m.group(2), line)
            fr, key = self._lookup_var(aname)
            if not fr or not isinstance(fr["vars"][key], list):
                raise TracerRuntimeError(
                    "TypeError",
                    f"`{aname}` is not an array",
                    line,
                    f"Cannot index `{aname}` because it is not a list/array.",
                    f"Make sure `{aname}` is initialized as an array first.",
                )
            arr = fr["vars"][key]
            if not isinstance(idx_val, int) or idx_val < 0 or idx_val >= len(arr):
                raise TracerRuntimeError(
                    "IndexOutOfBoundsError",
                    f"Index {idx_val} out of bounds for `{aname}` (length {len(arr)})",
                    line,
                    f"Tried to access `{aname}[{idx_val}]`, but valid indexes are 0 to {max(0, len(arr) - 1)}.",
                    "Keep your index strictly smaller than the array length.",
                )
            return arr[idx_val]

        # String literal with optional PHP/Dart interpolation
        if (expr.startswith('"') and expr.endswith('"')) or (expr.startswith("'") and expr.endswith("'")):
            s = expr[1:-1].replace("\\n", "\n")
            if self.language == "dart" and "$" in s:
                def _interp(m):
                    fr, k = self._lookup_var(m.group(1))
                    return str(fr["vars"][k]) if fr else m.group(0)
                s = re.sub(r"\$([a-zA-Z_]\w*)", _interp, s)
            return s

        # PHP concatenation with `.`
        if self.language == "php" and " . " in expr:
            parts = expr.split(" . ")
            return "".join(str(self._eval_expr(p, line)) for p in parts)

        # String concatenation with + when a string literal is present (e.g. "Sum: " + sum in Java/C#)
        if "+" in expr and ('"' in expr or "'" in expr):
            parts = []
            cur = []
            in_q = None
            for ch in expr:
                if in_q:
                    cur.append(ch)
                    if ch == in_q:
                        in_q = None
                elif ch in ('"', "'"):
                    in_q = ch
                    cur.append(ch)
                elif ch == "+":
                    parts.append("".join(cur).strip())
                    cur = []
                else:
                    cur.append(ch)
            if cur:
                parts.append("".join(cur).strip())
            if len(parts) > 1 and any(p.startswith(('"', "'")) for p in parts):
                return "".join(str(self._eval_expr(p, line)) for p in parts)

        # Build safe Python eval environment from visible scopes
        env: Dict[str, Any] = {"true": True, "false": False, "True": True, "False": False}
        for fr in self.frames:
            for k, v in fr["vars"].items():
                if isinstance(v, dict) and "__ptr__" in v:
                    continue
                env[k] = v

        py_expr = expr
        if self.language == "php":
            py_expr = py_expr.replace("$", "")
        py_expr = re.sub(r"\b([a-zA-Z_]\w*)\.length\b", r"len(\1)", py_expr)
        py_expr = re.sub(r"\b([a-zA-Z_]\w*)\.len\(\)", r"len(\1)", py_expr)
        py_expr = re.sub(r"\b([a-zA-Z_]\w*)\.size\(\)", r"len(\1)", py_expr)
        py_expr = re.sub(r"\blen\(", "len(", py_expr)
        py_expr = py_expr.replace("&&", " and ").replace("||", " or ")
        py_expr = re.sub(r"(?<![=!<>])!(?!=)", " not ", py_expr)
        env["len"] = len

        # Replace any function calls inside arithmetic expressions like `n * fact(n - 1)`
        for fname in self.functions:
            pattern = re.compile(rf"\b{re.escape(fname)}\s*\(([^()]*)\)")
            while True:
                m = pattern.search(py_expr)
                if not m:
                    break
                a_raw = m.group(1).strip()
                a_vals = [self._eval_expr(x, line) for x in a_raw.split(",")] if a_raw else []
                res = self._call_function(fname, a_vals, line)
                py_expr = py_expr[: m.start()] + repr(res) + py_expr[m.end() :]

        try:
            return eval(py_expr, {"__builtins__": {}}, env)
        except ZeroDivisionError:
            raise TracerRuntimeError(
                "ZeroDivisionError",
                "Division by zero",
                line,
                "Your code tried to divide by 0, which is undefined.",
                "Check the divisor with an `if` before dividing.",
            )
        except Exception as exc:
            raise TracerRuntimeError(
                "ExpressionError",
                f"Could not evaluate `{expr}`: {exc}",
                line,
                f"Could not compute `{expr}` on line {line}. Check variable names and syntax.",
                "Make sure every variable is declared before it is used.",
            )

    def _call_function(self, fname: str, arg_vals: List[Any], call_line: int) -> Any:
        fn = self.functions[fname]
        caller = self._cur_frame()["functionName"]
        self.detected.add("function")
        if len(self.frames) > 16:
            raise TracerRuntimeError(
                "StackOverflowError",
                f"Recursion depth exceeded in `{fname}`",
                call_line,
                f"`{fname}` called itself too many times without reaching a base case.",
                "Add or check your `if` stopping condition (base case).",
            )
        if any(f["functionName"] == fname for f in self.frames):
            self.detected.add("recursion")

        node = self.call_graph_nodes.setdefault(fname, {"id": fname, "label": fname, "calls": 0, "maxDepth": 0})
        node["calls"] += 1
        node["maxDepth"] = max(node["maxDepth"], len(self.frames) + 1)
        self.call_graph_edges[(caller, fname)] = self.call_graph_edges.get((caller, fname), 0) + 1

        new_vars: Dict[str, Any] = {}
        new_addrs: Dict[str, str] = {}
        args_disp: Dict[str, str] = {}
        for pname, aval in zip(fn["params"], arg_vals):
            new_vars[pname] = aval
            new_addrs[pname] = self._alloc_addr()
            args_disp[pname] = _safe_repr(aval)

        self.frames.append(
            {
                "functionName": fname,
                "line": fn["line"],
                "args": args_disp,
                "vars": new_vars,
                "addresses": new_addrs,
            }
        )
        args_text = ", ".join(f"{k}={v}" for k, v in args_disp.items())
        self._emit(
            "function_call",
            fn["line"],
            fn["code"],
            f"Called `{fname}({args_text})`. Opened a new stack frame for its local variables.",
            "function",
            sound_cue="call",
        )
        returned, ret_val = self._exec_block(fn["body"])
        if not returned:
            ret_val = None
        self._emit(
            "function_return",
            self._cur_frame()["line"],
            f"return {_safe_repr(ret_val)}",
            f"Function `{fname}` finished and returned {_safe_repr(ret_val)} to `{caller}`.",
            "function",
            sound_cue="return",
        )
        self.frames.pop()
        return ret_val

    def _exec_stmt(self, text: str, line: int) -> Tuple[bool, Any]:
        clean = text.rstrip(";").strip()
        if not clean:
            return False, None

        # Return statement
        ret_m = re.match(r"^return(?:\s+(.*))?$", clean)
        if ret_m:
            val = self._eval_expr(ret_m.group(1), line) if ret_m.group(1) else None
            return True, val

        # Print statements across C, C++, C#, Go, Rust, PHP, Dart, Java
        # printf("Total: %d\n", total)
        printf_m = re.match(r'^printf\s*\(\s*"([^"]*)"(?:\s*,\s*(.*))?\)$', clean)
        if printf_m:
            fmt = printf_m.group(1).replace("\\n", "")
            args_str = printf_m.group(2)
            args = [self._eval_expr(a, line) for a in args_str.split(",")] if args_str else []
            out = fmt
            for a in args:
                out = re.sub(r"%[dfs]", str(a), out, count=1)
            self.stdout.append(out)
            self._emit("print_output", line, clean, f"Printed `{out}` to the screen with printf.", "io", sound_cue="update")
            return False, None

        # C++ cout << ...
        if clean.startswith("cout") or clean.startswith("std::cout"):
            parts = [p.strip() for p in clean.split("<<")[1:]]
            rendered = []
            for p in parts:
                if p in ("endl", "std::endl"):
                    continue
                rendered.append(str(self._eval_expr(p, line)))
            out = "".join(rendered)
            self.stdout.append(out)
            self._emit("print_output", line, clean, f"Sent `{out}` to output using cout.", "io", sound_cue="update")
            return False, None

        # C# Console.WriteLine(...) / Java System.out.println(...) / Go fmt.Println(...) / Dart print(...)
        print_m = (
            re.match(r"^(?:Console\.WriteLine|System\.out\.println|fmt\.Println|print)\s*\((.*)\)$", clean)
        )
        if print_m:
            inner = print_m.group(1).strip()
            vals = [str(self._eval_expr(p, line)) for p in inner.split(",")] if inner else [""]
            out = " ".join(vals)
            self.stdout.append(out)
            self._emit("print_output", line, clean, f"Printed `{out}` to the console.", "io", sound_cue="update")
            return False, None

        # Rust println!("Energy: {}", energy)
        rust_pm = re.match(r'^println!\s*\(\s*"([^"]*)"(?:\s*,\s*(.*))?\)$', clean)
        if rust_pm:
            fmt = rust_pm.group(1)
            args_str = rust_pm.group(2)
            args = [self._eval_expr(a, line) for a in args_str.split(",")] if args_str else []
            out = fmt
            for a in args:
                out = out.replace("{}", str(a), 1)
            self.stdout.append(out)
            self._emit("print_output", line, clean, f"Printed `{out}` with println! macro.", "io", sound_cue="update")
            return False, None

        # PHP echo ...
        if clean.startswith("echo "):
            out = str(self._eval_expr(clean[5:].strip(), line))
            self.stdout.append(out)
            self._emit("print_output", line, clean, f"Output `{out}` with echo.", "io", sound_cue="update")
            return False, None

        # Increment / decrement: i++, i--, ++i
        inc_m = re.match(r"^([a-zA-Z_$]\w*)\s*(\+\+|--)$", clean) or re.match(r"^(\+\+|--)\s*([a-zA-Z_$]\w*)$", clean)
        if inc_m:
            g1, g2 = inc_m.groups()
            vname, op = (g1, g2) if g2 in ("++", "--") else (g2, g1)
            fr, key = self._lookup_var(vname)
            if not fr:
                raise TracerRuntimeError("NameError", f"`{vname}` undefined", line, f"`{vname}` is not defined.", f"Declare `{vname}` first.")
            old_v = fr["vars"][key]
            new_v = old_v + (1 if op == "++" else -1)
            fr["vars"][key] = new_v
            self._emit(
                "math_operation",
                line,
                clean,
                f"Updated `{key}` from {old_v} to {new_v} (`{clean}`).",
                "math",
                changed=[key],
                math_detail={
                    "targetVar": key,
                    "operator": "+" if op == "++" else "-",
                    "leftOperand": {"label": key, "value": str(old_v), "sourceVar": key},
                    "rightOperand": {"label": "1", "value": "1"},
                    "resultValue": str(new_v),
                    "expression": f"{key} {'+ 1' if op == '++' else '- 1'}",
                },
                sound_cue="math",
            )
            return False, None

        # Pointer dereference assignment: *ptr = 75
        ptr_assign = re.match(r"^\*\s*([a-zA-Z_]\w*)\s*=\s*(.+)$", clean)
        if ptr_assign:
            pname, rhs = ptr_assign.groups()
            fr, key = self._lookup_var(pname)
            if not fr or not isinstance(fr["vars"][key], dict) or "__ptr__" not in fr["vars"][key]:
                raise TracerRuntimeError("PointerError", f"`{pname}` is not a valid pointer", line, f"`{pname}` does not point to a variable.", "Initialize the pointer with `&variable` first.")
            target_var = fr["vars"][key]["__ptr__"]
            t_fr, t_key = self._lookup_var(target_var)
            new_val = self._eval_expr(rhs, line)
            old_val = t_fr["vars"][t_key]
            t_fr["vars"][t_key] = new_val
            self.detected.add("pointer")
            self._emit(
                "pointer_link",
                line,
                clean,
                f"Followed pointer `{pname}` to `{t_key}` and changed its stored value from {_safe_repr(old_val)} to {_safe_repr(new_val)}!",
                "memory",
                changed=[t_key],
                sound_cue="update",
            )
            return False, None

        # Variable declaration / assignment across C, C++, C#, Go, Rust, PHP, Dart, Java
        # Go :=
        go_decl = re.match(r"^([a-zA-Z_]\w*)\s*:=\s*(.+)$", clean)
        # Rust let [mut] x [: type] = expr
        rust_decl = re.match(r"^let\s+(?:mut\s+)?([a-zA-Z_]\w*)(?:\s*:\s*[^=]+)?\s*=\s*(.+)$", clean)
        # C/C++/Java/C#/Dart typed decl: int *ptr = &hp | int[] gems = {..} | int scores[] = {..} | var x = 10
        c_decl = re.match(
            r"^(?:const\s+|final\s+|var\s+|auto\s+|(?:unsigned\s+)?(?:int|long|float|double|bool|boolean|char|string|String|List<[^>]+>|vector<[^>]+>)(?:\[\])?\s*\*?\s*)\s*([a-zA-Z_]\w*)(?:\[\])?\s*=\s*(.+)$",
            clean,
        )
        # Plain assignment: x = expr or $x = expr
        plain_assign = re.match(r"^(\$?[a-zA-Z_]\w*)\s*(=|\+=|-=|\*=)\s*(.+)$", clean)

        target_name = None
        rhs_expr = None
        assign_op = "="
        is_decl = False

        if go_decl:
            target_name, rhs_expr = go_decl.groups()
            is_decl = True
        elif rust_decl:
            target_name, rhs_expr = rust_decl.groups()
            is_decl = True
        elif c_decl:
            target_name, rhs_expr = c_decl.groups()
            is_decl = True
        elif plain_assign:
            target_name, assign_op, rhs_expr = plain_assign.groups()
            target_name = target_name.lstrip("$")

        if target_name is not None and rhs_expr is not None:
            val = self._eval_expr(rhs_expr, line)
            fr, key = self._lookup_var(target_name)
            if is_decl or not fr:
                fr = self._cur_frame()
                key = target_name
                is_new = key not in fr["vars"]
            else:
                is_new = False

            if assign_op != "=":
                old_v = fr["vars"][key]
                if assign_op == "+=":
                    val = old_v + val
                elif assign_op == "-=":
                    val = old_v - val
                elif assign_op == "*=":
                    val = old_v * val

            old_repr = _safe_repr(fr["vars"][key]) if not is_new else None
            fr["vars"][key] = val
            if key not in fr["addresses"]:
                fr["addresses"][key] = self._alloc_addr()

            # Check if math binop for visual MathOperationStage
            bin_m = re.match(r"^([a-zA-Z0-9_$.[\]]+)\s*([+\-*/%])\s*([a-zA-Z0-9_$.[\]]+)$", rhs_expr.strip())
            if isinstance(val, dict) and "__ptr__" in val:
                self._emit(
                    "pointer_link",
                    line,
                    clean,
                    f"Created pointer `{key}` storing the memory address ({val['__addr__']}) of `{val['__ptr__']}`.",
                    "memory",
                    changed=[key],
                    sound_cue="create",
                )
            elif bin_m and not isinstance(val, list):
                l_raw, op_sym, r_raw = bin_m.groups()
                l_fr, l_k = self._lookup_var(l_raw)
                r_fr, r_k = self._lookup_var(r_raw)
                l_val = _safe_repr(l_fr["vars"][l_k]) if l_fr else l_raw
                r_val = _safe_repr(r_fr["vars"][r_k]) if r_fr else r_raw
                self.detected.add("math")
                self._emit(
                    "math_operation",
                    line,
                    clean,
                    f"Calculated `{l_val} {op_sym} {r_val}` = {_safe_repr(val)}, and stored it in `{key}`.",
                    "math",
                    changed=[key],
                    math_detail={
                        "targetVar": key,
                        "operator": op_sym,
                        "leftOperand": {"label": l_raw, "value": str(l_val), "sourceVar": l_k if l_fr else None},
                        "rightOperand": {"label": r_raw, "value": str(r_val), "sourceVar": r_k if r_fr else None},
                        "resultValue": _safe_repr(val),
                        "expression": rhs_expr.strip(),
                    },
                    sound_cue="math",
                )
            elif isinstance(val, list):
                self.detected.add("array")
                elems = [_safe_repr(x) for x in val]
                self._emit(
                    "array_insert" if is_new else "array_update",
                    line,
                    clean,
                    f"Initialized array `{key}` with {len(val)} items: {_safe_repr(val)}.",
                    "array",
                    changed=[key],
                    array_detail={
                        "varName": key,
                        "operation": "create" if is_new else "update",
                        "indices": list(range(len(elems))),
                        "values": elems,
                        "elements": elems,
                    },
                    sound_cue="create" if is_new else "update",
                )
            else:
                self.detected.add("variable")
                self._emit(
                    "variable_create" if is_new else "variable_update",
                    line,
                    clean,
                    (
                        f"Created box `{key}` and placed {_safe_repr(val)} inside."
                        if is_new
                        else f"Updated `{key}` from {old_repr} to {_safe_repr(val)}."
                    ),
                    "variable",
                    changed=[key],
                    sound_cue="create" if is_new else "update",
                )
            return False, None

        # Standalone function call
        call_m = re.match(r"^([a-zA-Z_]\w*)\s*\((.*)\)$", clean)
        if call_m and call_m.group(1) in self.functions:
            args_raw = call_m.group(2).strip()
            arg_vals = [self._eval_expr(a, line) for a in args_raw.split(",")] if args_raw else []
            self._call_function(call_m.group(1), arg_vals, line)
            return False, None

        return False, None

    def _exec_block(self, nodes: List[Dict[str, Any]]) -> Tuple[bool, Any]:
        for node in nodes:
            ntype = node["type"]
            if ntype == "stmt":
                ret, rval = self._exec_stmt(node["text"], node["line"])
                if ret:
                    return True, rval
            elif ntype == "if":
                self.detected.add("condition")
                taken = False
                for br in node["branches"]:
                    res = bool(self._eval_expr(br["cond"], br["line"]))
                    self._emit(
                        "condition_eval",
                        br["line"],
                        br["code"],
                        f"Checked `{br['cond']}` -> {'TRUE! Entering this branch.' if res else 'FALSE, skipping this branch.'}",
                        "condition",
                        condition_detail={
                            "expression": br["cond"],
                            "result": res,
                            "takenBranch": "if" if res else "else",
                            "skippedReason": "Condition was true." if res else "Condition was false, checking next path.",
                        },
                        sound_cue="branch_true" if res else "branch_false",
                    )
                    if res:
                        ret, rval = self._exec_block(br["body"])
                        if ret:
                            return True, rval
                        taken = True
                        break
                if not taken and node["else_body"]:
                    ret, rval = self._exec_block(node["else_body"])
                    if ret:
                        return True, rval
            elif ntype == "for_c":
                self.detected.add("loop")
                self._exec_stmt(node["init"], node["line"])
                it = 0
                while bool(self._eval_expr(node["cond"], node["line"])):
                    it += 1
                    self._emit(
                        "loop_init" if it == 1 else "loop_iteration",
                        node["line"],
                        node["code"],
                        f"For-loop round #{it}: `{node['cond']}` is True.",
                        "loop",
                        loop_detail={
                            "loopId": f"loop_{node['line']}",
                            "loopType": "for",
                            "iteration": it,
                            "condition": node["cond"],
                            "conditionResult": True,
                        },
                        sound_cue="branch_true",
                    )
                    ret, rval = self._exec_block(node["body"])
                    if ret:
                        return True, rval
                    self._exec_stmt(node["step"], node["line"])
                self._emit(
                    "loop_exit",
                    node["line"],
                    node["code"],
                    f"Loop condition `{node['cond']}` became False — exiting loop after {it} round(s).",
                    "loop",
                    loop_detail={
                        "loopId": f"loop_{node['line']}",
                        "loopType": "for",
                        "iteration": it,
                        "condition": node["cond"],
                        "conditionResult": False,
                    },
                    sound_cue="branch_false",
                )
            elif ntype == "for_range":
                self.detected.add("loop")
                items = self._eval_expr(node["iter"], node["line"])
                if not isinstance(items, list):
                    items = []
                for idx, val in enumerate(items, start=1):
                    self._cur_frame()["vars"][node["var"]] = val
                    self._emit(
                        "loop_init" if idx == 1 else "loop_iteration",
                        node["line"],
                        node["code"],
                        f"Loop round #{idx}: `{node['var']}` = {_safe_repr(val)}.",
                        "loop",
                        changed=[node["var"]],
                        loop_detail={
                            "loopId": f"loop_{node['line']}",
                            "loopType": "for",
                            "counterVar": node["var"],
                            "counterValue": _safe_repr(val),
                            "iteration": idx,
                            "conditionResult": True,
                        },
                        sound_cue="branch_true",
                    )
                    ret, rval = self._exec_block(node["body"])
                    if ret:
                        return True, rval
                self._emit(
                    "loop_exit",
                    node["line"],
                    node["code"],
                    f"Range loop finished all {len(items)} iteration(s).",
                    "loop",
                    loop_detail={"loopId": f"loop_{node['line']}", "loopType": "for", "iteration": len(items), "conditionResult": False},
                    sound_cue="branch_false",
                )
            elif ntype == "while":
                self.detected.add("loop")
                it = 0
                while bool(self._eval_expr(node["cond"], node["line"])):
                    it += 1
                    self._emit(
                        "loop_init" if it == 1 else "loop_iteration",
                        node["line"],
                        node["code"],
                        f"While-loop round #{it}: `{node['cond']}` is True.",
                        "loop",
                        loop_detail={"loopId": f"loop_{node['line']}", "loopType": "while", "iteration": it, "condition": node["cond"], "conditionResult": True},
                        sound_cue="branch_true",
                    )
                    ret, rval = self._exec_block(node["body"])
                    if ret:
                        return True, rval
                self._emit(
                    "loop_exit",
                    node["line"],
                    node["code"],
                    f"While-loop stopped because `{node['cond']}` became False.",
                    "loop",
                    loop_detail={"loopId": f"loop_{node['line']}", "loopType": "while", "iteration": it, "condition": node["cond"], "conditionResult": False},
                    sound_cue="branch_false",
                )
        return False, None

    def run(self) -> Dict[str, Any]:
        bracket_err = _check_brackets(self.source)
        if bracket_err:
            ln, msg = bracket_err
            err = {
                "errorType": "SyntaxError",
                "message": msg,
                "line": ln,
                "friendlyExplanation": msg,
                "suggestedFix": "Check matching `{ }`, `( )`, and `[ ]` brackets.",
            }
            return self._build_response(False, err)

        try:
            expanded = _expand_statements_with_lines(self.clean_lines)
            top_nodes, _ = _parse_block_items(expanded, 0)
            entry_nodes: List[Dict[str, Any]] = []
            for node in top_nodes:
                if node["type"] == "func_def":
                    self.functions[node["name"]] = node
                    if node["name"].lower() in ("main",):
                        entry_nodes = node["body"]
                else:
                    entry_nodes.append(node)

            # Prefer explicit Main/main body if present, otherwise execute top-level nodes
            if not entry_nodes and "Main" in self.functions:
                entry_nodes = self.functions["Main"]["body"]
            elif not entry_nodes and "main" in self.functions:
                entry_nodes = self.functions["main"]["body"]

            if not entry_nodes and top_nodes:
                # If only helper functions exist without main
                entry_nodes = [n for n in top_nodes if n["type"] != "func_def"]

            self._exec_block(entry_nodes)
            if self.events:
                last = self.events[-1]
                self._emit(
                    "program_end",
                    last["line"],
                    "",
                    f"{self.language.upper()} program finished cleanly! Review the final variables and output.",
                    "io",
                    sound_cue="complete",
                )
            return self._build_response(True, None)
        except TracerRuntimeError as exc:
            err = {
                "errorType": exc.error_type,
                "message": exc.message,
                "line": exc.line,
                "friendlyExplanation": exc.friendly,
                "suggestedFix": exc.fix,
            }
            self.events.append(
                {
                    "stepIndex": len(self.events),
                    "eventType": "error",
                    "line": exc.line,
                    "codeLine": self.raw_lines[exc.line - 1].strip() if 1 <= exc.line <= len(self.raw_lines) else "",
                    "timestampMs": round((time.perf_counter() - self.start_time) * 1000, 2),
                    "explanation": {"beginner": exc.friendly, "intermediate": exc.message, "advanced": exc.message},
                    "conceptTag": "error",
                    "stack": self._snapshot()[0],
                    "heap": self._snapshot()[1],
                    "linkedLists": [],
                    "stdout": list(self.stdout),
                    "changedVariables": [],
                    "errorDetail": err,
                    "animationMetadata": {"durationMs": 1500, "emphasis": "crash", "soundCue": "error"},
                }
            )
            return self._build_response(False, err)

    def _build_response(self, success: bool, error: Optional[Dict[str, Any]]) -> Dict[str, Any]:
        lang_upper = "C++" if self.language == "cpp" else ("C#" if self.language == "csharp" else self.language.upper())
        return {
            "success": success,
            "language": self.language,
            "executionMode": "educational_interpreter",
            "capabilityNote": f"Core {lang_upper} Step-by-Step Tracer",
            "limitations": (
                f"Runs core {lang_upper} variables, pointers, arrays, loops, conditions, functions, and print statements in our educational interpreter. "
                "External libraries, macros, and advanced compiler templates are not compiled."
            ),
            "totalSteps": len(self.events),
            "events": self.events,
            "callGraph": {
                "nodes": list(self.call_graph_nodes.values()),
                "edges": [{"from": k[0], "to": k[1], "count": v} for k, v in self.call_graph_edges.items()],
            },
            "complexityEstimate": {
                "time": "O(n)" if "loop" in self.detected else "O(1)",
                "space": "O(1) – O(n)",
                "rationale": "Loop iteration detected." if "loop" in self.detected else "Sequential execution.",
            },
            "detectedConcepts": sorted(self.detected),
            "error": error,
            "executionTimeMs": round((time.perf_counter() - self.start_time) * 1000, 2),
        }


if __name__ == "__main__":
    raw = sys.stdin.read()
    lang = "c"
    src = raw
    try:
        payload = json.loads(raw)
        src = payload.get("code", raw)
        lang = payload.get("language", "c")
    except Exception:
        pass
    sys.stdout.write(json.dumps(PolyglotInterpreter(src, lang).run()))
