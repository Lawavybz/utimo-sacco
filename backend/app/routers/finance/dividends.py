import calendar
import csv
import io
import json
from datetime import date, datetime, timedelta, timezone
from decimal import Decimal, ROUND_HALF_UP
from typing import Optional

from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile, status
from pydantic import BaseModel, Field
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.notifications import notify_role
from app.db.session import get_db
from app.routers.auth import get_current_user, get_user_roles
from models import User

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

router = APIRouter()

# ---------- Dividends (Maker-Checker with Admin) ----------
@router.get("/dividends")
def list_finance_dividends(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_finance(current_user, db)

    totals_row = (
        db.execute(
            text(
                """
                SELECT
                    COALESCE(SUM(CASE WHEN sp.account_type = 'SHARE_CAPITAL' THEN v.current_balance ELSE 0 END), 0) AS total_shares,
                    COALESCE(SUM(CASE WHEN sp.account_type = 'NORMAL_SAVINGS' THEN v.current_balance ELSE 0 END), 0) AS total_savings
                FROM member_accounts ma
                JOIN savings_products sp ON sp.savings_product_id = ma.savings_product_id
                LEFT JOIN v_member_account_balances v ON v.member_account_id = ma.member_account_id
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

    type_labels = {
        "SHARE_CAPITAL": "Share Capital (Dividend)",
        "NORMAL_SAVINGS": "Normal Savings (Interest)",
        "FIXED_DEPOSIT": "Fixed Deposit",
        "WELFARE": "Welfare",
        "OTHER": "Other",
    }

    return {
        "base": {
            "total_shares_value": round(_to_float(totals_row["total_shares"]), 2)
            if totals_row
            else 0.0,
            "total_savings_value": round(_to_float(totals_row["total_savings"]), 2)
            if totals_row
            else 0.0,
        },
        "runs": [
            {
                "dividend_run_id": int(r["dividend_run_id"]),
                "run_name": r["run_name"],
                "financial_year": int(r["financial_year"]),
                "account_type": r["account_type"],
                "account_type_label": type_labels.get(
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


@router.get("/dividends/{run_id}/allocations")
def get_dividend_run_allocations(
    run_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_finance(current_user, db)
    rows = (
        db.execute(
            text(
                """
                SELECT
                    da.dividend_allocation_id,
                    da.member_account_id,
                    da.eligible_balance,
                    da.allocated_amount,
                    da.financial_transaction_id,
                    ma.account_number,
                    m.member_number,
                    m.first_name,
                    m.middle_name,
                    m.last_name,
                    ft.transaction_number
                FROM dividend_allocations da
                JOIN member_accounts ma ON ma.member_account_id = da.member_account_id
                JOIN members m ON m.member_id = ma.member_id
                LEFT JOIN financial_transactions ft
                  ON ft.financial_transaction_id = da.financial_transaction_id
                WHERE da.dividend_run_id = :rid
                ORDER BY da.allocated_amount DESC, m.member_number ASC
                """
            ),
            {"rid": run_id},
        )
        .mappings()
        .all()
    )
    return {
        "items": [
            {
                "allocation_id": int(r["dividend_allocation_id"]),
                "member_number": r["member_number"],
                "member_name": _full_name(
                    r["first_name"], r["middle_name"], r["last_name"]
                ),
                "account_number": r["account_number"],
                "eligible_balance": round(_to_float(r["eligible_balance"]), 2),
                "allocated_amount": round(_to_float(r["allocated_amount"]), 2),
                "transaction_number": r["transaction_number"] or None,
            }
            for r in rows
        ]
    }


@router.post("/dividends")
def create_dividend_run(
    payload: DividendRunCreateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_finance(current_user, db, write=True)

    acct_type = payload.account_type.strip().upper()
    if acct_type not in {"SHARE_CAPITAL", "NORMAL_SAVINGS"}:
        raise HTTPException(
            status_code=400,
            detail="account_type must be SHARE_CAPITAL or NORMAL_SAVINGS.",
        )

    rate_dec = Decimal(str(payload.rate_percent))
    eligible_rows = (
        db.execute(
            text(
                """
                SELECT
                    ma.member_account_id,
                    COALESCE(v.current_balance, 0) AS eligible_balance
                FROM member_accounts ma
                JOIN savings_products sp ON sp.savings_product_id = ma.savings_product_id
                LEFT JOIN v_member_account_balances v
                  ON v.member_account_id = ma.member_account_id
                WHERE ma.status IN ('ACTIVE', 'FROZEN')
                  AND sp.account_type = :atype
                  AND COALESCE(v.current_balance, 0) > 0
                """
            ),
            {"atype": acct_type},
        )
        .mappings()
        .all()
    )

    if not eligible_rows:
        raise HTTPException(
            status_code=400,
            detail=f"No active {acct_type.replace('_', ' ').title()} accounts with a positive balance were found.",
        )

    run_status = "REVIEW" if payload.submit_immediately else "DRAFT"

    try:
        res = db.execute(
            text(
                """
                INSERT INTO dividend_runs (
                    run_name, financial_year, account_type, rate_percent, status
                ) VALUES (
                    :name, :fy, :atype, :rate, :st
                )
                """
            ),
            {
                "name": payload.run_name.strip(),
                "fy": payload.financial_year,
                "atype": acct_type,
                "rate": rate_dec,
                "st": run_status,
            },
        )
        run_id = int(res.lastrowid)

        total_allocated = Decimal("0.00")
        member_count = 0
        for row in eligible_rows:
            elig = _to_dec(row["eligible_balance"])
            alloc = (elig * rate_dec / Decimal("100")).quantize(Decimal("0.01"))
            if alloc <= 0:
                continue
            db.execute(
                text(
                    """
                    INSERT INTO dividend_allocations (
                        dividend_run_id, member_account_id, eligible_balance, allocated_amount
                    ) VALUES (
                        :rid, :maid, :elig, :alloc
                    )
                    """
                ),
                {
                    "rid": run_id,
                    "maid": int(row["member_account_id"]),
                    "elig": elig,
                    "alloc": alloc,
                },
            )
            total_allocated += alloc
            member_count += 1

        _log_audit(
            db,
            current_user.user_id,
            "FINANCE_DIVIDEND_RUN_CREATED",
            "dividend_runs",
            run_id,
            {
                "run_name": payload.run_name.strip(),
                "financial_year": payload.financial_year,
                "account_type": acct_type,
                "rate_percent": float(rate_dec),
                "status": run_status,
                "member_count": member_count,
                "total_allocated": float(total_allocated),
            },
        )

        if payload.submit_immediately:
            notify_role(
                db,
                "ADMINISTRATOR",
                event_code="DIVIDEND_RUN_SUBMITTED",
                title=f"Dividend Run Awaiting Approval: {payload.run_name.strip()}",
                message=(
                    f"{current_user.display_name} submitted {payload.run_name.strip()} "
                    f"({float(rate_dec):.2f}%, FY {payload.financial_year}) for {member_count} "
                    f"members totalling KSh {float(total_allocated):,.2f}."
                ),
                target_path="/admin/savings/dividends",
                entity_type="dividend_runs",
                entity_id=run_id,
                notification_type="PENDING",
            )

        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=409,
            detail=f"A dividend run already exists for FY {payload.financial_year} ({acct_type.replace('_', ' ').title()}).",
        )

    return {
        "dividend_run_id": run_id,
        "status": run_status,
        "member_count": member_count,
        "total_allocated": float(total_allocated),
    }


@router.post("/dividends/{run_id}/submit")
def submit_dividend_run_for_review(
    run_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_finance(current_user, db, write=True)

    run_row = (
        db.execute(
            text(
                """
                SELECT
                    dr.dividend_run_id, dr.run_name, dr.financial_year, dr.rate_percent, dr.status,
                    COUNT(da.dividend_allocation_id) AS member_count,
                    COALESCE(SUM(da.allocated_amount), 0) AS total_allocated
                FROM dividend_runs dr
                LEFT JOIN dividend_allocations da ON da.dividend_run_id = dr.dividend_run_id
                WHERE dr.dividend_run_id = :rid
                GROUP BY dr.dividend_run_id, dr.run_name, dr.financial_year, dr.rate_percent, dr.status
                """
            ),
            {"rid": run_id},
        )
        .mappings()
        .first()
    )
    if not run_row:
        raise HTTPException(status_code=404, detail="Dividend run not found.")
    if run_row["status"] != "DRAFT":
        raise HTTPException(
            status_code=409,
            detail=f"Only DRAFT dividend runs can be submitted (current status: {run_row['status']}).",
        )

    db.execute(
        text("UPDATE dividend_runs SET status = 'REVIEW' WHERE dividend_run_id = :rid"),
        {"rid": run_id},
    )

    notify_role(
        db,
        "ADMINISTRATOR",
        event_code="DIVIDEND_RUN_SUBMITTED",
        title=f"Dividend Run Awaiting Approval: {run_row['run_name']}",
        message=(
            f"{current_user.display_name} submitted {run_row['run_name']} "
            f"({float(run_row['rate_percent']):.2f}%, FY {run_row['financial_year']}) for "
            f"{int(run_row['member_count'] or 0)} members totalling KSh {float(run_row['total_allocated'] or 0):,.2f}."
        ),
        target_path="/admin/savings/dividends",
        entity_type="dividend_runs",
        entity_id=run_id,
        notification_type="PENDING",
    )

    _log_audit(
        db,
        current_user.user_id,
        "FINANCE_DIVIDEND_RUN_SUBMITTED",
        "dividend_runs",
        run_id,
        {"status": "REVIEW"},
    )
    db.commit()
    return {"dividend_run_id": run_id, "status": "REVIEW"}


@router.post("/dividends/{run_id}/post")
def post_approved_dividend_run(
    run_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_finance(current_user, db, write=True)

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
    if run_row["status"] != "APPROVED":
        raise HTTPException(
            status_code=409,
            detail=f"Only APPROVED dividend runs can be posted (current status: {run_row['status']}).",
        )

    allocs = (
        db.execute(
            text(
                """
                SELECT
                    da.dividend_allocation_id,
                    da.member_account_id,
                    da.allocated_amount,
                    ma.member_id,
                    ma.account_number
                FROM dividend_allocations da
                JOIN member_accounts ma ON ma.member_account_id = da.member_account_id
                WHERE da.dividend_run_id = :rid
                  AND da.financial_transaction_id IS NULL
                  AND da.allocated_amount > 0
                """
            ),
            {"rid": run_id},
        )
        .mappings()
        .all()
    )
    if not allocs:
        raise HTTPException(
            status_code=400,
            detail="No unposted allocations remain in this dividend run.",
        )

    is_shares = run_row["account_type"] == "SHARE_CAPITAL"
    debit_gl_id = _resolve_gl_by_type_and_hint(
        db,
        "EXPENSE",
        ["DIVIDEND", "INTEREST", "DISTRIBUTION"],
    )
    credit_gl_id = _resolve_gl_by_type_and_hint(
        db,
        "EQUITY" if is_shares else "LIABILITY",
        ["SHARE", "CAPITAL"] if is_shares else ["SAVINGS", "DEPOSIT", "MEMBER"],
    )

    now_eat = datetime.now(EAT).replace(tzinfo=None)
    total_posted = Decimal("0.00")
    posted_count = 0

    for a in allocs:
        amt = _to_dec(a["allocated_amount"])
        if amt <= 0:
            continue
        tx_number = _generate_tx_number(db, "DIV")
        res = db.execute(
            text(
                """
                INSERT INTO financial_transactions (
                    transaction_number, transaction_type, member_id, transaction_date,
                    amount, currency, channel, external_reference, status, description,
                    created_by_user_id, posted_by_user_id, posted_at
                ) VALUES (
                    :tnum, 'DIVIDEND', :mid, :tdt,
                    :amt, 'KES', 'INTERNAL', :eref, 'POSTED', :desc,
                    :uid, :uid, NOW(3)
                )
                """
            ),
            {
                "tnum": tx_number,
                "mid": int(a["member_id"]),
                "tdt": now_eat,
                "amt": amt,
                "eref": f"DIV-{run_id}-{a['dividend_allocation_id']}",
                "desc": f"{run_row['run_name']} (FY {run_row['financial_year']}, {float(run_row['rate_percent']):.2f}%)"[
                    :500
                ],
                "uid": current_user.user_id,
            },
        )
        tx_id = int(res.lastrowid)

        db.execute(
            text(
                """
                INSERT INTO member_account_entries (
                    financial_transaction_id, member_account_id, entry_type, direction, amount
                ) VALUES (:tx_id, :maid, 'DIVIDEND', 'CREDIT', :amt)
                """
            ),
            {
                "tx_id": tx_id,
                "maid": int(a["member_account_id"]),
                "amt": amt,
            },
        )

        db.execute(
            text(
                """
                UPDATE dividend_allocations
                SET financial_transaction_id = :tx_id
                WHERE dividend_allocation_id = :aid
                """
            ),
            {"tx_id": tx_id, "aid": int(a["dividend_allocation_id"])},
        )

        _create_balanced_journal(
            db,
            tx_id=tx_id,
            entry_date=now_eat.date(),
            description=f"Dividend payout {tx_number} — {run_row['run_name']}",
            user_id=current_user.user_id,
            lines=[
                {
                    "gl_account_id": debit_gl_id,
                    "debit": amt,
                    "credit": 0,
                    "description": f"{run_row['run_name']} distribution",
                },
                {
                    "gl_account_id": credit_gl_id,
                    "member_account_id": int(a["member_account_id"]),
                    "debit": 0,
                    "credit": amt,
                    "description": f"Dividend credited to {a['account_number']}",
                },
            ],
        )

        _notify_member(
            db,
            int(a["member_id"]),
            "DIVIDEND_POSTED",
            f"Dividend Credited: {run_row['run_name']}",
            f"KSh {float(amt):,.2f} ({float(run_row['rate_percent']):.2f}%) has been credited to {a['account_number']} for FY {run_row['financial_year']}.",
            "/member/savings",
            "financial_transactions",
            tx_id,
        )
        total_posted += amt
        posted_count += 1

    db.execute(
        text(
            """
            UPDATE dividend_runs
            SET status = 'POSTED', posted_by_user_id = :uid
            WHERE dividend_run_id = :rid
            """
        ),
        {"uid": current_user.user_id, "rid": run_id},
    )

    notify_role(
        db,
        "ADMINISTRATOR",
        event_code="DIVIDEND_RUN_POSTED",
        title=f"Dividend Run Posted: {run_row['run_name']}",
        message=(
            f"{current_user.display_name} posted {run_row['run_name']} "
            f"for {posted_count} members totalling KSh {float(total_posted):,.2f}."
        ),
        target_path="/admin/savings/dividends",
        entity_type="dividend_runs",
        entity_id=run_id,
        notification_type="SUCCESS",
    )

    _log_audit(
        db,
        current_user.user_id,
        "FINANCE_DIVIDEND_RUN_POSTED",
        "dividend_runs",
        run_id,
        {
            "run_name": run_row["run_name"],
            "posted_count": posted_count,
            "total_posted": float(total_posted),
        },
    )
    db.commit()

    return {
        "dividend_run_id": run_id,
        "status": "POSTED",
        "posted_count": posted_count,
        "total_posted": float(total_posted),
    }



