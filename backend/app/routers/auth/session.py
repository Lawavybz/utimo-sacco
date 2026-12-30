from datetime import datetime

from fastapi import APIRouter, Depends
from fastapi.security import HTTPAuthorizationCredentials
from sqlalchemy.orm import Session

from app.core.security import decode_access_token
from app.db.session import get_db
from models import AuthSession, Member, User

from .common import bearer_scheme, get_current_user, get_user_roles

router = APIRouter()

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
