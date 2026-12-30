from fastapi import APIRouter

from . import cases, dashboard, decisions, notifications
from .common import (
    COMMITTEE_READ_ROLES,
    COMMITTEE_WRITE_ROLES,
    OUTCOME_TO_APP_STATUS,
    VALID_OUTCOMES,
    VALID_VOTES,
    CommitteeDecisionRequest,
    _full_name,
    _generate_loan_number,
    _iso,
    _require_committee,
    _resolve_case,
    _to_float,
)

router = APIRouter(prefix="/api/committee", tags=["Credit Committee"])

router.include_router(dashboard.router)
router.include_router(cases.router)
router.include_router(decisions.router)
router.include_router(notifications.router)

__all__ = [
    "router",
    "COMMITTEE_READ_ROLES",
    "COMMITTEE_WRITE_ROLES",
    "VALID_OUTCOMES",
    "OUTCOME_TO_APP_STATUS",
    "VALID_VOTES",
    "CommitteeDecisionRequest",
    "_require_committee",
    "_to_float",
    "_iso",
    "_full_name",
    "_generate_loan_number",
    "_resolve_case",
]
