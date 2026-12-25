from __future__ import annotations

import asyncio
import sys
import uuid
from pathlib import Path
import httpx

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "backend"))

from app.core.database import init_db  # noqa: E402
from app.main import app  # noqa: E402

init_db()


class SyncClient:
    def req(self, method: str, url: str, **kwargs):
        async def _run():
            async with httpx.AsyncClient(
                transport=httpx.ASGITransport(app=app),
                base_url="http://testserver",
            ) as ac:
                return await ac.request(method, url, **kwargs)

        return asyncio.run(_run())

    def get(self, url: str, **kwargs):
        return self.req("GET", url, **kwargs)

    def post(self, url: str, **kwargs):
        return self.req("POST", url, **kwargs)

    def put(self, url: str, **kwargs):
        return self.req("PUT", url, **kwargs)

    def delete(self, url: str, **kwargs):
        return self.req("DELETE", url, **kwargs)


c = SyncClient()


def _register_and_login(email: str, password: str, full_name: str, platform: str = "web", confirm: str | None = None):
    payload = {"email": email, "password": password, "fullName": full_name, "platform": platform}
    if confirm is not None:
        payload["confirmPassword"] = confirm
    reg = c.post("/api/auth/register", json=payload)
    assert reg.status_code == 200, reg.text
    # Registration requires an explicit sign-in (no auto-login).
    login = c.post("/api/auth/login", json={"email": email, "password": password, "platform": platform})
    assert login.status_code == 200, login.text
    return login


def test_auth_security_isolation_and_profile_sync():
    # Protected endpoint rejects unauthenticated requests
    assert c.get("/api/auth/me").status_code == 401

    # Config honestly reports external OAuth/SMTP readiness
    cfg = c.get("/api/auth/config").json()
    assert "githubOAuthConfigured" in cfg
    assert "emailDeliveryConfigured" in cfg
    assert "dracula" in cfg["supportedThemes"]

    email_a = f"usera_{uuid.uuid4().hex[:8]}@example.com"
    email_b = f"userb_{uuid.uuid4().hex[:8]}@example.com"

    reg_a = _register_and_login(email_a, "StrongPassword!1", "Alice Dev", "web")
    tok_a = reg_a.json()["token"]
    assert reg_a.json()["user"]["email"] == email_a

    # Duplicate registration blocked
    dup = c.post("/api/auth/register", json={"email": email_a, "password": "StrongPassword!1", "fullName": "Dup"})
    assert dup.status_code == 409

    # Wrong password rejected
    bad_login = c.post("/api/auth/login", json={"email": email_a, "password": "WrongPassword!9"})
    assert bad_login.status_code == 401

    # Valid login from Android platform shares same user account
    login_android = c.post(
        "/api/auth/login",
        json={"email": email_a, "password": "StrongPassword!1", "platform": "android", "deviceLabel": "Pixel"},
    )
    assert login_android.status_code == 200
    tok_android = login_android.json()["token"]
    assert login_android.json()["user"]["id"] == reg_a.json()["user"]["id"]

    # Update theme & profile on Web -> reflected on Android token
    h_web = {"Authorization": f"Bearer {tok_a}"}
    h_and = {"Authorization": f"Bearer {tok_android}"}
    assert c.put("/api/profile/theme", json={"themeId": "dracula"}, headers=h_web).status_code == 200
    assert c.put(
        "/api/profile",
        json={"education": "B.Tech CS", "skills": ["Python", "SQL"], "careerInterests": ["Backend Developer"]},
        headers=h_web,
    ).status_code == 200

    me_and = c.get("/api/auth/me", headers=h_and).json()["user"]
    assert me_and["profile"]["themeId"] == "dracula"
    assert me_and["profile"]["education"] == "B.Tech CS"
    assert "Python" in me_and["profile"]["skills"]

    # User B isolation check
    reg_b = _register_and_login(email_b, "StrongPassword!2", "Bob Dev", "desktop")
    tok_b = reg_b.json()["token"]
    h_b = {"Authorization": f"Bearer {tok_b}"}

    prog_a = c.post(
        "/api/playground/programs",
        json={"title": "Alice Secret Code", "language": "python", "code": "print(42)"},
        headers=h_web,
    ).json()
    b_progs = c.get("/api/playground/programs", headers=h_b).json()["programs"]
    assert all(p["id"] != prog_a["id"] for p in b_progs)

    # Logout revokes token
    assert c.post("/api/auth/logout", headers=h_web).status_code == 200
    assert c.get("/api/auth/me", headers=h_web).status_code == 401


def _reg_headers(prefix: str) -> dict:
    email = f"{prefix}_{uuid.uuid4().hex[:8]}@example.com"
    res = _register_and_login(email, "StrongPassword!1", "Platform Tester", "web", "StrongPassword!1")
    return {"Authorization": f"Bearer {res.json()['token']}", "X-Session-Id": f"{prefix}_{uuid.uuid4().hex[:8]}"}


def test_playground_roadmaps_battles_offline_feedback_notifications():
    headers = _reg_headers("feat")

    # 1. Playground run with custom input + test cases + saved revision
    run_res = c.post(
        "/api/playground/run",
        json={
            "title": "Custom Input & Add",
            "language": "python",
            "code": "name = input()\ndef add(a, b):\n    return a + b\nprint('Hi', name)\nprint(add(3, 4))",
            "customInput": "Mayura",
            "testCases": [{"label": "Sum", "call": "add(3, 4)", "expected": "7"}],
        },
        headers=headers,
    )
    assert run_res.status_code == 200
    body = run_res.json()
    assert body["success"] is True
    assert body["passedCount"] == 1
    assert any("Hi Mayura" in str(x) for x in body["stdout"])

    revs = c.get("/api/playground/revisions", headers=headers).json()["revisions"]
    assert len(revs) >= 1

    # 2. All 13 Roadmaps present with real lessons & persistent progress
    rms = c.get("/api/roadmaps", headers=headers).json()["roadmaps"]
    rm_ids = {r["id"] for r in rms}
    expected_13 = {"c", "cpp", "python", "java", "javascript", "web-dev", "dsa", "dbms", "sql", "ai", "ml", "genai", "backend-dev"}
    assert expected_13.issubset(rm_ids)
    py_rm = next(r for r in rms if r["id"] == "python")
    first_lesson = py_rm["lessons"][0]
    up = c.post(
        "/api/roadmaps/python/progress",
        json={"lessonId": first_lesson["id"], "completed": True, "exerciseChoice": first_lesson["exercise"]["correctIndex"]},
        headers=headers,
    ).json()
    assert up["exerciseCorrect"] is True
    assert up["progressPercent"] > 0

    # 3. Coding Battle (AI Practice)
    bat = c.post(
        "/api/battles",
        json={"problemId": "battle-two-sum", "language": "python", "opponentType": "ai_practice", "participantName": "Tester"},
        headers=headers,
    ).json()
    assert "AI Practice" in bat["opponentLabel"]
    sub = c.post(
        f"/api/battles/{bat['id']}/submit",
        json={
            "code": "def solve(nums, target):\n    seen = {}\n    for i, x in enumerate(nums):\n        if target - x in seen:\n            return [seen[target - x], i]\n        seen[x] = i\n    return []\n",
            "language": "python",
            "participantName": "Tester",
        },
        headers=headers,
    ).json()
    assert sub["submission"]["passedCount"] == 3
    assert sub["submission"]["score"] >= 100

    # 4. Offline packs & idempotent sync
    packs = c.get("/api/offline/packs", headers=headers).json()
    assert len(packs["packs"]) >= 14
    sync_payload = {
        "events": [
            {
                "packId": "pack-roadmap-sql",
                "action": "roadmap_lesson_completed",
                "payload": {"roadmapId": "sql", "lessonId": "sql-1-joins-aggregations"},
                "clientUpdatedAt": "2026-12-18T12:00:00Z",
            }
        ]
    }
    s1 = c.post("/api/offline/sync", json=sync_payload, headers=headers).json()
    assert s1["syncedCount"] == 1
    s2 = c.post("/api/offline/sync", json=sync_payload, headers=headers).json()
    assert s2["deduplicatedCount"] == 1

    # 5. Reviews & Feedback + Notifications + Achievements
    fb = c.post(
        "/api/feedback",
        json={"category": "interview", "rating": 5, "title": "Great adaptive follow-ups", "comment": "Very helpful practice."},
        headers=headers,
    )
    assert fb.status_code == 200
    assert len(c.get("/api/feedback", headers=headers).json()["feedback"]) >= 1

    notifs = c.get("/api/notifications", headers=headers).json()
    assert notifs["unreadCount"] >= 1
    assert c.post("/api/notifications/read-all", headers=headers).status_code == 200
    assert c.get("/api/notifications", headers=headers).json()["unreadCount"] == 0

    ach = c.get("/api/achievements", headers=headers).json()
    assert "first_program" in ach["unlockedIds"]
    assert "first_lesson" in ach["unlockedIds"]
    assert "coding_battle_winner" in ach["unlockedIds"]


def test_adaptive_interview_roles_followups_anti_repetition_gd_and_prep():
    headers = _reg_headers("int")

    # 1. Non-coding role should NOT receive DSA rounds
    cx = c.post(
        "/api/interviews",
        json={
            "mode": "simulation",
            "role": "Customer Experience Engineer",
            "companyStyle": "Cloud & SaaS",
            "experienceLevel": "fresher",
            "skills": ["Customer Support", "APIs", "SQL"],
            "includeGroupDiscussion": True,
        },
        headers=headers,
    ).json()
    round_types = [r["roundType"] for r in cx["rounds"]]
    assert "live_coding" not in round_types
    assert "customer_scenarios" in round_types
    assert "group_discussion" in round_types

    # 2. Adaptive answer-aware follow-up: mentioning Python triggers Python-specific follow-up
    py_int = c.post(
        "/api/interviews",
        json={
            "mode": "simulation",
            "role": "Python Developer",
            "companyStyle": "Product Startup",
            "experienceLevel": "experienced",
            "skills": ["Python", "FastAPI", "PostgreSQL"],
            "includeGroupDiscussion": True,
        },
        headers=headers,
    ).json()
    first_q = py_int["turns"][0]["questionText"]

    ans1 = c.post(
        f"/api/interviews/{py_int['id']}/answer",
        json={"answer": "I used Python and PostgreSQL to build our backend API because it shipped fast."},
        headers=headers,
    ).json()
    next_q = ans1["interview"]["turns"][-1]["questionText"]
    assert next_q != first_q
    assert "python" in next_q.lower() or "sql" in next_q.lower() or "database" in next_q.lower()

    # 3. Anti-repetition across consecutive interviews for the same session/user
    py_int2 = c.post(
        "/api/interviews",
        json={
            "mode": "simulation",
            "role": "Python Developer",
            "companyStyle": "Product Startup",
            "experienceLevel": "experienced",
            "skills": ["Python", "FastAPI"],
        },
        headers=headers,
    ).json()
    assert py_int2["turns"][0]["questionText"] != first_q

    # 4. Finish & generate permanent report
    fin = c.post(f"/api/interviews/{py_int['id']}/finish", headers=headers).json()
    assert "Practice Simulation Notice" in fin["report"]["disclaimer"]
    assert fin["report"]["role"] == "Python Developer"

    # 5. Realistic Interview Preparation Mode: explains why asked, holds feedback until attempt
    prep = c.post(
        "/api/interviews",
        json={
            "mode": "preparation",
            "role": "Backend Developer",
            "experienceLevel": "fresher",
            "topicFocus": "sql_db",
            "jobDescription": "Build reliable REST APIs and SQL queries for analytics.",
        },
        headers=headers,
    ).json()
    assert prep["turns"][0]["whyAsked"]
    assert len(prep["turns"][0]["competencies"]) >= 1
    prep_ans = c.post(
        f"/api/interviews/{prep['id']}/answer",
        json={"answer": "I would use LEFT JOIN and avoid filtering the right table inside WHERE because that turns it into an INNER JOIN."},
        headers=headers,
    ).json()
    assert prep_ans["evaluation"]["overallScore"] > 50
    assert len(prep_ans["interview"]["turns"]) == 2


def test_expanded_battles_untimed_sample_run_readiness_and_close():
    email_host = f"host_{uuid.uuid4().hex[:8]}@example.com"
    email_guest = f"guest_{uuid.uuid4().hex[:8]}@example.com"
    tok_host = _register_and_login(email_host, "StrongPassword!1", "Host Dev").json()["token"]
    tok_guest = _register_and_login(email_guest, "StrongPassword!1", "Guest Dev").json()["token"]
    h_host = {"Authorization": f"Bearer {tok_host}"}
    h_guest = {"Authorization": f"Bearer {tok_guest}"}

    probs = c.get("/api/battles/problems", headers=h_host).json()["problems"]
    assert len(probs) >= 6
    for p in probs:
        assert p.get("topic")
        assert len(p.get("examples", [])) >= 1
        assert len(p.get("constraints", [])) >= 1

    # Untimed AI practice match + non-persisted sample run
    untimed = c.post(
        "/api/battles",
        json={"problemId": "battle-valid-anagram", "language": "python", "opponentType": "ai_practice", "durationSec": 0},
        headers=h_host,
    )
    assert untimed.status_code == 200, untimed.text
    u_data = untimed.json()
    assert u_data["isUntimed"] is True
    assert u_data["durationSec"] == 0

    run_res = c.post(
        f"/api/battles/{u_data['id']}/run",
        json={
            "code": u_data["problem"]["starterCode"]["python"],
            "language": "python",
            "useSampleTests": True,
        },
        headers=h_host,
    )
    assert run_res.status_code == 200, run_res.text
    assert run_res.json()["passedCount"] == run_res.json()["totalCount"]

    # Submit untimed -> no speed bonus
    sub = c.post(
        f"/api/battles/{u_data['id']}/submit",
        json={"code": u_data["problem"]["starterCode"]["python"], "language": "python"},
        headers=h_host,
    ).json()
    assert sub["submission"]["scoreBreakdown"]["isUntimed"] is True
    assert sub["submission"]["scoreBreakdown"]["speedBonus"] == 0
    assert sub["submission"]["score"] == 100

    # Open invite room readiness, guest leave, creator close
    room = c.post(
        "/api/battles",
        json={"problemId": "battle-binary-search", "language": "python", "opponentType": "open_invite", "durationSec": 600},
        headers=h_host,
    ).json()
    joined = c.post(f"/api/battles/join/{room['inviteCode']}", headers=h_guest).json()
    assert any(p["name"] == "Guest Dev" and p["ready"] is False for p in joined["participants"])

    toggled = c.post(f"/api/battles/{room['id']}/ready", headers=h_guest).json()
    assert any(p["name"] == "Guest Dev" and p["ready"] is True for p in toggled["participants"])

    # Guest cannot close host's room
    assert c.post(f"/api/battles/{room['id']}/close", headers=h_guest).status_code == 403

    left = c.post(f"/api/battles/{room['id']}/leave", headers=h_guest).json()
    assert not any(p["name"] == "Guest Dev" for p in left["participants"])

    closed = c.post(f"/api/battles/{room['id']}/close", headers=h_host).json()
    assert closed["status"] == "closed"
    assert c.post(f"/api/battles/join/{room['inviteCode']}", headers=h_guest).status_code == 400

    listed = c.get("/api/battles", headers=h_host).json()
    assert any(b["id"] == u_data["id"] for b in listed["practiceHistory"])
    assert any(b["id"] == room["id"] for b in listed["multiplayerHistory"])


def test_offline_packs_manifest_checksum_and_single_download():
    email = f"off_{uuid.uuid4().hex[:8]}@example.com"
    tok = _register_and_login(email, "StrongPassword!1", "Offline Learner").json()["token"]
    headers = {"Authorization": f"Bearer {tok}"}

    res = c.get("/api/offline/packs", headers=headers)
    assert res.status_code == 200, res.text
    packs = res.json()["packs"]
    ids = {p["id"] for p in packs}
    assert "pack-glossary-core" in ids
    assert "pack-challenges-bank" in ids
    for p in packs[:5]:
        assert p["version"]
        assert len(p["sha256"]) == 64
        assert len(p["itemTitles"]) >= 1

    single = c.get("/api/offline/packs/pack-challenges-bank", headers=headers)
    assert single.status_code == 200
    assert single.json()["kind"] == "challenges"
    assert len(single.json()["data"]["challenges"]) >= 5
    assert c.get("/api/offline/packs/nonexistent-pack", headers=headers).status_code == 404
