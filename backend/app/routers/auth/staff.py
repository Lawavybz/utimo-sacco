from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy.orm import Session

from app.core.security import (
    create_access_token,
    decode_access_token,
    hash_secret,
    verify_secret,
)
from app.db.session import get_db
from models import User

from .common import (
    ROLE_REDIRECT_MAP,
    StaffFirstLoginChangeRequest,
    StaffLoginRequest,
    create_db_session,
    get_user_roles,
)

router = APIRouter()


@router.post("/staff/login")
def staff_login(
    body: StaffLoginRequest, request: Request, db: Session = Depends(get_db)
):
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
    session_row = create_db_session(db, user.user_id, request)
    db.commit()

    token = create_access_token(
        subject=str(user.user_id),
        extra_claims={
            "user_type": user.user_type,
            "roles": roles,
            "sid": session_row.auth_session_id,
        },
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
    request: Request,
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
    session_row = create_db_session(db, user.user_id, request)
    db.commit()

    roles = get_user_roles(db, user.user_id)
    primary_role = roles[0] if roles else "STAFF"
    redirect_path = ROLE_REDIRECT_MAP.get(primary_role, "/admin")

    token = create_access_token(
        subject=str(user.user_id),
        extra_claims={
            "user_type": user.user_type,
            "roles": roles,
            "sid": session_row.auth_session_id,
        },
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
