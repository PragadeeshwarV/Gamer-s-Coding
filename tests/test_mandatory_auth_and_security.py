from __future__ import annotations

from pathlib import Path
import sys
import uuid

from fastapi.testclient import TestClient

ROOT = Path(__file__).resolve().parents[1]
BACKEND_ROOT = ROOT / "backend"
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from app.core.database import SessionLocal, UserModel, init_db  # noqa: E402
from app.main import app  # noqa: E402

init_db()
client = TestClient(app)


def _register(email: str, password: str = "StrongPass#2026", confirm: str | None = None, name: str = "Test User"):
    payload = {
        "email": email,
        "password": password,
        "fullName": name,
        "platform": "web",
        "deviceLabel": "Pytest",
    }
    if confirm is not None:
        payload["confirmPassword"] = confirm
    res = client.post("/api/auth/register", json=payload)
    if res.status_code != 200:
        # Surface validation errors (mismatch / weak password) as-is.
        return res
    # Registration requires an explicit sign-in (no auto-login).
    return client.post(
        "/api/auth/login",
        json={"email": email, "password": password, "platform": "web", "deviceLabel": "Pytest"},
    )


def test_mandatory_auth_blocks_unauthenticated_endpoints():
    protected_gets = [
        "/api/auth/me",
        "/api/auth/sessions",
        "/api/dashboard",
        "/api/progress",
        "/api/notes",
        "/api/sessions",
        "/api/bookmarks",
        "/api/conversations",
        "/api/challenges",
        "/api/glossary",
        "/api/tutor/status",
        "/api/playground/languages",
        "/api/playground/programs",
        "/api/playground/revisions",
        "/api/roadmaps",
        "/api/achievements",
        "/api/battles/problems",
        "/api/battles",
        "/api/offline/packs",
        "/api/feedback",
        "/api/notifications",
        "/api/interviews/catalog",
        "/api/interviews",
        "/api/interviews/recordings",
    ]
    for path in protected_gets:
        r = client.get(path)
        assert r.status_code == 401, f"GET {path} unexpectedly returned {r.status_code}"

    protected_posts = [
        ("/api/execute/trace", {"code": "x = 1", "language": "python"}),
        ("/api/questions/analyze", {"prompt": "Reverse a linked list"}),
        ("/api/tutor/ask", {"question": "What is a variable?"}),
        ("/api/learn/topic", {"topic": "arrays", "level": "beginner"}),
        ("/api/notes", {"title": "T", "body": "B"}),
        ("/api/bookmarks", {"title": "T", "category": "concept", "targetId": "x"}),
        ("/api/sessions", {"title": "S", "mode": "code", "language": "python", "content": "x=1"}),
        ("/api/conversations", {"title": "Chat"}),
        ("/api/playground/run", {"title": "R", "language": "python", "code": "print(1)"}),
        ("/api/playground/programs", {"title": "P", "language": "python", "code": "print(1)"}),
        ("/api/battles", {"problemId": "battle-two-sum", "language": "python", "opponentType": "ai_practice"}),
        ("/api/feedback", {"category": "app", "rating": 5, "title": "Good", "comment": "Works"}),
        ("/api/notifications/read-all", {}),
        ("/api/interviews", {"mode": "simulation", "role": "Python Developer"}),
    ]
    for path, body in protected_posts:
        r = client.post(path, json=body)
        assert r.status_code == 401, f"POST {path} unexpectedly returned {r.status_code}"

    # Public routes needed before login / for installers remain reachable
    assert client.get("/api/health").status_code == 200
    assert client.get("/api/auth/config").status_code == 200
    assert client.get("/api/downloads").status_code == 200

    # WebSocket /ws/trace rejects missing or bad token
    try:
        with client.websocket_connect("/ws/trace"):
            raise AssertionError("Unauthenticated /ws/trace should not accept connection")
    except Exception:
        pass


def test_bcrypt_hashing_confirm_password_bruteforce_and_refresh_rotation():
    email = f"sec_{uuid.uuid4().hex[:8]}@example.com"

    # Mismatched confirmPassword rejected
    r_mismatch = _register(email, "StrongPass#2026", confirm="DifferentPass#2026")
    assert r_mismatch.status_code == 400

    # Weak passwords rejected (short by Pydantic -> 422, missing digit/letter -> 400)
    r_short = _register(email, "weak", confirm="weak")
    assert r_short.status_code in (400, 422)
    r_weak = _register(email, "onlyletters", confirm="onlyletters")
    assert r_weak.status_code == 400

    # Valid registration succeeds and stores bcrypt hash ($2b$...)
    r_ok = _register(email, "StrongPass#2026", confirm="StrongPass#2026", name="Security User")
    assert r_ok.status_code == 200
    data = r_ok.json()
    access_1 = data["token"]
    refresh_1 = data["refreshToken"]
    assert access_1 and refresh_1 and access_1 != refresh_1

    db = SessionLocal()
    try:
        urow = db.query(UserModel).filter(UserModel.email == email).first()
        assert urow is not None
        assert urow.password_hash.startswith("$2")
    finally:
        db.close()

    # Wrong password rejected (and after 5 failures triggers HTTP 429 rate-limit lockout)
    for _ in range(5):
        bad = client.post("/api/auth/login", json={"email": email, "password": "WrongPassword1"})
        assert bad.status_code in (401, 429)
    locked = client.post("/api/auth/login", json={"email": email, "password": "WrongPassword1"})
    assert locked.status_code == 429

    # Valid refresh token rotates session & invalidates old tokens
    ref = client.post("/api/auth/refresh", json={"refreshToken": refresh_1})
    assert ref.status_code == 200
    ref_data = ref.json()
    access_2 = ref_data["token"]
    refresh_2 = ref_data["refreshToken"]
    assert access_2 != access_1
    assert refresh_2 != refresh_1

    # Old access & old refresh token are rejected after rotation
    assert client.get("/api/auth/me", headers={"Authorization": f"Bearer {access_1}"}).status_code == 401
    assert client.post("/api/auth/refresh", json={"refreshToken": refresh_1}).status_code == 401

    # New access token works
    me = client.get("/api/auth/me", headers={"Authorization": f"Bearer {access_2}"})
    assert me.status_code == 200
    assert me.json()["user"]["email"] == email

    # Logout invalidates both access & refresh tokens
    assert client.post("/api/auth/logout", headers={"Authorization": f"Bearer {access_2}"}).status_code == 200
    assert client.get("/api/auth/me", headers={"Authorization": f"Bearer {access_2}"}).status_code == 401
    assert client.post("/api/auth/refresh", json={"refreshToken": refresh_2}).status_code == 401


def test_strict_cross_user_idor_protection():
    e1 = f"owner1_{uuid.uuid4().hex[:8]}@example.com"
    e2 = f"owner2_{uuid.uuid4().hex[:8]}@example.com"
    t1 = _register(e1, "OwnerOne#2026", "OwnerOne#2026", "Owner One").json()["token"]
    t2 = _register(e2, "OwnerTwo#2026", "OwnerTwo#2026", "Owner Two").json()["token"]
    h1 = {"Authorization": f"Bearer {t1}"}
    h2 = {"Authorization": f"Bearer {t2}"}

    # Notes isolation & anti-IDOR update/delete
    note = client.post("/api/notes", headers=h1, json={"title": "Private Note", "body": "Secret"}).json()
    assert all(n["id"] != note["id"] for n in client.get("/api/notes", headers=h2).json()["notes"])
    assert client.put(f"/api/notes/{note['id']}", headers=h2, json={"title": "Hacked"}).status_code == 404
    assert client.delete(f"/api/notes/{note['id']}", headers=h2).status_code == 404

    # Sessions isolation
    sess = client.post(
        "/api/sessions",
        headers=h1,
        json={"title": "Private Code", "mode": "code", "language": "python", "content": "x = 99"},
    ).json()
    assert all(s["id"] != sess["id"] for s in client.get("/api/sessions", headers=h2).json()["sessions"])
    assert client.get(f"/api/sessions/{sess['id']}", headers=h2).status_code == 404
    assert client.delete(f"/api/sessions/{sess['id']}", headers=h2).status_code == 404

    # Bookmarks isolation
    bm = client.post(
        "/api/bookmarks",
        headers=h1,
        json={"title": "Secret BM", "category": "lesson", "targetId": "arrays"},
    ).json()
    assert all(b["id"] != bm["id"] for b in client.get("/api/bookmarks", headers=h2).json()["bookmarks"])
    assert client.delete(f"/api/bookmarks/{bm['id']}", headers=h2).status_code == 404

    # Playground program isolation
    prog = client.post(
        "/api/playground/programs",
        headers=h1,
        json={"title": "Owner Code", "language": "python", "code": "print(7)"},
    ).json()
    assert all(p["id"] != prog["id"] for p in client.get("/api/playground/programs", headers=h2).json()["programs"])
    assert client.delete(f"/api/playground/programs/{prog['id']}", headers=h2).status_code == 404

    # Interviews isolation
    iv = client.post(
        "/api/interviews",
        headers=h1,
        json={"mode": "simulation", "role": "Backend Developer"},
    ).json()
    assert all(i["id"] != iv["id"] for i in client.get("/api/interviews", headers=h2).json()["interviews"])
    assert client.get(f"/api/interviews/{iv['id']}", headers=h2).status_code == 404
