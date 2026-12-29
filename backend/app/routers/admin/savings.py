import json
from datetime import date, datetime, timedelta
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.core.notifications import notify_role
from app.db.session import get_db
from app.routers.auth import get_current_user
from app.routers.finance import (
    CHANNEL_LABEL as FINANCE_CHANNEL_LABEL,
    _create_balanced_journal,
    _notify_member,
    _resolve_cash_account,
    _resolve_gl_by_type_and_hint,
    _to_dec,
)
from models import User

from .common import EAT, _iso, _require_admin, _sidebar_counts, _to_float

router = APIRouter()


# ---------- Savings Deposits Executive Summary & Withdrawal Approvals ----------
WITHDRAWAL_APPROVAL_THRESHOLD = 50000.0


class AdminWithdrawalDecisionRequest(BaseModel):
    decision: str = Field(..., max_length=20)  # APPROVED | DECLINED
    reason: Optional[str] = Field(None, max_length=1000)


@router.get("/savings/deposits/summary")
def get_admin_deposits_summary(
    days: int = Query(30, ge=7, le=365),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_admin(current_user, db)

    today = datetime.now(EAT).date()
    month_start = date(today.year, today.month, 1)
    period_start = today - timedelta(days=days - 1)

    headline = (
        db.execute(
            text(
                """
                SELECT
                    COALESCE(SUM(CASE WHEN DATE(transaction_date) = :today THEN amount ELSE 0 END), 0) AS today_total,
                    COALESCE(SUM(CASE WHEN DATE(transaction_date) = :today THEN 1 ELSE 0 END), 0) AS today_count,
                    COALESCE(SUM(CASE WHEN DATE(transaction_date) >= :month_start THEN amount ELSE 0 END), 0) AS month_total,
                    COALESCE(SUM(CASE WHEN DATE(transaction_date) >= :month_start AND transaction_type = 'SHARE_PURCHASE' THEN amount ELSE 0 END), 0) AS shares_month_total,
                    COALESCE(SUM(CASE WHEN DATE(transaction_date) >= :period_start THEN amount ELSE 0 END), 0) AS period_total,
                    COALESCE(SUM(CASE WHEN DATE(transaction_date) >= :period_start THEN 1 ELSE 0 END), 0) AS period_count
                FROM financial_transactions
                WHERE status = 'POSTED'
                  AND transaction_type IN ('CONTRIBUTION', 'SHARE_PURCHASE')
                  AND DATE(transaction_date) <= :today
                """
            ),
            {
                "today": today,
                "month_start": month_start,
                "period_start": period_start,
            },
        )
        .mappings()
        .first()
    )

    period_total = _to_float(headline["period_total"]) if headline else 0.0
    period_count = int(headline["period_count"] or 0) if headline else 0
    avg_deposit = (period_total / period_count) if period_count > 0 else 0.0

    channel_rows = (
        db.execute(
            text(
                """
                SELECT
                    channel,
                    COUNT(*) AS entry_count,
                    COALESCE(SUM(amount), 0) AS total_amount
                FROM financial_transactions
                WHERE status = 'POSTED'
                  AND transaction_type IN ('CONTRIBUTION', 'SHARE_PURCHASE')
                  AND DATE(transaction_date) BETWEEN :period_start AND :today
                GROUP BY channel
                ORDER BY total_amount DESC
                """
            ),
            {"period_start": period_start, "today": today},
        )
        .mappings()
        .all()
    )

    by_channel = []
    for r in channel_rows:
        amt = _to_float(r["total_amount"])
        by_channel.append(
            {
                "channel": r["channel"],
                "label": FINANCE_CHANNEL_LABEL.get(r["channel"], r["channel"]),
                "count": int(r["entry_count"] or 0),
                "total": round(amt, 2),
                "share_percent": round((amt / period_total) * 100, 1)
                if period_total > 0
                else 0.0,
            }
        )

    trend_rows = (
        db.execute(
            text(
                """
                SELECT
                    DATE(transaction_date) AS tx_date,
                    COUNT(*) AS entry_count,
                    COALESCE(SUM(CASE WHEN transaction_type = 'CONTRIBUTION' THEN amount ELSE 0 END), 0) AS savings_total,
                    COALESCE(SUM(CASE WHEN transaction_type = 'SHARE_PURCHASE' THEN amount ELSE 0 END), 0) AS shares_total,
                    COALESCE(SUM(amount), 0) AS total_amount
                FROM financial_transactions
                WHERE status = 'POSTED'
                  AND transaction_type IN ('CONTRIBUTION', 'SHARE_PURCHASE')
                  AND DATE(transaction_date) BETWEEN :period_start AND :today
                GROUP BY DATE(transaction_date)
                ORDER BY DATE(transaction_date) DESC
                """
            ),
            {"period_start": period_start, "today": today},
        )
        .mappings()
        .all()
    )

    daily_trend = [
        {
            "date": _iso(r["tx_date"]),
            "count": int(r["entry_count"] or 0),
            "savings_total": round(_to_float(r["savings_total"]), 2),
            "shares_total": round(_to_float(r["shares_total"]), 2),
            "total": round(_to_float(r["total_amount"]), 2),
        }
        for r in trend_rows
    ]

    return {
        "days": days,
        "date_from": period_start.isoformat(),
        "date_to": today.isoformat(),
        "as_of_eat": datetime.now(EAT).isoformat(),
        "kpis": {
            "today_total": round(_to_float(headline["today_total"]), 2)
            if headline
            else 0.0,
            "today_count": int(headline["today_count"] or 0) if headline else 0,
            "month_total": round(_to_float(headline["month_total"]), 2)
            if headline
            else 0.0,
            "shares_month_total": round(_to_float(headline["shares_month_total"]), 2)
            if headline
            else 0.0,
            "period_total": round(period_total, 2),
            "period_count": period_count,
            "average_deposit": round(avg_deposit, 2),
        },
        "by_channel": by_channel,
        "daily_trend": daily_trend,
    }


@router.get("/savings/withdrawals")
def list_admin_withdrawals(
    status_filter: Optional[str] = Query(None, alias="status"),
    search: Optional[str] = Query(None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_admin(current_user, db)

    clauses = ["1 = 1"]
    params: dict = {}

    if status_filter and status_filter.strip().upper() != "ALL":
        sf = status_filter.strip().upper()
        if sf == "PENDING":
            clauses.append("wr.status IN ('SUBMITTED', 'UNDER_REVIEW')")
        elif sf == "APPROVED":
            clauses.append("wr.status IN ('APPROVED', 'PAID')")
        elif sf == "DECLINED":
            clauses.append("wr.status IN ('DECLINED', 'CANCELLED')")
        else:
            clauses.append("wr.status = :sf")
            params["sf"] = sf

    if search and search.strip():
        clauses.append(
            """(
                wr.request_number LIKE :q
                OR COALESCE(ft.transaction_number, '') LIKE :q
                OR m.member_number LIKE :q
                OR CONCAT_WS(' ', m.first_name, m.middle_name, m.last_name) LIKE :q
            )"""
        )
        params["q"] = f"%{search.strip()}%"

    where_sql = " AND ".join(clauses)

    rows = (
        db.execute(
            text(
                f"""
                SELECT
                    wr.withdrawal_request_id,
                    wr.request_number,
                    wr.requested_amount,
                    wr.requested_at,
                    wr.status AS request_status,
                    wr.decision_reason,
                    ma.member_account_id,
                    ma.account_number,
                    COALESCE(v.current_balance, 0) AS available_balance,
                    m.member_id,
                    m.member_number,
                    m.first_name,
                    m.middle_name,
                    m.last_name,
                    ft.financial_transaction_id,
                    ft.transaction_number,
                    ft.channel,
                    ft.external_reference,
                    ft.status AS tx_status,
                    ft.description,
                    u_req.display_name AS recorded_by,
                    u_rev.display_name AS reviewed_by
                FROM withdrawal_requests wr
                JOIN member_accounts ma ON ma.member_account_id = wr.member_account_id
                JOIN members m ON m.member_id = ma.member_id
                LEFT JOIN v_member_account_balances v ON v.member_account_id = ma.member_account_id
                LEFT JOIN financial_transactions ft ON ft.financial_transaction_id = wr.paid_transaction_id
                LEFT JOIN users u_req ON u_req.user_id = ft.created_by_user_id
                LEFT JOIN users u_rev ON u_rev.user_id = wr.reviewed_by_user_id
                WHERE {where_sql}
                ORDER BY
                    CASE WHEN wr.status IN ('SUBMITTED', 'UNDER_REVIEW') THEN 0 ELSE 1 END ASC,
                    wr.requested_at DESC,
                    wr.withdrawal_request_id DESC
                LIMIT 200
                """
            ),
            params,
        )
        .mappings()
        .all()
    )

    counts_row = (
        db.execute(
            text(
                """
                SELECT
                    COUNT(*) AS all_count,
                    SUM(CASE WHEN status IN ('SUBMITTED', 'UNDER_REVIEW') THEN 1 ELSE 0 END) AS pending_count,
                    COALESCE(SUM(CASE WHEN status IN ('SUBMITTED', 'UNDER_REVIEW') THEN requested_amount ELSE 0 END), 0) AS pending_amount,
                    SUM(CASE WHEN status IN ('APPROVED', 'PAID') THEN 1 ELSE 0 END) AS approved_count,
                    SUM(CASE WHEN status IN ('DECLINED', 'CANCELLED') THEN 1 ELSE 0 END) AS declined_count
                FROM withdrawal_requests
                """
            )
        )
        .mappings()
        .first()
    )

    def _ui_status(raw: str) -> str:
        if raw in ("SUBMITTED", "UNDER_REVIEW"):
            return "Pending"
        if raw in ("APPROVED", "PAID"):
            return "Approved"
        return "Declined"

    items = []
    for r in rows:
        amt = _to_float(r["requested_amount"])
        chan = r["channel"] or "OTHER"
        items.append(
            {
                "withdrawal_request_id": int(r["withdrawal_request_id"]),
                "request_number": r["request_number"],
                "transaction_number": r["transaction_number"] or r["request_number"],
                "member_id": int(r["member_id"]),
                "member_number": r["member_number"],
                "member_name": " ".join(
                    p for p in (r["first_name"], r["middle_name"], r["last_name"]) if p
                ),
                "account_number": r["account_number"],
                "available_balance": round(_to_float(r["available_balance"]), 2),
                "amount": round(amt, 2),
                "channel": chan,
                "method": FINANCE_CHANNEL_LABEL.get(chan, chan),
                "external_reference": r["external_reference"] or "—",
                "raw_status": r["request_status"],
                "status": _ui_status(r["request_status"]),
                "tx_status": r["tx_status"] or "",
                "requires_admin_approval": amt > WITHDRAWAL_APPROVAL_THRESHOLD,
                "requested_at": _iso(r["requested_at"]),
                "recorded_by": r["recorded_by"] or "Finance Desk",
                "reviewed_by": r["reviewed_by"] or None,
                "decision_reason": r["decision_reason"] or "",
                "description": r["description"] or "",
            }
        )

    return {
        "approval_threshold": WITHDRAWAL_APPROVAL_THRESHOLD,
        "counts": {
            "all": int(counts_row["all_count"] or 0) if counts_row else 0,
            "pending": int(counts_row["pending_count"] or 0) if counts_row else 0,
            "pending_amount": round(_to_float(counts_row["pending_amount"]), 2)
            if counts_row
            else 0.0,
            "approved": int(counts_row["approved_count"] or 0) if counts_row else 0,
            "declined": int(counts_row["declined_count"] or 0) if counts_row else 0,
        },
        "items": items,
    }


@router.post("/savings/withdrawals/{tx_ref}/decision")
def decide_admin_withdrawal(
    tx_ref: str,
    payload: AdminWithdrawalDecisionRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_admin(current_user, db)

    decision = payload.decision.strip().upper()
    if decision not in {"APPROVED", "DECLINED"}:
        raise HTTPException(
            status_code=422,
            detail="Decision must be APPROVED or DECLINED.",
        )

    reason = (payload.reason or "").strip()
    if decision == "DECLINED" and len(reason) < 5:
        raise HTTPException(
            status_code=422,
            detail="Please provide a brief reason (at least 5 characters) when declining.",
        )

    row = (
        db.execute(
            text(
                """
                SELECT
                    wr.withdrawal_request_id,
                    wr.request_number,
                    wr.member_account_id,
                    wr.requested_amount,
                    wr.status AS wr_status,
                    wr.paid_transaction_id,
                    ma.account_number,
                    ma.member_id,
                    m.member_number,
                    ft.financial_transaction_id,
                    ft.transaction_number,
                    ft.channel,
                    ft.status AS tx_status,
                    ft.created_by_user_id
                FROM withdrawal_requests wr
                JOIN member_accounts ma ON ma.member_account_id = wr.member_account_id
                JOIN members m ON m.member_id = ma.member_id
                LEFT JOIN financial_transactions ft ON ft.financial_transaction_id = wr.paid_transaction_id
                WHERE wr.request_number = :ref OR ft.transaction_number = :ref
                LIMIT 1
                """
            ),
            {"ref": tx_ref.strip()},
        )
        .mappings()
        .first()
    )
    if not row:
        raise HTTPException(status_code=404, detail="Withdrawal request not found.")
    if row["wr_status"] not in ("SUBMITTED", "UNDER_REVIEW"):
        raise HTTPException(
            status_code=409,
            detail=f"Withdrawal request is already {row['wr_status'].lower()}.",
        )
    if not row["financial_transaction_id"] or row["tx_status"] != "PENDING":
        raise HTTPException(
            status_code=409,
            detail="Linked financial transaction is not in PENDING status.",
        )

    tx_id = int(row["financial_transaction_id"])
    amt = _to_dec(row["requested_amount"])
    now_eat = datetime.now(EAT).replace(tzinfo=None)
    channel_enum = row["channel"] or "BANK_TRANSFER"
    channel_name = FINANCE_CHANNEL_LABEL.get(channel_enum, channel_enum)
    tx_number = row["transaction_number"] or row["request_number"]

    if decision == "DECLINED":
        db.execute(
            text(
                """
                UPDATE withdrawal_requests
                SET status = 'DECLINED',
                    decision_reason = :reason,
                    reviewed_by_user_id = :uid
                WHERE withdrawal_request_id = :wrid
                """
            ),
            {
                "reason": reason,
                "uid": current_user.user_id,
                "wrid": row["withdrawal_request_id"],
            },
        )
        db.execute(
            text(
                """
                UPDATE financial_transactions
                SET status = 'REJECTED',
                    posted_by_user_id = :uid,
                    posted_at = :now_eat
                WHERE financial_transaction_id = :tid
                """
            ),
            {"uid": current_user.user_id, "now_eat": now_eat, "tid": tx_id},
        )
        db.execute(
            text(
                """
                INSERT INTO transaction_approval_events (
                    financial_transaction_id, approval_step, reviewer_user_id, decision, reason
                ) VALUES (:tid, 1, :uid, 'REJECTED', :reason)
                """
            ),
            {"tid": tx_id, "uid": current_user.user_id, "reason": reason},
        )
        member_uid = db.execute(
            text(
                "SELECT user_id FROM users WHERE member_id = :mid AND user_type = 'MEMBER' LIMIT 1"
            ),
            {"mid": int(row["member_id"])},
        ).scalar()
        
        if member_uid:
            db.execute(
                text(
                    """
                    INSERT INTO notifications (
                        user_id, event_code, notification_type, title, message,
                        target_path, entity_type, entity_id
                    ) VALUES (
                        :uid, 'WITHDRAWAL_DECLINED', 'WARNING', :title, :msg,
                        '/member/savings', 'financial_transactions', :eid
                    )
                    """
                ),
                {
                    "uid": int(member_uid),
                    "title": f"Withdrawal Declined: {tx_number}"[:180],
                    "msg": f"Your withdrawal request of KSh {float(amt):,.2f} from {row['account_number']} was declined. Reason: {reason}"[
                        :1000
                    ],
                    "eid": tx_id,
                },
            )
            
        notify_role(
            db,
            "ACCOUNTANT",
            event_code="WITHDRAWAL_DECLINED",
            title=f"Withdrawal Declined ({tx_number})",
            message=f"{current_user.display_name} declined withdrawal {tx_number} (KSh {float(amt):,.2f}) for {row['member_number']}. Reason: {reason}",
            target_path="/finance/transactions/history",
            entity_type="financial_transactions",
            entity_id=tx_id,
            notification_type="WARNING",
        )
    else:
        avail = _to_float(
            db.execute(
                text(
                    "SELECT current_balance FROM v_member_account_balances WHERE member_account_id = :maid"
                ),
                {"maid": row["member_account_id"]},
            ).scalar()
        )
        if float(amt) > avail:
            raise HTTPException(
                status_code=400,
                detail=f"Insufficient posted balance to approve. Available: KSh {avail:,.2f}.",
            )

        bca_id, cash_gl_id = _resolve_cash_account(db, channel_enum)
        sav_gl_id = _resolve_gl_by_type_and_hint(
            db, "LIABILITY", ["SAVINGS", "DEPOSIT", "MEMBER"]
        )

        db.execute(
            text(
                """
                UPDATE withdrawal_requests
                SET status = 'PAID',
                    decision_reason = :reason,
                    reviewed_by_user_id = :uid
                WHERE withdrawal_request_id = :wrid
                """
            ),
            {
                "reason": reason or "Approved by Administrator.",
                "uid": current_user.user_id,
                "wrid": row["withdrawal_request_id"],
            },
        )
        db.execute(
            text(
                """
                UPDATE financial_transactions
                SET status = 'POSTED',
                    posted_by_user_id = :uid,
                    posted_at = :now_eat
                WHERE financial_transaction_id = :tid
                """
            ),
            {"uid": current_user.user_id, "now_eat": now_eat, "tid": tx_id},
        )
        db.execute(
            text(
                """
                INSERT INTO member_account_entries (
                    financial_transaction_id, member_account_id, entry_type, direction, amount
                ) VALUES (:tid, :maid, 'WITHDRAWAL', 'DEBIT', :amt)
                """
            ),
            {"tid": tx_id, "maid": row["member_account_id"], "amt": amt},
        )
        _create_balanced_journal(
            db,
            tx_id=tx_id,
            entry_date=now_eat.date(),
            description=f"Approved withdrawal {tx_number} ({row['member_number']})",
            user_id=current_user.user_id,
            lines=[
                {
                    "gl_account_id": sav_gl_id,
                    "member_account_id": row["member_account_id"],
                    "debit": amt,
                    "credit": 0,
                    "description": f"Debit {row['account_number']}",
                },
                {
                    "gl_account_id": cash_gl_id,
                    "bank_cash_account_id": bca_id,
                    "debit": 0,
                    "credit": amt,
                    "description": f"Payout via {channel_name}",
                },
            ],
        )
        db.execute(
            text(
                """
                INSERT INTO transaction_approval_events (
                    financial_transaction_id, approval_step, reviewer_user_id, decision, reason
                ) VALUES (:tid, 1, :uid, 'APPROVED', :reason)
                """
            ),
            {
                "tid": tx_id,
                "uid": current_user.user_id,
                "reason": reason or "Approved by Administrator.",
            },
        )
        _notify_member(
            db,
            int(row["member_id"]),
            "WITHDRAWAL_PAID",
            f"Withdrawal Approved: {tx_number}",
            f"Your withdrawal of KSh {float(amt):,.2f} from {row['account_number']} has been approved and posted via {channel_name}.",
            "/member/savings",
            "financial_transactions",
            tx_id,
        )
        notify_role(
            db,
            "ACCOUNTANT",
            event_code="WITHDRAWAL_APPROVED",
            title=f"Withdrawal Approved ({tx_number})",
            message=f"{current_user.display_name} approved and posted withdrawal {tx_number} (KSh {float(amt):,.2f}) for {row['member_number']}.",
            target_path="/finance/transactions/history",
            entity_type="financial_transactions",
            entity_id=tx_id,
            notification_type="SUCCESS",
        )

    db.execute(
        text(
            """
            INSERT INTO audit_logs (
                actor_user_id, action_code, entity_type, entity_id, after_data, reason
            ) VALUES (
                :uid, :action_code, 'financial_transactions', :tid, :after_data, :reason
            )
            """
        ),
        {
            "uid": current_user.user_id,
            "action_code": f"ADMIN_WITHDRAWAL_{decision}",
            "tid": tx_id,
            "after_data": json.dumps(
                {
                    "request_number": row["request_number"],
                    "transaction_number": tx_number,
                    "amount": float(amt),
                    "decision": decision,
                }
            ),
            "reason": reason or f"Administrator marked withdrawal as {decision}.",
        },
    )

    db.commit()
    return {
        "ok": True,
        "decision": decision,
        "transaction_number": tx_number,
        "sidebar_counts": _sidebar_counts(db, current_user.user_id),
    }


# ---------- Savings Accounts, Share Capital & Dividend Approvals ----------
SHARE_PAR_VALUE = 1000.0
MIN_ELIGIBLE_SHARES_VALUE = 10000.0  # 10 shares * KSh 1,000

ACCOUNT_TYPE_LABEL = {
    "NORMAL_SAVINGS": "Normal Savings",
    "SHARE_CAPITAL": "Share Capital",
    "FIXED_DEPOSIT": "Fixed Deposit",
    "WELFARE": "Welfare",
    "OTHER": "Other",
}

ACCOUNT_STATUS_LABEL = {
    "ACTIVE": "Active",
    "PENDING": "Pending",
    "FROZEN": "Frozen",
    "CLOSED": "Closed",
}


class AdminDividendDecisionRequest(BaseModel):
    decision: str = Field(..., max_length=20)  # APPROVED | CANCELLED
    reason: Optional[str] = Field(None, max_length=1000)


@router.get("/savings/accounts")
def list_admin_savings_accounts(
    search: Optional[str] = Query(None),
    account_type: Optional[str] = Query(None),
    status_filter: Optional[str] = Query(None, alias="status"),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_admin(current_user, db)

    clauses = ["sp.account_type <> 'SHARE_CAPITAL'"]
    params: dict = {}

    if search and search.strip():
        clauses.append(
            """(
                ma.account_number LIKE :q
                OR m.member_number LIKE :q
                OR CONCAT_WS(' ', m.first_name, m.middle_name, m.last_name) LIKE :q
            )"""
        )
        params["q"] = f"%{search.strip()}%"

    if account_type and account_type.strip() and account_type.strip() != "All Types":
        clauses.append("sp.account_type = :atype")
        params["atype"] = account_type.strip().upper()

    if (
        status_filter
        and status_filter.strip()
        and status_filter.strip() != "All Statuses"
    ):
        clauses.append("ma.status = :st")
        params["st"] = status_filter.strip().upper()

    where_sql = " AND ".join(clauses)

    rows = (
        db.execute(
            text(
                f"""
                SELECT
                    ma.member_account_id,
                    ma.account_number,
                    ma.status,
                    ma.opened_on,
                    sp.account_type,
                    sp.product_name,
                    m.member_id,
                    m.member_number,
                    m.first_name,
                    m.middle_name,
                    m.last_name,
                    COALESCE(v.current_balance, 0) AS balance,
                    (
                        SELECT MAX(ft.transaction_date)
                        FROM member_account_entries mae
                        JOIN financial_transactions ft
                          ON ft.financial_transaction_id = mae.financial_transaction_id
                        WHERE mae.member_account_id = ma.member_account_id
                          AND mae.direction = 'CREDIT'
                          AND ft.status = 'POSTED'
                    ) AS last_deposit_at
                FROM member_accounts ma
                JOIN savings_products sp ON sp.savings_product_id = ma.savings_product_id
                JOIN members m ON m.member_id = ma.member_id
                LEFT JOIN v_member_account_balances v
                  ON v.member_account_id = ma.member_account_id
                WHERE {where_sql}
                ORDER BY balance DESC, ma.member_account_id DESC
                LIMIT 300
                """
            ),
            params,
        )
        .mappings()
        .all()
    )

    kpi_row = (
        db.execute(
            text(
                """
                SELECT
                    COUNT(ma.member_account_id) AS total_accounts,
                    SUM(CASE WHEN ma.status = 'ACTIVE' THEN 1 ELSE 0 END) AS active_accounts,
                    COALESCE(SUM(v.current_balance), 0) AS total_balance,
                    COUNT(DISTINCT CASE WHEN ma.status = 'ACTIVE' THEN ma.member_id END) AS active_members
                FROM member_accounts ma
                JOIN savings_products sp ON sp.savings_product_id = ma.savings_product_id
                LEFT JOIN v_member_account_balances v
                  ON v.member_account_id = ma.member_account_id
                WHERE sp.account_type <> 'SHARE_CAPITAL'
                """
            )
        )
        .mappings()
        .first()
    )

    total_accounts = int(kpi_row["total_accounts"] or 0) if kpi_row else 0
    active_accounts = int(kpi_row["active_accounts"] or 0) if kpi_row else 0
    total_balance = _to_float(kpi_row["total_balance"]) if kpi_row else 0.0
    active_members = int(kpi_row["active_members"] or 0) if kpi_row else 0
    avg_balance = (total_balance / active_members) if active_members > 0 else 0.0
    active_pct = (
        round((active_accounts / total_accounts) * 100, 1)
        if total_accounts > 0
        else 0.0
    )

    product_rows = (
        db.execute(
            text(
                """
                SELECT DISTINCT account_type
                FROM savings_products
                WHERE account_type <> 'SHARE_CAPITAL' AND is_active = TRUE
                ORDER BY account_type ASC
                """
            )
        )
        .mappings()
        .all()
    )

    return {
        "kpis": {
            "total_balance": round(total_balance, 2),
            "total_accounts": total_accounts,
            "active_accounts": active_accounts,
            "active_percent": active_pct,
            "average_balance": round(avg_balance, 2),
        },
        "account_types": [
            {
                "value": r["account_type"],
                "label": ACCOUNT_TYPE_LABEL.get(r["account_type"], r["account_type"]),
            }
            for r in product_rows
        ],
        "items": [
            {
                "member_account_id": int(r["member_account_id"]),
                "account_number": r["account_number"],
                "member_number": r["member_number"],
                "member_name": " ".join(
                    p for p in (r["first_name"], r["middle_name"], r["last_name"]) if p
                ),
                "account_type": r["account_type"],
                "type_label": r["product_name"]
                or ACCOUNT_TYPE_LABEL.get(r["account_type"], r["account_type"]),
                "balance": round(_to_float(r["balance"]), 2),
                "last_deposit": _iso(r["last_deposit_at"]),
                "raw_status": r["status"],
                "status": ACCOUNT_STATUS_LABEL.get(r["status"], r["status"]),
            }
            for r in rows
        ],
    }


@router.get("/savings/share-capital")
def list_admin_share_capital(
    search: Optional[str] = Query(None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_admin(current_user, db)

    clauses = ["sp.account_type = 'SHARE_CAPITAL'"]
    params: dict = {}

    if search and search.strip():
        clauses.append(
            """(
                m.member_number LIKE :q
                OR CONCAT_WS(' ', m.first_name, m.middle_name, m.last_name) LIKE :q
            )"""
        )
        params["q"] = f"%{search.strip()}%"

    where_sql = " AND ".join(clauses)

    rows = (
        db.execute(
            text(
                f"""
                SELECT
                    m.member_id,
                    m.member_number,
                    m.first_name,
                    m.middle_name,
                    m.last_name,
                    ma.account_number,
                    COALESCE(v.current_balance, 0) AS total_value,
                    (
                        SELECT MAX(ft.transaction_date)
                        FROM member_account_entries mae
                        JOIN financial_transactions ft
                          ON ft.financial_transaction_id = mae.financial_transaction_id
                        WHERE mae.member_account_id = ma.member_account_id
                          AND ft.status = 'POSTED'
                    ) AS last_updated_at
                FROM member_accounts ma
                JOIN savings_products sp ON sp.savings_product_id = ma.savings_product_id
                JOIN members m ON m.member_id = ma.member_id
                LEFT JOIN v_member_account_balances v
                  ON v.member_account_id = ma.member_account_id
                WHERE {where_sql}
                ORDER BY total_value DESC, m.member_number ASC
                LIMIT 300
                """
            ),
            params,
        )
        .mappings()
        .all()
    )

    kpi_row = (
        db.execute(
            text(
                """
                SELECT
                    COALESCE(SUM(v.current_balance), 0) AS total_capital,
                    COUNT(DISTINCT CASE WHEN COALESCE(v.current_balance, 0) >= :min_val THEN ma.member_id END) AS eligible_count
                FROM member_accounts ma
                JOIN savings_products sp ON sp.savings_product_id = ma.savings_product_id
                LEFT JOIN v_member_account_balances v
                  ON v.member_account_id = ma.member_account_id
                WHERE sp.account_type = 'SHARE_CAPITAL'
                """
            ),
            {"min_val": MIN_ELIGIBLE_SHARES_VALUE},
        )
        .mappings()
        .first()
    )

    total_capital = _to_float(kpi_row["total_capital"]) if kpi_row else 0.0
    total_units = int(round(total_capital / SHARE_PAR_VALUE))
    eligible_count = int(kpi_row["eligible_count"] or 0) if kpi_row else 0

    return {
        "par_value": SHARE_PAR_VALUE,
        "min_eligible_shares": int(MIN_ELIGIBLE_SHARES_VALUE / SHARE_PAR_VALUE),
        "kpis": {
            "total_share_capital": round(total_capital, 2),
            "total_units": total_units,
            "eligible_shareholders": eligible_count,
        },
        "items": [
            {
                "member_id": int(r["member_id"]),
                "member_number": r["member_number"],
                "account_number": r["account_number"],
                "member_name": " ".join(
                    p for p in (r["first_name"], r["middle_name"], r["last_name"]) if p
                ),
                "total_value": round(_to_float(r["total_value"]), 2),
                "units": round(_to_float(r["total_value"]) / SHARE_PAR_VALUE, 2),
                "last_updated": _iso(r["last_updated_at"]),
            }
            for r in rows
        ],
    }


@router.get("/savings/dividends")
def get_admin_dividends(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_admin(current_user, db)

    totals_row = (
        db.execute(
            text(
                """
                SELECT
                    COALESCE(SUM(CASE WHEN sp.account_type = 'SHARE_CAPITAL' THEN v.current_balance ELSE 0 END), 0) AS total_shares,
                    COALESCE(SUM(CASE WHEN sp.account_type <> 'SHARE_CAPITAL' THEN v.current_balance ELSE 0 END), 0) AS total_deposits
                FROM member_accounts ma
                JOIN savings_products sp ON sp.savings_product_id = ma.savings_product_id
                LEFT JOIN v_member_account_balances v
                  ON v.member_account_id = ma.member_account_id
                WHERE ma.status IN ('ACTIVE', 'FROZEN')
                """
            )
        )
        .mappings()
        .first()
    )

    runs = (
        db.execute(
            text(
                """
                SELECT
                    dr.dividend_run_id,
                    dr.run_name,
                    dr.financial_year,
                    dr.account_type,
                    dr.rate_percent,
                    dr.status,
                    dr.created_at,
                    u_app.display_name AS approved_by,
                    u_post.display_name AS posted_by,
                    COUNT(da.dividend_allocation_id) AS member_count,
                    COALESCE(SUM(da.allocated_amount), 0) AS total_allocated
                FROM dividend_runs dr
                LEFT JOIN dividend_allocations da ON da.dividend_run_id = dr.dividend_run_id
                LEFT JOIN users u_app ON u_app.user_id = dr.approved_by_user_id
                LEFT JOIN users u_post ON u_post.user_id = dr.posted_by_user_id
                GROUP BY
                    dr.dividend_run_id, dr.run_name, dr.financial_year,
                    dr.account_type, dr.rate_percent, dr.status,
                    dr.created_at, u_app.display_name, u_post.display_name
                ORDER BY dr.financial_year DESC, dr.dividend_run_id DESC
                """
            )
        )
        .mappings()
        .all()
    )

    return {
        "base": {
            "total_shares_value": round(_to_float(totals_row["total_shares"]), 2)
            if totals_row
            else 0.0,
            "total_deposits_value": round(_to_float(totals_row["total_deposits"]), 2)
            if totals_row
            else 0.0,
        },
        "runs": [
            {
                "dividend_run_id": int(r["dividend_run_id"]),
                "run_name": r["run_name"],
                "financial_year": int(r["financial_year"]),
                "account_type": r["account_type"],
                "account_type_label": ACCOUNT_TYPE_LABEL.get(
                    r["account_type"], r["account_type"]
                ),
                "rate_percent": _to_float(r["rate_percent"]),
                "status": r["status"],
                "member_count": int(r["member_count"] or 0),
                "total_allocated": round(_to_float(r["total_allocated"]), 2),
                "approved_by": r["approved_by"] or None,
                "posted_by": r["posted_by"] or None,
                "created_at": _iso(r["created_at"]),
            }
            for r in runs
        ],
    }


@router.post("/savings/dividends/{run_id}/decision")
def decide_admin_dividend_run(
    run_id: int,
    payload: AdminDividendDecisionRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_admin(current_user, db)

    decision = payload.decision.strip().upper()
    if decision not in {"APPROVED", "CANCELLED"}:
        raise HTTPException(
            status_code=422,
            detail="Decision must be APPROVED or CANCELLED.",
        )

    run_row = (
        db.execute(
            text(
                """
                SELECT dividend_run_id, run_name, financial_year, account_type, rate_percent, status
                FROM dividend_runs
                WHERE dividend_run_id = :rid
                """
            ),
            {"rid": run_id},
        )
        .mappings()
        .first()
    )
    if not run_row:
        raise HTTPException(status_code=404, detail="Dividend run not found.")

    if run_row["status"] not in ("DRAFT", "REVIEW"):
        raise HTTPException(
            status_code=409,
            detail=f"Dividend run is already {run_row['status'].lower()}.",
        )

    reason = (payload.reason or "").strip()

    db.execute(
        text(
            """
            UPDATE dividend_runs
            SET status = :st,
                approved_by_user_id = :uid
            WHERE dividend_run_id = :rid
            """
        ),
        {"st": decision, "uid": current_user.user_id, "rid": run_id},
    )

    notify_role(
        db,
        "ACCOUNTANT",
        event_code=f"DIVIDEND_RUN_{decision}",
        title=f"Dividend Run {decision.title()}: {run_row['run_name']}",
        message=(
            f"{current_user.display_name} approved {run_row['run_name']} "
            f"({float(run_row['rate_percent']):.2f}%) for FY {run_row['financial_year']}. "
            f"Finance may now post disbursements."
            if decision == "APPROVED"
            else f"{current_user.display_name} cancelled {run_row['run_name']} "
            f"(FY {run_row['financial_year']}). {reason}"
        ),
        target_path="/finance/dividends",
        entity_type="dividend_runs",
        entity_id=run_id,
        notification_type="SUCCESS" if decision == "APPROVED" else "WARNING",
    )

    db.execute(
        text(
            """
            INSERT INTO audit_logs (
                actor_user_id, action_code, entity_type, entity_id, after_data, reason
            ) VALUES (
                :uid, :action_code, 'dividend_runs', :rid, :after_data, :reason
            )
            """
        ),
        {
            "uid": current_user.user_id,
            "action_code": f"DIVIDEND_RUN_{decision}",
            "rid": run_id,
            "after_data": json.dumps(
                {
                    "run_name": run_row["run_name"],
                    "financial_year": int(run_row["financial_year"]),
                    "rate_percent": _to_float(run_row["rate_percent"]),
                    "status": decision,
                }
            ),
            "reason": reason or f"Administrator marked dividend run as {decision}.",
        },
    )

    db.commit()
    return {"ok": True, "dividend_run_id": run_id, "status": decision}
