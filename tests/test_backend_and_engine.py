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


class SyncASGIClient:
    def _req(self, method: str, url: str, **kwargs):
        async def _run():
            async with httpx.AsyncClient(
                transport=httpx.ASGITransport(app=app),
                base_url="http://testserver",
            ) as ac:
                return await ac.request(method, url, **kwargs)

        return asyncio.run(_run())

    def get(self, url: str, **kwargs):
        return self._req("GET", url, **kwargs)

    def post(self, url: str, **kwargs):
        return self._req("POST", url, **kwargs)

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
