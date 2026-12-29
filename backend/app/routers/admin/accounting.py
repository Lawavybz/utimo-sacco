import json
from datetime import datetime
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.core.notifications import notify_role
from app.db.session import get_db
from app.routers.auth import get_current_user
from models import User

from .common import EAT, _iso, _require_admin, _to_float

router = APIRouter()

ACCOUNT_TYPE_LABEL = {
    "BANK": "Bank Account",
    "MPESA_PAYBILL": "Mobile Money (Paybill)",
    "MPESA_TILL": "Mobile Money (Till)",
    "CASH_DRAWER": "Cash on Hand",
    "OTHER": "Treasury Account",
}


class ReconciliationDecisionRequest(BaseModel):
    decision: str = Field(..., max_length=20)  # COMPLETED | REOPENED
    reason: Optional[str] = Field(None, max_length=1000)


# ---------- Cash & Bank (Read-only Treasury View) ----------
@router.get("/accounting/cash-bank")
def get_admin_cash_bank(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_admin(current_user, db)

    rows = (
        db.execute(
            text(
                """
                SELECT
                    bca.bank_cash_account_id,
                    bca.account_name,
                    bca.account_type,
                    bca.masked_account_reference,
                    bca.gl_account_id,
                    bca.currency,
                    bca.status,
                    COALESCE((
                        SELECT SUM(jl.debit_amount - jl.credit_amount)
                        FROM journal_lines jl
                        JOIN journal_entries je ON je.journal_entry_id = jl.journal_entry_id
                        WHERE je.status = 'POSTED'
                          AND jl.gl_account_id = bca.gl_account_id
                    ), 0) AS ledger_balance,
                    (
                        SELECT MAX(COALESCE(je.posted_at, je.created_at))
                        FROM journal_lines jl
                        JOIN journal_entries je ON je.journal_entry_id = jl.journal_entry_id
                        WHERE je.status = 'POSTED'
                          AND jl.gl_account_id = bca.gl_account_id
                    ) AS last_synced_at,
                    COALESCE((
                        SELECT COUNT(*)
                        FROM reconciliation_matches rm
                        JOIN reconciliation_periods rp
                          ON rp.reconciliation_period_id = rm.reconciliation_period_id
                        WHERE rp.bank_cash_account_id = bca.bank_cash_account_id
                          AND rm.match_status = 'UNMATCHED'
                    ), 0) AS unmatched_count
                FROM bank_cash_accounts bca
                WHERE bca.status = 'ACTIVE'
                ORDER BY bca.bank_cash_account_id ASC
                """
            )
        )
        .mappings()
        .all()
    )

    accounts = [
        {
            "bank_cash_account_id": int(r["bank_cash_account_id"]),
            "name": r["account_name"],
            "account_type": r["account_type"],
            "category": ACCOUNT_TYPE_LABEL.get(r["account_type"], r["account_type"]),
            "number": r["masked_account_reference"] or f"GL #{r['gl_account_id']}",
            "currency": r["currency"] or "KES",
            "balance": round(_to_float(r["ledger_balance"]), 2),
            "unmatched_count": int(r["unmatched_count"] or 0),
            "last_synced_at": _iso(r["last_synced_at"]),
        }
        for r in rows
    ]

    total_liquidity = round(sum(a["balance"] for a in accounts), 2)

    return {
        "total_liquidity": total_liquidity,
        "account_count": len(accounts),
        "as_of_eat": datetime.now(EAT).isoformat(),
        "accounts": accounts,
    }


# ---------- Income & Expenses (Read-only GL Oversight) ----------
@router.get("/accounting/income-expenses")
def get_admin_income_expenses(
    date_from: Optional[str] = Query(None),
    date_to: Optional[str] = Query(None),
    entry_type: Optional[str] = Query("All"),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_admin(current_user, db)

    clauses = ["je.status = 'POSTED'", "ga.account_type IN ('INCOME', 'EXPENSE')"]
    params: dict = {}

    if date_from and date_from.strip():
        clauses.append("je.entry_date >= :date_from")
        params["date_from"] = date_from.strip()
    if date_to and date_to.strip():
        clauses.append("je.entry_date <= :date_to")
        params["date_to"] = date_to.strip()

    type_filter = (entry_type or "All").strip().upper()
    if type_filter in ("INCOME", "EXPENSE"):
        clauses.append("ga.account_type = :etype")
        params["etype"] = type_filter

    where_sql = " AND ".join(clauses)

    rows = (
        db.execute(
            text(
                f"""
                SELECT
                    jl.journal_line_id,
                    je.entry_number,
                    je.entry_date,
                    ga.account_code,
                    ga.account_name AS category,
                    ga.account_type,
                    COALESCE(jl.description, je.description) AS description,
                    jl.debit_amount,
                    jl.credit_amount,
                    u.display_name AS posted_by
                FROM journal_lines jl
                JOIN journal_entries je ON je.journal_entry_id = jl.journal_entry_id
                JOIN gl_accounts ga ON ga.gl_account_id = jl.gl_account_id
                LEFT JOIN users u ON u.user_id = je.posted_by_user_id
                WHERE {where_sql}
                ORDER BY je.entry_date DESC, jl.journal_line_id DESC
                LIMIT 250
                """
            ),
            params,
        )
        .mappings()
        .all()
    )

    entries = []
    total_income = 0.0
    total_expenses = 0.0
    for r in rows:
        is_income = r["account_type"] == "INCOME"
        dr = _to_float(r["debit_amount"])
        cr = _to_float(r["credit_amount"])
        amount = (cr - dr) if is_income else (dr - cr)
        if is_income:
            total_income += amount
        else:
            total_expenses += amount

        entries.append(
            {
                "id": int(r["journal_line_id"]),
                "entry_number": r["entry_number"],
                "date": _iso(r["entry_date"]),
                "account_code": r["account_code"],
                "category": r["category"],
                "type": "Income" if is_income else "Expense",
                "description": r["description"] or "Ledger entry",
                "amount": round(amount, 2),
                "posted_by": r["posted_by"] or "System",
            }
        )

    return {
        "kpis": {
            "total_income": round(total_income, 2),
            "total_expenses": round(total_expenses, 2),
            "net_surplus": round(total_income - total_expenses, 2),
        },
        "entries": entries,
    }


# ---------- Reconciliation Oversight (Maker-Checker with Finance) ----------
@router.get("/accounting/reconciliation")
def list_admin_reconciliations(
    status_filter: Optional[str] = Query("ALL", alias="status"),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_admin(current_user, db)

    clauses = ["1 = 1"]
    params: dict = {}
    sf = (status_filter or "ALL").strip().upper()
    if sf != "ALL":
        clauses.append("rp.status = :st")
        params["st"] = sf

    where_sql = " AND ".join(clauses)

    rows = (
        db.execute(
            text(
                f"""
                SELECT
                    rp.reconciliation_period_id,
                    rp.bank_cash_account_id,
                    bca.account_name,
                    bca.account_type,
                    rp.period_start,
                    rp.period_end,
                    rp.statement_opening_balance,
                    rp.statement_closing_balance,
                    COALESCE(rp.system_closing_balance, 0) AS system_closing_balance,
                    COALESCE(rp.difference_amount, 0) AS difference_amount,
                    rp.status,
                    rp.notes,
                    rp.prepared_at,
                    rp.completed_at,
                    u_prep.display_name AS prepared_by,
                    u_rev.display_name AS reviewed_by,
                    (
                        SELECT COUNT(*)
                        FROM reconciliation_matches rm
                        WHERE rm.reconciliation_period_id = rp.reconciliation_period_id
                          AND rm.match_status = 'UNMATCHED'
                    ) AS unmatched_count
                FROM reconciliation_periods rp
                JOIN bank_cash_accounts bca ON bca.bank_cash_account_id = rp.bank_cash_account_id
                LEFT JOIN users u_prep ON u_prep.user_id = rp.prepared_by_user_id
                LEFT JOIN users u_rev ON u_rev.user_id = rp.reviewed_by_user_id
                WHERE {where_sql}
                ORDER BY
                    CASE WHEN rp.status = 'SUBMITTED' THEN 0 ELSE 1 END ASC,
                    rp.period_end DESC,
                    rp.reconciliation_period_id DESC
                LIMIT 100
                """
            ),
            params,
        )
        .mappings()
        .all()
    )

    items = [
        {
            "reconciliation_period_id": int(r["reconciliation_period_id"]),
            "account_name": r["account_name"],
            "account_type": r["account_type"],
            "period_start": _iso(r["period_start"]),
            "period_end": _iso(r["period_end"]),
            "statement_balance": round(_to_float(r["statement_closing_balance"]), 2),
            "system_balance": round(_to_float(r["system_closing_balance"]), 2),
            "variance": round(_to_float(r["difference_amount"]), 2),
            "unmatched_count": int(r["unmatched_count"] or 0),
            "status": r["status"],
            "notes": r["notes"] or "",
            "prepared_by": r["prepared_by"] or "Finance Desk",
            "reviewed_by": r["reviewed_by"] or None,
            "prepared_at": _iso(r["prepared_at"]),
            "completed_at": _iso(r["completed_at"]),
        }
        for r in rows
    ]

    return {
        "submitted_count": sum(1 for i in items if i["status"] == "SUBMITTED"),
        "items": items,
    }


@router.post("/accounting/reconciliation/{period_id}/decision")
def decide_admin_reconciliation(
    period_id: int,
    payload: ReconciliationDecisionRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_admin(current_user, db)

    decision = payload.decision.strip().upper()
    if decision not in {"COMPLETED", "REOPENED"}:
        raise HTTPException(
            status_code=422,
            detail="Decision must be COMPLETED or REOPENED.",
        )

    reason = (payload.reason or "").strip()
    if decision == "REOPENED" and len(reason) < 5:
        raise HTTPException(
            status_code=422,
            detail="Please provide a brief reason (at least 5 characters) when reopening a period.",
        )

    period = (
        db.execute(
            text(
                """
                SELECT
                    rp.reconciliation_period_id,
                    rp.status,
                    rp.period_start,
                    rp.period_end,
                    rp.notes,
                    bca.account_name
                FROM reconciliation_periods rp
                JOIN bank_cash_accounts bca ON bca.bank_cash_account_id = rp.bank_cash_account_id
                WHERE rp.reconciliation_period_id = :pid
                """
            ),
            {"pid": period_id},
        )
        .mappings()
        .first()
    )
    if not period:
        raise HTTPException(status_code=404, detail="Reconciliation period not found.")
    if period["status"] != "SUBMITTED":
        raise HTTPException(
            status_code=409,
            detail=f"Only SUBMITTED reconciliation periods can be reviewed (current status: {period['status']}).",
        )

    now_eat = datetime.now(EAT).replace(tzinfo=None)
    existing_notes = (period["notes"] or "").strip()
    review_note = (
        f"[Admin {'Approved' if decision == 'COMPLETED' else 'Reopened'} by {current_user.display_name}] {reason}"
        if reason
        else f"[Admin Approved by {current_user.display_name}]"
    )
    combined_notes = f"{existing_notes}\n{review_note}".strip()

    db.execute(
        text(
            """
            UPDATE reconciliation_periods
            SET status = :st,
                reviewed_by_user_id = :uid,
                completed_at = :cat,
                notes = :notes
            WHERE reconciliation_period_id = :pid
            """
        ),
        {
            "st": decision,
            "uid": current_user.user_id,
            "cat": now_eat if decision == "COMPLETED" else None,
            "notes": combined_notes,
            "pid": period_id,
        },
    )

    notify_role(
        db,
        "ACCOUNTANT",
        event_code=f"RECONCILIATION_{decision}",
        title=f"Reconciliation {decision.title()}: {period['account_name']}",
        message=(
            f"{current_user.display_name} signed off reconciliation period "
            f"{period['period_start']} to {period['period_end']} for {period['account_name']}."
            if decision == "COMPLETED"
            else f"{current_user.display_name} reopened reconciliation period "
            f"{period['period_start']} to {period['period_end']} for {period['account_name']}. Reason: {reason}"
        ),
        target_path="/finance/reconciliation",
        entity_type="reconciliation_periods",
        entity_id=period_id,
        notification_type="SUCCESS" if decision == "COMPLETED" else "WARNING",
    )

    db.execute(
        text(
            """
            INSERT INTO audit_logs (
                actor_user_id, action_code, entity_type, entity_id, after_data, reason
            ) VALUES (
                :uid, :action_code, 'reconciliation_periods', :pid, :after_data, :reason
            )
            """
        ),
        {
            "uid": current_user.user_id,
            "action_code": f"ADMIN_RECON_{decision}",
            "pid": period_id,
            "after_data": json.dumps(
                {
                    "account_name": period["account_name"],
                    "period_start": _iso(period["period_start"]),
                    "period_end": _iso(period["period_end"]),
                    "status": decision,
                }
            ),
            "reason": reason or f"Administrator marked reconciliation as {decision}.",
        },
    )

    db.commit()
    return {"ok": True, "reconciliation_period_id": period_id, "status": decision}