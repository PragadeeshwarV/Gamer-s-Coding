from __future__ import annotations

from collections import defaultdict, deque
from datetime import datetime, timedelta, timezone
import hashlib
import hmac
import json
import os
import re
import secrets
import smtplib
import time
import uuid
from email.message import EmailMessage
from typing import Any, Deque, Dict, Optional, Tuple
from urllib.parse import urlencode

import bcrypt
import httpx
from fastapi import HTTPException, Request, Response
from sqlalchemy.orm import Session

from ..core.config import settings
from ..core.database import (
    AuthSessionModel,
    BookmarkModel,
    ChallengeSessionModel,
    CodeProgramModel,
    CodeRevisionModel,
    ConversationModel,
    InterviewReportModel,
    InterviewSessionModel,
    InterviewTurnModel,
    LearningSessionModel,
    NoteModel,
    NotificationModel,
    OfflineSyncRecordModel,
    ReviewFeedbackModel,
    RoadmapProgressModel,
    UserModel,
    UserProfileModel,
    UserProgressModel,
)

PBKDF2_ITERATIONS = 310_000
REFRESH_COOKIE_NAME = "gc_refresh_token"
_FAILED_AUTH_ATTEMPTS: Dict[str, Deque[float]] = defaultdict(deque)
BRUTE_FORCE_WINDOW_SEC = 600
BRUTE_FORCE_MAX_ATTEMPTS = 5


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


def _ensure_aware(dt: Optional[datetime]) -> Optional[datetime]:
    if dt is None:
        return None
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt


def validate_password_strength(password: str) -> None:
    if len(password) < 8:
        raise HTTPException(status_code=400, detail="Password must be at least 8 characters long.")
    if len(password) > 128:
        raise HTTPException(status_code=400, detail="Password must be at most 128 characters.")
    if not re.search(r"[A-Za-z]", password) or not re.search(r"\d", password):
        raise HTTPException(
            status_code=400,
            detail="Password must contain at least one letter and one number.",
        )


def check_auth_rate_limit(key: str) -> None:
    now = time.time()
    q = _FAILED_AUTH_ATTEMPTS[key]
    while q and (now - q[0]) > BRUTE_FORCE_WINDOW_SEC:
        q.popleft()
    if len(q) >= BRUTE_FORCE_MAX_ATTEMPTS:
        wait_min = max(1, int((BRUTE_FORCE_WINDOW_SEC - (now - q[0])) / 60) + 1)
        raise HTTPException(
            status_code=429,
            detail=f"Too many failed authentication attempts. Please try again in ~{wait_min} minute(s).",
        )


def record_failed_auth(key: str) -> None:
    now = time.time()
    q = _FAILED_AUTH_ATTEMPTS[key]
    while q and (now - q[0]) > BRUTE_FORCE_WINDOW_SEC:
        q.popleft()
    q.append(now)


def clear_failed_auth(key: str) -> None:
    _FAILED_AUTH_ATTEMPTS.pop(key, None)


def hash_password(password: str) -> str:
    salt = bcrypt.gensalt(rounds=12)
    return bcrypt.hashpw(password.encode("utf-8"), salt).decode("utf-8")


def needs_password_rehash(stored_hash: Optional[str]) -> bool:
    if not stored_hash:
        return False
    return not stored_hash.startswith(("$2a$", "$2b$", "$2y$"))


def verify_password(password: str, stored_hash: Optional[str]) -> bool:
    if not stored_hash:
        return False
    try:
        if stored_hash.startswith(("$2a$", "$2b$", "$2y$")):
            return bcrypt.checkpw(password.encode("utf-8"), stored_hash.encode("utf-8"))
        if stored_hash.startswith("pbkdf2_sha256$") and "$" in stored_hash:
            _scheme, iter_str, salt_hex, hash_hex = stored_hash.split("$", 3)
            iterations = int(iter_str)
            salt = bytes.fromhex(salt_hex)
            expected = bytes.fromhex(hash_hex)
            actual = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt, iterations)
            return hmac.compare_digest(actual, expected)
    except Exception:
        return False
    return False


def generate_token(nbytes: int = 32) -> str:
    return secrets.token_urlsafe(nbytes)


def hash_token(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def is_smtp_configured() -> bool:
    return bool(
        (os.getenv("SMTP_HOST", "") or settings.smtp_host).strip()
        and (os.getenv("SMTP_USER", "") or settings.smtp_user).strip()
        and (os.getenv("SMTP_PASSWORD", "") or settings.smtp_password).strip()
    )


def send_smtp_email(to_email: str, subject: str, body: str) -> Tuple[bool, str]:
    host = (os.getenv("SMTP_HOST", "") or settings.smtp_host).strip()
    port = int(os.getenv("SMTP_PORT", "") or settings.smtp_port or 587)
    user = (os.getenv("SMTP_USER", "") or settings.smtp_user).strip()
    password = (os.getenv("SMTP_PASSWORD", "") or settings.smtp_password).strip()
    from_email = (os.getenv("SMTP_FROM_EMAIL", "") or settings.smtp_from_email or user).strip()

    if not (host and user and password):
        return (
            False,
            "SMTP email delivery is not configured on this server (missing SMTP_HOST, SMTP_USER, or SMTP_PASSWORD).",
        )
    msg = EmailMessage()
    msg["Subject"] = subject
    msg["From"] = from_email
    msg["To"] = to_email
    msg.set_content(body)
    try:
        with smtplib.SMTP(host, port, timeout=12) as server:
            server.starttls()
            server.login(user, password)
            server.send_message(msg)
        return True, "Email sent."
    except Exception as exc:
        return False, f"SMTP send failed: {exc}"


def get_github_oauth_config() -> Dict[str, str]:
    return {
        "client_id": (os.getenv("GITHUB_CLIENT_ID", "") or settings.github_client_id).strip(),
        "client_secret": (os.getenv("GITHUB_CLIENT_SECRET", "") or settings.github_client_secret).strip(),
        "redirect_uri": (os.getenv("GITHUB_REDIRECT_URI", "") or settings.github_redirect_uri).strip(),
    }


def is_github_oauth_configured() -> bool:
    cfg = get_github_oauth_config()
    return bool(cfg["client_id"] and cfg["client_secret"])


def build_github_authorize_url(state: str, redirect_uri: Optional[str] = None) -> str:
    cfg = get_github_oauth_config()
    if not cfg["client_id"] or not cfg["client_secret"]:
        raise HTTPException(
            status_code=503,
            detail="GitHub OAuth is not configured on this server. Set GITHUB_CLIENT_ID and GITHUB_CLIENT_SECRET.",
        )
    params = {
        "client_id": cfg["client_id"],
        "scope": "read:user user:email",
        "state": state,
    }
    cb = (redirect_uri or cfg["redirect_uri"]).strip()
    if cb:
        params["redirect_uri"] = cb
    return f"https://github.com/login/oauth/authorize?{urlencode(params)}"


async def exchange_github_code(code: str, redirect_uri: Optional[str] = None) -> Dict[str, Any]:
    cfg = get_github_oauth_config()
    if not cfg["client_id"] or not cfg["client_secret"]:
        raise HTTPException(
            status_code=503,
            detail="GitHub OAuth is not configured on this server.",
        )
    payload: Dict[str, str] = {
        "client_id": cfg["client_id"],
        "client_secret": cfg["client_secret"],
        "code": code,
    }
    cb = (redirect_uri or cfg["redirect_uri"]).strip()
    if cb:
        payload["redirect_uri"] = cb

    async with httpx.AsyncClient(timeout=15.0) as client:
        tok_resp = await client.post(
            "https://github.com/login/oauth/access_token",
            data=payload,
            headers={"Accept": "application/json"},
        )
        if tok_resp.status_code >= 400:
            raise HTTPException(status_code=502, detail="Failed to exchange GitHub OAuth code.")
        tok_data = tok_resp.json()
        access_token = tok_data.get("access_token")
        if not access_token:
            raise HTTPException(
                status_code=400,
                detail=tok_data.get("error_description") or "GitHub OAuth did not return an access token.",
            )
        headers = {
            "Authorization": f"Bearer {access_token}",
            "Accept": "application/vnd.github+json",
        }
        user_resp = await client.get("https://api.github.com/user", headers=headers)
        if user_resp.status_code >= 400:
            raise HTTPException(status_code=502, detail="Failed to fetch GitHub user profile.")
        gh_user = user_resp.json()
        email = (gh_user.get("email") or "").strip().lower()
        if not email:
            emails_resp = await client.get("https://api.github.com/user/emails", headers=headers)
            if emails_resp.status_code == 200:
                emails = emails_resp.json()
                primary = next((e for e in emails if e.get("primary") and e.get("verified")), None)
                any_verified = next((e for e in emails if e.get("verified")), None)
                picked = primary or any_verified or (emails[0] if emails else None)
                if picked:
                    email = (picked.get("email") or "").strip().lower()
        if not email:
            raise HTTPException(status_code=400, detail="GitHub account has no accessible email address.")
        return {
            "github_id": str(gh_user["id"]),
            "github_username": gh_user.get("login") or "",
            "email": email,
            "full_name": gh_user.get("name") or gh_user.get("login") or "GitHub Coder",
            "avatar_url": gh_user.get("avatar_url") or "",
        }


def ensure_user_profile_and_progress(db: Session, user: UserModel) -> UserProfileModel:
    profile = db.query(UserProfileModel).filter(UserProfileModel.user_id == user.id).first()
    if not profile:
        profile = UserProfileModel(user_id=user.id)
        db.add(profile)
        db.flush()
    prog = db.query(UserProgressModel).filter(UserProgressModel.user_id == user.id).first()
    if not prog:
        prog = UserProgressModel(
            user_id=user.id,
            xp=40,
            streak_days=1,
            completed_concepts_json='["variables"]',
            completed_lessons_json="[]",
            achievements_json='["first_spark"]',
            quiz_results_json="{}",
            mistakes_json="[]",
            recent_topics_json="[]",
            last_position_json="{}",
        )
        db.add(prog)
        db.flush()
    return profile


def create_auth_session(
    db: Session,
    user: UserModel,
    platform: str = "web",
    device_label: str = "",
) -> Tuple[str, str, AuthSessionModel]:
    raw_access = generate_token(32)
    raw_refresh = generate_token(40)
    now = _utcnow()
    access_expires = now + timedelta(minutes=max(5, int(settings.access_token_minutes or 60)))
    refresh_expires = now + timedelta(days=max(1, int(settings.auth_session_days or 30)))
    sess = AuthSessionModel(
        token_hash=hash_token(raw_access),
        refresh_token_hash=hash_token(raw_refresh),
        user_id=user.id,
        platform=(platform or "web")[:32],
        device_label=(device_label or "")[:160],
        expires_at=access_expires,
        refresh_expires_at=refresh_expires,
    )
    db.add(sess)
    db.commit()
    return raw_access, raw_refresh, sess


def rotate_refresh_session(db: Session, raw_refresh: str) -> Tuple[str, str, UserModel]:
    if not raw_refresh or not raw_refresh.strip():
        raise HTTPException(status_code=401, detail="Refresh token is required.")
    rhash = hash_token(raw_refresh.strip())
    sess = db.query(AuthSessionModel).filter(AuthSessionModel.refresh_token_hash == rhash).first()
    if not sess:
        raise HTTPException(status_code=401, detail="Invalid refresh session.")
    if sess.revoked_at is not None:
        raise HTTPException(status_code=401, detail="Session was logged out or revoked.")
    rexp = _ensure_aware(sess.refresh_expires_at or sess.expires_at)
    if rexp and rexp < _utcnow():
        raise HTTPException(status_code=401, detail="Refresh session has expired. Please sign in again.")

    user = db.query(UserModel).filter(UserModel.id == sess.user_id).first()
    if not user:
        raise HTTPException(status_code=401, detail="Account no longer exists.")

    new_access = generate_token(32)
    new_refresh = generate_token(40)
    now = _utcnow()
    sess.token_hash = hash_token(new_access)
    sess.refresh_token_hash = hash_token(new_refresh)
    sess.expires_at = now + timedelta(minutes=max(5, int(settings.access_token_minutes or 60)))
    sess.refresh_expires_at = now + timedelta(days=max(1, int(settings.auth_session_days or 30)))
    db.commit()
    return new_access, new_refresh, user


def _is_https_request(request: Optional[Request]) -> bool:
    if request is None:
        return False
    proto = (request.headers.get("x-forwarded-proto") or request.url.scheme or "").lower()
    return proto == "https"


def set_refresh_cookie(response: Response, raw_refresh: str, request: Optional[Request] = None) -> None:
    max_age = max(1, int(settings.auth_session_days or 30)) * 86400
    response.set_cookie(
        key=REFRESH_COOKIE_NAME,
        value=raw_refresh,
        httponly=True,
        samesite="lax",
        secure=_is_https_request(request),
        max_age=max_age,
        path="/api/auth",
    )


def clear_refresh_cookie(response: Response, request: Optional[Request] = None) -> None:
    response.delete_cookie(
        key=REFRESH_COOKIE_NAME,
        httponly=True,
        samesite="lax",
        secure=_is_https_request(request),
        path="/api/auth",
    )


def resolve_user_from_bearer(db: Session, authorization: Optional[str]) -> Optional[UserModel]:
    if not authorization or not authorization.lower().startswith("bearer "):
        return None
    raw_token = authorization.split(" ", 1)[1].strip()
    if not raw_token:
        return None
    tok_hash = hash_token(raw_token)
    sess = (
        db.query(AuthSessionModel)
        .filter(AuthSessionModel.token_hash == tok_hash, AuthSessionModel.revoked_at.is_(None))
        .first()
    )
    if not sess:
        return None
    exp = _ensure_aware(sess.expires_at)
    if exp and exp < _utcnow():
        return None
    return db.query(UserModel).filter(UserModel.id == sess.user_id).first()


def require_user_from_bearer(db: Session, authorization: Optional[str]) -> UserModel:
    user = resolve_user_from_bearer(db, authorization)
    if not user:
        raise HTTPException(status_code=401, detail="Authentication required. Please sign in.")
    return user


def serialize_user_and_profile(db: Session, user: UserModel) -> Dict[str, Any]:
    profile = ensure_user_profile_and_progress(db, user)
    return {
        "id": user.id,
        "email": user.email,
        "fullName": user.full_name,
        "avatarUrl": user.avatar_url or "",
        "emailVerified": bool(user.email_verified),
        "githubUsername": user.github_username,
        "createdAt": user.created_at.isoformat() if user.created_at else None,
        "profile": {
            "bio": profile.bio or "",
            "education": profile.education or "",
            "skills": json.loads(profile.skills_json or "[]"),
            "experienceLevel": profile.experience_level or "beginner",
            "experienceSummary": profile.experience_summary or "",
            "careerInterests": json.loads(profile.career_interests_json or "[]"),
            "preferredLanguages": json.loads(profile.preferred_languages_json or '["python"]'),
            "themeId": profile.theme_id or "light",
            "mayuraConfig": json.loads(
                profile.mayura_config_json
                or '{"accessory":"none","effect":"none","background":"default","unlocked":["none"]}'
            ),
            "notificationPrefs": json.loads(
                profile.notification_prefs_json
                or '{"reminders":true,"achievements":true,"interviews":true,"battles":true,"browserPush":false}'
            ),
            "privacySettings": json.loads(
                profile.privacy_settings_json
                or '{"micTranscriptConsent":false,"publicLeaderboard":true,"saveHistory":true}'
            ),
        },
    }


def claim_guest_data_for_user(db: Session, user: UserModel, session_id: str) -> None:
    """Attach unowned guest session records to a newly authenticated user without overwriting existing data."""
    if not session_id or session_id == "default-session":
        return
    for model in (
        LearningSessionModel,
        BookmarkModel,
        NoteModel,
        ConversationModel,
        ChallengeSessionModel,
        CodeProgramModel,
        CodeRevisionModel,
        RoadmapProgressModel,
        InterviewSessionModel,
        InterviewTurnModel,
        InterviewReportModel,
        ReviewFeedbackModel,
        NotificationModel,
        OfflineSyncRecordModel,
    ):
        db.query(model).filter(model.session_id == session_id, model.user_id.is_(None)).update(
            {"user_id": user.id}, synchronize_session=False
        )
    db.commit()
