from __future__ import annotations

from datetime import datetime, timedelta, timezone
from pathlib import Path
import sys
from unittest.mock import patch

from fastapi.testclient import TestClient

ROOT = Path(__file__).resolve().parents[1]
BACKEND_ROOT = ROOT / "backend"
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from app.core.config import settings
from app.core.database import (
    InterviewRecordingModel,
    SessionLocal,
    init_db,
)
from app.main import app
from app.services.recording_service import purge_expired_recordings, resolve_private_recordings_dir

client = TestClient(app)


def _register_user(email: str, name: str) -> str:
    pw = "StrongPass#2026"
    res = client.post(
        "/api/auth/register",
        json={"email": email, "password": pw, "fullName": name, "platform": "web"},
    )
    assert res.status_code in (200, 409), res.text
    # Registration requires an explicit sign-in (no auto-login).
    # 409 means this fixed test account already exists from an earlier run.
    login = client.post(
        "/api/auth/login",
        json={"email": email, "password": pw, "platform": "web"},
    )
    assert login.status_code == 200, login.text
    return login.json()["token"]


def test_production_retention_policy_is_30_minutes():
    assert settings.interview_recording_retention_sec == 1800


def test_consent_gates_and_real_world_third_party_consent():
    init_db()
    tok = _register_user("rec_consent_test@example.com", "Consent Tester")
    headers = {"Authorization": f"Bearer {tok}", "X-Session-Id": "rec-consent-test"}

    # Missing explicit recording consent -> rejected
    r1 = client.post(
        "/api/interviews/recordings/sessions",
        headers=headers,
        json={
            "mode": "simulator",
            "title": "Test",
            "role": "Python Developer",
            "cameraConsented": True,
            "micConsented": True,
            "recordingConsented": False,
        },
    )
    assert r1.status_code == 400

    # Real-world interview without third-party consent -> rejected
    r2 = client.post(
        "/api/interviews/recordings/sessions",
        headers=headers,
        json={
            "mode": "real_world",
            "title": "In-person Panel",
            "role": "Backend Developer",
            "cameraConsented": True,
            "micConsented": True,
            "recordingConsented": True,
            "thirdPartyConsentConfirmed": False,
        },
    )
    assert r2.status_code == 400

    # Real-world with full explicit + third-party consent -> accepted
    r3 = client.post(
        "/api/interviews/recordings/sessions",
        headers=headers,
        json={
            "mode": "real_world",
            "title": "Consented In-person Review",
            "role": "Backend Developer",
            "cameraConsented": True,
            "micConsented": True,
            "recordingConsented": True,
            "thirdPartyConsentConfirmed": True,
        },
    )
    assert r3.status_code == 200
    rec_id = r3.json()["recording"]["id"]

    # Immediate withdrawal discards media cleanly
    w = client.post(f"/api/interviews/recordings/{rec_id}/withdraw", headers=headers)
    assert w.status_code == 200
    assert w.json()["recording"]["status"] == "deleted"


def test_full_video_interview_mcq_clarify_recording_replay_idor_and_expiry():
    init_db()
    tok_a = _register_user("video_cand_a@example.com", "Candidate Video A")
    tok_b = _register_user("video_cand_b@example.com", "Candidate Video B")
    h_a = {"Authorization": f"Bearer {tok_a}"}
    h_b = {"Authorization": f"Bearer {tok_b}"}

    # 1. Start multi-round interview (fresher Software Developer begins with Aptitude MCQ)
    start = client.post(
        "/api/interviews",
        headers=h_a,
        json={
            "mode": "simulation",
            "role": "Software Developer",
            "companyStyle": "Enterprise Engineering",
            "experienceLevel": "fresher",
            "skills": ["Python", "SQL"],
            "includeGroupDiscussion": True,
        },
    )
    assert start.status_code == 200
    iv = start.json()
    iv_id = iv["id"]
    first_turn = iv["turns"][0]
    assert first_turn["questionKind"] == "mcq"
    assert len(first_turn["mcqOptions"]) >= 3

    # 2. Candidate interrupts/asks to clarify & repeat naturally without advancing round
    clarify = client.post(
        f"/api/interviews/{iv_id}/clarify",
        headers=h_a,
        json={"turnId": first_turn["id"], "intent": "clarify", "utterance": "Should we include peak headroom?"},
    )
    assert clarify.status_code == 200
    assert "reply" in clarify.json() and len(clarify.json()["reply"]) > 10

    # 3. Submit MCQ choice + reasoning + timestamp offset
    ans = client.post(
        f"/api/interviews/{iv_id}/answer",
        headers=h_a,
        json={
            "turnId": first_turn["id"],
            "mcqSelectedIndex": first_turn["mcqCorrectIndex"],
            "answer": "Because 480 req/min / 80 = 6 baseline instances plus buffer.",
            "voiceTranscriptConsent": True,
            "timestampOffsetSec": 12.5,
        },
    )
    assert ans.status_code == 200
    assert ans.json()["evaluation"]["overallScore"] >= 80

    # 4. Create consented recording, upload chunks, finalize
    rec_res = client.post(
        "/api/interviews/recordings/sessions",
        headers=h_a,
        json={
            "interviewId": iv_id,
            "mode": "simulator",
            "title": "Software Developer Live Video",
            "role": "Software Developer",
            "cameraConsented": True,
            "micConsented": True,
            "recordingConsented": True,
        },
    )
    assert rec_res.status_code == 200
    rec_id = rec_res.json()["recording"]["id"]

    chunk_payload = b"WEBM_HEADER_CHUNK_0" + (b"x" * 2048)
    c0 = client.post(
        f"/api/interviews/recordings/{rec_id}/chunks",
        headers=h_a,
        data={"chunkIndex": "0", "durationSec": "4.0", "timelineMarkersJson": '[{"kind":"mcq","offsetSec":2.0}]'},
        files={"file": ("chunk0.webm", chunk_payload, "video/webm")},
    )
    assert c0.status_code == 200
    c1 = client.post(
        f"/api/interviews/recordings/{rec_id}/chunks",
        headers=h_a,
        data={"chunkIndex": "1", "durationSec": "8.0"},
        files={"file": ("chunk1.webm", b"WEBM_CHUNK_1" + (b"y" * 1024), "video/webm")},
    )
    assert c1.status_code == 200

    fin = client.post(
        f"/api/interviews/recordings/{rec_id}/finalize",
        headers=h_a,
        json={
            "durationSec": 15.0,
            "timelineMarkers": [{"kind": "mcq", "offsetSec": 12.5, "roundTitle": "Aptitude MCQ"}],
            "mimeType": "video/webm",
        },
    )
    assert fin.status_code == 200
    fin_rec = fin.json()["recording"]
    assert fin_rec["status"] == "finalized"
    assert fin_rec["availableForReplay"] is True
    assert 1700 <= fin_rec["remainingSeconds"] <= 1805

    # Verify in-app notification for recording readiness
    notifs = client.get("/api/notifications", headers=h_a).json()["notifications"]
    assert any("30 minutes" in n["body"] for n in notifs)

    # 5. Anti-IDOR checks: User B cannot view, mint tokens, or delete User A's recording
    assert client.get(f"/api/interviews/recordings/{rec_id}", headers=h_b).status_code == 404
    assert (
        client.post(f"/api/interviews/recordings/{rec_id}/access-token", headers=h_b, json={"purpose": "stream"}).status_code
        == 404
    )
    assert client.delete(f"/api/interviews/recordings/{rec_id}", headers=h_b).status_code == 404

    # Forged media token -> 403
    assert client.get(f"/api/interviews/recordings/{rec_id}/media?token=9999999999.stream.deadbeef").status_code == 403

    # 6. Legitimate playback (HTTP Range 206) and download (Content-Disposition + counter)
    stream_tok = client.post(
        f"/api/interviews/recordings/{rec_id}/access-token",
        headers=h_a,
        json={"purpose": "stream"},
    )
    assert stream_tok.status_code == 200
    stream_path = stream_tok.json()["mediaPath"]
    media_range = client.get(stream_path, headers={"Range": "bytes=0-15"})
    assert media_range.status_code == 206
    assert media_range.content.startswith(b"WEBM_HEADER_")

    dl_tok = client.post(
        f"/api/interviews/recordings/{rec_id}/access-token",
        headers=h_a,
        json={"purpose": "download"},
    )
    assert dl_tok.status_code == 200
    dl_res = client.get(dl_tok.json()["mediaPath"])
    assert dl_res.status_code == 200
    assert "attachment" in dl_res.headers.get("content-disposition", "").lower()

    # Check physical private file exists on disk BEFORE expiry
    private_dir = resolve_private_recordings_dir()
    expected_file = private_dir / "final" / f"{rec_id}.webm"
    assert expected_file.is_file()

    # 7. Accelerated 30-minute expiry test: push expires_at into past & run server purge
    db = SessionLocal()
    try:
        row = db.query(InterviewRecordingModel).filter(InterviewRecordingModel.id == rec_id).first()
        assert row is not None
        row.expires_at = datetime.now(timezone.utc) - timedelta(seconds=5)
        db.commit()

        # First test failure resilience: simulate OSError during unlink -> must NOT lie and say deleted
        with patch.object(Path, "unlink", side_effect=OSError("Simulated file lock")):
            fail_stats = purge_expired_recordings(db)
            assert fail_stats["failed"] == 1
        db.refresh(row)
        assert row.deletion_status == "failed"
        assert row.status == "deletion_failed"
        assert expected_file.is_file()

        # Now let actual deletion succeed
        ok_stats = purge_expired_recordings(db)
        assert ok_stats["cleaned"] >= 1
        db.refresh(row)
        assert row.status == "deleted"
        assert row.deletion_status == "deleted"
        assert row.deleted_at is not None
    finally:
        db.close()

    assert not expected_file.exists()

    # Expired download link & access token must be rejected cleanly (410 Gone)
    assert client.get(dl_tok.json()["mediaPath"]).status_code == 410
    assert (
        client.post(f"/api/interviews/recordings/{rec_id}/access-token", headers=h_a, json={"purpose": "download"}).status_code
        == 410
    )

    # 8. Permanent Interview History, MCQ Choices, Transcripts & Report MUST STILL SURVIVE
    fin_iv = client.post(f"/api/interviews/{iv_id}/finish", headers=h_a)
    assert fin_iv.status_code == 200
    detail = fin_iv.json()["interview"]
    assert detail["report"] is not None
    assert detail["turns"][0]["mcqSelectedIndex"] == first_turn["mcqCorrectIndex"]
    assert detail["turns"][0]["interruptedByCandidate"] is True
    assert detail["turns"][0]["timestampOffsetSec"] == 12.5
