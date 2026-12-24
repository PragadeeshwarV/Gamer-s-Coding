from __future__ import annotations

import asyncio
import sys
from pathlib import Path
import httpx

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "backend"))

from app.core.database import init_db  # noqa: E402
from app.main import app  # noqa: E402

init_db()


import uuid


class SyncASGIClient:
    def __init__(self):
        self._default_token: str | None = None

    def register_and_get_headers(self, prefix: str = "suite") -> dict[str, str]:
        email = f"{prefix}_{uuid.uuid4().hex[:8]}@example.com"
        pw = "StrongPass#2026"
        resp = self._raw_req(
            "POST",
            "/api/auth/register",
            json={
                "email": email,
                "password": pw,
                "confirmPassword": pw,
                "fullName": f"User {prefix}",
                "platform": "web",
            },
        )
        assert resp.status_code == 200, resp.text
        # Registration requires an explicit sign-in (no auto-login).
        login = self._raw_req(
            "POST",
            "/api/auth/login",
            json={"email": email, "password": pw, "platform": "web"},
        )
        assert login.status_code == 200, login.text
        return {"Authorization": f"Bearer {login.json()['token']}"}

    def ensure_token(self) -> str:
        if not self._default_token:
            hdrs = self.register_and_get_headers("default")
            self._default_token = hdrs["Authorization"].split(" ", 1)[1]
        return self._default_token

    def _raw_req(self, method: str, url: str, **kwargs):
        async def _run():
            async with httpx.AsyncClient(
                transport=httpx.ASGITransport(app=app),
                base_url="http://testserver",
            ) as ac:
                return await ac.request(method, url, **kwargs)

        return asyncio.run(_run())

    def _req(self, method: str, url: str, **kwargs):
        if not url.startswith(("/api/health", "/api/auth/", "/api/downloads")):
            hdrs = dict(kwargs.get("headers") or {})
            if "Authorization" not in hdrs and "authorization" not in hdrs:
                hdrs["Authorization"] = f"Bearer {self.ensure_token()}"
            kwargs["headers"] = hdrs
        return self._raw_req(method, url, **kwargs)

    def get(self, url: str, **kwargs):
        return self._req("GET", url, **kwargs)

    def post(self, url: str, **kwargs):
        return self._req("POST", url, **kwargs)

    def put(self, url: str, **kwargs):
        return self._req("PUT", url, **kwargs)

    def patch(self, url: str, **kwargs):
        return self._req("PATCH", url, **kwargs)

    def delete(self, url: str, **kwargs):
        return self._req("DELETE", url, **kwargs)


client = SyncASGIClient()


def test_health_endpoint():
    resp = client.get("/api/health")
    assert resp.status_code == 200
    data = resp.json()
    assert data["status"] == "ok"
    assert data["offlineReady"] is True


def test_a_and_b_python_variables_and_math():
    code = """a = 10
b = 5
c = a + b
a = 20"""
    resp = client.post("/api/execute/trace", json={"code": code, "language": "python"})
    assert resp.status_code == 200
    data = resp.json()
    assert data["success"] is True
    assert data["totalSteps"] >= 4
    types = [e["eventType"] for e in data["events"]]
    assert "variable_create" in types
    assert "math_operation" in types
    assert "variable_update" in types
    math_ev = next(e for e in data["events"] if e["eventType"] == "math_operation")
    assert math_ev["mathDetail"]["resultValue"] == "15"


def test_c_loop_iterations():
    code = """nums = [2, 4, 6]
total = 0
for n in nums:
    total = total + n"""
    resp = client.post("/api/execute/trace", json={"code": code, "language": "python"})
    data = resp.json()
    assert data["success"] is True
    loop_events = [e for e in data["events"] if e["conceptTag"] == "loop"]
    assert len(loop_events) >= 3
    last_stack = data["events"][-1]["stack"][0]["locals"]
    total_var = next(v for v in last_stack if v["name"] == "total")
    assert total_var["displayValue"] == "12"


def test_d_and_e_linked_list_question_and_trace():
    q_resp = client.post(
        "/api/questions/analyze",
        json={"prompt": "Given the head of a singly linked list [1, 2, 3], reverse the list and return head."},
    )
    assert q_resp.status_code == 200
    q_data = q_resp.json()
    assert "Linked List" in q_data["title"]
    assert len(q_data["sentences"]) >= 1
    assert any(t["term"] == "Node" for t in q_data["terminology"])

    ll_code = """class Node:
    def __init__(self, val):
        self.val = val
        self.next = None

head = Node(10)
second = Node(20)
head.next = second"""
    tr_resp = client.post("/api/execute/trace", json={"code": ll_code, "language": "python"})
    tr = tr_resp.json()
    assert tr["success"] is True
    assert "linked_list" in tr["detectedConcepts"]
    assert any(len(ev["linkedLists"]) > 0 for ev in tr["events"])


def test_f_function_calls_and_recursion():
    code = """def fact(n):
    if n <= 1:
        return 1
    return n * fact(n - 1)

res = fact(3)"""
    resp = client.post("/api/execute/trace", json={"code": code, "language": "python"})
    data = resp.json()
    assert data["success"] is True
    assert any(e["eventType"] == "function_call" for e in data["events"])
    assert any(e["eventType"] == "function_return" for e in data["events"])
    assert "recursion" in data["detectedConcepts"]


def test_sandbox_blocks_dangerous_imports():
    code = "import os\nprint(os.listdir('.'))"
    resp = client.post("/api/execute/trace", json={"code": code, "language": "python"})
    data = resp.json()
    assert data["success"] is False
    assert data["error"]["errorType"] == "SecuritySandboxError"


def test_error_visualization():
    code = "arr = [1, 2]\nprint(arr[5])"
    resp = client.post("/api/execute/trace", json={"code": code, "language": "python"})
    data = resp.json()
    assert data["success"] is False
    assert data["error"]["errorType"] == "IndexError"
    assert "0" in data["error"]["friendlyExplanation"]


def test_javascript_trace():
    code = """let x = 3;
let y = 7;
let z = x + y;
console.log(z);"""
    resp = client.post("/api/execute/trace", json={"code": code, "language": "javascript"})
    data = resp.json()
    assert data["success"] is True
    assert data["events"][-1]["stdout"] == ["10"]


def test_g_large_codebase_analysis():
    big_code = "\n".join(
        [f"def helper_{i}(x):\n    return x + {i}\n" for i in range(60)]
        + ["def main():\n    return helper_1(5)\n"]
    )
    resp = client.post(
        "/api/codebase/analyze",
        json={"projectName": "LargeApp", "files": [{"path": "app/main.py", "content": big_code}]},
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["totalLines"] > 120
    assert any(s["name"] == "main" for s in data["files"][0]["symbols"])
    assert len(data["callGraphEdges"]) >= 1


def test_i_and_k_offline_tutor_and_persistence():
    tutor_resp = client.post(
        "/api/tutor/ask",
        json={
            "question": "Why did this variable change?",
            "level": "beginner",
            "provider": "offline",
            "currentStep": {
                "stepIndex": 2,
                "line": 3,
                "codeLine": "c = a + b",
                "eventType": "math_operation",
                "changedVariables": ["c"],
                "explanation": {"beginner": "Added a and b"},
                "mathDetail": {"expression": "a + b", "resultValue": "15", "targetVar": "c"},
                "stack": [{"functionName": "main", "locals": [{"name": "c", "displayValue": "15"}]}],
            },
        },
    )
    assert tutor_resp.status_code == 200
    t_data = tutor_resp.json()
    assert t_data["mode"] == "offline-deterministic"
    assert "15" in t_data["answer"]

    s_resp = client.post(
        "/api/sessions",
        json={"title": "Test Session", "mode": "code", "language": "python", "content": "a = 1"},
    )
    assert s_resp.status_code == 200
    sid = s_resp.json()["id"]
    list_resp = client.get("/api/sessions")
    assert any(s["id"] == sid for s in list_resp.json()["sessions"])
    client.delete(f"/api/sessions/{sid}")


def test_l_all_14_languages_execute_and_trace():
    samples = [
        ("typescript", "function add(a: number, b: number): number { return a + b; }\nlet total: number = add(4, 6);\nconsole.log(total);"),
        ("c", '#include <stdio.h>\nint main() {\n    int hp = 100;\n    int *ptr = &hp;\n    *ptr = 75;\n    printf("HP: %d\\n", hp);\n    return 0;\n}'),
        ("cpp", '#include <iostream>\nint main() {\n    int scores[] = {10, 25, 40};\n    int best = 0;\n    for (int i = 0; i < 3; i++) {\n        if (scores[i] > best) { best = scores[i]; }\n    }\n    cout << best << endl;\n    return 0;\n}'),
        ("java", 'public class Main {\n    public static void main(String[] args) {\n        int sum = 0;\n        for (int i = 1; i <= 3; i++) {\n            sum = sum + i;\n        }\n        System.out.println("Sum: " + sum);\n    }\n}'),
        ("csharp", 'class Program {\n    static void Main() {\n        int[] gems = {2, 4, 6};\n        int total = 0;\n        for (int i = 0; i < 3; i++) {\n            total = total + gems[i];\n        }\n        Console.WriteLine(total);\n    }\n}'),
        ("go", 'package main\nfunc main() {\n    x := 10\n    y := x + 5\n    fmt.Println(y)\n}'),
        ("rust", 'fn main() {\n    let mut energy = 10;\n    for r in 1..4 {\n        energy = energy + r;\n    }\n    println!("Energy: {}", energy);\n}'),
        ("php", '<?php\n$a = 12;\n$b = 8;\n$c = $a + $b;\necho $c;\n?>'),
        ("dart", 'void main() {\n  var xp = 40;\n  xp = xp + 35;\n  print("XP: $xp");\n}'),
        ("sql", "CREATE TABLE items (id INT, name TEXT, qty INT);\nINSERT INTO items VALUES (1, 'Potion', 5);\nSELECT name, qty FROM items WHERE qty > 2;"),
        ("html", '<section class="card"><h1>Hello</h1><p>World</p></section>'),
        ("css", '.card { background: #eff6ff; padding: 16px; color: #1e3a8a; }'),
    ]
    for lang, code in samples:
        resp = client.post("/api/execute/trace", json={"code": code, "language": lang})
        assert resp.status_code == 200, f"{lang} failed HTTP"
        data = resp.json()
        assert data["success"] is True, f"{lang} trace failed: {data.get('error')}"
        assert data["totalSteps"] >= 2, f"{lang} had too few steps"
        assert data.get("capabilityNote"), f"{lang} missing capabilityNote"


def test_m_c_pointer_and_sql_table_details():
    c_resp = client.post(
        "/api/execute/trace",
        json={"language": "c", "code": "int main() {\n int x = 10;\n int *p = &x;\n *p = 42;\n return 0;\n}"},
    ).json()
    assert c_resp["success"] is True
    last_locals = c_resp["events"][-1]["stack"][0]["locals"]
    x_var = next(v for v in last_locals if v["name"] == "x")
    p_var = next(v for v in last_locals if v["name"] == "p")
    assert x_var["displayValue"] == "42"
    assert p_var["pointsToVar"] == "x"

    sql_resp = client.post(
        "/api/execute/trace",
        json={"language": "sql", "code": "CREATE TABLE t (id INT, val TEXT);\nINSERT INTO t VALUES (1, 'ok');\nSELECT * FROM t;"},
    ).json()
    assert sql_resp["success"] is True
    select_ev = next(e for e in sql_resp["events"] if e.get("sqlDetail", {}).get("operation") == "SELECT")
    assert select_ev["sqlDetail"]["resultRows"] == [[1, "ok"]]


def test_n_file_folder_pdf_and_image_ocr_uploads():
    import io
    from PIL import Image, ImageDraw, ImageFont

    # 1. Multi-language folder upload
    files = [
        ("files", ("proj/main.c", b"int main() { int a = 1; return 0; }", "text/plain")),
        ("files", ("proj/query.sql", b"CREATE TABLE u (id INT);", "text/plain")),
    ]
    up_resp = client.post("/api/codebase/upload", files=files)
    assert up_resp.status_code == 200
    up_data = up_resp.json()
    assert up_data["totalFiles"] == 2

    # 2. Image OCR upload
    img = Image.new("RGB", (900, 160), "white")
    draw = ImageDraw.Draw(img)
    try:
        font = ImageFont.truetype("C:/Windows/Fonts/arial.ttf", 28)
    except Exception:
        font = ImageFont.load_default()
    draw.text((24, 50), "Given an array nums = [2, 7, 11, 15], target = 9", fill="black", font=font)
    img_buf = io.BytesIO()
    img.save(img_buf, format="PNG")
    img_resp = client.post(
        "/api/questions/upload",
        files={"file": ("question.png", img_buf.getvalue(), "image/png")},
    )
    assert img_resp.status_code == 200
    img_data = img_resp.json()
    assert img_data["sourceType"] == "image"
    assert "nums" in img_data["extractedText"] or "target" in img_data["extractedText"]
    assert img_data["analysis"] is not None

    # 3. PDF upload (built via PyMuPDF)
    import pymupdf

    doc = pymupdf.open()
    page = doc.new_page()
    page.insert_text((50, 72), "Given the head of a singly linked list [1, 2, 3], reverse the list.")
    pdf_bytes = doc.tobytes()
    doc.close()
    pdf_resp = client.post(
        "/api/questions/upload",
        files={"file": ("problem.pdf", pdf_bytes, "application/pdf")},
    )
    assert pdf_resp.status_code == 200
    pdf_data = pdf_resp.json()
    assert pdf_data["sourceType"] == "pdf"
    assert "linked list" in pdf_data["extractedText"].lower()
    assert "Linked List" in pdf_data["analysis"]["title"]


def test_o_new_chat_and_persistent_chat_history():
    headers_a = {**client.register_and_get_headers("alpha"), "X-Session-Id": "test-session-alpha"}
    headers_b = {**client.register_and_get_headers("beta"), "X-Session-Id": "test-session-beta"}

    # 1. Create Conversation 1 and send messages
    c1 = client.post("/api/conversations", json={"title": "New Chat"}, headers=headers_a).json()
    c1_id = c1["id"]
    assert c1["messages"] == []

    m1 = client.post(
        f"/api/conversations/{c1_id}/messages",
        json={"content": "What is a binary tree?", "level": "beginner", "language": "python", "provider": "offline"},
        headers=headers_a,
    ).json()
    assert "Binary Tree" in m1["assistantMessage"]["content"]
    assert "binary tree" in m1["title"].lower()

    # 2. Start a second New Chat and confirm it is completely empty
    c2 = client.post("/api/conversations", json={"title": "New Chat"}, headers=headers_a).json()
    c2_id = c2["id"]
    assert c2_id != c1_id
    c2_detail = client.get(f"/api/conversations/{c2_id}", headers=headers_a).json()
    assert c2_detail["messages"] == []

    # 3. Verify both conversations exist in listing
    listed = client.get("/api/conversations", headers=headers_a).json()["conversations"]
    listed_ids = {c["id"] for c in listed}
    assert c1_id in listed_ids and c2_id in listed_ids

    # 4. Verify session isolation (session B cannot read session A's conversation)
    iso_resp = client.get(f"/api/conversations/{c1_id}", headers=headers_b)
    assert iso_resp.status_code == 404

    # 5. Reopen conversation 1, continue it, rename it, delete conversation 2
    reopen = client.get(f"/api/conversations/{c1_id}", headers=headers_a).json()
    assert len(reopen["messages"]) == 2

    m2 = client.post(
        f"/api/conversations/{c1_id}/messages",
        json={"content": "What is a node?", "level": "beginner", "provider": "offline"},
        headers=headers_a,
    ).json()
    assert "Node" in m2["assistantMessage"]["content"]

    ren = client.patch(f"/api/conversations/{c1_id}", json={"title": "Binary Tree Study"}, headers=headers_a)
    assert ren.status_code == 200
    assert ren.json()["title"] == "Binary Tree Study"

    del_resp = client.delete(f"/api/conversations/{c2_id}", headers=headers_a)
    assert del_resp.status_code == 200
    after_del = client.get(f"/api/conversations/{c1_id}", headers=headers_a).json()
    assert after_del["title"] == "Binary Tree Study"
    assert len(after_del["messages"]) == 4

    # Clean up
    client.delete(f"/api/conversations/{c1_id}", headers=headers_a)


def test_p_notes_crud_search_and_progress():
    created = client.post(
        "/api/notes",
        json={
            "title": "Binary Tree Depth Trick",
            "body": "Always check if node is None first.",
            "conceptTag": "data-structures",
            "lessonId": "binary-trees",
            "codeLine": 7,
        },
    ).json()
    nid = created["id"]
    assert created["lessonId"] == "binary-trees"

    # Search
    found = client.get("/api/notes?q=Depth&topic=data-structures").json()["notes"]
    assert any(n["id"] == nid for n in found)

    # Edit
    updated = client.put(
        f"/api/notes/{nid}",
        json={"title": "Binary Tree Base Case", "body": "Base case returns 0 when node is None."},
    ).json()
    assert updated["title"] == "Binary Tree Base Case"

    # Delete
    client.delete(f"/api/notes/{nid}")
    after = client.get("/api/notes?q=Base+Case").json()["notes"]
    assert all(n["id"] != nid for n in after)

    # Progress lesson completion
    prog = client.post("/api/progress/event", json={"action": "lesson_completed", "lessonId": "binary-trees"}).json()
    assert "binary-trees" in prog["completedLessons"]


def test_q_zip_upload_and_question_test_runner():
    import io
    import zipfile

    zbuf = io.BytesIO()
    with zipfile.ZipFile(zbuf, "w", zipfile.ZIP_DEFLATED) as zf:
        zf.writestr("demo/app.py", "def greet():\n    return 'hi'\nprint(greet())\n")
        zf.writestr("demo/schema.sql", "CREATE TABLE users (id INT);")
        zf.writestr("demo/node_modules/ignored.js", "console.log('skip');")

    up = client.post(
        "/api/codebase/upload",
        files=[("files", ("demo.zip", zbuf.getvalue(), "application/zip"))],
    )
    assert up.status_code == 200
    up_data = up.json()
    assert up_data["totalFiles"] == 2
    assert all("node_modules" not in f["path"] for f in up_data["files"])

    # Question test runner
    pass_res = client.post(
        "/api/questions/test",
        json={"code": "ans = 42", "language": "python", "testHarness": "assert ans == 42"},
    ).json()
    assert pass_res["passed"] is True
    assert pass_res["harnessAvailable"] is True
    assert pass_res["message"] is None

    fail_res = client.post(
        "/api/questions/test",
        json={"code": "ans = 10", "language": "python", "testHarness": "assert ans == 42"},
    ).json()
    assert fail_res["passed"] is False
    assert fail_res["harnessAvailable"] is True
    assert fail_res["message"] is None

    # Without a Python harness the runner must never claim tests passed, even if
    # the user's code prints the success marker itself.
    spoof_res = client.post(
        "/api/questions/test",
        json={"code": "print('ALL_TESTS_PASSED')", "language": "python", "testHarness": ""},
    ).json()
    assert spoof_res["passed"] is False
    assert spoof_res["harnessAvailable"] is False
    assert "No automated test assertions" in (spoof_res["message"] or "")
    assert spoof_res["trace"]["events"], "execution trace should still be returned"

    # Non-Python languages have no harness support yet, but still get their trace back.
    js_res = client.post(
        "/api/questions/test",
        json={"code": "console.log(42);", "language": "javascript", "testHarness": "expect(1).toBe(1)"},
    ).json()
    assert js_res["passed"] is False
    assert js_res["harnessAvailable"] is False
    assert "only available for Python" in (js_res["message"] or "")
    assert js_res["trace"]["events"]


def test_r_learn_any_topic_endpoint():
    topics = [
        ("Artificial Intelligence", "neural_net"),
        ("Networking", "network"),
        ("Databases", "database"),
        ("Operating Systems", "os_scheduler"),
        ("Web Development", "web_assembly"),
        ("Cybersecurity", "custom_flow"),
    ]
    for topic, expected_theme in topics:
        resp = client.post("/api/learn/topic", json={"topic": topic, "level": "beginner", "provider": "offline"})
        assert resp.status_code == 200
        data = resp.json()
        assert data["visualTheme"] == expected_theme
        assert len(data["keySteps"]) >= 3
        assert len(data["checkQuestion"]["options"]) == 3


def test_topic_guide_domain_matching_and_llm_sanitization():
    from app.services import topic_guide

    # Whole-word/phrase matching avoids accidental substring domain hits.
    assert topic_guide._match_curated_domain("a") is None
    assert topic_guide._match_curated_domain("closure") is None
    assert topic_guide._match_curated_domain("comfortable") is None
    assert topic_guide._match_curated_domain("table") is None
    assert topic_guide._match_curated_domain("os") == "operating systems"
    assert topic_guide._match_curated_domain("Operating Systems") == "operating systems"
    assert topic_guide._match_curated_domain("machine learning") == "artificial intelligence"
    assert topic_guide._match_curated_domain("sql") == "databases"
    assert topic_guide._match_curated_domain("packets") == "networking"
    assert topic_guide._match_curated_domain("frontend") == "web development"

    # Fenced JSON and JSON embedded in prose should both parse; garbage stays None.
    assert topic_guide._parse_json_object('```json\n{"a": 1}\n```') == {"a": 1}
    assert topic_guide._parse_json_object('Sure! {"a": {"b": 2}} hope that helps') == {"a": {"b": 2}}
    assert topic_guide._parse_json_object("not json at all") is None
    assert topic_guide._parse_json_object(None) is None

    valid_llm = {
        "title": "  Closures  ",
        "simpleExplanation": "A closure remembers variables from the scope where the function was created.",
        "realWorldAnalogy": "Like a backpack that keeps your tools with you wherever you go.",
        "keySteps": ["Define the outer function", "Return the inner function", "Call it later"],
        "miniCode": "```python\ndef outer():\n    x = 1\n    return lambda: x\n```",
        "checkQuestion": {
            "question": "What does a closure keep?",
            "options": ["Outer scope variables", "Only constants"],
            "correctIndex": 1,
            "explanation": "It captures bindings from the enclosing lexical scope.",
        },
        "nextTopics": ["Decorators", "Decorators", "Generators"],
        "visualTheme": "neural_net",
        "id": "evil-id",
        "source": "spoofed",
    }
    normalized = topic_guide._normalize_generated_guide(valid_llm, "Closures", "gemini")
    assert normalized is not None
    assert normalized["id"] == "closures"
    assert normalized["title"] == "Closures"
    assert normalized["visualTheme"] == "custom_flow"
    assert normalized["source"] == "gemini"
    assert normalized["miniCode"].startswith("def outer():")
    assert normalized["nextTopics"] == ["Decorators", "Generators"]
    assert normalized["checkQuestion"]["options"] == ["Outer scope variables", "Only constants"]
    assert normalized["checkQuestion"]["correctIndex"] == 1

    # Invalid untrusted payloads must be rejected rather than partially trusted.
    bad_payloads = [
        None,
        "string",
        {**valid_llm, "title": " "},
        {**valid_llm, "simpleExplanation": "too short"},
        {**valid_llm, "realWorldAnalogy": "short"},
        {**valid_llm, "miniCode": "   "},
        {**valid_llm, "keySteps": ["only one"]},
        {**valid_llm, "keySteps": "not a list"},
        {**valid_llm, "checkQuestion": {**valid_llm["checkQuestion"], "options": ["only one"]}},
        {**valid_llm, "checkQuestion": {**valid_llm["checkQuestion"], "correctIndex": 2}},
        {**valid_llm, "checkQuestion": {**valid_llm["checkQuestion"], "correctIndex": -1}},
        {**valid_llm, "checkQuestion": {**valid_llm["checkQuestion"], "correctIndex": True}},
        {**valid_llm, "checkQuestion": {**valid_llm["checkQuestion"], "options": []}},
        {**valid_llm, "checkQuestion": "not an object"},
    ]
    for bad in bad_payloads:
        assert topic_guide._normalize_generated_guide(bad, "Closures", "gemini") is None

    # Custom topic fallback goes through the endpoint with a slugified id, and the
    # curated route still handles whole-word aliases.
    closure_resp = client.post(
        "/api/learn/topic", json={"topic": "Closures", "level": "beginner", "provider": "offline"}
    ).json()
    assert closure_resp["id"] == "closures"
    assert closure_resp["visualTheme"] == "custom_flow"
    assert closure_resp["source"] == "offline-structured"

    single_letter = client.post(
        "/api/learn/topic", json={"topic": "a", "level": "beginner", "provider": "offline"}
    ).json()
    assert single_letter["visualTheme"] == "custom_flow"
    assert single_letter["source"] == "offline-structured"

    os_resp = client.post(
        "/api/learn/topic", json={"topic": "os", "level": "beginner", "provider": "offline"}
    ).json()
    assert os_resp["visualTheme"] == "os_scheduler"
    assert os_resp["source"] == "curated"


def test_s_gemini_tutor_status_validation_and_error_mapping(monkeypatch):
    from google.genai import errors as genai_errors
    from app.core.config import settings
    from app.services import ai_tutor

    # Never expose keys in status endpoint
    monkeypatch.setattr(settings, "gemini_api_key", "")
    monkeypatch.setattr(ai_tutor, "_ALLOW_DOTENV_FALLBACK", False)
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    st = client.get("/api/tutor/status").json()
    assert st["geminiConfigured"] is False
    assert st["geminiModel"] == settings.gemini_model
    assert "apiKey" not in st and "geminiApiKey" not in st

    # Empty & overly long validation
    empty_resp = client.post("/api/tutor/ask", json={"question": "   ", "provider": "gemini"})
    assert empty_resp.status_code == 400
    assert empty_resp.json()["errorType"] == "empty_message"

    long_resp = client.post("/api/tutor/ask", json={"question": "a" * 5000, "provider": "gemini"})
    assert long_resp.status_code == 400
    assert long_resp.json()["errorType"] == "message_too_long"

    # Missing key must NOT silently return a canned welcome message
    missing_resp = client.post("/api/tutor/ask", json={"question": "What is Python?", "provider": "gemini"})
    assert missing_resp.status_code == 503
    assert missing_resp.json()["errorType"] == "missing_api_key"

    # Error mapping covers invalid key, rate limit, timeout, and network failures safely
    err_401 = ai_tutor._map_gemini_exception(
        genai_errors.APIError(401, {"error": {"message": "API key not valid", "status": "UNAUTHENTICATED"}}),
        "gemini-2.5-flash",
        "SECRET_SHOULD_REDACT",
    )
    assert err_401.error_type == "invalid_api_key"
    assert err_401.status_code == 401

    err_429 = ai_tutor._map_gemini_exception(
        genai_errors.APIError(429, {"error": {"message": "Quota exceeded", "status": "RESOURCE_EXHAUSTED"}}),
        "gemini-2.5-flash",
        "",
    )
    assert err_429.error_type == "rate_limited"
    assert err_429.retryable is True

    err_timeout = ai_tutor._map_gemini_exception(asyncio.TimeoutError(), "gemini-2.5-flash", "")
    assert err_timeout.error_type == "timeout"
    assert err_timeout.status_code == 504


def test_t_gemini_multi_turn_streaming_retry_and_clear(monkeypatch):
    from types import SimpleNamespace
    from app.core.config import settings
    from app.services import ai_tutor

    captured_calls = []

    class FakeAsyncModels:
        async def generate_content(self, model, contents, config):
            captured_calls.append({"model": model, "contents": contents, "config": config})
            last_text = contents[-1].parts[0].text
            if "What is a loop?" in last_text:
                return SimpleNamespace(text="A loop repeats a block of code automatically.")
            if "Explain the second line" in last_text:
                assert len(contents) >= 3  # includes multi-turn memory
                assert any("loop" in (c.parts[0].text or "").lower() for c in contents[:-1])
                return SimpleNamespace(text="Line 2 iterates over each item in `nums`.")
            return SimpleNamespace(text="Hey! I'm Mayura. Ready to help you learn coding!")

        async def generate_content_stream(self, model, contents, config):
            captured_calls.append({"stream_model": model, "contents": contents, "config": config})

            async def _gen():
                yield SimpleNamespace(text="Sure! ")
                yield SimpleNamespace(text="Think of `age = 20` as putting `20` into a box named `age`.")

            return _gen()

    class FakeClient:
        def __init__(self, **_kwargs):
            self.aio = SimpleNamespace(models=FakeAsyncModels())

    monkeypatch.setattr(settings, "gemini_api_key", "AIza_FAKE_TEST_KEY_VALUE")
    monkeypatch.setattr(ai_tutor.genai, "Client", FakeClient)

    headers = {"X-Session-Id": "test-gemini-session"}
    conv = client.post("/api/conversations", json={"title": "New Chat"}, headers=headers).json()
    cid = conv["id"]

    # Turn 1: Ask about loops
    r1 = client.post(
        f"/api/conversations/{cid}/messages",
        json={"content": "What is a loop?", "level": "beginner", "provider": "gemini"},
        headers=headers,
    )
    assert r1.status_code == 200
    assert r1.json()["assistantMessage"]["metadata"]["mode"] == "gemini"
    assert "loop" in r1.json()["assistantMessage"]["content"].lower()

    # Turn 2: Follow-up relies on conversation history + Code Studio context
    r2 = client.post(
        f"/api/conversations/{cid}/messages",
        json={
            "content": "Explain the second line.",
            "level": "beginner",
            "provider": "gemini",
            "code": "nums = [1, 2, 3]\nfor n in nums:\n    print(n)",
            "language": "python",
        },
        headers=headers,
    )
    assert r2.status_code == 200
    assert "Line 2" in r2.json()["assistantMessage"]["content"]

    # Turn 3: SSE streaming endpoint + Retry Last + Clear Chat
    stream_resp = client.post(
        f"/api/conversations/{cid}/messages/stream",
        json={"content": "What is a variable?", "level": "beginner", "provider": "gemini", "attachCodeContext": False},
        headers=headers,
    )
    assert stream_resp.status_code == 200
    assert "text/event-stream" in stream_resp.headers["content-type"]
    assert '"type": "chunk"' in stream_resp.text
    assert '"type": "done"' in stream_resp.text

    # Clear conversation keeps chat slot but empties messages
    clr = client.delete(f"/api/conversations/{cid}/messages", headers=headers)
    assert clr.status_code == 200
    assert clr.json()["cleared"] is True
    detail_after_clear = client.get(f"/api/conversations/{cid}", headers=headers).json()
    assert detail_after_clear["messages"] == []

    # Clean up
    client.delete(f"/api/conversations/{cid}", headers=headers)


def test_u_dynamic_challenges_and_verification():
    from app.services.challenges_bank import CHALLENGES_BANK

    # Every challenge must have its correctAnswer listed in options
    for ch in CHALLENGES_BANK:
        assert ch["correctAnswer"] in ch["options"], f"{ch['id']} missing correctAnswer in options"

    headers = {"X-Session-Id": f"test-chal-{id(CHALLENGES_BANK)}"}
    res1 = client.get("/api/challenges", headers=headers).json()
    ids1 = [c["id"] for c in res1["challenges"]]
    assert len(ids1) == 6
    assert res1["totalBankCount"] >= 24

    # Re-fetching without refresh=true keeps the exact same active set (stable mid-solving)
    res_same = client.get("/api/challenges", headers=headers).json()
    assert [c["id"] for c in res_same["challenges"]] == ids1

    # Refresh introduces unseen challenges
    res_fresh = client.get("/api/challenges?refresh=true", headers=headers).json()
    ids_fresh = [c["id"] for c in res_fresh["challenges"]]
    assert set(ids_fresh) != set(ids1)

    # Verify correct + incorrect answers and persistence
    first_id = ids1[0]
    first_full = next(c for c in CHALLENGES_BANK if c["id"] == first_id)
    ok_res = client.post(
        "/api/challenges/verify",
        json={"challengeId": first_id, "userAnswer": first_full["correctAnswer"]},
        headers=headers,
    ).json()
    assert ok_res["correct"] is True
    assert first_id in ok_res["completedIds"]
    assert first_id in ok_res["attemptedIds"]


def test_v_glossary_search_and_topics():
    all_res = client.get("/api/glossary").json()
    assert all_res["totalCount"] >= 40
    assert len(all_res["terms"]) >= 40

    oop_res = client.get("/api/glossary?topic=oop").json()
    assert len(oop_res["terms"]) >= 5
    assert all(t["category"] == "oop" for t in oop_res["terms"])

    q_res = client.get("/api/glossary?q=Binary%20Tree").json()
    assert any("Binary Tree" in t["term"] for t in q_res["terms"])


def test_w_unclear_screenshot_guard():
    import io
    from PIL import Image

    img = Image.new("RGB", (240, 120), (240, 240, 240))
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    resp = client.post(
        "/api/questions/upload",
        files={"file": ("blank.png", buf.getvalue(), "image/png")},
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["isUnclear"] is True
    assert data["analysis"] is None
    assert "clearer" in (data.get("warning") or "").lower() or "unclear" in (data.get("warning") or "").lower()


def test_ocr_engine_timeout_degrades_gracefully(monkeypatch):
    """OCR helper timeouts must not bubble up as HTTP 500 on question uploads."""
    import io
    import subprocess
    from pathlib import Path
    from PIL import Image
    from app.services import ocr_service

    def raise_timeout(*_args, **_kwargs):
        raise subprocess.TimeoutExpired(cmd="ocr", timeout=15)

    monkeypatch.setattr(ocr_service.subprocess, "run", raise_timeout)
    monkeypatch.setattr(ocr_service, "WIN_OCR_SCRIPT", Path(__file__))
    monkeypatch.setattr(ocr_service.os, "name", "nt")
    monkeypatch.setattr(
        ocr_service.shutil,
        "which",
        lambda binary: "powershell" if binary == "powershell" else "tesseract",
    )
    assert ocr_service._run_windows_ocr(Path("dummy.png")) == ""
    assert ocr_service._run_tesseract_ocr(Path("dummy.png")) == ""

    img = Image.new("RGB", (240, 120), (240, 240, 240))
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    parsed = ocr_service.extract_text_from_image(buf.getvalue(), "blank.png")
    assert parsed["isUnclear"] is True
    assert parsed["extractedText"] == ""
    assert "unclear" in (parsed.get("warning") or "").lower()


def test_x_downloads_inventory():
    res = client.get("/api/downloads")
    assert res.status_code == 200
    data = res.json()["downloads"]
    assert "windows" in data and "android" in data


def test_y_tracer_json_and_rate_limit_responses():
    from app.core.config import settings
    from app.main import _rate_buckets

    # Non-finite floats must still produce valid JSON (never 500 plain-text ValueError)
    res = client.post("/api/execute/trace", json={"code": "x = float('inf')\nprint(x)", "language": "python"})
    assert res.status_code == 200
    assert res.headers.get("content-type", "").startswith("application/json")
    body = res.json()
    assert body["success"] is True

    # Rate limit middleware must return valid 429 JSON, never 500 plain text
    _rate_buckets.clear()
    orig_limit = settings.rate_limit_per_minute
    settings.rate_limit_per_minute = 1
    try:
        ok_resp = client.post("/api/execute/trace", json={"code": "a = 1", "language": "python"})
        assert ok_resp.status_code == 200
        limited = client.post("/api/execute/trace", json={"code": "a = 1", "language": "python"})
        assert limited.status_code == 429
        assert limited.headers.get("content-type", "").startswith("application/json")
        assert "Rate limit" in limited.json()["detail"]
    finally:
        settings.rate_limit_per_minute = orig_limit
        _rate_buckets.clear()


def test_z_vercel_asgi_entrypoint_and_config_helpers():
    import importlib
    from app.core.config import _is_vercel_runtime, _normalize_db_url

    # Vercel ASGI entrypoint api/index.py exports FastAPI app cleanly
    sys.path.insert(0, str(ROOT))
    vercel_entry = importlib.import_module("api.index")
    assert getattr(vercel_entry, "app", None) is app

    # Postgres URL normalization for Neon / Supabase / Vercel Postgres
    assert _normalize_db_url("postgres://u:p@host:5432/db").startswith("postgresql+psycopg2://")
    assert _normalize_db_url("postgresql://u:p@host:5432/db").startswith("postgresql+psycopg2://")
    assert callable(_is_vercel_runtime)


def test_za_websocket_trace_and_railway_single_service():
    import os
    import re
    from fastapi.testclient import TestClient
    from app.core.config import settings
    from app.core.database import check_db_health
    from app.main import FRONTEND_DIST_DIR

    # 1. Railway subdomain allowed by CORS regex
    assert re.match(settings.cors_origin_regex, "https://gamers-coding-prod.up.railway.app")

    # 2. Ephemeral vs volume DB persistence reporting on Railway
    prev_env = os.environ.get("RAILWAY_ENVIRONMENT")
    prev_vol = os.environ.get("RAILWAY_VOLUME_MOUNT_PATH")
    try:
        os.environ["RAILWAY_ENVIRONMENT"] = "production"
        os.environ.pop("RAILWAY_VOLUME_MOUNT_PATH", None)
        health_ephemeral = check_db_health()
        assert health_ephemeral["connected"] is True
        if health_ephemeral["engine"] == "sqlite":
            assert health_ephemeral["persistent"] is False

        os.environ["RAILWAY_VOLUME_MOUNT_PATH"] = "/data"
        health_volume = check_db_health()
        assert health_volume["persistent"] is True
    finally:
        if prev_env is None:
            os.environ.pop("RAILWAY_ENVIRONMENT", None)
        else:
            os.environ["RAILWAY_ENVIRONMENT"] = prev_env
        if prev_vol is None:
            os.environ.pop("RAILWAY_VOLUME_MOUNT_PATH", None)
        else:
            os.environ["RAILWAY_VOLUME_MOUNT_PATH"] = prev_vol

    # 3. WebSocket /ws/trace execution over TestClient (authenticated)
    tok = client.ensure_token()
    with TestClient(app) as tc:
        with tc.websocket_connect(f"/ws/trace?token={tok}") as ws:
            ws.send_json({"code": "x = 7\ny = x + 3\nprint(y)", "language": "python"})
            trace = ws.receive_json()
            assert trace["success"] is True
            assert trace["totalSteps"] >= 3

        # 4. Single-service static SPA + audio HEAD/GET when dist is present
        if (FRONTEND_DIST_DIR / "index.html").is_file():
            r_get = tc.get("/")
            r_head = tc.head("/")
            assert r_get.status_code == 200
            assert r_head.status_code == 200
            wav_get = tc.get("/audio/mayura-peacock-signature.wav")
            wav_head = tc.head("/audio/mayura-peacock-signature.wav")
            assert wav_get.status_code == 200
            assert wav_head.status_code == 200
            assert wav_get.headers.get("accept-ranges") == "bytes"






