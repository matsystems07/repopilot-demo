import os
import secrets
from datetime import datetime, timedelta, timezone

import httpx
from cryptography.fernet import Fernet
from fastapi import APIRouter, Cookie, Depends, HTTPException, Request, Response
from fastapi.responses import RedirectResponse
from sqlalchemy.orm import Session

from .models import GitHubUser, OAuthState, UserSession

router = APIRouter(prefix="/api", tags=["auth"])

CLIENT_ID = os.environ["GITHUB_OAUTH_CLIENT_ID"]
CLIENT_SECRET = os.environ["GITHUB_OAUTH_CLIENT_SECRET"]
def _env(key: str, default: str) -> str:
    return os.environ.get(key, default).rstrip("/")

CALLBACK_URL = _env(
    "GITHUB_OAUTH_CALLBACK_URL",
    "https://repopilot-demo-4bcq.onrender.com/api/auth/github/callback",
)
FRONTEND_URL = _env(
    "FRONTEND_URL",
    "https://repopilot-demo-4bcq.onrender.com",
)
COOKIE_NAME = "repopilot_session"
FERNET = Fernet(os.environ["TOKEN_ENC_KEY"].encode())


def utcnow():
    return datetime.now(timezone.utc)


def encrypt_token(token: str | None) -> str | None:
    if not token:
        return None
    return FERNET.encrypt(token.encode()).decode()


def decrypt_token(blob: str | None) -> str | None:
    if not blob:
        return None
    return FERNET.decrypt(blob.encode()).decode()


def get_db():
    raise NotImplementedError("Wire SessionLocal dependency in api/main.py")


def get_active_session(
    db: Session,
    cookie_session_id: str | None,
) -> UserSession | None:
    if not cookie_session_id:
        return None
    sess = db.query(UserSession).filter(UserSession.id == cookie_session_id).first()
    if not sess or bool(sess.revoked):
        return None
    if sess.expires_at is not None and sess.expires_at <= utcnow():
        return None
    return sess


@router.get("/auth/github/start")
def github_auth_start(db: Session = Depends(get_db)):
    state = secrets.token_urlsafe(32)
    db.add(
        OAuthState(
            state=state,
            expires_at=utcnow() + timedelta(minutes=10),
            used=False,
        )
    )
    db.commit()

    authorize_url = (
        "https://github.com/login/oauth/authorize"
        f"?client_id={CLIENT_ID}"
        f"&redirect_uri={CALLBACK_URL}"
        "&scope=repo"
        f"&state={state}"
    )
    return RedirectResponse(authorize_url)


@router.get("/auth/github/callback")
def github_auth_callback(
    code: str,
    state: str,
    request: Request,
    db: Session = Depends(get_db),
):
    st = db.query(OAuthState).filter(OAuthState.state == state).first()
    if (
        not st
        or bool(st.used)
        or st.used_at is not None
        or (st.expires_at is not None and st.expires_at <= utcnow())
    ):
        raise HTTPException(status_code=400, detail="Invalid or expired OAuth state")
    now = utcnow()
    st.used = True
    st.used_at = now

    with httpx.Client(timeout=15) as client:
        token_resp = client.post(
            "https://github.com/login/oauth/access_token",
            headers={"Accept": "application/json"},
            data={
                "client_id": CLIENT_ID,
                "client_secret": CLIENT_SECRET,
                "code": code,
                "redirect_uri": CALLBACK_URL,
            },
        )
        token_data = token_resp.json()
        access_token = token_data.get("access_token")
        if not access_token:
            raise HTTPException(
                status_code=400,
                detail={
                    "message": "OAuth token exchange failed",
                    "github_error": token_data.get("error"),
                    "github_error_description": token_data.get("error_description"),
                },
            )

        expires_in = token_data.get("expires_in")
        token_expires_at = (
            now + timedelta(seconds=int(expires_in)) if expires_in else None
        )

        user_resp = client.get(
            "https://api.github.com/user",
            headers={
                "Authorization": f"Bearer {access_token}",
                "Accept": "application/vnd.github+json",
            },
        )
        user_resp.raise_for_status()
        gh_user = user_resp.json()

    github_user_id = str(gh_user["id"])
    encrypted_access = encrypt_token(access_token)

    user = db.query(GitHubUser).filter(GitHubUser.github_user_id == github_user_id).first()
    if not user:
        user = GitHubUser(
            github_user_id=github_user_id,
            login=gh_user["login"],
            name=gh_user.get("name"),
            email=gh_user.get("email"),
            avatar_url=gh_user.get("avatar_url"),
            encrypted_token=encrypted_access,
            token_expires_at=token_expires_at,
        )
        db.add(user)
        db.flush()
    else:
        user.login = gh_user["login"]
        user.name = gh_user.get("name")
        user.email = gh_user.get("email")
        user.avatar_url = gh_user.get("avatar_url")
        user.encrypted_token = encrypted_access
        user.token_expires_at = token_expires_at

    session = UserSession(
        id=secrets.token_urlsafe(32),
        user_id=user.id,
        github_user_id=github_user_id,
        encrypted_token=encrypted_access,
        expires_at=now + timedelta(days=30),
        revoked=False,
    )
    db.add(session)
    db.commit()

    response = RedirectResponse(url=FRONTEND_URL, status_code=302)
    response.set_cookie(
        key=COOKIE_NAME,
        value=session.id,
        httponly=True,
        samesite="lax",
        secure=os.environ.get("COOKIE_SECURE", "false").lower() == "true",
        max_age=60 * 60 * 24 * 30,
        path="/",
    )
    return response


@router.get("/session")
def read_session(
    db: Session = Depends(get_db),
    repopilot_session: str | None = Cookie(default=None),
):
    sess = get_active_session(db, repopilot_session)
    if not sess:
        return {"authenticated": False, "user": None}

    gh_user = sess.user
    if gh_user is None:
        gh_user = (
            db.query(GitHubUser)
            .filter(GitHubUser.github_user_id == str(sess.github_user_id))
            .first()
        )

    return {
        "authenticated": True,
        "session_id": sess.id,
        "token_expires_at": gh_user.token_expires_at if gh_user else None,
        "user": {
            "id": gh_user.github_user_id if gh_user else str(sess.github_user_id),
            "login": gh_user.login if gh_user else None,
            "avatar_url": gh_user.avatar_url if gh_user else None,
        },
    }


@router.get("/sessions")
def list_sessions(
    db: Session = Depends(get_db),
    repopilot_session: str | None = Cookie(default=None),
):
    sess = get_active_session(db, repopilot_session)
    if not sess:
        raise HTTPException(status_code=401, detail="Not authenticated")

    rows = (
        db.query(UserSession)
        .filter(UserSession.github_user_id == str(sess.github_user_id))
        .order_by(UserSession.created_at.desc())
        .all()
    )
    return {
        "sessions": [
            {
                "id": r.id,
                "is_current": r.id == sess.id,
                "created_at": r.created_at,
                "expires_at": r.expires_at,
                "revoked": bool(r.revoked),
            }
            for r in rows
        ]
    }


@router.delete("/sessions/{session_id}")
def revoke_session(
    session_id: str,
    response: Response,
    db: Session = Depends(get_db),
    repopilot_session: str | None = Cookie(default=None),
):
    current = get_active_session(db, repopilot_session)
    if not current:
        raise HTTPException(status_code=401, detail="Not authenticated")

    target = (
        db.query(UserSession)
        .filter(
            UserSession.id == session_id,
            UserSession.github_user_id == str(current.github_user_id),
        )
        .first()
    )
    if not target:
        raise HTTPException(status_code=404, detail="Session not found")

    target.revoked = True
    db.commit()
    if target.id == current.id:
        response.delete_cookie(COOKIE_NAME, path="/")
    return {"revoked": True, "id": session_id}


@router.post("/auth/logout")
def logout(
    response: Response,
    db: Session = Depends(get_db),
    repopilot_session: str | None = Cookie(default=None),
):
    current = get_active_session(db, repopilot_session)
    if current:
        current.revoked = True
        db.commit()
    response.delete_cookie(COOKIE_NAME, path="/")
    return {"logged_out": True}


def get_valid_github_token(db: Session, sess: UserSession) -> str:
    blob = sess.encrypted_token
    if not blob and sess.user is not None:
        blob = sess.user.encrypted_token
    if not blob:
        gh_user = (
            db.query(GitHubUser)
            .filter(GitHubUser.github_user_id == str(sess.github_user_id))
            .first()
        )
        blob = gh_user.encrypted_token if gh_user else None

    token = decrypt_token(blob)
    if not token:
        raise HTTPException(status_code=401, detail="Missing GitHub token")
    return token