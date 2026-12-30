from fastapi import APIRouter

from . import (
    accounting,
    dashboard,
    loans,
    members,
    reports,
    savings,
    settings,
    staff,
    support,
    transactions,
    vehicles,
)

router = APIRouter(prefix="/api/admin", tags=["Admin Console"])
router.include_router(accounting.router)
router.include_router(dashboard.router)
router.include_router(loans.router)
router.include_router(members.router)
router.include_router(reports.router)
router.include_router(savings.router)
router.include_router(settings.router)
router.include_router(staff.router)
router.include_router(support.router)
router.include_router(transactions.router)
router.include_router(vehicles.router)
