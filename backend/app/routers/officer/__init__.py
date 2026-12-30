from fastapi import APIRouter

from . import applications, dashboard, notifications, portfolio, risk
from .common import (
    OFFICER_ROLES,
    OFFICER_WRITE_ROLES,
    QUEUE_ACTIVE_STATUSES,
    VALID_APP_STATUSES,
    VALID_RECOMMENDATIONS,
    AppraisalSubmitRequest,
    InfoRequestCreate,
    StatusUpdateRequest,
    _full_name,
    _iso,
    _require_officer,
    _resolve_application,
    _to_float,
)

router = APIRouter(prefix="/api/officer", tags=["Credit Officer"])

router.include_router(dashboard.router)
router.include_router(applications.router)
router.include_router(risk.router)
router.include_router(portfolio.router)
router.include_router(notifications.router)

__all__ = [
    "router",
    "OFFICER_ROLES",
    "OFFICER_WRITE_ROLES",
    "VALID_APP_STATUSES",
    "VALID_RECOMMENDATIONS",
    "QUEUE_ACTIVE_STATUSES",
    "StatusUpdateRequest",
    "InfoRequestCreate",
    "AppraisalSubmitRequest",
    "_require_officer",
    "_to_float",
    "_iso",
    "_full_name",
    "_resolve_application",
]
