from __future__ import annotations

from datetime import datetime, timedelta, timezone
import json
import secrets
import time
import uuid
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Cookie, Depends, Header, HTTPException, Request, Response
from pydantic import BaseModel, Field
from sqlalchemy import or_
from sqlalchemy.orm import Session

from ..core.database import (
    AuthSessionModel,
    BookmarkModel,
    CodeProgramModel,
    ConversationModel,
    InterviewReportModel,
    InterviewSessionModel,
    NoteModel,
    NotificationModel,
    OfflineSyncRecordModel,
    ReviewFeedbackModel,
    RoadmapProgressModel,
    UserModel,
    UserProfileModel,
    create_sqlite_backup,
    get_db,
)
from ..services.achievements_service import (
    build_achievements_payload,
    create_notification,
    get_or_create_progress,
)
from ..services.auth_service import (
    REFRESH_COOKIE_NAME,
    build_github_authorize_url,
    check_auth_rate_limit,
    claim_guest_data_for_user,
    clear_failed_auth,
    clear_refresh_cookie,
    create_auth_session,
    ensure_user_profile_and_progress,
    exchange_github_code,
    generate_token,
    hash_password,
    hash_token,
    is_github_oauth_configured,
    is_smtp_configured,
    needs_password_rehash,
    record_failed_auth,
    require_user_from_bearer,
    rotate_refresh_session,
    send_smtp_email,
    serialize_user_and_profile,
    set_refresh_cookie,
    validate_password_strength,
    verify_password,
)

router = APIRouter(prefix="/api", tags=["auth-and-dashboard"])

ALLOWED_THEMES = {"light", "dark", "monokai", "dracula", "nord", "solarized", "oceanic"}


class RegisterRequest(BaseModel):
    email: str = Field(..., min_length=4, max_length=254)
    password: str = Field(..., min_length=8, max_length=128)
    confirmPassword: Optional[str] = Field(default=None, max_length=128)
    fullName: str = Field(..., min_length=1, max_length=120)
    platform: str = Field(default="web", max_length=32)
    deviceLabel: str = Field(default="", max_length=160)


class LoginRequest(BaseModel):
    email: str = Field(..., min_length=4, max_length=254)
    password: str = Field(..., min_length=1, max_length=128)
    platform: str = Field(default="web", max_length=32)
    deviceLabel: str = Field(default="", max_length=160)


class RefreshRequest(BaseModel):
    refreshToken: Optional[str] = Field(default=None, max_length=300)


class VerifyEmailConfirmRequest(BaseModel):
    token: str = Field(..., min_length=8, max_length=200)


class ForgotPasswordRequest(BaseModel):
    email: str = Field(..., min_length=4, max_length=254)


class ResetPasswordRequest(BaseModel):
    # Six-digit email codes are the current format; the wider upper bound keeps
    # older long tokens syntactically acceptable (they will simply fail lookup).
    token: str = Field(..., min_length=6, max_length=200)
    newPassword: str = Field(..., min_length=8, max_length=128)


class ChangePasswordRequest(BaseModel):
    currentPassword: str = Field(..., min_length=1, max_length=128)
    newPassword: str = Field(..., min_length=8, max_length=128)


class GitHubExchangeRequest(BaseModel):
    code: str = Field(..., min_length=4, max_length=300)
    redirectUri: Optional[str] = None
    platform: str = Field(default="web", max_length=32)
    deviceLabel: str = Field(default="", max_length=160)


class ProfileUpdateRequest(BaseModel):
    fullName: Optional[str] = Field(default=None, min_length=1, max_length=120)
    avatarUrl: Optional[str] = Field(default=None, max_length=2000)
    bio: Optional[str] = Field(default=None, max_length=1200)
    education: Optional[str] = Field(default=None, max_length=240)
    skills: Optional[List[str]] = None
    experienceLevel: Optional[str] = Field(default=None, max_length=40)
    experienceSummary: Optional[str] = Field(default=None, max_length=2000)
    careerInterests: Optional[List[str]] = None
    preferredLanguages: Optional[List[str]] = None
    notificationPrefs: Optional[Dict[str, Any]] = None
    privacySettings: Optional[Dict[str, Any]] = None


class ThemeUpdateRequest(BaseModel):
    themeId: str = Field(..., min_length=2, max_length=32)


class MayuraUpdateRequest(BaseModel):
    accessory: Optional[str] = None
    effect: Optional[str] = None
    background: Optional[str] = None


def _resolve_sid(x_session_id: Optional[str]) -> str:
    if x_session_id and x_session_id.strip():
        clean = "".join(ch for ch in x_session_id.strip() if ch.isalnum() or ch in "-_")
        if clean:
            return clean[:120]
    return "default-session"


@router.get("/auth/config")
def get_auth_config():
    return {
        "githubOAuthConfigured": is_github_oauth_configured(),
        "emailDeliveryConfigured": is_smtp_configured(),
        "requiredEnvForGitHub": ["GITHUB_CLIENT_ID", "GITHUB_CLIENT_SECRET", "GITHUB_REDIRECT_URI"],
        "requiredEnvForEmail": ["SMTP_HOST", "SMTP_PORT", "SMTP_USER", "SMTP_PASSWORD", "SMTP_FROM_EMAIL"],
        "supportedThemes": sorted(ALLOWED_THEMES),
    }


@router.post("/auth/register")
def register_user(
    req: RegisterRequest,
    request: Request,
    response: Response,
    x_session_id: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    email = req.email.strip().lower()
    if "@" not in email or "." not in email.split("@")[-1]:
        raise HTTPException(status_code=400, detail="Please provide a valid email address.")
    if req.confirmPassword is not None and req.confirmPassword != req.password:
        raise HTTPException(status_code=400, detail="Password confirmation does not match.")
    validate_password_strength(req.password)

    existing = db.query(UserModel).filter(UserModel.email == email).first()
    if existing:
        raise HTTPException(
            status_code=409,
            detail="An account with this email already exists. Please sign in, or use 'Reset Password' if you forgot your password.",
        )

    raw_verify_tok = generate_token(24)
    uid = f"usr_{uuid.uuid4().hex[:12]}"
    user = UserModel(
        id=uid,
        email=email,
        password_hash=hash_password(req.password),
        full_name=req.fullName.strip(),
        email_verified=False,
        verification_token_hash=hash_token(raw_verify_tok),
        verification_expires_at=datetime.now(timezone.utc) + timedelta(hours=24),
    )
    db.add(user)
    db.flush()
    ensure_user_profile_and_progress(db, user)

    sid = _resolve_sid(x_session_id)
    claim_guest_data_for_user(db, user, sid)
    create_notification(
        db,
        user.id,
        sid,
        "account",
        "Welcome to Gamer's Coding!",
        "Your account was created successfully. Sign in to start learning.",
        link_view="dashboard",
    )
    db.commit()

    email_sent = False
    email_notice = "Account created. Email verification is optional and SMTP is not configured on this server."
    if is_smtp_configured():
        ok, msg = send_smtp_email(
            email,
            "Verify your Gamer's Coding email",
            f"Hi {user.full_name},\n\nUse this verification token in Gamer's Coding: {raw_verify_tok}\n",
        )
        email_sent = ok
        email_notice = f"Account created. {msg}" if ok else f"Account created, but verification email could not be sent: {msg}"

    return {
        "registered": True,
        "requiresLogin": True,
        "email": email,
        "emailVerificationSent": email_sent,
        "emailVerificationNotice": email_notice,
        "message": "Account created successfully. Please sign in with your email and password.",
    }


@router.post("/auth/login")
def login_user(
    req: LoginRequest,
    request: Request,
    response: Response,
    x_session_id: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    email = req.email.strip().lower()
    ip = request.client.host if request.client else "local"
    rate_key = f"{email}|{ip}"
    check_auth_rate_limit(rate_key)

    user = db.query(UserModel).filter(UserModel.email == email).first()
    if not user or not verify_password(req.password, user.password_hash):
        record_failed_auth(rate_key)
        raise HTTPException(status_code=401, detail="Invalid email or password.")

    clear_failed_auth(rate_key)
    if needs_password_rehash(user.password_hash):
        user.password_hash = hash_password(req.password)
        db.commit()

    sid = _resolve_sid(x_session_id)
    claim_guest_data_for_user(db, user, sid)
    token, refresh_tok, _sess = create_auth_session(db, user, platform=req.platform, device_label=req.deviceLabel)
    set_refresh_cookie(response, refresh_tok, request)
    return {
        "token": token,
        "refreshToken": refresh_tok,
        "user": serialize_user_and_profile(db, user),
    }


@router.post("/auth/refresh")
def refresh_auth_session(
    request: Request,
    response: Response,
    req: Optional[RefreshRequest] = None,
    gc_refresh_token: Optional[str] = Cookie(default=None),
    db: Session = Depends(get_db),
):
    raw_refresh = (req.refreshToken if req and req.refreshToken else None) or gc_refresh_token
    if not raw_refresh:
        raise HTTPException(status_code=401, detail="No refresh token provided.")
    new_access, new_refresh, user = rotate_refresh_session(db, raw_refresh)
    set_refresh_cookie(response, new_refresh, request)
    return {
        "token": new_access,
        "refreshToken": new_refresh,
        "user": serialize_user_and_profile(db, user),
    }


@router.post("/auth/logout")
def logout_user(
    request: Request,
    response: Response,
    req: Optional[RefreshRequest] = None,
    authorization: Optional[str] = Header(default=None),
    gc_refresh_token: Optional[str] = Cookie(default=None),
    db: Session = Depends(get_db),
):
    revoked = False

    if authorization and authorization.lower().startswith("bearer "):
        raw_access = authorization.split(" ", 1)[1].strip()
        if raw_access:
            access_hash = hash_token(raw_access)
            session = (
                db.query(AuthSessionModel)
                .filter(AuthSessionModel.token_hash == access_hash)
                .first()
            )
            if session and session.revoked_at is None:
                session.revoked_at = datetime.now(timezone.utc)
                revoked = True

    raw_refresh = (
        req.refreshToken if req and req.refreshToken else None
    ) or gc_refresh_token

    if raw_refresh:
        refresh_hash = hash_token(raw_refresh)
        session = (
            db.query(AuthSessionModel)
            .filter(AuthSessionModel.refresh_token_hash == refresh_hash)
            .first()
        )
        if session and session.revoked_at is None:
            session.revoked_at = datetime.now(timezone.utc)
            revoked = True

    if revoked:
        db.commit()

    clear_refresh_cookie(response, request)
    return {"loggedOut": True}


@router.get("/auth/me")
def get_me(
    authorization: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    user = require_user_from_bearer(db, authorization)
    return {"user": serialize_user_and_profile(db, user)}


@router.get("/auth/sessions")
def list_active_sessions(
    authorization: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    user = require_user_from_bearer(db, authorization)
    current_hash = ""
    if authorization and authorization.lower().startswith("bearer "):
        current_hash = hash_token(authorization.split(" ", 1)[1].strip())
    rows = (
        db.query(AuthSessionModel)
        .filter(AuthSessionModel.user_id == user.id, AuthSessionModel.revoked_at.is_(None))
        .order_by(AuthSessionModel.created_at.desc())
        .all()
    )
    return {
        "sessions": [
            {
                "id": r.token_hash[:12],
                "platform": r.platform,
                "deviceLabel": r.device_label or r.platform.title(),
                "current": r.token_hash == current_hash,
                "createdAt": r.created_at.isoformat() if r.created_at else None,
                "expiresAt": r.expires_at.isoformat() if r.expires_at else None,
            }
            for r in rows
        ]
    }


@router.delete("/auth/sessions/{prefix}")
def revoke_session(
    prefix: str,
    authorization: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    user = require_user_from_bearer(db, authorization)
    rows = db.query(AuthSessionModel).filter(AuthSessionModel.user_id == user.id).all()
    for r in rows:
        if r.token_hash.startswith(prefix):
            r.revoked_at = datetime.now(timezone.utc)
    db.commit()
    return {"revoked": True}


@router.post("/auth/verify-email/request")
def request_email_verification(
    authorization: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    user = require_user_from_bearer(db, authorization)
    if user.email_verified:
        return {"alreadyVerified": True, "emailSent": False, "notice": "Email is already verified."}
    raw_tok = generate_token(24)
    user.verification_token_hash = hash_token(raw_tok)
    user.verification_expires_at = datetime.now(timezone.utc) + timedelta(hours=24)
    db.commit()
    if not is_smtp_configured():
        return {
            "alreadyVerified": False,
            "emailSent": False,
            "notice": "SMTP delivery is not configured (set SMTP_HOST, SMTP_USER, SMTP_PASSWORD). Cannot send verification email.",
        }
    ok, msg = send_smtp_email(
        user.email,
        "Verify your Gamer's Coding email",
        f"Hi {user.full_name},\n\nYour email verification token is: {raw_tok}\n",
    )
    return {"alreadyVerified": False, "emailSent": ok, "notice": msg}


@router.post("/auth/verify-email/confirm")
def confirm_email_verification(
    req: VerifyEmailConfirmRequest,
    db: Session = Depends(get_db),
):
    tok_hash = hash_token(req.token.strip())
    user = db.query(UserModel).filter(UserModel.verification_token_hash == tok_hash).first()
    if not user:
        raise HTTPException(status_code=400, detail="Invalid or expired verification token.")
    exp = user.verification_expires_at
    if exp and exp.tzinfo is None:
        exp = exp.replace(tzinfo=timezone.utc)
    if exp and exp < datetime.now(timezone.utc):
        raise HTTPException(status_code=400, detail="Verification token has expired.")
    user.email_verified = True
    user.verification_token_hash = None
    user.verification_expires_at = None
    db.commit()
    return {"verified": True, "email": user.email}


_RESET_ATTEMPTS: dict[str, list[float]] = {}


def _check_reset_rate_limit(email: str) -> None:
    now = time.time()
    key = email.lower().strip()
    bucket = _RESET_ATTEMPTS.setdefault(key, [])
    # keep last hour
    bucket[:] = [t for t in bucket if now - t < 3600]
    if len(bucket) >= 5:
        raise HTTPException(status_code=429, detail="Too many password reset requests. Please wait before trying again.")
    bucket.append(now)


@router.post("/auth/forgot-password")
def forgot_password(req: ForgotPasswordRequest, request: Request, db: Session = Depends(get_db)):
    email = req.email.strip().lower()
    ip = request.client.host if request.client else "local"
    check_auth_rate_limit(f"reset:{email}|{ip}")
    _check_reset_rate_limit(email)

    if not is_smtp_configured():
        return {
            "accepted": False,
            "emailSent": False,
            "notice": "Password reset email delivery is not configured on this server (SMTP_HOST, SMTP_USER, SMTP_PASSWORD). Please contact the administrator.",
        }

    user = db.query(UserModel).filter(UserModel.email == email).first()
    if user:
        raw_reset = f"{secrets.randbelow(1000000):06d}"
        user.reset_token_hash = hash_token(raw_reset)
        user.reset_expires_at = datetime.now(timezone.utc) + timedelta(minutes=15)
        db.commit()
        ok, msg = send_smtp_email(
            user.email,
            "Gamer's Coding Password Reset Code",
            (
                f"Hi {user.full_name},\n\n"
                f"Your Gamer's Coding password reset code is: {raw_reset}\n\n"
                "This code expires in 15 minutes. If you did not request this, you can ignore this message."
            ),
        )
        if not ok:
            # Clear the unusable code so we don't leave a dangling reset state.
            user.reset_token_hash = None
            user.reset_expires_at = None
            db.commit()
            return {
                "accepted": False,
                "emailSent": False,
                "notice": "We could not send the reset email right now. Please try again later.",
            }
    # Always same response shape/message to avoid account enumeration.
    return {
        "accepted": True,
        "emailSent": True,
        "notice": "If an account exists for that email, a password reset code has been sent. Check your inbox and spam folder.",
    }


_RESET_VERIFY_ATTEMPTS: dict[str, list[float]] = {}


def _check_reset_verify_attempts(keys: list[str]) -> None:
    now = time.time()
    for key in keys:
        bucket = _RESET_VERIFY_ATTEMPTS.setdefault(key, [])
        bucket[:] = [t for t in bucket if now - t < 900]  # 15 minute window
        if len(bucket) >= 5:
            raise HTTPException(
                status_code=429,
                detail="Too many incorrect reset codes. Request a new code and try again.",
            )


def _record_reset_verify_attempts(keys: list[str]) -> None:
    now = time.time()
    for key in keys:
        _RESET_VERIFY_ATTEMPTS.setdefault(key, []).append(now)


@router.post("/auth/reset-password")
def reset_password(req: ResetPasswordRequest, request: Request, db: Session = Depends(get_db)):
    tok_hash = hash_token(req.token.strip())
    ip = request.client.host if request.client else "local"
    attempt_keys = [f"code:{tok_hash}", f"ip:{ip}"]
    _check_reset_verify_attempts(attempt_keys)
    user = db.query(UserModel).filter(UserModel.reset_token_hash == tok_hash).first()
    if not user:
        _record_reset_verify_attempts(attempt_keys)
        raise HTTPException(status_code=400, detail="Invalid or expired password reset token.")
    exp = user.reset_expires_at
    if exp and exp.tzinfo is None:
        exp = exp.replace(tzinfo=timezone.utc)
    if exp and exp < datetime.now(timezone.utc):
        raise HTTPException(status_code=400, detail="Password reset token has expired.")
    validate_password_strength(req.newPassword)
    user.password_hash = hash_password(req.newPassword)
    user.reset_token_hash = None
    user.reset_expires_at = None
    # Revoke active sessions when password is reset
    db.query(AuthSessionModel).filter(AuthSessionModel.user_id == user.id, AuthSessionModel.revoked_at.is_(None)).update(
        {"revoked_at": datetime.now(timezone.utc)}, synchronize_session=False
    )
    db.commit()
    return {"reset": True}


@router.post("/auth/change-password")
def change_password(
    req: ChangePasswordRequest,
    authorization: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    user = require_user_from_bearer(db, authorization)
    if user.password_hash and not verify_password(req.currentPassword, user.password_hash):
        raise HTTPException(status_code=401, detail="Current password is incorrect.")
    validate_password_strength(req.newPassword)
    user.password_hash = hash_password(req.newPassword)
    user.updated_at = datetime.now(timezone.utc)
    # Revoke all other active sessions so stolen credentials are invalidated.
    # Keep the current session active so the user is not forced to log in again
    # immediately after a successful password change.
    if authorization and authorization.lower().startswith("bearer "):
        current_hash = hash_token(authorization.split(" ", 1)[1].strip())
        db.query(AuthSessionModel).filter(
            AuthSessionModel.user_id == user.id,
            AuthSessionModel.revoked_at.is_(None),
            AuthSessionModel.token_hash != current_hash,
        ).update({"revoked_at": datetime.now(timezone.utc)}, synchronize_session=False)
    db.commit()
    return {"changed": True}


@router.get("/auth/github/url")
def github_oauth_url(redirectUri: Optional[str] = None):
    state = generate_token(16)
    url = build_github_authorize_url(state=state, redirect_uri=redirectUri)
    return {"url": url, "state": state}


@router.post("/auth/github/exchange")
async def github_oauth_exchange(
    req: GitHubExchangeRequest,
    request: Request,
    response: Response,
    x_session_id: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    gh = await exchange_github_code(req.code, redirect_uri=req.redirectUri)
    user = (
        db.query(UserModel)
        .filter(or_(UserModel.github_id == gh["github_id"], UserModel.email == gh["email"]))
        .first()
    )
    if not user:
        user = UserModel(
            id=f"usr_{uuid.uuid4().hex[:12]}",
            email=gh["email"],
            full_name=gh["full_name"],
            avatar_url=gh["avatar_url"],
            email_verified=True,
            github_id=gh["github_id"],
            github_username=gh["github_username"],
        )
        db.add(user)
        db.flush()
    else:
        user.github_id = gh["github_id"]
        user.github_username = gh["github_username"]
        if not user.avatar_url and gh["avatar_url"]:
            user.avatar_url = gh["avatar_url"]
        user.email_verified = True
    ensure_user_profile_and_progress(db, user)
    sid = _resolve_sid(x_session_id)
    claim_guest_data_for_user(db, user, sid)
    token, refresh_tok, _ = create_auth_session(db, user, platform=req.platform, device_label=req.deviceLabel)
    set_refresh_cookie(response, refresh_tok, request)
    return {"token": token, "refreshToken": refresh_tok, "user": serialize_user_and_profile(db, user)}


@router.put("/profile")
def update_profile(
    req: ProfileUpdateRequest,
    authorization: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    user = require_user_from_bearer(db, authorization)
    profile = ensure_user_profile_and_progress(db, user)
    if req.fullName is not None:
        user.full_name = req.fullName.strip()
    if req.avatarUrl is not None:
        user.avatar_url = req.avatarUrl.strip()
    if req.bio is not None:
        profile.bio = req.bio
    if req.education is not None:
        profile.education = req.education
    if req.skills is not None:
        profile.skills_json = json.dumps([s.strip() for s in req.skills if s.strip()][:30])
    if req.experienceLevel is not None:
        profile.experience_level = req.experienceLevel
    if req.experienceSummary is not None:
        profile.experience_summary = req.experienceSummary
    if req.careerInterests is not None:
        profile.career_interests_json = json.dumps([s.strip() for s in req.careerInterests if s.strip()][:20])
    if req.preferredLanguages is not None:
        profile.preferred_languages_json = json.dumps([s.strip() for s in req.preferredLanguages if s.strip()][:15])
    if req.notificationPrefs is not None:
        cur = json.loads(profile.notification_prefs_json or "{}")
        cur.update(req.notificationPrefs)
        profile.notification_prefs_json = json.dumps(cur)
    if req.privacySettings is not None:
        cur = json.loads(profile.privacy_settings_json or "{}")
        cur.update(req.privacySettings)
        profile.privacy_settings_json = json.dumps(cur)
    user.updated_at = datetime.now(timezone.utc)
    profile.updated_at = datetime.now(timezone.utc)
    db.commit()
    return {"user": serialize_user_and_profile(db, user)}


@router.put("/profile/theme")
def update_theme(
    req: ThemeUpdateRequest,
    authorization: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    tid = req.themeId.strip().lower()
    if tid not in ALLOWED_THEMES:
        raise HTTPException(status_code=400, detail=f"Unsupported theme '{req.themeId}'.")
    user = require_user_from_bearer(db, authorization)
    profile = ensure_user_profile_and_progress(db, user)
    profile.theme_id = tid
    profile.updated_at = datetime.now(timezone.utc)
    db.commit()
    return {"themeId": tid, "synced": True}


@router.put("/profile/mayura")
def update_mayura_customization(
    req: MayuraUpdateRequest,
    authorization: Optional[str] = Header(default=None),
    x_session_id: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    user = require_user_from_bearer(db, authorization)
    sid = _resolve_sid(x_session_id)
    ach = build_achievements_payload(db, user.id, sid)
    unlocked = set(ach["unlockedMayuraItems"])

    cfg: Dict[str, Any] = {
        "accessory": "none",
        "effect": "none",
        "background": "default",
        "unlocked": sorted(unlocked),
    }
    profile = ensure_user_profile_and_progress(db, user)
    stored = json.loads(profile.mayura_config_json or "{}")
    cfg.update(stored)
    cfg["unlocked"] = sorted(unlocked)

    for key, val in (("accessory", req.accessory), ("effect", req.effect), ("background", req.background)):
        if val is not None:
            if val not in ("none", "default") and val not in unlocked:
                raise HTTPException(status_code=403, detail=f"Customization '{val}' is not unlocked yet.")
            cfg[key] = val

    profile.mayura_config_json = json.dumps(cfg)
    profile.updated_at = datetime.now(timezone.utc)
    db.commit()
    return {"mayuraConfig": cfg, "synced": True}


@router.post("/admin/backup")
def trigger_sqlite_backup(authorization: Optional[str] = Header(default=None), db: Session = Depends(get_db)):
    user = require_user_from_bearer(db, authorization)
    backup = create_sqlite_backup()
    return {
        "created": backup is not None,
        "filename": backup.name if backup else None,
        "authenticatedUser": True,
        "userId": user.id,
    }


@router.get("/dashboard")
def get_user_dashboard(
    authorization: Optional[str] = Header(default=None),
    x_session_id: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    user = require_user_from_bearer(db, authorization)
    sid = _resolve_sid(x_session_id)
    uid = user.id

    def owner_filter(model: Any):
        return model.user_id == uid

    prog = get_or_create_progress(db, uid)
    ach = build_achievements_payload(db, uid, sid)
    roadmaps = db.query(RoadmapProgressModel).filter(owner_filter(RoadmapProgressModel)).all()
    programs = db.query(CodeProgramModel).filter(owner_filter(CodeProgramModel)).order_by(CodeProgramModel.updated_at.desc()).limit(15).all()
    notes_count = db.query(NoteModel).filter(NoteModel.user_id == uid).count()
    bookmarks_count = db.query(BookmarkModel).filter(BookmarkModel.user_id == uid).count()
    chats_count = db.query(ConversationModel).filter(owner_filter(ConversationModel)).count()
    interviews = db.query(InterviewSessionModel).filter(owner_filter(InterviewSessionModel)).order_by(InterviewSessionModel.updated_at.desc()).limit(10).all()
    reports = db.query(InterviewReportModel).filter(owner_filter(InterviewReportModel)).order_by(InterviewReportModel.created_at.desc()).limit(10).all()
    unread_notifs = db.query(NotificationModel).filter(owner_filter(NotificationModel), NotificationModel.is_read.is_(False)).count()
    offline_count = db.query(OfflineSyncRecordModel).filter(owner_filter(OfflineSyncRecordModel)).count()

    return {
        "authenticated": True,
        "user": serialize_user_and_profile(db, user),
        "progress": {
            "xp": prog.xp or 0,
            "streakDays": prog.streak_days or 1,
            "completedLessons": json.loads(prog.completed_lessons_json or "[]"),
            "completedConcepts": json.loads(prog.completed_concepts_json or "[]"),
            "quizzesPassed": prog.quizzes_passed or 0,
            "tracesRun": prog.traces_run or 0,
            "questionsAnalyzed": prog.questions_analyzed or 0,
            "lastPosition": json.loads(prog.last_position_json or "{}"),
        },
        "roadmaps": [
            {
                "roadmapId": r.roadmap_id,
                "completedLessons": json.loads(r.completed_lessons_json or "[]"),
                "lastLessonId": r.last_lesson_id,
                "progressPercent": r.progress_percent or 0,
                "updatedAt": r.updated_at.isoformat() if r.updated_at else None,
            }
            for r in roadmaps
        ],
        "savedPrograms": [
            {
                "id": p.id,
                "title": p.title,
                "language": p.language,
                "updatedAt": p.updated_at.isoformat() if p.updated_at else None,
            }
            for p in programs
        ],
        "counts": {
            "notes": notes_count,
            "bookmarks": bookmarks_count,
            "chats": chats_count,
            "interviews": len(interviews),
            "reports": len(reports),
            "unreadNotifications": unread_notifs,
            "offlineSyncEvents": offline_count,
        },
        "achievements": ach,
        "recentReports": [
            {
                "id": rep.id,
                "interviewId": rep.interview_id,
                "role": rep.role,
                "overallScore": rep.overall_score,
                "passed": bool(rep.passed),
                "createdAt": rep.created_at.isoformat() if rep.created_at else None,
            }
            for rep in reports
        ],
    }
