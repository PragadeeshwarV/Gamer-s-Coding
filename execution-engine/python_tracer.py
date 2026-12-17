"""
Deterministic Sandboxed Python Execution & Visual Trace Engine.

Combines Python's `ast` static metadata with `sys.settrace` runtime frames
inside a strictly restricted execution namespace to produce structured
ExecutionEvent objects for the visual animation engine.
"""

from __future__ import annotations

import ast
import io
import json
import sys
import time
import traceback
from typing import Any, Dict, List, Optional, Set, Tuple

MAX_STEPS = 350
MAX_STRING_LEN = 120
MAX_COLLECTION_ITEMS = 40

ALLOWED_MODULES = {
    "math",
    "collections",
    "itertools",
    "functools",
    "heapq",
    "bisect",
    "random",
    "re",
    "json",
    "string",
    "typing",
    "dataclasses",
    "copy",
}

BLOCKED_CALLS = {
    "open",
    "exec",
    "eval",
    "compile",
    "__import__",
    "input",
    "breakpoint",
    "exit",
    "quit",
    "globals",
    "locals",
    "vars",
    "dir",
}

BLOCKED_ATTRS = {
    "__subclasses__",
    "__bases__",
    "__mro__",
    "__globals__",
    "__code__",
    "__closure__",
    "__builtins__",
    "__import__",
}


def safe_import(name: str, globals_dict=None, locals_dict=None, fromlist=(), level=0):
    root_name = name.split(".")[0]
    if root_name not in ALLOWED_MODULES:
        raise ImportError(
            f"Import '{name}' is blocked in the learning sandbox for security. "
            f"Allowed modules: {', '.join(sorted(ALLOWED_MODULES))}"
        )
    return __import__(name, globals_dict, locals_dict, fromlist, level)


def build_safe_builtins() -> Dict[str, Any]:
    import builtins

    safe = {}
    safe_names = [
        "abs", "all", "any", "ascii", "bin", "bool", "bytearray", "bytes",
        "callable", "chr", "complex", "dict", "divmod", "enumerate", "filter",
        "float", "format", "frozenset", "getattr", "hasattr", "hash", "hex",
        "int", "isinstance", "issubclass", "iter", "len", "list", "map", "max",
        "min", "next", "object", "oct", "ord", "pow", "range", "repr",
        "reversed", "round", "set", "slice", "sorted", "str", "sum", "tuple",
        "type", "zip", "Exception", "ValueError", "TypeError", "IndexError",
        "KeyError", "ZeroDivisionError", "RuntimeError", "StopIteration",
        "AttributeError", "NameError", "RecursionError",
    ]
    for name in safe_names:
        if hasattr(builtins, name):
            safe[name] = getattr(builtins, name)
    safe["__import__"] = safe_import
    safe["__build_class__"] = builtins.__build_class__
    return safe


def validate_ast_security(tree: ast.AST) -> Optional[str]:
    for node in ast.walk(tree):
        if isinstance(node, ast.Import):
            for alias in node.names:
                root = alias.name.split(".")[0]
                if root not in ALLOWED_MODULES:
                    return f"Module '{alias.name}' is not permitted in the sandbox."
        elif isinstance(node, ast.ImportFrom):
            if node.module:
                root = node.module.split(".")[0]
                if root not in ALLOWED_MODULES:
                    return f"Module '{node.module}' is not permitted in the sandbox."
        elif isinstance(node, ast.Call):
            if isinstance(node.func, ast.Name) and node.func.id in BLOCKED_CALLS:
                return f"Function '{node.func.id}()' is disabled in the sandbox."
        elif isinstance(node, ast.Attribute):
            if node.attr in BLOCKED_ATTRS:
                return f"Access to internal attribute '{node.attr}' is restricted."
    return None


def safe_repr(val: Any, depth: int = 0) -> str:
    if depth > 2:
        return "..."
    if val is None:
        return "None"
    if isinstance(val, bool):
        return "True" if val else "False"
    if isinstance(val, (int, float)):
        return str(val)
    if isinstance(val, str):
        s = val if len(val) <= MAX_STRING_LEN else val[:MAX_STRING_LEN] + "..."
        return repr(s)
    if isinstance(val, list):
        items = [safe_repr(x, depth + 1) for x in val[:12]]
        suffix = ", ..." if len(val) > 12 else ""
        return "[" + ", ".join(items) + suffix + "]"
    if isinstance(val, tuple):
        items = [safe_repr(x, depth + 1) for x in val[:12]]
        return "(" + ", ".join(items) + ")"
    if isinstance(val, set):
        items = [safe_repr(x, depth + 1) for x in list(val)[:12]]
        return "{" + ", ".join(items) + "}"
    if isinstance(val, dict):
        items = [f"{safe_repr(k, depth + 1)}: {safe_repr(v, depth + 1)}" for k, v in list(val.items())[:10]]
        return "{" + ", ".join(items) + "}"
    if hasattr(val, "__dict__"):
        cls_name = type(val).__name__
        attrs = []
        for k, v in list(val.__dict__.items())[:4]:
            if v is val:
                attrs.append(f"{k}=<self>")
            elif hasattr(v, "__dict__"):
                attrs.append(f"{k}=<{type(v).__name__}>")
            else:
                attrs.append(f"{k}={safe_repr(v, depth + 1)}")
        return f"{cls_name}({', '.join(attrs)})"
    return repr(val)[:MAX_STRING_LEN]


def is_user_value(val: Any) -> bool:
    if callable(val) and not hasattr(val, "__dict__"):
        return False
    if isinstance(val, type):
        return False
    mod = getattr(val, "__module__", None)
    if mod in ("builtins", "sys", "ast", "io"):
        return False
    return True


def analyze_source_lines(tree: ast.AST, source_lines: List[str]) -> Dict[int, Dict[str, Any]]:
    """Build per-line AST hints for richer explanations and visual event mapping."""
    line_info: Dict[int, Dict[str, Any]] = {}

    op_symbols = {
        ast.Add: "+",
        ast.Sub: "-",
        ast.Mult: "*",
        ast.Div: "/",
        ast.FloorDiv: "//",
        ast.Mod: "%",
        ast.Pow: "**",
    }

    for node in ast.walk(tree):
        lineno = getattr(node, "lineno", None)
        if not lineno:
            continue
        info = line_info.setdefault(lineno, {"kinds": []})

        if isinstance(node, ast.Assign) and len(node.targets) == 1:
            target = node.targets[0]
            if isinstance(target, ast.Name):
                info["kinds"].append("assign")
                info["targetVar"] = target.id
                if isinstance(node.value, ast.BinOp) and type(node.value.op) in op_symbols:
                    info["math"] = {
                        "targetVar": target.id,
                        "operator": op_symbols[type(node.value.op)],
                        "leftExpr": ast.unparse(node.value.left) if hasattr(ast, "unparse") else "left",
                        "rightExpr": ast.unparse(node.value.right) if hasattr(ast, "unparse") else "right",
                        "expression": ast.unparse(node.value) if hasattr(ast, "unparse") else "",
                    }
                elif isinstance(node.value, ast.List):
                    info["arrayCreate"] = target.id
            elif isinstance(target, ast.Subscript) and isinstance(target.value, ast.Name):
                info["kinds"].append("array_update")
                info["arrayVar"] = target.value.id
            elif isinstance(target, ast.Attribute) and isinstance(target.value, ast.Name):
                info["kinds"].append("attr_update")
                info["objectVar"] = target.value.id
                info["attrName"] = target.attr
        elif isinstance(node, ast.AugAssign) and isinstance(node.target, ast.Name):
            info["kinds"].append("assign")
            info["targetVar"] = node.target.id
            if type(node.op) in op_symbols:
                info["math"] = {
                    "targetVar": node.target.id,
                    "operator": op_symbols[type(node.op)],
                    "leftExpr": node.target.id,
                    "rightExpr": ast.unparse(node.value) if hasattr(ast, "unparse") else "value",
                    "expression": f"{node.target.id} {op_symbols[type(node.op)]} ...",
                }
        elif isinstance(node, ast.For):
            info["kinds"].append("for_loop")
            if isinstance(node.target, ast.Name):
                info["loopVar"] = node.target.id
            info["loopIterExpr"] = ast.unparse(node.iter) if hasattr(ast, "unparse") else "items"
        elif isinstance(node, ast.While):
            info["kinds"].append("while_loop")
            info["conditionExpr"] = ast.unparse(node.test) if hasattr(ast, "unparse") else "condition"
        elif isinstance(node, ast.If):
            info["kinds"].append("if_cond")
            info["conditionExpr"] = ast.unparse(node.test) if hasattr(ast, "unparse") else "condition"
        elif isinstance(node, ast.FunctionDef):
            info["kinds"].append("func_def")
            info["funcName"] = node.name
        elif isinstance(node, ast.Return):
            info["kinds"].append("return")
        elif isinstance(node, ast.Call):
            if isinstance(node.func, ast.Name) and node.func.id == "print":
                info["kinds"].append("print")

    return line_info


def friendly_error_hint(exc_type: str, message: str, line_code: str) -> Tuple[str, str, Optional[str]]:
    if exc_type == "IndexError":
        return (
            "Your code tried to reach a position in a list that does not exist. Remember: list indexes start at 0, so a 3-item list only has indexes 0, 1, and 2.",
            "Check the index variable or loop range so it stays strictly less than len(list).",
            None,
        )
    if exc_type == "ZeroDivisionError":
        return (
            "The program tried to divide a number by 0, which is mathematically undefined.",
            "Ensure the divisor variable is checked with an `if divisor != 0:` condition before dividing.",
            None,
        )
    if exc_type == "NameError":
        return (
            f"Python does not recognize a variable or function name used here ({message}). It may have a typo or was used before being created.",
            "Define the variable before using it or check spelling/capitalization.",
            None,
        )
    if exc_type == "KeyError":
        return (
            f"The dictionary did not contain the key {message}.",
            "Use `dict.get(key, default)` or check `if key in dict:` before reading it.",
            None,
        )
    if exc_type == "TypeError":
        return (
            f"An operation was applied to incompatible data types ({message}), like adding text directly to a number.",
            "Convert values explicitly with `int()`, `str()`, or verify variable types.",
            None,
        )
    if exc_type == "RecursionError":
        return (
            "A function kept calling itself without hitting a stopping condition (base case), filling up the call stack.",
            "Verify your `if` base case executes and moves closer to stopping on each recursive call.",
            None,
        )
    if exc_type == "SyntaxError":
        return (
            f"Python could not understand the grammar on this line ({message}). Common causes are missing colons `:`, mismatched quotes, or indentation.",
            "Check punctuation (`:`, `()`, quotes) and consistent 4-space indentation.",
            None,
        )
    return (
        f"An error ({exc_type}) stopped execution: {message}",
        "Inspect the variable values just before this line to see what was unexpected.",
        None,
    )


class VisualPythonTracer:
    def __init__(self, source: str):
        self.source = source
        self.lines = source.splitlines()
        self.events: List[Dict[str, Any]] = []
        self.step_count = 0
        self.stdout_buffer = io.StringIO()
        self.last_stdout_len = 0
        self.stdout_lines: List[str] = []
        self.prev_globals: Dict[str, str] = {}
        self.prev_arrays: Dict[str, List[str]] = {}
        self.loop_counters: Dict[int, int] = {}
        self.call_graph_nodes: Dict[str, Dict[str, Any]] = {}
        self.call_graph_edges: Dict[Tuple[str, str], int] = {}
        self.detected_concepts: Set[str] = set()
        self.line_info: Dict[int, Dict[str, Any]] = {}
        self.pending_step: Optional[Dict[str, Any]] = None
        self.start_time = time.perf_counter()
        self.heap_ids: Dict[int, str] = {}
        self.next_heap_num = 1
        self.aborted_reason: Optional[str] = None

    def get_heap_id(self, obj: Any) -> str:
        oid = id(obj)
        if oid not in self.heap_ids:
            self.heap_ids[oid] = f"obj_{self.next_heap_num}"
            self.next_heap_num += 1
        return self.heap_ids[oid]

    def snapshot_memory(self, frame) -> Tuple[List[Dict[str, Any]], List[Dict[str, Any]], List[Dict[str, Any]]]:
        frames_raw = []
        curr = frame
        while curr is not None:
            if curr.f_code.co_filename == "<user_code>":
                frames_raw.append(curr)
            curr = curr.f_back
        frames_raw.reverse()

        stack_snapshots: List[Dict[str, Any]] = []
        heap_map: Dict[str, Dict[str, Any]] = {}
        pointer_bindings: Dict[int, List[str]] = {}
        node_objects: Dict[int, Any] = {}

        def register_heap(obj: Any, label_hint: str) -> Optional[str]:
            if isinstance(obj, (int, float, str, bool)) or obj is None:
                return None
            if callable(obj) and not hasattr(obj, "__dict__"):
                return None
            if isinstance(obj, type):
                return None
            hid = self.get_heap_id(obj)
            if hid in heap_map:
                return hid

            if isinstance(obj, list):
                self.detected_concepts.add("array")
                elements = []
                for idx, item in enumerate(obj[:MAX_COLLECTION_ITEMS]):
                    ref = register_heap(item, f"{label_hint}[{idx}]")
                    elements.append({"index": idx, "display": safe_repr(item), "refId": ref})
                heap_map[hid] = {
                    "id": hid,
                    "kind": "list",
                    "typeName": "list",
                    "label": label_hint,
                    "value": [safe_repr(x) for x in obj[:MAX_COLLECTION_ITEMS]],
                    "elements": elements,
                }
            elif isinstance(obj, dict):
                self.detected_concepts.add("hash_map")
                fields = {}
                for k, v in list(obj.items())[:20]:
                    ref = register_heap(v, f"{label_hint}[{k}]")
                    fields[str(k)] = {"display": safe_repr(v), "refId": ref}
                heap_map[hid] = {
                    "id": hid,
                    "kind": "dict",
                    "typeName": "dict",
                    "label": label_hint,
                    "value": safe_repr(obj),
                    "fields": fields,
                }
            elif isinstance(obj, (set, tuple)):
                heap_map[hid] = {
                    "id": hid,
                    "kind": "set" if isinstance(obj, set) else "tuple",
                    "typeName": type(obj).__name__,
                    "label": label_hint,
                    "value": [safe_repr(x) for x in list(obj)[:20]],
                }
            elif hasattr(obj, "__dict__"):
                cls_name = type(obj).__name__
                is_ll_node = hasattr(obj, "next") and (
                    hasattr(obj, "val") or hasattr(obj, "data") or hasattr(obj, "value")
                )
                is_tree_node = hasattr(obj, "left") and hasattr(obj, "right")
                if is_ll_node:
                    self.detected_concepts.add("linked_list")
                    node_objects[id(obj)] = obj
                if is_tree_node:
                    self.detected_concepts.add("tree")

                # Placeholder first to avoid cycles
                heap_map[hid] = {
                    "id": hid,
                    "kind": "node" if is_ll_node else ("tree_node" if is_tree_node else "object"),
                    "typeName": cls_name,
                    "label": cls_name,
                    "value": safe_repr(obj),
                    "fields": {},
                }
                fields = {}
                for k, v in list(obj.__dict__.items())[:12]:
                    ref = register_heap(v, f"{label_hint}.{k}")
                    fields[k] = {"display": safe_repr(v), "refId": ref}
                heap_map[hid]["fields"] = fields
            return hid

        for depth, f in enumerate(frames_raw):
            fname = "<module>" if f.f_code.co_name == "<module>" else f.f_code.co_name
            source_locals = f.f_locals
            vars_list = []
            args_dict = {}

            arg_count = f.f_code.co_argcount
            arg_names = list(f.f_code.co_varnames[:arg_count])

            for name, val in source_locals.items():
                if name.startswith("__") or not is_user_value(val):
                    continue
                if isinstance(val, type(sys)):
                    continue
                ref_id = register_heap(val, name)
                if hasattr(val, "__dict__") and hasattr(val, "next"):
                    pointer_bindings.setdefault(id(val), []).append(name)

                disp = safe_repr(val)
                if name in arg_names and fname != "<module>":
                    args_dict[name] = disp

                vars_list.append({
                    "name": name,
                    "value": disp,
                    "displayValue": disp,
                    "typeName": type(val).__name__,
                    "scope": fname,
                    "heapRefId": ref_id,
                })

            stack_snapshots.append({
                "frameId": f"frame_{depth}_{fname}",
                "functionName": fname,
                "line": f.f_lineno,
                "depth": depth,
                "args": args_dict,
                "locals": vars_list,
                "isActive": depth == len(frames_raw) - 1,
            })

        # Build visual linked list chains if any Node objects exist
        linked_lists: List[Dict[str, Any]] = []
        if node_objects:
            nodes_list = []
            visited_ids: Set[int] = set()
            for oid, obj in node_objects.items():
                if oid in visited_ids:
                    continue
                visited_ids.add(oid)
                val_attr = getattr(obj, "val", getattr(obj, "data", getattr(obj, "value", "?")))
                nxt = getattr(obj, "next", None)
                nxt_id = self.get_heap_id(nxt) if nxt is not None and hasattr(nxt, "__dict__") else None
                nodes_list.append({
                    "id": self.get_heap_id(obj),
                    "label": type(obj).__name__,
                    "value": safe_repr(val_attr),
                    "nextId": nxt_id,
                    "pointers": pointer_bindings.get(oid, []),
                })
            linked_lists.append({
                "nodes": nodes_list,
                "headVar": next(
                    (p for n in nodes_list for p in n["pointers"] if "head" in p.lower()),
                    nodes_list[0]["pointers"][0] if nodes_list and nodes_list[0]["pointers"] else None,
                ),
            })

        return stack_snapshots, list(heap_map.values()), linked_lists

    def flush_stdout(self) -> List[str]:
        current = self.stdout_buffer.getvalue()
        if len(current) > self.last_stdout_len:
            new_chunk = current[self.last_stdout_len:]
            self.last_stdout_len = len(current)
            for line in new_chunk.splitlines():
                self.stdout_lines.append(line)
            return new_chunk.splitlines()
        return []

    def emit_event(
        self,
        event_type: str,
        line: int,
        frame,
        beginner_msg: str,
        intermediate_msg: str,
        advanced_msg: str,
        concept_tag: str,
        changed_vars: Optional[List[str]] = None,
        math_detail: Optional[Dict[str, Any]] = None,
        condition_detail: Optional[Dict[str, Any]] = None,
        loop_detail: Optional[Dict[str, Any]] = None,
        array_detail: Optional[Dict[str, Any]] = None,
        error_detail: Optional[Dict[str, Any]] = None,
        emphasis: str = "normal",
        sound_cue: Optional[str] = None,
    ):
        if self.step_count >= MAX_STEPS:
            self.aborted_reason = f"Reached step limit ({MAX_STEPS} steps) to prevent infinite loops."
            raise RuntimeError(self.aborted_reason)

        code_line = self.lines[line - 1].strip() if 1 <= line <= len(self.lines) else ""
        stack, heap, linked_lists = self.snapshot_memory(frame) if frame else ([], [], [])

        self.events.append({
            "stepIndex": self.step_count,
            "eventType": event_type,
            "line": line,
            "codeLine": code_line,
            "timestampMs": round((time.perf_counter() - self.start_time) * 1000, 2),
            "explanation": {
                "beginner": beginner_msg,
                "intermediate": intermediate_msg,
                "advanced": advanced_msg,
            },
            "conceptTag": concept_tag,
            "stack": stack,
            "heap": heap,
            "linkedLists": linked_lists,
            "stdout": list(self.stdout_lines),
            "changedVariables": changed_vars or [],
            "mathDetail": math_detail,
            "conditionDetail": condition_detail,
            "loopDetail": loop_detail,
            "arrayDetail": array_detail,
            "errorDetail": error_detail,
            "animationMetadata": {
                "durationMs": 1500 if emphasis in ("highlight", "branch", "return") else 1250,
                "emphasis": emphasis,
                "soundCue": sound_cue,
            },
        })
        self.step_count += 1

    def finalize_pending_line(self, frame):
        """Compare variable state after executing `pending_step` line."""
        if not self.pending_step:
            return
        pend = self.pending_step
        self.pending_step = None
        line = pend["line"]
        before_vars: Dict[str, str] = pend["vars"]
        before_arrays: Dict[str, List[str]] = pend["arrays"]

        after_vars: Dict[str, str] = {}
        after_arrays: Dict[str, List[str]] = {}
        for k, v in frame.f_locals.items():
            if not k.startswith("__") and is_user_value(v) and not isinstance(v, type(sys)):
                after_vars[k] = safe_repr(v)
                if isinstance(v, list):
                    after_arrays[k] = [safe_repr(x) for x in v[:MAX_COLLECTION_ITEMS]]

        new_stdout = self.flush_stdout()
        changed = [k for k in after_vars if k not in before_vars or before_vars[k] != after_vars[k]]
        info = self.line_info.get(line, {})
        kinds = info.get("kinds", [])
        code_line = self.lines[line - 1].strip() if 1 <= line <= len(self.lines) else ""

        # Print output event
        if new_stdout or "print" in kinds:
            out_text = " | ".join(new_stdout) if new_stdout else "(empty)"
            self.emit_event(
                "print_output",
                line,
                frame,
                f"The program prints {out_text} to the screen.",
                f"print() writes {out_text} to stdout.",
                f"Stdout stream appended: {out_text}.",
                "io",
                changed_vars=changed,
                emphasis="highlight",
                sound_cue="update",
            )
            return

        # Condition evaluation detection
        if "if_cond" in kinds:
            cond_expr = info.get("conditionExpr", "condition")
            # Determine if next line entered the `if` body by checking indentation / next line
            next_line = frame.f_lineno
            entered_if = next_line == line + 1
            self.detected_concepts.add("condition")
            self.emit_event(
                "condition_eval",
                line,
                frame,
                f"Checked `{cond_expr}`. It is {'TRUE, so we step inside the if-block' if entered_if else 'FALSE, so we skip the if-block'}.",
                f"Condition `{cond_expr}` evaluated to {entered_if}; execution branches accordingly.",
                f"Branch predicate `{cond_expr}` -> {entered_if} (next line {next_line}).",
                "condition",
                condition_detail={
                    "expression": cond_expr,
                    "result": entered_if,
                    "takenBranch": "if" if entered_if else "else",
                    "skippedReason": (
                        "The else/fallback path was skipped because the condition was True."
                        if entered_if
                        else "The if-body was skipped because the condition evaluated to False."
                    ),
                },
                emphasis="branch",
                sound_cue="branch_true" if entered_if else "branch_false",
            )
            return

        # Loop detection
        if "for_loop" in kinds or "while_loop" in kinds:
            self.detected_concepts.add("loop")
            loop_type = "for" if "for_loop" in kinds else "while"
            loop_var = info.get("loopVar")
            entered_body = frame.f_lineno > line
            count = self.loop_counters.get(line, 0) + 1
            self.loop_counters[line] = count
            val_str = after_vars.get(loop_var, "") if loop_var else ""

            if not entered_body and count > 1:
                self.emit_event(
                    "loop_exit",
                    line,
                    frame,
                    f"The {loop_type} loop has finished all iterations and moves past the loop.",
                    f"{loop_type} loop exited after {count - 1} iteration(s).",
                    f"Loop termination at line {line}.",
                    "loop",
                    loop_detail={
                        "loopId": f"loop_{line}",
                        "loopType": loop_type,
                        "counterVar": loop_var,
                        "counterValue": val_str,
                        "iteration": count - 1,
                        "condition": info.get("conditionExpr"),
                        "conditionResult": False,
                    },
                    emphasis="branch",
                    sound_cue="branch_false",
                )
            else:
                self.emit_event(
                    "loop_iteration" if count > 1 else "loop_init",
                    line,
                    frame,
                    (
                        f"Loop round #{count}: `{loop_var}` is now {val_str}."
                        if loop_var
                        else f"While-loop round #{count}: condition `{info.get('conditionExpr', '')}` is True."
                    ),
                    f"Iteration {count} of `{loop_type}` loop" + (f" ({loop_var}={val_str})." if loop_var else "."),
                    f"Loop frame line {line} iteration={count}.",
                    "loop",
                    changed_vars=changed,
                    loop_detail={
                        "loopId": f"loop_{line}",
                        "loopType": loop_type,
                        "counterVar": loop_var,
                        "counterValue": val_str,
                        "iteration": count,
                        "condition": info.get("conditionExpr"),
                        "conditionResult": True,
                    },
                    emphasis="highlight",
                    sound_cue="branch_true",
                )
            return

        # Array mutation detection
        for arr_name, elems in after_arrays.items():
            if arr_name in before_arrays and before_arrays[arr_name] != elems:
                self.detected_concepts.add("array")
                old_elems = before_arrays[arr_name]
                diff_idx = [i for i in range(min(len(old_elems), len(elems))) if old_elems[i] != elems[i]]
                op = "update"
                if len(elems) > len(old_elems):
                    op = "insert"
                elif len(elems) < len(old_elems):
                    op = "delete"
                elif len(diff_idx) == 2 and set(old_elems[i] for i in diff_idx) == set(elems[i] for i in diff_idx):
                    op = "swap"
                self.emit_event(
                    f"array_{op}",
                    line,
                    frame,
                    f"Updated list `{arr_name}` ({op}) -> {after_vars[arr_name]}.",
                    f"Array `{arr_name}` performed {op} at index {diff_idx}.",
                    f"Mutable sequence `{arr_name}` modified ({op}).",
                    "array",
                    changed_vars=[arr_name],
                    array_detail={
                        "varName": arr_name,
                        "operation": op,
                        "indices": diff_idx or [len(elems) - 1],
                        "values": [elems[i] for i in diff_idx] if diff_idx else elems[-1:],
                        "elements": elems,
                    },
                    emphasis="highlight",
                    sound_cue="update",
                )
                return

        # Linked list / attribute update detection
        if "attr_update" in kinds:
            obj_var = info.get("objectVar", "node")
            attr_name = info.get("attrName", "attr")
            self.emit_event(
                "linked_list_update" if attr_name == "next" else "variable_update",
                line,
                frame,
                f"Connected `{obj_var}.{attr_name}` so the pointer now points to its new target.",
                f"Mutated attribute `{obj_var}.{attr_name}`.",
                f"Object reference `{obj_var}.{attr_name}` reassigned.",
                "linked_list" if attr_name == "next" else "memory",
                changed_vars=[obj_var],
                emphasis="highlight",
                sound_cue="update",
            )
            return

        # Math operation detection
        if "math" in info and changed:
            m = info["math"]
            tvar = m["targetVar"]
            self.detected_concepts.add("math")
            left_expr = m["leftExpr"]
            right_expr = m["rightExpr"]
            left_val = before_vars.get(left_expr, left_expr)
            right_val = before_vars.get(right_expr, right_expr)
            res_val = after_vars.get(tvar, "?")
            self.emit_event(
                "math_operation",
                line,
                frame,
                f"Calculated `{left_val} {m['operator']} {right_val}` = {res_val}, and stored {res_val} inside `{tvar}`.",
                f"Evaluated `{m['expression']}` -> {res_val} assigned to `{tvar}`.",
                f"BinaryOp `{m['operator']}` stored in `{tvar}` = {res_val}.",
                "math",
                changed_vars=changed,
                math_detail={
                    "targetVar": tvar,
                    "operator": m["operator"],
                    "leftOperand": {"label": left_expr, "value": left_val, "sourceVar": left_expr if left_expr in before_vars else None},
                    "rightOperand": {"label": right_expr, "value": right_val, "sourceVar": right_expr if right_expr in before_vars else None},
                    "resultValue": res_val,
                    "expression": m["expression"],
                },
                emphasis="highlight",
                sound_cue="math",
            )
            return

        # Function declaration
        if "func_def" in kinds:
            fn = info.get("funcName", "function")
            self.detected_concepts.add("function")
            self.emit_event(
                "function_declare",
                line,
                frame,
                f"Defined a reusable function named `{fn}` (Python saves its instructions to run later when called).",
                f"Function `{fn}` bound in current scope.",
                f"Compiled function object `{fn}`.",
                "function",
                changed_vars=[fn],
                sound_cue="create",
            )
            return

        # Variable create or update
        if changed:
            vname = changed[0]
            new_val = after_vars[vname]
            is_new = vname not in before_vars
            self.detected_concepts.add("variable")
            if is_new:
                self.emit_event(
                    "variable_create",
                    line,
                    frame,
                    f"Created a new box named `{vname}` and placed {new_val} inside it.",
                    f"Initialized variable `{vname}` = {new_val}.",
                    f"Bound identifier `{vname}` to {new_val}.",
                    "variable",
                    changed_vars=changed,
                    emphasis="highlight",
                    sound_cue="create",
                )
            else:
                old_val = before_vars[vname]
                self.emit_event(
                    "variable_update",
                    line,
                    frame,
                    f"Updated `{vname}`: replaced old value {old_val} with {new_val}.",
                    f"Reassigned `{vname}` from {old_val} to {new_val}.",
                    f"Rebound `{vname}`: {old_val} -> {new_val}.",
                    "variable",
                    changed_vars=changed,
                    emphasis="highlight",
                    sound_cue="update",
                )

    def trace_dispatch(self, frame, event: str, arg):
        if frame.f_code.co_filename != "<user_code>":
            return None

        if event == "call":
            fname = frame.f_code.co_name
            if fname != "<module>":
                self.finalize_pending_line(frame.f_back or frame)
                self.detected_concepts.add("function")
                caller = frame.f_back.f_code.co_name if frame.f_back else "<module>"
                if caller == "<module>":
                    caller = "main"
                node = self.call_graph_nodes.setdefault(fname, {"id": fname, "label": fname, "calls": 0, "maxDepth": 0})
                node["calls"] += 1
                depth = 0
                c = frame
                while c:
                    if c.f_code.co_filename == "<user_code>":
                        depth += 1
                    c = c.f_back
                node["maxDepth"] = max(node["maxDepth"], depth)
                if depth > 2:
                    self.detected_concepts.add("recursion")
                self.call_graph_edges[(caller, fname)] = self.call_graph_edges.get((caller, fname), 0) + 1

                args_str = ", ".join(
                    f"{k}={safe_repr(v)}"
                    for k, v in frame.f_locals.items()
                    if is_user_value(v) and not k.startswith("__")
                )
                self.emit_event(
                    "function_call",
                    frame.f_lineno,
                    frame,
                    f"Called function `{fname}({args_str})`. A fresh workspace frame opens on the call stack.",
                    f"Invoked `{fname}({args_str})` (stack depth {depth}).",
                    f"Pushed stack frame `{fname}` at line {frame.f_lineno}.",
                    "function",
                    emphasis="highlight",
                    sound_cue="call",
                )
            return self.trace_dispatch

        if event == "line":
            self.finalize_pending_line(frame)
            snap_vars = {}
            snap_arrays = {}
            for k, v in frame.f_locals.items():
                if not k.startswith("__") and is_user_value(v) and not isinstance(v, type(sys)):
                    snap_vars[k] = safe_repr(v)
                    if isinstance(v, list):
                        snap_arrays[k] = [safe_repr(x) for x in v[:MAX_COLLECTION_ITEMS]]
            self.pending_step = {
                "line": frame.f_lineno,
                "vars": snap_vars,
                "arrays": snap_arrays,
            }
            return self.trace_dispatch

        if event == "return":
            self.finalize_pending_line(frame)
            fname = frame.f_code.co_name
            if fname != "<module>":
                ret_str = safe_repr(arg)
                self.emit_event(
                    "function_return",
                    frame.f_lineno,
                    frame,
                    f"Function `{fname}` finished and sends back {ret_str} to its caller.",
                    f"`{fname}` returned {ret_str}.",
                    f"Popped stack frame `{fname}`, return value = {ret_str}.",
                    "function",
                    emphasis="return",
                    sound_cue="return",
                )
            return self.trace_dispatch

        if event == "exception":
            exc_type, exc_val, _ = arg
            exc_name = exc_type.__name__ if exc_type else "Error"
            msg = str(exc_val)
            lineno = frame.f_lineno
            line_code = self.lines[lineno - 1].strip() if 1 <= lineno <= len(self.lines) else ""
            friendly, fix, snippet = friendly_error_hint(exc_name, msg, line_code)
            self.detected_concepts.add("error")
            self.emit_event(
                "error",
                lineno,
                frame,
                friendly,
                f"{exc_name} at line {lineno}: {msg}",
                f"Exception {exc_name}({msg}) raised at line {lineno}.",
                "error",
                error_detail={
                    "errorType": exc_name,
                    "message": msg,
                    "line": lineno,
                    "friendlyExplanation": friendly,
                    "suggestedFix": fix,
                    "fixedSnippet": snippet,
                },
                emphasis="crash",
                sound_cue="error",
            )
            return self.trace_dispatch

        return self.trace_dispatch

    def run(self) -> Dict[str, Any]:
        try:
            tree = ast.parse(self.source, filename="<user_code>")
        except SyntaxError as e:
            lineno = e.lineno or 1
            friendly, fix, _ = friendly_error_hint("SyntaxError", str(e.msg), "")
            err = {
                "errorType": "SyntaxError",
                "message": str(e.msg),
                "line": lineno,
                "friendlyExplanation": friendly,
                "suggestedFix": fix,
            }
            self.events.append({
                "stepIndex": 0,
                "eventType": "error",
                "line": lineno,
                "codeLine": self.lines[lineno - 1].strip() if 1 <= lineno <= len(self.lines) else "",
                "timestampMs": 1.0,
                "explanation": {"beginner": friendly, "intermediate": str(e.msg), "advanced": str(e)},
                "conceptTag": "error",
                "stack": [],
                "heap": [],
                "linkedLists": [],
                "stdout": [],
                "changedVariables": [],
                "errorDetail": err,
                "animationMetadata": {"durationMs": 600, "emphasis": "crash", "soundCue": "error"},
            })
            return self._build_response(False, err)

        sec_err = validate_ast_security(tree)
        if sec_err:
            err = {
                "errorType": "SecuritySandboxError",
                "message": sec_err,
                "line": 1,
                "friendlyExplanation": sec_err,
                "suggestedFix": "Use standard beginner-safe Python constructs and allowed math/collection modules.",
            }
            return self._build_response(False, err)

        self.line_info = analyze_source_lines(tree, self.lines)
        compiled = compile(tree, "<user_code>", "exec")

        def safe_print(*args, sep=" ", end="\n"):
            self.stdout_buffer.write(sep.join(str(a) for a in args) + end)

        safe_builtins = build_safe_builtins()
        safe_builtins["print"] = safe_print
        env: Dict[str, Any] = {"__builtins__": safe_builtins, "__name__": "__main__"}

        self.call_graph_nodes["main"] = {"id": "main", "label": "main", "calls": 1, "maxDepth": 1}

        old_trace = sys.gettrace()
        top_error: Optional[Dict[str, Any]] = None
        try:
            sys.settrace(self.trace_dispatch)
            exec(compiled, env, env)
        except Exception as exc:
            if not any(ev["eventType"] == "error" for ev in self.events):
                tb = traceback.extract_tb(exc.__traceback__)
                lineno = next((f.lineno for f in reversed(tb) if f.filename == "<user_code>"), 1)
                friendly, fix, _ = friendly_error_hint(type(exc).__name__, str(exc), "")
                top_error = {
                    "errorType": type(exc).__name__,
                    "message": str(exc),
                    "line": lineno,
                    "friendlyExplanation": friendly,
                    "suggestedFix": fix,
                }
                self.events.append({
                    "stepIndex": self.step_count,
                    "eventType": "error",
                    "line": lineno,
                    "codeLine": self.lines[lineno - 1].strip() if 1 <= lineno <= len(self.lines) else "",
                    "timestampMs": round((time.perf_counter() - self.start_time) * 1000, 2),
                    "explanation": {"beginner": friendly, "intermediate": str(exc), "advanced": str(exc)},
                    "conceptTag": "error",
                    "stack": [],
                    "heap": [],
                    "linkedLists": [],
                    "stdout": list(self.stdout_lines),
                    "changedVariables": [],
                    "errorDetail": top_error,
                    "animationMetadata": {"durationMs": 700, "emphasis": "crash", "soundCue": "error"},
                })
            else:
                last_err = [ev["errorDetail"] for ev in self.events if ev.get("errorDetail")]
                top_error = last_err[-1] if last_err else None
        finally:
            sys.settrace(old_trace)

        if top_error is None and not self.aborted_reason and self.events:
            last = self.events[-1]
            self.events.append({
                "stepIndex": len(self.events),
                "eventType": "program_end",
                "line": last["line"],
                "codeLine": "",
                "timestampMs": round((time.perf_counter() - self.start_time) * 1000, 2),
                "explanation": {
                    "beginner": "All lines finished running! Review the final variables and output.",
                    "intermediate": f"Program completed cleanly in {len(self.events)} traced steps.",
                    "advanced": "Execution terminated with exit status 0.",
                },
                "conceptTag": "io",
                "stack": last["stack"],
                "heap": last["heap"],
                "linkedLists": last["linkedLists"],
                "stdout": list(self.stdout_lines),
                "changedVariables": [],
                "animationMetadata": {"durationMs": 600, "emphasis": "return", "soundCue": "complete"},
            })

        return self._build_response(top_error is None, top_error)

    def _estimate_complexity(self) -> Dict[str, str]:
        loop_depths = 0
        has_recursion = "recursion" in self.detected_concepts
        for info in self.line_info.values():
            kinds = info.get("kinds", [])
            if "for_loop" in kinds or "while_loop" in kinds:
                loop_depths += 1
        if has_recursion:
            return {
                "time": "O(n) or O(2^n) recursive",
                "space": "O(n) call stack",
                "rationale": "Recursive calls add frames to the call stack up to recursion depth.",
            }
        if loop_depths >= 2:
            return {
                "time": "O(n²)",
                "space": "O(1) – O(n)",
                "rationale": "Multiple or nested loops detected across the traced code.",
            }
        if loop_depths == 1:
            return {
                "time": "O(n)",
                "space": "O(1) – O(n)",
                "rationale": "Single loop iterating over elements sequentially.",
            }
        return {
            "time": "O(1)",
            "space": "O(1)",
            "rationale": "Direct sequential statements with constant step count.",
        }

    def _build_response(self, success: bool, error: Optional[Dict[str, Any]]) -> Dict[str, Any]:
        return {
            "success": success,
            "language": "python",
            "executionMode": "native_vm",
            "capabilityNote": "Live Python 3 AST + sys.settrace Sandbox",
            "limitations": "File I/O, network access, and non-whitelisted modules are blocked for learner safety.",
            "totalSteps": len(self.events),
            "events": self.events,
            "callGraph": {
                "nodes": list(self.call_graph_nodes.values()),
                "edges": [
                    {"from": k[0], "to": k[1], "count": v}
                    for k, v in self.call_graph_edges.items()
                ],
            },
            "complexityEstimate": self._estimate_complexity(),
            "detectedConcepts": sorted(self.detected_concepts),
            "error": error,
            "executionTimeMs": round((time.perf_counter() - self.start_time) * 1000, 2),
        }


def main():
    raw = sys.stdin.read()
    try:
        payload = json.loads(raw) if raw.strip() else {}
        source = payload.get("code", "")
    except Exception:
        source = raw
    tracer = VisualPythonTracer(source)
    result = tracer.run()
    sys.stdout.write(json.dumps(result))


if __name__ == "__main__":
    main()
