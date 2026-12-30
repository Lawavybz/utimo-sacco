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

# ---------- Reversals & Adjustments ----------
@router.get("/reversals")
def list_reversals(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_finance(current_user, db)
    rows = (
        db.execute(
            text(
                """
            SELECT adj.financial_transaction_id, adj.transaction_number AS corr_ref,
                   adj.transaction_type, adj.amount, adj.status, adj.description, adj.created_at,
                   orig.transaction_number AS orig_ref,
                   m.member_number, m.first_name, m.middle_name, m.last_name,
                   u.display_name AS requested_by
            FROM financial_transactions adj
            LEFT JOIN financial_transactions orig ON orig.financial_transaction_id = adj.reversal_of_transaction_id
            LEFT JOIN members m ON m.member_id = adj.member_id
            LEFT JOIN users u ON u.user_id = adj.created_by_user_id
            WHERE adj.transaction_type IN ('REVERSAL', 'ADJUSTMENT')
               OR adj.reversal_of_transaction_id IS NOT NULL
            ORDER BY adj.created_at DESC, adj.financial_transaction_id DESC
            LIMIT 100
            """
            )
        )
        .mappings()
        .all()
    )

    return {
        "items": [
            {
                "id": int(r["financial_transaction_id"]),
                "corr_ref": r["corr_ref"],
                "orig_ref": r["orig_ref"] or "—",
                "member": f"{_full_name(r['first_name'], r['middle_name'], r['last_name'])} ({r['member_number']})"
                if r["member_number"]
                else "SACCO Internal",
                "type": "Full Reversal"
                if r["transaction_type"] == "REVERSAL"
                else "Adjustment",
                "amount": _to_float(r["amount"]),
                "requested_by": _short_staff_name(r["requested_by"]),
                "status": r["status"],
                "description": r["description"],
                "created_at": _iso(r["created_at"]),
            }
            for r in rows
        ]
    }


@router.post("/reversals")
def create_reversal_request(
    payload: ReversalCreateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_finance(current_user, db, write=True)
    orig = (
        db.execute(
            text(
                """
            SELECT financial_transaction_id, transaction_number, member_id, loan_id,
                   amount, channel, status
            FROM financial_transactions
            WHERE transaction_number = :r OR external_reference = :r
            LIMIT 1
            """
            ),
            {"r": payload.original_ref.strip()},
        )
        .mappings()
        .first()
    )
    if not orig:
        raise HTTPException(
            status_code=404, detail="Original posted transaction not found."
        )
    if orig["status"] != "POSTED":
        raise HTTPException(
            status_code=400,
            detail="Only POSTED transactions can be reversed or adjusted.",
        )

    amt = _to_dec(payload.amount)
    if amt > _to_dec(orig["amount"]):
        raise HTTPException(
            status_code=400,
            detail="Adjustment amount cannot exceed original posted amount.",
        )

    tx_type = (
        "REVERSAL"
        if payload.correction_type.upper() == "FULL_REVERSAL"
        else "ADJUSTMENT"
    )
    tx_number = _generate_tx_number(db, "ADJ")
    desc = payload.reason.strip()
    if payload.supporting_reference:
        desc = f"{desc} | Support Ref: {payload.supporting_reference.strip()}"

    res = db.execute(
        text(
            """
            INSERT INTO financial_transactions (
                transaction_number, transaction_type, member_id, loan_id, transaction_date,
                amount, currency, channel, status, description, reversal_of_transaction_id,
                created_by_user_id
            ) VALUES (
                :tnum, :ttype, :mid, :lid, NOW(3),
                :amt, 'KES', 'INTERNAL', 'PENDING', :desc, :orig_id, :uid
            )
            """
        ),
        {
            "tnum": tx_number,
            "ttype": tx_type,
            "mid": orig["member_id"],
            "lid": orig["loan_id"],
            "amt": amt,
            "desc": desc[:500],
            "orig_id": orig["financial_transaction_id"],
            "uid": current_user.user_id,
        },
    )
    adj_id = int(res.lastrowid)
    _log_audit(
        db,
        current_user.user_id,
        "FINANCE_REVERSAL_REQUESTED",
        "financial_transactions",
        adj_id,
        {
            "corr_ref": tx_number,
            "orig_ref": orig["transaction_number"],
            "amount": float(amt),
        },
        desc,
    )
    notify_role(
        db,
        "ADMINISTRATOR",
        event_code="REVERSAL_REQUESTED",
        title=f"Reversal Request Pending ({tx_number})",
        message=f"{current_user.display_name} requested a {tx_type.lower()} of KSh {float(amt):,.2f} for {orig['transaction_number']}.",
        target_path="/admin/transactions/reversals",
        entity_type="financial_transactions",
        entity_id=adj_id,
        notification_type="PENDING",
    )

    notify_role(
        db,
        "ACCOUNTANT",
        event_code="REVERSAL_REQUESTED",
        title=f"Reversal Request Pending ({tx_number})",
        message=f"{current_user.display_name} requested a {tx_type.lower()} of KSh {float(amt):,.2f} for {orig['transaction_number']}.",
        target_path="/finance/reversals",
        entity_type="financial_transactions",
        entity_id=adj_id,
        notification_type="PENDING",
        exclude_user_id=current_user.user_id,
    )

    db.commit()

    return {
        "id": adj_id,
        "corr_ref": tx_number,
        "orig_ref": orig["transaction_number"],
        "status": "PENDING",
        "amount": float(amt),
    }


@router.post("/reversals/{tx_ref}/decide")
def decide_reversal(
    tx_ref: str,
    payload: ReversalDecisionRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    roles = _require_finance(current_user, db, write=True)
    decision = payload.decision.strip().upper()
    if decision not in {"APPROVED", "REJECTED"}:
        raise HTTPException(
            status_code=400, detail="decision must be APPROVED or REJECTED."
        )

    adj = (
        db.execute(
            text(
                """
            SELECT financial_transaction_id, transaction_number, transaction_type,
                   member_id, loan_id, amount, status, reversal_of_transaction_id,
                   created_by_user_id
            FROM financial_transactions
            WHERE transaction_number = :r
            LIMIT 1
            """
            ),
            {"r": tx_ref.strip()},
        )
        .mappings()
        .first()
    )
    if not adj:
        raise HTTPException(status_code=404, detail="Correction entry not found.")
    if adj["status"] != "PENDING":
        raise HTTPException(
            status_code=400, detail="Correction entry is already finalized."
        )
    if (
        int(adj["created_by_user_id"]) == current_user.user_id
        and "ADMINISTRATOR" not in roles
    ):
        raise HTTPException(
            status_code=403,
            detail="Maker-checker control: a second supervisor must approve this reversal.",
        )

    db.execute(
        text(
            """
            INSERT INTO transaction_approval_events (
                financial_transaction_id, approval_step, reviewer_user_id, decision, reason
            ) VALUES (:tid, 1, :uid, :dec, :reason)
            """
        ),
        {
            "tid": adj["financial_transaction_id"],
            "uid": current_user.user_id,
            "dec": decision,
            "reason": payload.reason,
        },
    )

    if decision == "REJECTED":
        db.execute(
            text(
                "UPDATE financial_transactions SET status = 'REJECTED', posted_by_user_id = :uid, posted_at = NOW(3) WHERE financial_transaction_id = :tid"
            ),
            {"uid": current_user.user_id, "tid": adj["financial_transaction_id"]},
        )
    else:
        db.execute(
            text(
                "UPDATE financial_transactions SET status = 'POSTED', posted_by_user_id = :uid, posted_at = NOW(3) WHERE financial_transaction_id = :tid"
            ),
            {"uid": current_user.user_id, "tid": adj["financial_transaction_id"]},
        )
        if adj["reversal_of_transaction_id"] and adj["transaction_type"] == "REVERSAL":
            db.execute(
                text(
                    "UPDATE financial_transactions SET status = 'REVERSED' WHERE financial_transaction_id = :oid"
                ),
                {"oid": adj["reversal_of_transaction_id"]},
            )
            orig_lines = (
                db.execute(
                    text(
                        """
                    SELECT jl.gl_account_id, jl.member_account_id, jl.loan_id,
                           jl.bank_cash_account_id, jl.debit_amount, jl.credit_amount
                    FROM journal_entries je
                    JOIN journal_lines jl ON jl.journal_entry_id = je.journal_entry_id
                    WHERE je.financial_transaction_id = :oid
                    """
                    ),
                    {"oid": adj["reversal_of_transaction_id"]},
                )
                .mappings()
                .all()
            )
            if orig_lines:
                rev_lines = [
                    {
                        "gl_account_id": l["gl_account_id"],
                        "member_account_id": l["member_account_id"],
                        "loan_id": l["loan_id"],
                        "bank_cash_account_id": l["bank_cash_account_id"],
                        "debit": _to_float(l["credit_amount"]),
                        "credit": _to_float(l["debit_amount"]),
                        "description": f"Reversal {adj['transaction_number']}",
                    }
                    for l in orig_lines
                ]
                _create_balanced_journal(
                    db,
                    tx_id=int(adj["financial_transaction_id"]),
                    entry_date=datetime.now(EAT).date(),
                    description=f"Approved reversal {adj['transaction_number']}",
                    user_id=current_user.user_id,
                    lines=rev_lines,
                )

    _log_audit(
        db,
        current_user.user_id,
        f"FINANCE_REVERSAL_{decision}",
        "financial_transactions",
        int(adj["financial_transaction_id"]),
        {"corr_ref": adj["transaction_number"]},
        payload.reason,
    )
    notify_role(
        db,
        "ADMINISTRATOR",
        event_code=f"REVERSAL_{decision}",
        title=f"Reversal {decision.title()} ({adj['transaction_number']})",
        message=f"{current_user.display_name} marked {adj['transaction_number']} as {decision}. Reason: {payload.reason[:200]}",
        target_path="/admin/transactions/reversals",
        entity_type="financial_transactions",
        entity_id=int(adj["financial_transaction_id"]),
        notification_type="SUCCESS" if decision == "APPROVED" else "WARNING",
        exclude_user_id=current_user.user_id,
    )

    # Notify the original requester
    if int(adj["created_by_user_id"]) != current_user.user_id:
        db.execute(
            text(
                """
                INSERT INTO notifications
                    (user_id, event_code, notification_type, title, message, target_path, entity_type, entity_id)
                VALUES
                    (:uid, :ecode, :ntype, :title, :msg, '/finance/reversals', 'financial_transactions', :eid)
                """
            ),
            {
                "uid": int(adj["created_by_user_id"]),
                "ecode": f"REVERSAL_{decision}",
                "ntype": "SUCCESS" if decision == "APPROVED" else "WARNING",
                "title": f"Reversal {decision.title()} ({adj['transaction_number']})",
                "msg": f"{current_user.display_name} marked your request {adj['transaction_number']} as {decision}.",
                "eid": int(adj["financial_transaction_id"]),
            },
        )

    # Notify affected member if an approved reversal changed their ledger
    if decision == "APPROVED" and adj.get("member_id"):
        _notify_member(
            db,
            int(adj["member_id"]),
            "TRANSACTION_REVERSED",
            f"Transaction Adjusted: {adj['transaction_number']}",
            f"A correction of KSh {float(adj['amount']):,.2f} has been posted to your account.",
            "/member/statements",
            "financial_transactions",
            int(adj["financial_transaction_id"]),
        )

    db.commit()
    return {"corr_ref": adj["transaction_number"], "decision": decision}


