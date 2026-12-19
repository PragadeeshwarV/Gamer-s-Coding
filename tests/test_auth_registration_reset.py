from __future__ import annotations

import re
import sys
import uuid
from pathlib import Path
from unittest.mock import patch

from fastapi.testclient import TestClient

ROOT = Path(__file__).resolve().parents[1]
BACKEND_ROOT = ROOT / "backend"
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from app.core.database import SessionLocal, UserModel, init_db  # noqa: E402
from app.routers import auth_router  # noqa: E402
from app.services import auth_service  # noqa: E402
from app.main import app  # noqa: E402

init_db()
client = TestClient(app)

PW = "StrongPass#2026"


def _email(prefix: str) -> str:
    return f"{prefix}_{uuid.uuid4().hex[:10]}@example.com"


def _clear_rate_limits():
    auth_router._RESET_VERIFY_ATTEMPTS.clear()
    auth_router._RESET_ATTEMPTS.clear()
    auth_service._FAILED_AUTH_ATTEMPTS.clear()


def test_registration_creates_account_but_requires_explicit_login():
    _clear_rate_limits()
    email = _email("regflow")
    reg = client.post(
        "/api/auth/register",
        json={"email": email, "password": PW, "confirmPassword": PW, "fullName": "Reg Flow", "platform": "web"},
    )
    assert reg.status_code == 200, reg.text
    body = reg.json()
    assert body["registered"] is True
    assert body["requiresLogin"] is True
    assert body["email"] == email
    assert "token" not in body and "user" not in body  # no auto-login
    assert "sign in" in body["message"].lower()

    db = SessionLocal()
    try:
        assert db.query(UserModel).filter(UserModel.email == email).first() is not None
    finally:
        db.close()

    # Not authenticated before sign-in
    assert client.get("/api/auth/me").status_code == 401
    # Existing account can log in
    login = client.post("/api/auth/login", json={"email": email.upper(), "password": PW, "platform": "web"})
    assert login.status_code == 200, login.text
    assert login.json()["user"]["email"] == email
    assert login.json()["token"]


def test_duplicate_email_case_insensitive_and_shared_password_allowed():
    _clear_rate_limits()
    e1 = _email("dupcase")
    common_pw = "SamePassword#99"
    r1 = client.post(
        "/api/auth/register",
        json={"email": e1, "password": common_pw, "fullName": "First User", "platform": "web"},
    )
    assert r1.status_code == 200, r1.text
    dup = client.post(
        "/api/auth/register",
        json={"email": e1.upper(), "password": "AnotherPass#88", "fullName": "Duplicate", "platform": "web"},
    )
    assert dup.status_code == 409
    detail = dup.json()["detail"].lower()
    assert "already exists" in detail and "sign in" in detail

    e2 = _email("otheruser")
    r2 = client.post(
        "/api/auth/register",
        json={"email": e2, "password": common_pw, "fullName": "Second User", "platform": "android"},
    )
    assert r2.status_code == 200, r2.text
    for email in (e1, e2):
        ok = client.post("/api/auth/login", json={"email": email, "password": common_pw, "platform": "web"})
        assert ok.status_code == 200, ok.text


def test_forgot_reset_code_flow_revokes_sessions_and_enforces_attempts():
    _clear_rate_limits()
    email = _email("resetflow")
    new_pw = "BrandNewPass#2026"
    reg = client.post(
        "/api/auth/register",
        json={"email": email, "password": PW, "fullName": "Reset Flow", "platform": "web"},
    )
    assert reg.status_code == 200, reg.text
    login = client.post("/api/auth/login", json={"email": email, "password": PW, "platform": "web"})
    assert login.status_code == 200, login.text
    old_token = login.json()["token"]
    old_headers = {"Authorization": f"Bearer {old_token}"}
    assert client.get("/api/auth/me", headers=old_headers).status_code == 200

    sent: list[str] = []

    def fake_send(to_email, subject, body):
        sent.append(body)
        return True, "Delivered (test double)"

    with patch.object(auth_router, "is_smtp_configured", return_value=True), patch.object(
        auth_router, "send_smtp_email", side_effect=fake_send
    ):
        req = client.post("/api/auth/forgot-password", json={"email": email})
        assert req.status_code == 200, req.text
        assert req.json()["accepted"] is True
        assert len(sent) == 1
        match = re.search(r"reset code is:\s*(\d{6})", sent[0])
        assert match, sent[0]
        code = match.group(1)

        # Wrong codes are rejected; after 5 wrong codes the next attempt is locked.
        wrong = "000000" if code != "000000" else "111111"
        for _ in range(5):
            bad = client.post("/api/auth/reset-password", json={"token": wrong, "newPassword": new_pw})
            assert bad.status_code == 400
        locked = client.post("/api/auth/reset-password", json={"token": wrong, "newPassword": new_pw})
        assert locked.status_code == 429

    # Request a fresh code (the old one is still valid but the IP bucket is full,
    # so verify from a distinct client host via header spoof is not possible in
    # TestClient; instead use a fresh code hash key and move on in a new test).
    _clear_rate_limits()
    with patch.object(auth_router, "is_smtp_configured", return_value=True), patch.object(
        auth_router, "send_smtp_email", side_effect=fake_send
    ):
        req2 = client.post("/api/auth/forgot-password", json={"email": email})
        assert req2.status_code == 200
        match = re.search(r"reset code is:\s*(\d{6})", sent[-1])
        assert match
        code = match.group(1)

    reset = client.post("/api/auth/reset-password", json={"token": code, "newPassword": new_pw})
    assert reset.status_code == 200, reset.text
    assert reset.json()["reset"] is True

    # Previous session/token revoked
    assert client.get("/api/auth/me", headers=old_headers).status_code == 401
    # Old password rejected, new password accepted
    assert client.post("/api/auth/login", json={"email": email, "password": PW}).status_code == 401
    assert client.post("/api/auth/login", json={"email": email, "password": new_pw}).status_code == 200
    # Code cannot be reused
    assert client.post("/api/auth/reset-password", json={"token": code, "newPassword": "Another#123"}).status_code == 400


def test_forgot_password_without_smtp_reports_delivery_not_configured():
    _clear_rate_limits()
    email = _email("nosmtp")
    with patch.object(auth_router, "is_smtp_configured", return_value=False):
        res = client.post("/api/auth/forgot-password", json={"email": email})
    assert res.status_code == 200
    body = res.json()
    assert body["accepted"] is False
    assert body["emailSent"] is False
    assert "not configured" in body["notice"].lower()
