from datetime import datetime, timedelta
import secrets

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.otp_sender import mask_email, send_otp_email
from app.core.security import (
    create_access_token,
    decode_access_token,
    hash_secret,
    verify_secret,
)
from app.db.session import get_db
from models import AuthChallenge, Member, Role, User, UserRole
import hashlib
import ipaddress
from fastapi import Request
from models import AuthChallenge, AuthSession, Member, Role, User, UserRole


router = APIRouter(prefix="/api/auth", tags=["Authentication"])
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


# ---------- Endpoints ----------
@router.post("/staff/login")
def staff_login(body: StaffLoginRequest, db: Session = Depends(get_db)):
    user = (
        db.query(User)
        .filter(User.email == body.email.strip().lower(), User.user_type == "STAFF")
        .first()
    )
    if not user or not verify_secret(body.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid work email or password.",
        )

    if user.account_status == "INVITED":
        activation_token = create_access_token(
            subject=str(user.user_id),
            extra_claims={
                "user_type": user.user_type,
                "purpose": "FIRST_LOGIN_PASSWORD_CHANGE",
            },
        )
        return {
            "password_change_required": True,
            "activation_token": activation_token,
            "user": {
                "user_id": user.user_id,
                "staff_number": user.staff_number,
                "display_name": user.display_name,
                "email": user.email,
                "staff_title": user.staff_title,
            },
        }

    if user.account_status != "ACTIVE":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=f"Account is currently {user.account_status.lower()}. Contact an administrator.",
        )

    roles = get_user_roles(db, user.user_id)
    primary_role = roles[0] if roles else "STAFF"
    redirect_path = ROLE_REDIRECT_MAP.get(primary_role, "/admin")

    user.last_login_at = datetime.utcnow()
    db.commit()

    token = create_access_token(
        subject=str(user.user_id),
        extra_claims={"user_type": user.user_type, "roles": roles},
    )

    return {
        "access_token": token,
        "token_type": "bearer",
        "redirect_path": redirect_path,
        "user": {
            "user_id": user.user_id,
            "staff_number": user.staff_number,
            "display_name": user.display_name,
            "email": user.email,
            "staff_title": user.staff_title,
            "user_type": user.user_type,
            "roles": roles,
        },
    }


@router.post("/staff/first-login-password")
def staff_first_login_password(
    body: StaffFirstLoginChangeRequest,
    db: Session = Depends(get_db),
):
    try:
        payload = decode_access_token(body.activation_token)
        if (
            payload.get("purpose") != "FIRST_LOGIN_PASSWORD_CHANGE"
            or payload.get("user_type") != "STAFF"
        ):
            raise ValueError("Invalid token purpose.")
        user_id = int(payload.get("sub", 0))
    except Exception:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Activation session expired or invalid. Please sign in again with your temporary password.",
        )

    user = (
        db.query(User)
        .filter(User.user_id == user_id, User.user_type == "STAFF")
        .first()
    )
    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Staff account not found.",
        )

    if user.account_status != "INVITED":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="This account has already been activated. Please sign in normally.",
        )

    if body.new_password != body.confirm_password:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="New password and confirmation do not match.",
        )

    if not any(ch.isalpha() for ch in body.new_password) or not any(
        ch.isdigit() for ch in body.new_password
    ):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Password must be at least 8 characters and include both letters and numbers.",
        )

    if verify_secret(body.new_password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Please choose a different password from your temporary password.",
        )

    user.password_hash = hash_secret(body.new_password)
    user.account_status = "ACTIVE"
    user.last_login_at = datetime.utcnow()
    db.commit()

    roles = get_user_roles(db, user.user_id)
    primary_role = roles[0] if roles else "STAFF"
    redirect_path = ROLE_REDIRECT_MAP.get(primary_role, "/admin")

    token = create_access_token(
        subject=str(user.user_id),
        extra_claims={"user_type": user.user_type, "roles": roles},
    )

    return {
        "access_token": token,
        "token_type": "bearer",
        "redirect_path": redirect_path,
        "user": {
            "user_id": user.user_id,
            "staff_number": user.staff_number,
            "display_name": user.display_name,
            "email": user.email,
            "staff_title": user.staff_title,
            "user_type": user.user_type,
            "roles": roles,
        },
    }


@router.post("/member/login")
def member_login(body: MemberLoginRequest, db: Session = Depends(get_db)):
    member = (
        db.query(Member)
        .filter(Member.member_number == body.member_number.strip().upper())
        .first()
    )
    if not member or member.status != "ACTIVE":
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid Member ID or PIN.",
        )

    user = (
        db.query(User)
        .filter(User.member_id == member.member_id, User.user_type == "MEMBER")
        .first()
    )
    if not user or not verify_secret(body.pin, user.member_pin_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid Member ID or PIN.",
        )

    if user.account_status != "ACTIVE":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Your portal account is not active. Contact the SACCO office.",
        )

    otp_code = f"{secrets.randbelow(90000) + 10000}"  # random 5-digit code
    use_email = settings.OTP_PROVIDER.lower() == "email"

    if use_email:
        if not member.email:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="No email address is registered for this member. Contact the SACCO office.",
            )
        try:
            send_otp_email(member.email, otp_code)
        except Exception as exc:
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail=f"Could not send OTP email: {exc}",
            )

    challenge = AuthChallenge(
        user_id=user.user_id,
        purpose="LOGIN_OTP",
        delivery_channel="EMAIL" if use_email else "SMS",
        code_hash=hash_secret(otp_code),
        expires_at=datetime.utcnow() + timedelta(minutes=5),
    )
    db.add(challenge)
    db.commit()
    db.refresh(challenge)

    return {
        "challenge_id": challenge.challenge_id,
        "delivery_channel": challenge.delivery_channel,
        "masked_phone": mask_phone(member.phone_e164),
        "masked_target": (
            mask_email(member.email) if use_email else mask_phone(member.phone_e164)
        ),
        "expires_in_seconds": 300,
        "dev_otp_code": None if use_email else otp_code,
    }


@router.post("/member/verify-otp")
def verify_member_otp(body: VerifyOtpRequest, db: Session = Depends(get_db)):
    challenge = (
        db.query(AuthChallenge)
        .filter(
            AuthChallenge.challenge_id == body.challenge_id,
            AuthChallenge.purpose == "LOGIN_OTP",
        )
        .first()
    )
    if not challenge:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="OTP challenge not found. Please sign in again.",
        )

    if challenge.consumed_at is not None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="This OTP code has already been used. Please request a new one.",
        )

    if challenge.expires_at < datetime.utcnow():
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="This OTP code has expired. Please request a new one.",
        )

    if challenge.failed_attempts >= 5:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Too many failed attempts. Please sign in again.",
        )

    if not verify_secret(body.otp_code, challenge.code_hash):
        challenge.failed_attempts += 1
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect OTP code. Please try again.",
        )

    challenge.consumed_at = datetime.utcnow()
    user = db.query(User).filter(User.user_id == challenge.user_id).first()
    member = db.query(Member).filter(Member.member_id == user.member_id).first()
    user.last_login_at = datetime.utcnow()
    db.commit()

    roles = get_user_roles(db, user.user_id)
    token = create_access_token(
        subject=str(user.user_id),
        extra_claims={
            "user_type": user.user_type,
            "member_number": member.member_number if member else None,
            "roles": roles,
        },
    )

    return {
        "access_token": token,
        "token_type": "bearer",
        "redirect_path": "/member",
        "user": {
            "user_id": user.user_id,
            "member_number": member.member_number if member else None,
            "display_name": user.display_name,
            "phone_e164": user.phone_e164,
            "user_type": user.user_type,
            "roles": roles,
        },
    }


@router.post("/member/resend-otp")
def resend_member_otp(payload: ResendOtpRequest, db: Session = Depends(get_db)):
    old = (
        db.query(AuthChallenge)
        .filter(
            AuthChallenge.challenge_id == payload.challenge_id,
            AuthChallenge.purpose == "LOGIN_OTP",
        )
        .first()
    )
    if not old:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="OTP challenge not found.",
        )

    user = db.query(User).filter(User.user_id == old.user_id).first()
    member = (
        db.query(Member).filter(Member.member_id == user.member_id).first()
        if user and user.member_id
        else None
    )
    if not user or not member:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Member account not found.",
        )

    # Expire the previous OTP immediately
    old.expires_at = datetime.utcnow()

    otp_code = f"{secrets.randbelow(90000) + 10000}"
    use_email = settings.OTP_PROVIDER.lower() == "email"

    if use_email:
        if not member.email:
            db.commit()
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="No email address is registered for this member.",
            )
        try:
            send_otp_email(member.email, otp_code)
        except Exception as exc:
            db.commit()
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail=f"Could not resend OTP email: {exc}",
            )

    new_challenge = AuthChallenge(
        user_id=user.user_id,
        purpose="LOGIN_OTP",
        delivery_channel="EMAIL" if use_email else "SMS",
        code_hash=hash_secret(otp_code),
        expires_at=datetime.utcnow() + timedelta(minutes=5),
    )
    db.add(new_challenge)
    db.commit()
    db.refresh(new_challenge)

    return {
        "challenge_id": new_challenge.challenge_id,
        "delivery_channel": new_challenge.delivery_channel,
        "masked_phone": mask_phone(member.phone_e164),
        "masked_target": (
            mask_email(member.email) if use_email else mask_phone(member.phone_e164)
        ),
        "expires_in_seconds": 300,
        "dev_otp_code": None if use_email else otp_code,
    }


@router.get("/me")
def get_me(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    roles = get_user_roles(db, current_user.user_id)
    member_number = None
    if current_user.member_id:
        member = (
            db.query(Member.member_number)
            .filter(Member.member_id == current_user.member_id)
            .first()
        )
        member_number = member[0] if member else None

    return {
        "user_id": current_user.user_id,
        "display_name": current_user.display_name,
        "email": current_user.email,
        "staff_number": current_user.staff_number,
        "staff_title": current_user.staff_title,
        "member_number": member_number,
        "user_type": current_user.user_type,
        "roles": roles,
    }


@router.post("/logout")
def logout(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: Session = Depends(get_db),
):
    if credentials and credentials.scheme.lower() == "bearer":
        try:
            payload = decode_access_token(credentials.credentials)
            session_id = payload.get("sid")
            user_id = int(payload.get("sub", 0))
            if session_id is not None:
                session_row = (
                    db.query(AuthSession)
                    .filter(
                        AuthSession.auth_session_id == int(session_id),
                        AuthSession.user_id == user_id,
                    )
                    .first()
                )
                if session_row and session_row.revoked_at is None:
                    session_row.revoked_at = datetime.utcnow()
                    db.commit()
        except Exception:
            # Token already expired/invalid — still return OK so client clears local state
            pass

    return {"message": "Logged out successfully."}
