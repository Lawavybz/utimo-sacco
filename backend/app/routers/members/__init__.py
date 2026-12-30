from fastapi import APIRouter

from . import inbox, profile, savings, staff
# Re-export shared constants, schemas, and helpers for backward compatibility
from .common import (
    STAFF_VIEW_ROLES,
    ContactUpdateRequest,
    _fetch_member_accounts,
    _fetch_member_core,
    _fetch_member_loan_summary,
    _fetch_member_vehicles,
    _require_member,
    _require_staff,
    _to_float,
)

router = APIRouter(prefix="/api/members", tags=["Members"])

router.include_router(profile.router)
router.include_router(savings.router)
router.include_router(inbox.router)
router.include_router(staff.router)
