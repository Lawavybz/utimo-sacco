from fastapi import APIRouter

from . import member, session, staff
from .common import (
    ROLE_REDIRECT_MAP,
    SESSION_EXPIRE_MINUTES,
    MemberLoginRequest,
    ResendOtpRequest,
    StaffFirstLoginChangeRequest,
    StaffLoginRequest,
    VerifyOtpRequest,
    bearer_scheme,
    create_db_session,
    get_current_user,
    get_user_roles,
    mask_phone,
)

router = APIRouter(prefix="/api/auth", tags=["Authentication"])

router.include_router(staff.router)
router.include_router(member.router)
router.include_router(session.router)

__all__ = [
    "router",
    "bearer_scheme",
    "ROLE_REDIRECT_MAP",
    "SESSION_EXPIRE_MINUTES",
    "StaffLoginRequest",
    "MemberLoginRequest",
    "VerifyOtpRequest",
    "ResendOtpRequest",
    "StaffFirstLoginChangeRequest",
    "get_user_roles",
    "mask_phone",
    "get_current_user",
    "create_db_session",
]
