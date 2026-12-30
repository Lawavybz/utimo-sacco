from datetime import datetime, timedelta
import hashlib
import ipaddress
import secrets

from fastapi import Depends, HTTPException, Request, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.security import decode_access_token
from app.db.session import get_db
from models import AuthSession, Role, User, UserRole

bearer_scheme = HTTPBearer(auto_error=False)

ROLE_REDIRECT_MAP = {
    "ADMINISTRATOR": "/admin",
    "CREDIT_OFFICER": "/officer",
    "CREDIT_COMMITTEE": "/committee",
    "ACCOUNTANT": "/finance",
    "MEMBER": "/member",
}


# ---------- Request Schemas ----------
class StaffLoginRequest(BaseModel):
    email: str = Field(..., examples=["b.njeri@utimosacco.co.ke"])
    password: str = Field(..., min_length=4, examples=["Admin@1234"])


class MemberLoginRequest(BaseModel):
    member_number: str = Field(..., examples=["UTM-01042"])
    pin: str = Field(..., min_length=4, max_length=4, examples=["1234"])


class VerifyOtpRequest(BaseModel):
    challenge_id: int
    otp_code: str = Field(..., min_length=5, max_length=5)


class ResendOtpRequest(BaseModel):
    challenge_id: int


class StaffFirstLoginChangeRequest(BaseModel):
    activation_token: str
    new_password: str = Field(..., min_length=8)
    confirm_password: str = Field(..., min_length=8)


# ---------- Helpers ----------
def get_user_roles(db: Session, user_id: int) -> list[str]:
    rows = (
        db.query(Role.role_code)
        .join(UserRole, UserRole.role_id == Role.role_id)
        .filter(UserRole.user_id == user_id, Role.is_active.is_(True))
        .all()
    )
    return [row[0] for row in rows]


def mask_phone(phone: str | None) -> str:
    if not phone or len(phone) < 7:
        return "+254••••••"
    return f"{phone[:4]}••••••{phone[-3:]}"


def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> User:
    if not credentials or credentials.scheme.lower() != "bearer":
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Missing or invalid authentication token.",
        )
    try:
        payload = decode_access_token(credentials.credentials)
        user_id = int(payload.get("sub", 0))
        session_id = payload.get("sid")
    except Exception:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Session expired or invalid token. Please sign in again.",
        )

    if session_id is not None:
        session_row = (
            db.query(AuthSession)
            .filter(
                AuthSession.auth_session_id == int(session_id),
                AuthSession.user_id == user_id,
            )
            .first()
        )
        if (
            not session_row
            or session_row.revoked_at is not None
            or session_row.expires_at < datetime.utcnow()
        ):
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Your session has ended. Please sign in again.",
            )

    user = db.query(User).filter(User.user_id == user_id).first()
    if not user or user.account_status != "ACTIVE":
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="User account is inactive or no longer exists.",
        )
    return user


SESSION_EXPIRE_MINUTES = 60


def create_db_session(db: Session, user_id: int, request: Request) -> AuthSession:
    raw_token = secrets.token_urlsafe(32)
    token_hash = hashlib.sha256(raw_token.encode("utf-8")).digest()

    ip_bytes = None
    if request.client and request.client.host:
        try:
            ip_bytes = ipaddress.ip_address(request.client.host).packed
        except ValueError:
            ip_bytes = None

    user_agent = (request.headers.get("user-agent") or "")[:500] or None

    session_row = AuthSession(
        user_id=user_id,
        refresh_token_hash=token_hash,
        expires_at=datetime.utcnow() + timedelta(minutes=SESSION_EXPIRE_MINUTES),
        ip_address=ip_bytes,
        user_agent=user_agent,
    )
    db.add(session_row)
    db.flush()  # populates session_row.auth_session_id
    return session_row


