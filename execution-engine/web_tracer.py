"""
HTML & CSS Parser + Visual DOM / Box-Model Trace Engine.
Parses HTML tags step by step or CSS rules step by step and produces
ExecutionEvent records with live sandboxed HTML documents and DOM/CSS metadata.
"""

from __future__ import annotations

import json
import re
import sys
import time
from html.parser import HTMLParser
from typing import Any, Dict, List, Tuple


class _DomStepParser(HTMLParser):
    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.stack: List[str] = []
        self.nodes: List[Dict[str, Any]] = []
        self.steps: List[Dict[str, Any]] = []
        self.next_id = 1

    def handle_starttag(self, tag: str, attrs: List[Tuple[str, str | None]]) -> None:
        line, _ = self.getpos()
        attr_map = {k: (v if v is not None else "") for k, v in attrs}
        node_id = f"dom_{self.next_id}"
        self.next_id += 1
        node = {
            "id": node_id,
            "tag": tag.lower(),
            "attrs": attr_map,
            "text": "",
            "depth": len(self.stack),
            "highlighted": True,
        }
        # Clear previous highlight
        snapshot = [{**n, "highlighted": False} for n in self.nodes]
        snapshot.append(node)
        self.nodes.append(node)
        if tag.lower() not in ("br", "hr", "img", "input", "meta", "link"):
            self.stack.append(node_id)

        self.steps.append(
            {
                "line": line,
                "tag": tag.lower(),
                "attrs": attr_map,
                "nodes": snapshot,
                "kind": "open",
            }
        )

    def handle_data(self, data: str) -> None:
        cleaned = data.strip()
        if not cleaned or not self.nodes:
            return
        line, _ = self.getpos()
        target_id = self.stack[-1] if self.stack else self.nodes[-1]["id"]
        for n in self.nodes:
            if n["id"] == target_id:
                n["text"] = (n["text"] + " " + cleaned).strip()[:80]
                break
        snapshot = [{**n, "highlighted": n["id"] == target_id} for n in self.nodes]
        self.steps.append(
            {
                "line": line,
                "tag": "#text",
                "text": cleaned[:80],
                "nodes": snapshot,
                "kind": "text",
            }
        )

    def handle_endtag(self, tag: str) -> None:
        if self.stack:
            self.stack.pop()


def _parse_css_rules(source: str) -> List[Dict[str, Any]]:
    rules: List[Dict[str, Any]] = []
    # Match selector { declarations }
    pattern = re.compile(r"([^{}]+)\{([^{}]*)\}", re.DOTALL)
    for m in pattern.finditer(source):
        selector = " ".join(m.group(1).split())
        body = m.group(2)
        start_line = source[: m.start()].count("\n") + 1
        decls: Dict[str, str] = {}
        for decl in body.split(";"):
            if ":" in decl:
                prop, val = decl.split(":", 1)
                p = prop.strip().lower()
                v = val.strip()
                if p and v:
                    decls[p] = v
        if selector and decls:
            rules.append({"selector": selector, "declarations": decls, "line": start_line})
    return rules


def _build_css_demo_html(css_source: str, rules: List[Dict[str, Any]]) -> str:
    """Create a friendly sandboxed demo HTML document using classes/tags referenced in the CSS."""
    class_names: List[str] = []
    tag_names: List[str] = []
    for r in rules:
        sel = r["selector"]
        for cls in re.findall(r"\.([a-zA-Z_-][\w-]*)", sel):
            if cls not in class_names:
                class_names.append(cls)
        for tag in re.findall(r"(?:^|[\s,>])([a-zA-Z][a-zA-Z0-9]*)", sel):
            t = tag.lower()
            if t not in ("body", "html") and t not in tag_names:
                tag_names.append(t)

    parts = []
    if not class_names and not tag_names:
        parts.append('<div class="card"><h1>Styled Preview</h1><p>Add CSS rules to style elements live.</p></div>')
    for cls in class_names[:5]:
        parts.append(
            f'<div class="{cls}"><strong>.{cls}</strong> — Styled preview element '
            f'<button class="{cls}">Action</button></div>'
        )
    for tag in tag_names[:4]:
        if tag == "button":
            parts.append("<button>Sample Button</button>")
        elif tag in ("h1", "h2", "h3"):
            parts.append(f"<{tag}>Sample {tag.upper()} Heading</{tag}>")
        elif tag == "p":
            parts.append("<p>Sample styled paragraph text.</p>")
        else:
            parts.append(f"<{tag}>Sample &lt;{tag}&gt; element</{tag}>")

    return (
        "<!doctype html><html><head><style>"
        "body{font-family:system-ui,sans-serif;padding:16px;margin:0;background:#ffffff;color:#1c1917;}"
        "div,section{margin-bottom:10px;}"
        f"{css_source}"
        "</style></head><body>"
        + "\n".join(parts)
        + "</body></html>"
    )


def run_web_trace(source: str, language: str) -> Dict[str, Any]:
    start = time.perf_counter()
    lang = language.lower().strip()
    events: List[Dict[str, Any]] = []

    if lang == "html":
        parser = _DomStepParser()
        parser.feed(source)
        wrapped_doc = (
            source
            if "<html" in source.lower()
            else (
                "<!doctype html><html><head><style>"
                "body{font-family:system-ui,sans-serif;padding:16px;color:#1c1917;background:#ffffff;}"
                "button{padding:8px 14px;border-radius:8px;border:1px solid #2563eb;background:#2563eb;color:#fff;font-weight:600;}"
                ".card{border:1px solid #e5dfd5;border-radius:12px;padding:16px;background:#faf8f5;}"
                "</style></head><body>"
                + source
                + "</body></html>"
            )
        )
        if not parser.steps:
            return {
                "success": False,
                "language": "html",
                "executionMode": "dom_preview",
                "capabilityNote": "HTML DOM Tree Parser + Live Preview",
                "totalSteps": 0,
                "events": [],
                "callGraph": {"nodes": [], "edges": []},
                "complexityEstimate": {"time": "O(n)", "space": "O(n)", "rationale": "No HTML elements found."},
                "detectedConcepts": [],
                "error": {
                    "errorType": "HTMLParseWarning",
                    "message": "No HTML tags were detected.",
                    "line": 1,
                    "friendlyExplanation": "Write HTML tags like <h1>Hello</h1> or <button>Click</button>.",
                    "suggestedFix": "Wrap text in opening and closing HTML tags like <p>Hello</p>.",
                },
                "executionTimeMs": 0.0,
            }

        for st in parser.steps:
            if st["kind"] == "open":
                msg = f"Browser read `<{st['tag']}>` on line {st['line']} and added a new element box to the DOM tree."
            else:
                msg = f"Placed text \"{st['text']}\" inside the open HTML tag on line {st['line']}."
            events.append(
                {
                    "stepIndex": len(events),
                    "eventType": "dom_render",
                    "line": st["line"],
                    "codeLine": f"<{st['tag']}>" if st["kind"] == "open" else st["text"],
                    "timestampMs": round((time.perf_counter() - start) * 1000, 2),
                    "explanation": {
                        "beginner": msg,
                        "intermediate": f"DOM node parsed at line {st['line']}.",
                        "advanced": f"HTMLParser emitted {st['kind']} for {st['tag']}.",
                    },
                    "conceptTag": "web",
                    "stack": [],
                    "heap": [],
                    "linkedLists": [],
                    "stdout": [f"DOM nodes: {len(st['nodes'])}"],
                    "changedVariables": [st["tag"]],
                    "webDetail": {
                        "mode": "html",
                        "htmlDocument": wrapped_doc,
                        "domNodes": st["nodes"],
                        "cssRules": [],
                    },
                    "animationMetadata": {"durationMs": 1250, "emphasis": "highlight", "soundCue": "create"},
                }
            )
    else:
        rules = _parse_css_rules(source)
        if not rules:
            return {
                "success": False,
                "language": "css",
                "executionMode": "dom_preview",
                "capabilityNote": "CSS Rule Parser + Box Model Preview",
                "totalSteps": 0,
                "events": [],
                "callGraph": {"nodes": [], "edges": []},
                "complexityEstimate": {"time": "O(n)", "space": "O(n)", "rationale": "No CSS rules found."},
                "detectedConcepts": [],
                "error": {
                    "errorType": "CSSSyntaxWarning",
                    "message": "No valid CSS rule blocks (`selector { property: value; }`) found.",
                    "line": 1,
                    "friendlyExplanation": "A CSS rule needs a selector (like `.card` or `h1`) followed by `{ property: value; }`.",
                    "suggestedFix": "Example: `.card { background: #eff6ff; padding: 16px; }`",
                },
                "executionTimeMs": 0.0,
            }
        doc = _build_css_demo_html(source, rules)
        applied_rules: List[Dict[str, Any]] = []
        for r in rules:
            applied_rules = [{**prev, "highlighted": False} for prev in applied_rules]
            applied_rules.append({"selector": r["selector"], "declarations": r["declarations"], "highlighted": True})
            decls = r["declarations"]
            box_model = {
                "margin": decls.get("margin", "0px"),
                "border": decls.get("border", "1px solid #cbd5e1"),
                "padding": decls.get("padding", "12px"),
                "background": decls.get("background") or decls.get("background-color") or "#ffffff",
                "color": decls.get("color", "#1c1917"),
            }
            props_list = ", ".join(f"{k}: {v}" for k, v in list(decls.items())[:4])
            events.append(
                {
                    "stepIndex": len(events),
                    "eventType": "dom_render",
                    "line": r["line"],
                    "codeLine": f"{r['selector']} {{ ... }}",
                    "timestampMs": round((time.perf_counter() - start) * 1000, 2),
                    "explanation": {
                        "beginner": f"Styled `{r['selector']}` (line {r['line']}) with {props_list}.",
                        "intermediate": f"Applied CSS rule `{r['selector']}` ({len(decls)} properties).",
                        "advanced": f"CSSOM rule `{r['selector']}` matched.",
                    },
                    "conceptTag": "web",
                    "stack": [],
                    "heap": [],
                    "linkedLists": [],
                    "stdout": [f"Applied {r['selector']} ({len(decls)} styles)"],
                    "changedVariables": [r["selector"]],
                    "webDetail": {
                        "mode": "css",
                        "htmlDocument": doc,
                        "domNodes": [],
                        "cssRules": applied_rules,
                        "activeSelector": r["selector"],
                        "boxModel": box_model,
                    },
                    "animationMetadata": {"durationMs": 1400, "emphasis": "highlight", "soundCue": "update"},
                }
            )

    if events:
        last = events[-1]
        events.append(
            {
                "stepIndex": len(events),
                "eventType": "program_end",
                "line": last["line"],
                "codeLine": "",
                "timestampMs": round((time.perf_counter() - start) * 1000, 2),
                "explanation": {
                    "beginner": f"{lang.upper()} rendering complete! Interact with the live preview above.",
                    "intermediate": f"Parsed {len(events)} {lang.upper()} steps.",
                    "advanced": f"{lang.upper()} DOM/CSSOM ready.",
                },
                "conceptTag": "web",
                "stack": [],
                "heap": [],
                "linkedLists": [],
                "stdout": last["stdout"],
                "changedVariables": [],
                "webDetail": last.get("webDetail"),
                "animationMetadata": {"durationMs": 1200, "emphasis": "return", "soundCue": "complete"},
            }
        )

    return {
        "success": True,
        "language": lang,
        "executionMode": "dom_preview",
        "capabilityNote": "Live HTML/CSS Parser + Sandboxed Preview",
        "limitations": "External network scripts/stylesheets are sandboxed inside the preview iframe.",
        "totalSteps": len(events),
        "events": events,
        "callGraph": {"nodes": [{"id": "browser", "label": f"{lang.upper()} Renderer", "calls": len(events), "maxDepth": 1}], "edges": []},
        "complexityEstimate": {"time": "O(n)", "space": "O(n)", "rationale": "Linear DOM / CSSOM pass."},
        "detectedConcepts": ["web", lang],
        "error": None,
        "executionTimeMs": round((time.perf_counter() - start) * 1000, 2),
    }


if __name__ == "__main__":
    raw = sys.stdin.read()
    lang = "html"
    src = raw
    try:
        payload = json.loads(raw)
        src = payload.get("code", raw)
        lang = payload.get("language", "html")
    except Exception:
        pass
    sys.stdout.write(json.dumps(run_web_trace(src, lang)))
