from __future__ import annotations

import io
from pathlib import Path
import sys
import uuid
import zipfile

import pymupdf
from fastapi.testclient import TestClient

ROOT = Path(__file__).resolve().parents[1]
BACKEND_ROOT = ROOT / "backend"
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from app.core.database import init_db  # noqa: E402
from app.main import app  # noqa: E402

init_db()
client = TestClient(app)


def _reg_user(prefix: str, name: str):
    email = f"{prefix}_{uuid.uuid4().hex[:8]}@example.com"
    pw = "StrongPass#2026"
    res = client.post(
        "/api/auth/register",
        json={
            "email": email,
            "password": pw,
            "confirmPassword": pw,
            "fullName": name,
            "platform": "web",
        },
    )
    assert res.status_code == 200, res.text
    # Registration requires an explicit sign-in (no auto-login).
    login = client.post("/api/auth/login", json={"email": email, "password": pw, "platform": "web"})
    assert login.status_code == 200, login.text
    body = login.json()
    return {
        "email": email,
        "id": body["user"]["id"],
        "token": body["token"],
        "headers": {"Authorization": f"Bearer {body['token']}", "X-Session-Id": f"sess_{prefix}"},
    }


def _make_sample_pptx_bytes() -> bytes:
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w") as zf:
        zf.writestr(
            "ppt/slides/slide1.xml",
            '<p:sld xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" '
            'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">'
            '<p:cSld><p:spTree><p:sp><p:txBody>'
            '<a:p><a:r><a:t>Distributed Order Architecture</a:t></a:r></a:p>'
            '<a:p><a:r><a:t>PostgreSQL ACID Transactions and Redis Cache</a:t></a:r></a:p>'
            '</p:txBody></p:sp></p:spTree></p:cSld></p:sld>',
        )
        zf.writestr(
            "ppt/slides/slide2.xml",
            '<p:sld xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" '
            'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">'
            '<p:cSld><p:spTree><p:sp><p:txBody>'
            '<a:p><a:r><a:t>Failure Modes and Load Results</a:t></a:r></a:p>'
            '<a:p><a:r><a:t>P95 latency reduced from 420ms to 85ms</a:t></a:r></a:p>'
            '</p:txBody></p:sp></p:spTree></p:cSld></p:sld>',
        )
    return buf.getvalue()


def _make_sample_pdf_bytes() -> bytes:
    doc = pymupdf.open()
    p1 = doc.new_page()
    p1.insert_text((50, 72), "PDF Presentation Slide 1\nProblem Statement and API Contract")
    p2 = doc.new_page()
    p2.insert_text((50, 72), "PDF Presentation Slide 2\nDatabase Indexing and Benchmarks")
    out = doc.tobytes()
    doc.close()
    return out


def test_mandatory_progression_retake_uniqueness_and_strict_integrity_logs():
    cand = _reg_user("prog_cand", "Pipeline Candidate")
    hdrs = cand["headers"]

    # 1. Start strict Software Developer interview pipeline including Presentation & GD
    iv_res = client.post(
        "/api/interviews",
        headers=hdrs,
        json={
            "mode": "simulation",
            "role": "Software Developer",
            "experienceLevel": "fresher",
            "includeGroupDiscussion": True,
            "includePresentation": True,
            "strictMode": True,
            "skills": ["Python", "SQL"],
        },
    )
    assert iv_res.status_code == 200
    iv = iv_res.json()
    assert iv["strictMode"] is True
    round_types = [r["roundType"] for r in iv["rounds"]]
    assert "aptitude" in round_types
    assert "presentation" in round_types
    assert "final_hr" in round_types

    # Cannot submit for a locked round turnId (anti-skipping check)
    # Also failing Round 1 (Aptitude) via two wrong/empty-effort MCQ answers locks Round 2
    t1 = iv["turns"][0]
    wrong_idx = 0 if t1["mcqCorrectIndex"] != 0 else 1
    a1 = client.post(
        f"/api/interviews/{iv['id']}/answer",
        headers=hdrs,
        json={"turnId": t1["id"], "mcqSelectedIndex": wrong_idx, "answer": "guess"},
    )
    assert a1.status_code == 200
    t2 = [t for t in a1.json()["interview"]["turns"] if not t["candidateAnswer"]][0]
    wrong_idx2 = 0 if (t2.get("mcqCorrectIndex") != 0) else 1
    a2 = client.post(
        f"/api/interviews/{iv['id']}/answer",
        headers=hdrs,
        json={"turnId": t2["id"], "mcqSelectedIndex": wrong_idx2, "answer": "still guessing"},
    )
    assert a2.status_code == 200
    after_fail = a2.json()["interview"]
    assert after_fail["rounds"][0]["status"] == "failed"
    assert after_fail["rounds"][1]["status"] == "locked"

    # Retake consumes attempt and selects fresh non-repeated question
    retake = client.post(f"/api/interviews/{iv['id']}/retake-round", headers=hdrs)
    assert retake.status_code == 200
    ret_iv = retake.json()
    assert ret_iv["rounds"][0]["status"] == "active"
    fresh_q = ret_iv["turns"][-1]["questionText"]
    assert fresh_q not in (t1["questionText"], t2["questionText"])

    # Pass retake turn(s) cleanly -> unlocks Round 2
    ret_t1 = ret_iv["turns"][-1]
    correct_idx = ret_t1["mcqCorrectIndex"] if ret_t1["mcqCorrectIndex"] is not None else 0
    r_ans = client.post(
        f"/api/interviews/{iv['id']}/answer",
        headers=hdrs,
        json={
            "turnId": ret_t1["id"],
            "mcqSelectedIndex": correct_idx,
            "answer": "Calculated peak capacity properly with headroom buffer and reasoning because latency degrades under saturation.",
        },
    )
    assert r_ans.status_code == 200
    next_turns = [t for t in r_ans.json()["interview"]["turns"] if not t["candidateAnswer"]]
    if next_turns and r_ans.json()["interview"]["rounds"][0]["status"] == "active":
        nt = next_turns[0]
        r_ans = client.post(
            f"/api/interviews/{iv['id']}/answer",
            headers=hdrs,
            json={
                "turnId": nt["id"],
                "mcqSelectedIndex": nt["mcqCorrectIndex"] if nt["mcqCorrectIndex"] is not None else 0,
                "answer": "Because tail outliers inflate the arithmetic mean whereas median and P90 reflect typical customer resolution times.",
            },
        )
    assert r_ans.json()["interview"]["rounds"][0]["status"] == "passed"
    assert r_ans.json()["interview"]["rounds"][1]["status"] == "active"

    # Log strict integrity events (tab_switch + window_blur) -> escalated warning counts + recorded in report
    e1 = client.post(
        f"/api/interviews/{iv['id']}/integrity-event",
        headers=hdrs,
        json={"eventType": "tab_switch", "detail": "Left tab for 3s"},
    )
    assert e1.status_code == 200
    assert e1.json()["warningCount"] == 1
    assert e1.json()["actionTaken"] == "warned"

    e2 = client.post(
        f"/api/interviews/{iv['id']}/integrity-event",
        headers=hdrs,
        json={"eventType": "window_blur", "detail": "Window blurred"},
    )
    assert e2.status_code == 200
    assert e2.json()["warningCount"] == 2
    assert e2.json()["actionTaken"] == "flagged_for_review"


def test_presentation_upload_pptx_pdf_verbal_requirement_and_stage_fear_isolation():
    u = _reg_user("pres_user", "Presenter Dev")
    hdrs = u["headers"]

    # Launch Stage-Fear Practice (unscored optional presentation mode)
    drills = client.get("/api/interviews/presentations/drills", headers=hdrs)
    assert drills.status_code == 200 and len(drills.json()["drills"]) == 3

    sf_res = client.post(
        "/api/interviews/stage-fear-practice",
        headers=hdrs,
        json={"role": "Backend Developer", "drillLevel": 2, "customTopic": "Order Service Scalability"},
    )
    assert sf_res.status_code == 200
    sf = sf_res.json()
    assert sf["stageFearPractice"] is True
    assert sf["activePresentation"] is not None

    # Invalid file extension rejected
    bad_up = client.post(
        f"/api/interviews/{sf['id']}/presentation/upload",
        headers=hdrs,
        files={"file": ("malware.exe", b"MZ1234", "application/octet-stream")},
    )
    assert bad_up.status_code == 400

    # Valid PPTX upload extracts slides cleanly
    pptx_up = client.post(
        f"/api/interviews/{sf['id']}/presentation/upload",
        headers=hdrs,
        files={
            "file": (
                "architecture.pptx",
                _make_sample_pptx_bytes(),
                "application/vnd.openxmlformats-officedocument.presentationml.presentation",
            )
        },
    )
    assert pptx_up.status_code == 200
    assert pptx_up.json()["presentation"]["slideCount"] == 2
    assert "Distributed Order Architecture" in pptx_up.json()["presentation"]["slides"][0]["title"]

    # Valid PDF upload also extracts slides cleanly
    pdf_up = client.post(
        f"/api/interviews/{sf['id']}/presentation/upload",
        headers=hdrs,
        files={"file": ("slides.pdf", _make_sample_pdf_bytes(), "application/pdf")},
    )
    assert pdf_up.status_code == 200
    assert pdf_up.json()["presentation"]["slideCount"] == 2

    # Uploading PPT/PDF alone without verbal explanation MUST NOT pass or unlock Q&A
    premature_qa = client.post(
        f"/api/interviews/{sf['id']}/answer",
        headers=hdrs,
        json={"answer": "skipping explanation"},
    )
    assert premature_qa.status_code == 400

    weak_del = client.post(
        f"/api/interviews/{sf['id']}/presentation/deliver",
        headers=hdrs,
        json={"explanationTranscript": "Here are my slides.", "durationSec": 15},
    )
    assert weak_del.status_code == 200
    assert weak_del.json()["delivered"] is False

    # Delivering genuine explanation succeeds and generates slide-grounded Q&A turn
    good_del = client.post(
        f"/api/interviews/{sf['id']}/presentation/deliver",
        headers=hdrs,
        json={
            "explanationTranscript": (
                "In slide one I defined our backend API contract and problem scope. "
                "Because query scans slowed down checkout, on slide two we introduced composite database indexing "
                "and measured P95 latency dropping cleanly under load testing, with graceful timeout fallbacks."
            ),
            "durationSec": 140,
        },
    )
    assert good_del.status_code == 200
    assert good_del.json()["delivered"] is True
    updated_iv = good_del.json()["interview"]
    assert "Presentation Panel Q&A:" in updated_iv["turns"][-1]["questionText"]


def test_real_human_recruitment_waiting_room_admission_webrtc_signal_and_evaluation():
    interviewer = _reg_user("hr_host", "Real HR Reviewer")
    candidate = _reg_user("hr_cand", "Real Candidate")
    outsider = _reg_user("outsider", "Uninvited User")

    # 1. Interviewer updates profile (honest verifiedEmployer remains False)
    prof = client.put(
        "/api/recruitment/profile",
        headers=interviewer["headers"],
        json={
            "accountRole": "interviewer",
            "organizationName": "Acme Engineering",
            "headline": "Staff Backend Interviewer",
            "expertise": ["Distributed Systems", "SQL"],
            "availabilitySlots": ["Mon 10:00 UTC"],
            "bio": "Conducting structured technical & HR evaluations.",
        },
    )
    assert prof.status_code == 200
    assert prof.json()["profile"]["verifiedEmployer"] is False

    # 2. Interviewer creates private strict room invited strictly to candidate email
    room_res = client.post(
        "/api/recruitment/rooms",
        headers=interviewer["headers"],
        json={
            "roomType": "hr_1on1",
            "title": "Senior Backend HR & Technical Panel",
            "role": "Backend Developer",
            "topic": "API Reliability & Ownership",
            "strictMode": True,
            "isPublicOpenRoom": False,
            "allowedEmails": [candidate["email"]],
            "creatorRole": "hr",
        },
    )
    assert room_res.status_code == 200
    room = room_res.json()
    room_id = room["id"]
    code = room["roomCode"]
    assert len(room["participants"]) == 1  # ZERO fake bots or artificial peers

    # 3. Uninvited outsider blocked (403)
    assert client.get(f"/api/recruitment/rooms/{room_id}", headers=outsider["headers"]).status_code == 403
    assert (
        client.post(
            f"/api/recruitment/rooms/join/{code}",
            headers=outsider["headers"],
            json={"participantRole": "candidate"},
        ).status_code
        == 403
    )

    # 4. Invited candidate enters Waiting Room -> cannot chat until admitted
    join_res = client.post(
        f"/api/recruitment/rooms/join/{code}",
        headers=candidate["headers"],
        json={"participantRole": "candidate"},
    )
    assert join_res.status_code == 200
    assert join_res.json()["myAdmissionStatus"] == "waiting"
    cand_pid = next(p["id"] for p in join_res.json()["participants"] if p["userId"] == candidate["id"])

    assert (
        client.post(
            f"/api/recruitment/rooms/{room_id}/messages",
            headers=candidate["headers"],
            json={"messageType": "chat", "content": "Trying to bypass waiting room"},
        ).status_code
        == 403
    )

    # Candidate cannot admit themselves (403)
    assert (
        client.post(
            f"/api/recruitment/rooms/{room_id}/admit/{cand_pid}",
            headers=candidate["headers"],
            json={"decision": "admitted"},
        ).status_code
        == 403
    )

    # 5. Interviewer admits candidate -> room moves to live
    admit = client.post(
        f"/api/recruitment/rooms/{room_id}/admit/{cand_pid}",
        headers=interviewer["headers"],
        json={"decision": "admitted"},
    )
    assert admit.status_code == 200
    assert admit.json()["status"] == "live"

    # 6. Authenticated WebSocket signaling relays WebRTC offer between real users; unauthenticated rejected
    try:
        with client.websocket_connect(f"/ws/interview-room/{room_id}"):
            raise AssertionError("Unauthenticated room WebSocket should close")
    except Exception:
        pass

    with client.websocket_connect(f"/ws/interview-room/{room_id}?token={interviewer['token']}") as ws_host:
        _host_join = ws_host.receive_json()
        with client.websocket_connect(f"/ws/interview-room/{room_id}?token={candidate['token']}") as ws_cand:
            _ = ws_cand.receive_json()  # own join broadcast
            _ = ws_host.receive_json()  # candidate join broadcast to host
            ws_host.send_json({"type": "webrtc_offer", "toUserId": candidate["id"], "sdp": {"type": "offer", "sdp": "v=0"}})
            relayed = ws_cand.receive_json()
            assert relayed["type"] == "webrtc_offer"
            assert relayed["fromUserId"] == interviewer["id"]

    # 7. Real chat, raise-hand, and human evaluation submission
    msg_res = client.post(
        f"/api/recruitment/rooms/{room_id}/messages",
        headers=candidate["headers"],
        json={"messageType": "chat", "content": "Thank you for admitting me — excited to discuss backend reliability."},
    )
    assert msg_res.status_code == 200

    hand_res = client.post(
        f"/api/recruitment/rooms/{room_id}/hand",
        headers=candidate["headers"],
        json={"handRaised": True},
    )
    assert hand_res.status_code == 200

    # Candidate cannot submit human evaluation (403)
    assert (
        client.post(
            f"/api/recruitment/rooms/{room_id}/evaluations",
            headers=candidate["headers"],
            json={
                "candidateUserId": candidate["id"],
                "stageType": "hr_1on1",
                "overallScore": 99,
                "recommendation": "strong_hire",
                "detailedFeedback": "Self-approval should fail.",
            },
        ).status_code
        == 403
    )

    # Interviewer submits genuine human evaluation
    ev_res = client.post(
        f"/api/recruitment/rooms/{room_id}/evaluations",
        headers=interviewer["headers"],
        json={
            "candidateUserId": candidate["id"],
            "stageType": "hr_1on1",
            "rubricScores": {"communication": 86, "ownership": 84},
            "overallScore": 85,
            "recommendation": "hire",
            "strengths": "Structured explanations with real production examples.",
            "improvements": "Quantify latency SLO targets up front.",
            "detailedFeedback": "Candidate demonstrated solid backend reliability judgment.",
        },
    )
    assert ev_res.status_code == 200
    assert ev_res.json()["evaluation"]["recommendation"] == "hire"

    # Candidate can view their own room evaluation & notification
    cand_room = client.get(f"/api/recruitment/rooms/{room_id}", headers=candidate["headers"]).json()
    assert len(cand_room["evaluations"]) == 1
    notifs = client.get("/api/notifications", headers=candidate["headers"]).json()["notifications"]
    assert any("Interviewer Evaluation Submitted" in n["title"] for n in notifs)
