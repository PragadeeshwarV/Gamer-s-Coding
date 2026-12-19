from __future__ import annotations

from pathlib import Path
import sys
import uuid

from fastapi.testclient import TestClient

ROOT = Path(__file__).resolve().parents[1]
BACKEND_ROOT = ROOT / "backend"
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from app.core.database import init_db
from app.main import app

client = TestClient(app)


def _auth_headers() -> dict:
    email = f"qual_{uuid.uuid4().hex[:8]}@example.com"
    pw = "StrongPass#2026"
    res = client.post(
        "/api/auth/register",
        json={"email": email, "password": pw, "confirmPassword": pw, "fullName": "Quality Tester", "platform": "web"},
    )
    assert res.status_code == 200, res.text
    # Registration requires an explicit sign-in (no auto-login).
    login = client.post("/api/auth/login", json={"email": email, "password": pw, "platform": "web"})
    assert login.status_code == 200, login.text
    return {"Authorization": f"Bearer {login.json()['token']}", "X-Session-Id": "lang-test-session"}


def test_playground_language_catalog_and_honest_execution():
    init_db()
    headers = _auth_headers()

    cat_res = client.get("/api/playground/languages", headers=headers)
    assert cat_res.status_code == 200
    langs = cat_res.json()["languages"]
    ids = {item["id"] for item in langs}
    for required in (
        "python", "javascript", "typescript", "java", "c", "cpp",
        "csharp", "go", "rust", "php", "ruby", "kotlin", "swift",
        "dart", "sql", "html", "css",
    ):
        assert required in ids

    # TypeScript execution with unit test
    ts_res = client.post(
        "/api/playground/run",
        headers=headers,
        json={
            "title": "TS Square",
            "language": "typescript",
            "code": "function square(n: number): number { return n * n; }\nconsole.log(square(5));",
            "testCases": [{"label": "sq5", "call": "square(5)", "expected": "25"}],
        },
    )
    assert ts_res.status_code == 200
    assert ts_res.json()["success"] is True
    assert ts_res.json()["passedCount"] == 1

    # SQL execution against isolated SQLite practice DB
    sql_res = client.post(
        "/api/playground/run",
        headers=headers,
        json={
            "title": "SQL Practice",
            "language": "sql",
            "code": "CREATE TABLE users (id INT, name TEXT); INSERT INTO users VALUES (1, 'Asha'); SELECT name FROM users;",
        },
    )
    assert sql_res.status_code == 200
    assert sql_res.json()["success"] is True
    events = sql_res.json()["trace"]["events"]
    assert any("Asha" in str(e) for e in events)

    # HTML live preview output
    html_res = client.post(
        "/api/playground/run",
        headers=headers,
        json={
            "title": "HTML Card",
            "language": "html",
            "code": "<div class='card'><h1>Hello Preview</h1></div>",
        },
    )
    assert html_res.status_code == 200
    assert html_res.json()["success"] is True
    last_evt = html_res.json()["trace"]["events"][-1]
    assert "webDetail" in last_evt and "Hello Preview" in last_evt["webDetail"]["htmlDocument"]

    # Missing host runtime (e.g. ruby / swift if not installed) reports honestly instead of faking
    ruby_info = next(x for x in langs if x["id"] == "ruby")
    ruby_run = client.post(
        "/api/playground/run",
        headers=headers,
        json={"title": "Ruby Test", "language": "ruby", "code": "puts 'Hi'"},
    )
    assert ruby_run.status_code == 200
    if not ruby_info["executionSupported"]:
        assert ruby_run.json()["success"] is False
        assert ruby_run.json()["error"]["errorType"] == "RuntimeUnavailable"


def test_interviewer_simulation_identities_and_downloads_metadata():
    init_db()
    cat = client.get("/api/interviews/catalog", headers=_auth_headers()).json()
    personas = {p["id"]: p for p in cat["personas"]}
    assert "Coordinator" in personas["mayura"]["title"]
    for key in ("lion", "owl", "fox", "elephant"):
        assert "Simulation" in personas[key]["title"]

    dl = client.get("/api/downloads")
    assert dl.status_code == 200
    data = dl.json()["downloads"]
    assert data["android"]["packageId"] == "com.gamerscoding.app"
    assert "Windows 10" in data["windows"]["osRequirement"]
