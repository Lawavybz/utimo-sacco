from datetime import datetime, timedelta
import secrets

from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.otp_sender import mask_email, send_otp_email
from app.core.security import create_access_token, hash_secret, verify_secret
from app.db.session import get_db
from models import AuthChallenge, Member, User

from .common import (
    MemberLoginRequest,
    ResendOtpRequest,
    VerifyOtpRequest,
    create_db_session,
    get_user_roles,
    mask_phone,
)

router = APIRouter()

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
def verify_member_otp(body: VerifyOtpRequest, request: Request, db: Session = Depends(get_db)):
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
    session_row = create_db_session(db, user.user_id, request)
    db.commit()

    roles = get_user_roles(db, user.user_id)
    token = create_access_token(
        subject=str(user.user_id),
        extra_claims={
            "user_type": user.user_type,
            "member_number": member.member_number if member else None,
            "roles": roles,
            "sid": session_row.auth_session_id,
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


