from fastapi import APIRouter

from . import (
    cash_bank,
    dashboard,
    disbursements,
    dividends,
    notifications,
    reconciliation,
    reports,
    reversals,
    transactions,
    vehicles,
)
from .common import (
    CHANNEL_LABEL,
    CHANNEL_MAP,
    EAT,
    FINANCE_READ_ROLES,
    FINANCE_WRITE_ROLES,
    TX_TYPE_LABEL,
    ContributionRequest,
    DividendRunCreateRequest,
    LoanDisbursementRequest,
    ReconciliationPeriodCreateRequest,
    ReconciliationSubmitRequest,
    RepaymentRequest,
    ReversalCreateRequest,
    ReversalDecisionRequest,
    WithdrawalRequest,
    _create_balanced_journal,
    _full_name,
    _generate_je_number,
    _generate_tx_number,
    _generate_withdrawal_req_number,
    _get_or_create_member_account,
    _iso,
    _log_audit,
    _normalize_channel,
    _notify_member,
    _parse_tx_datetime,
    _require_finance,
    _resolve_cash_account,
    _resolve_gl_by_type_and_hint,
    _short_staff_name,
    _sidebar_counts,
    _to_dec,
    _to_float,
)

router = APIRouter(prefix="/api/finance", tags=["Finance & Accounts"])

router.include_router(dashboard.router)
router.include_router(transactions.router)
router.include_router(reversals.router)
router.include_router(cash_bank.router)
router.include_router(reconciliation.router)
router.include_router(reports.router)
router.include_router(notifications.router)
router.include_router(dividends.router)
router.include_router(disbursements.router)
router.include_router(vehicles.router)