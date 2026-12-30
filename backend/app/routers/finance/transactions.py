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

# ---------- Record Contribution / Share Purchase ----------
@router.post("/contributions")
def record_contribution(
    payload: ContributionRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_finance(current_user, db, write=True)
    acct_type = payload.account_type.strip().lower()
    if acct_type not in {"savings", "shares"}:
        raise HTTPException(
            status_code=400, detail="account_type must be 'savings' or 'shares'."
        )

    member = (
        db.execute(
            text(
                "SELECT member_id, member_number, first_name, middle_name, last_name FROM members WHERE member_id = :mid"
            ),
            {"mid": payload.member_id},
        )
        .mappings()
        .first()
    )
    if not member:
        raise HTTPException(status_code=404, detail="Member not found.")

    ma = _get_or_create_member_account(db, payload.member_id, acct_type)
    channel_enum = _normalize_channel(payload.channel)
    tx_type = "CONTRIBUTION" if acct_type == "savings" else "SHARE_PURCHASE"
    prefix = "SAV" if acct_type == "savings" else "SHR"
    tx_number = _generate_tx_number(db, prefix)
    tx_dt = _parse_tx_datetime(payload.transaction_date)
    amt = _to_dec(payload.amount)

    bca_id, cash_gl_id = _resolve_cash_account(db, channel_enum)
    credit_gl_id = _resolve_gl_by_type_and_hint(
        db,
        "EQUITY" if acct_type == "shares" else "LIABILITY",
        ["SHARE", "CAPITAL"]
        if acct_type == "shares"
        else ["SAVINGS", "DEPOSIT", "MEMBER"],
    )

    try:
        res = db.execute(
            text(
                """
                INSERT INTO financial_transactions (
                    transaction_number, transaction_type, member_id, transaction_date,
                    amount, currency, channel, external_reference, status, description,
                    created_by_user_id, posted_by_user_id, posted_at
                ) VALUES (
                    :tnum, :ttype, :mid, :tdt,
                    :amt, 'KES', :chan, :eref, 'POSTED', :desc,
                    :uid, :uid, NOW(3)
                )
                """
            ),
            {
                "tnum": tx_number,
                "ttype": tx_type,
                "mid": payload.member_id,
                "tdt": tx_dt,
                "amt": amt,
                "chan": channel_enum,
                "eref": payload.external_reference.strip(),
                "desc": (
                    payload.description
                    or f"{TX_TYPE_LABEL[tx_type]} — {ma['account_number']}"
                )[:500],
                "uid": current_user.user_id,
            },
        )
        tx_id = int(res.lastrowid)

        db.execute(
            text(
                """
                INSERT INTO member_account_entries (
                    financial_transaction_id, member_account_id, entry_type, direction, amount
                ) VALUES (
                    :tx_id, :ma_id, :etype, 'CREDIT', :amt
                )
                """
            ),
            {
                "tx_id": tx_id,
                "ma_id": ma["member_account_id"],
                "etype": tx_type,
                "amt": amt,
            },
        )

        _create_balanced_journal(
            db,
            tx_id=tx_id,
            entry_date=tx_dt.date(),
            description=f"{TX_TYPE_LABEL[tx_type]} {tx_number} ({member['member_number']})",
            user_id=current_user.user_id,
            lines=[
                {
                    "gl_account_id": cash_gl_id,
                    "bank_cash_account_id": bca_id,
                    "debit": amt,
                    "credit": 0,
                    "description": f"Deposit received via {CHANNEL_LABEL[channel_enum]}",
                },
                {
                    "gl_account_id": credit_gl_id,
                    "member_account_id": ma["member_account_id"],
                    "debit": 0,
                    "credit": amt,
                    "description": f"Credit {ma['account_number']}",
                },
            ],
        )

        _log_audit(
            db,
            current_user.user_id,
            f"FINANCE_{tx_type}_POSTED",
            "financial_transactions",
            tx_id,
            {
                "transaction_number": tx_number,
                "amount": float(amt),
                "channel": channel_enum,
            },
            payload.description,
        )
        _notify_member(
            db,
            payload.member_id,
            f"{tx_type}_POSTED",
            f"Contribution Posted: {tx_number}",
            f"KSh {float(amt):,.2f} has been credited to {ma['account_number']} via {CHANNEL_LABEL[channel_enum]}.",
            "/member/savings",
            "financial_transactions",
            tx_id,
        )
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Duplicate payment reference '{payload.external_reference}' for channel {CHANNEL_LABEL[channel_enum]}.",
        )

    return {
        "receipt_no": tx_number,
        "financial_transaction_id": tx_id,
        "member_name": _full_name(
            member["first_name"], member["middle_name"], member["last_name"]
        ),
        "member_number": member["member_number"],
        "account_number": ma["account_number"],
        "destination": f"{'Savings Contribution' if acct_type == 'savings' else 'Share Capital'} ({ma['account_number']})",
        "amount": float(amt),
        "channel": CHANNEL_LABEL[channel_enum],
        "reference": payload.external_reference.strip(),
        "transaction_date": tx_dt.date().isoformat(),
        "posted_by": current_user.display_name,
    }


# ---------- Record Withdrawal ----------
@router.post("/withdrawals")
def record_withdrawal(
    payload: WithdrawalRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_finance(current_user, db, write=True)
    member = (
        db.execute(
            text(
                "SELECT member_id, member_number, first_name, middle_name, last_name FROM members WHERE member_id = :mid"
            ),
            {"mid": payload.member_id},
        )
        .mappings()
        .first()
    )
    if not member:
        raise HTTPException(status_code=404, detail="Member not found.")

    ma = _get_or_create_member_account(db, payload.member_id, "savings")
    avail = _to_float(
        db.execute(
            text(
                "SELECT current_balance FROM v_member_account_balances WHERE member_account_id = :maid"
            ),
            {"maid": ma["member_account_id"]},
        ).scalar()
    )
    amt = _to_dec(payload.amount)
    if float(amt) > avail:
        raise HTTPException(
            status_code=400,
            detail=f"Insufficient posted balance. Available: KSh {avail:,.2f}.",
        )

    channel_enum = _normalize_channel(payload.channel)
    tx_number = _generate_tx_number(db, "WDR")
    needs_approval = float(amt) > 50000.0
    tx_status = "PENDING" if needs_approval else "POSTED"
    now_eat = datetime.now(EAT).replace(tzinfo=None)

    try:
        res = db.execute(
            text(
                """
                INSERT INTO financial_transactions (
                    transaction_number, transaction_type, member_id, transaction_date,
                    amount, currency, channel, external_reference, status, description,
                    created_by_user_id, posted_by_user_id, posted_at
                ) VALUES (
                    :tnum, 'WITHDRAWAL', :mid, :tdt,
                    :amt, 'KES', :chan, :eref, :st, :desc,
                    :uid, :puid, :pat
                )
                """
            ),
            {
                "tnum": tx_number,
                "mid": payload.member_id,
                "tdt": now_eat,
                "amt": amt,
                "chan": channel_enum,
                "eref": payload.external_reference.strip(),
                "st": tx_status,
                "desc": (
                    payload.description
                    or f"Permitted withdrawal — {ma['account_number']}"
                )[:500],
                "uid": current_user.user_id,
                "puid": None if needs_approval else current_user.user_id,
                "pat": None if needs_approval else now_eat,
            },
        )
        tx_id = int(res.lastrowid)

        db.execute(
            text(
                """
                INSERT INTO withdrawal_requests (
                    request_number, member_account_id, requested_amount,
                    notice_period_days, status, paid_transaction_id
                ) VALUES (
                    :rnum, :maid, :amt, 0, :wst, :tx_id
                )
                """
            ),
            {
                "rnum": _generate_withdrawal_req_number(db),
                "maid": ma["member_account_id"],
                "amt": amt,
                "wst": "SUBMITTED" if needs_approval else "PAID",
                "tx_id": tx_id,
            },
        )

        if not needs_approval:
            bca_id, cash_gl_id = _resolve_cash_account(db, channel_enum)
            sav_gl_id = _resolve_gl_by_type_and_hint(
                db, "LIABILITY", ["SAVINGS", "DEPOSIT", "MEMBER"]
            )
            db.execute(
                text(
                    """
                    INSERT INTO member_account_entries (
                        financial_transaction_id, member_account_id, entry_type, direction, amount
                    ) VALUES (:tx_id, :maid, 'WITHDRAWAL', 'DEBIT', :amt)
                    """
                ),
                {"tx_id": tx_id, "maid": ma["member_account_id"], "amt": amt},
            )
            _create_balanced_journal(
                db,
                tx_id=tx_id,
                entry_date=now_eat.date(),
                description=f"Withdrawal {tx_number} ({member['member_number']})",
                user_id=current_user.user_id,
                lines=[
                    {
                        "gl_account_id": sav_gl_id,
                        "member_account_id": ma["member_account_id"],
                        "debit": amt,
                        "credit": 0,
                        "description": f"Debit {ma['account_number']}",
                    },
                    {
                        "gl_account_id": cash_gl_id,
                        "bank_cash_account_id": bca_id,
                        "debit": 0,
                        "credit": amt,
                        "description": f"Payout via {CHANNEL_LABEL[channel_enum]}",
                    },
                ],
            )
            _notify_member(
                db,
                payload.member_id,
                "WITHDRAWAL_PAID",
                f"Withdrawal Processed: {tx_number}",
                f"KSh {float(amt):,.2f} has been paid out from {ma['account_number']} via {CHANNEL_LABEL[channel_enum]}.",
                "/member/savings",
                "financial_transactions",
                tx_id,
            )

        _log_audit(
            db,
            current_user.user_id,
            "FINANCE_WITHDRAWAL_RECORDED",
            "financial_transactions",
            tx_id,
            {
                "transaction_number": tx_number,
                "status": tx_status,
                "amount": float(amt),
            },
            payload.description,
        )

        if needs_approval:
            notify_role(
                db,
                "ADMINISTRATOR",
                event_code="WITHDRAWAL_APPROVAL_REQUIRED",
                title=f"Withdrawal Approval Needed ({tx_number})",
                message=f"{current_user.display_name} recorded a withdrawal of KSh {float(amt):,.2f} for {member['member_number']} awaiting approval.",
                target_path="/admin/savings/withdrawals",
                entity_type="financial_transactions",
                entity_id=tx_id,
                notification_type="PENDING",
            )

            _notify_member(
                db,
                payload.member_id,
                "WITHDRAWAL_PENDING_APPROVAL",
                f"Withdrawal Awaiting Approval: {tx_number}",
                f"Your withdrawal of KSh {float(amt):,.2f} from {ma['account_number']} has been submitted for administrator approval.",
                "/member/savings",
                "financial_transactions",
                tx_id,
            )

        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=409,
            detail=f"Duplicate payout reference '{payload.external_reference}' for channel {CHANNEL_LABEL[channel_enum]}.",
        )

    return {
        "transaction_number": tx_number,
        "status": tx_status,
        "requires_approval": needs_approval,
        "amount": float(amt),
        "member_name": _full_name(
            member["first_name"], member["middle_name"], member["last_name"]
        ),
        "channel": CHANNEL_LABEL[channel_enum],
    }


# ---------- Record Loan Repayment ----------
@router.post("/repayments")
def record_loan_repayment(
    payload: RepaymentRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_finance(current_user, db, write=True)
    loan = (
        db.execute(
            text(
                """
            SELECT l.loan_id, l.loan_number, l.member_id, l.principal_approved, l.status,
                   m.member_number, m.first_name, m.middle_name, m.last_name,
                   COALESCE(rt.principal_repaid, 0) AS principal_repaid
            FROM loans l
            JOIN members m ON m.member_id = l.member_id
            LEFT JOIN v_loan_repayment_totals rt ON rt.loan_id = l.loan_id
            WHERE l.loan_id = :lid
            LIMIT 1
            """
            ),
            {"lid": payload.loan_id},
        )
        .mappings()
        .first()
    )
    if not loan:
        raise HTTPException(status_code=404, detail="Loan not found.")

    amt = _to_dec(payload.amount)
    channel_enum = _normalize_channel(payload.channel)
    tx_number = _generate_tx_number(db, "RPY")
    tx_dt = _parse_tx_datetime(payload.repayment_date)

    # Determine allocation: interest portion on earliest unpaid installment, rest to principal
    next_inst = (
        db.execute(
            text(
                """
            SELECT loan_installment_id, installment_number, principal_due, interest_due, fees_due, status
            FROM loan_installments
            WHERE loan_id = :lid AND status IN ('OVERDUE', 'PARTIALLY_PAID', 'SCHEDULED')
            ORDER BY installment_number ASC
            LIMIT 1
            """
            ),
            {"lid": payload.loan_id},
        )
        .mappings()
        .first()
    )

    interest_target = (
        _to_dec(next_inst["interest_due"]) if next_inst else Decimal("0.00")
    )
    interest_applied = min(amt, interest_target)
    principal_applied = amt - interest_applied

    bca_id, cash_gl_id = _resolve_cash_account(db, channel_enum)
    loan_gl_id = _resolve_gl_by_type_and_hint(
        db, "ASSET", ["LOAN", "RECEIVABLE", "PORTFOLIO"]
    )
    interest_gl_id = _resolve_gl_by_type_and_hint(db, "INCOME", ["INTEREST", "LOAN"])

    try:
        res = db.execute(
            text(
                """
                INSERT INTO financial_transactions (
                    transaction_number, transaction_type, member_id, loan_id, transaction_date,
                    amount, currency, channel, external_reference, status, description,
                    created_by_user_id, posted_by_user_id, posted_at
                ) VALUES (
                    :tnum, 'LOAN_REPAYMENT', :mid, :lid, :tdt,
                    :amt, 'KES', :chan, :eref, 'POSTED', :desc,
                    :uid, :uid, NOW(3)
                )
                """
            ),
            {
                "tnum": tx_number,
                "mid": loan["member_id"],
                "lid": loan["loan_id"],
                "tdt": tx_dt,
                "amt": amt,
                "chan": channel_enum,
                "eref": payload.external_reference.strip(),
                "desc": (
                    payload.description or f"Loan repayment — {loan['loan_number']}"
                )[:500],
                "uid": current_user.user_id,
            },
        )
        tx_id = int(res.lastrowid)

        rpy_res = db.execute(
            text(
                """
                INSERT INTO loan_repayments (financial_transaction_id, received_by_user_id)
                VALUES (:tx_id, :uid)
                """
            ),
            {"tx_id": tx_id, "uid": current_user.user_id},
        )
        rpy_id = int(rpy_res.lastrowid)

        inst_id = int(next_inst["loan_installment_id"]) if next_inst else None
        if interest_applied > 0:
            db.execute(
                text(
                    """
                    INSERT INTO repayment_allocations (loan_repayment_id, loan_installment_id, component, amount)
                    VALUES (:rid, :iid, 'INTEREST', :amt)
                    """
                ),
                {"rid": rpy_id, "iid": inst_id, "amt": interest_applied},
            )
        if principal_applied > 0:
            db.execute(
                text(
                    """
                    INSERT INTO repayment_allocations (loan_repayment_id, loan_installment_id, component, amount)
                    VALUES (:rid, :iid, 'PRINCIPAL', :amt)
                    """
                ),
                {"rid": rpy_id, "iid": inst_id, "amt": principal_applied},
            )

        if next_inst:
            due_total = (
                _to_dec(next_inst["principal_due"])
                + _to_dec(next_inst["interest_due"])
                + _to_dec(next_inst["fees_due"])
            )
            new_inst_status = "PAID" if amt >= due_total else "PARTIALLY_PAID"
            db.execute(
                text(
                    "UPDATE loan_installments SET status = :st WHERE loan_installment_id = :iid"
                ),
                {"st": new_inst_status, "iid": inst_id},
            )

        new_balance = max(
            0.0,
            _to_float(loan["principal_approved"])
            - _to_float(loan["principal_repaid"])
            - float(principal_applied),
        )
        if new_balance <= 0.0:
            db.execute(
                text(
                    "UPDATE loans SET status = 'PAID_OFF', closed_at = NOW(3) WHERE loan_id = :lid"
                ),
                {"lid": loan["loan_id"]},
            )

        lines = [
            {
                "gl_account_id": cash_gl_id,
                "bank_cash_account_id": bca_id,
                "debit": amt,
                "credit": 0,
                "description": f"Repayment received via {CHANNEL_LABEL[channel_enum]}",
            }
        ]
        if principal_applied > 0:
            lines.append(
                {
                    "gl_account_id": loan_gl_id,
                    "loan_id": loan["loan_id"],
                    "debit": 0,
                    "credit": principal_applied,
                    "description": f"Principal reduction {loan['loan_number']}",
                }
            )
        if interest_applied > 0:
            lines.append(
                {
                    "gl_account_id": interest_gl_id,
                    "loan_id": loan["loan_id"],
                    "debit": 0,
                    "credit": interest_applied,
                    "description": f"Interest income {loan['loan_number']}",
                }
            )

        _create_balanced_journal(
            db,
            tx_id=tx_id,
            entry_date=tx_dt.date(),
            description=f"Loan Repayment {tx_number} ({loan['loan_number']})",
            user_id=current_user.user_id,
            lines=lines,
        )
        _log_audit(
            db,
            current_user.user_id,
            "FINANCE_REPAYMENT_POSTED",
            "financial_transactions",
            tx_id,
            {
                "transaction_number": tx_number,
                "loan_number": loan["loan_number"],
                "amount": float(amt),
            },
            payload.description,
        )
        _notify_member(
            db,
            int(loan["member_id"]),
            "LOAN_REPAYMENT_POSTED",
            f"Loan Repayment Posted: {tx_number}",
            f"KSh {float(amt):,.2f} has been applied to {loan['loan_number']}. Remaining principal: KSh {new_balance:,.2f}.",
            "/member/loans/active",
            "financial_transactions",
            tx_id,
        )
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=409,
            detail=f"Duplicate payment reference '{payload.external_reference}' for channel {CHANNEL_LABEL[channel_enum]}.",
        )

    return {
        "receipt_no": tx_number,
        "loan_number": loan["loan_number"],
        "member": f"{_full_name(loan['first_name'], loan['middle_name'], loan['last_name'])} ({loan['member_number']})",
        "amount": float(amt),
        "principal_applied": float(principal_applied),
        "interest_applied": float(interest_applied),
        "new_balance": new_balance,
        "channel": CHANNEL_LABEL[channel_enum],
        "reference": payload.external_reference.strip(),
        "repayment_date": tx_dt.date().isoformat(),
    }


# ---------- Transaction History ----------
@router.get("/transactions")
def list_transactions(
    search: Optional[str] = Query(None),
    transaction_type: Optional[str] = Query(None),
    status_filter: Optional[str] = Query(None, alias="status"),
    channel: Optional[str] = Query(None),
    staff: Optional[str] = Query(None),
    date_from: Optional[str] = Query(None),
    date_to: Optional[str] = Query(None),
    limit: int = Query(200, ge=1, le=500),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_finance(current_user, db)
    clauses = []
    params = {"lim": limit}
    if search and search.strip():
        params["q"] = f"%{search.strip()}%"
        clauses.append(
            "(ft.transaction_number LIKE :q OR ft.external_reference LIKE :q OR m.member_number LIKE :q OR m.first_name LIKE :q OR m.last_name LIKE :q OR u.display_name LIKE :q)"
        )
    if transaction_type and transaction_type != "All":
        params["ttype"] = transaction_type
        clauses.append("ft.transaction_type = :ttype")
    if status_filter and status_filter != "All":
        params["st"] = status_filter
        clauses.append("ft.status = :st")
    if channel and channel != "All":
        params["chan"] = _normalize_channel(channel)
        clauses.append("ft.channel = :chan")
    if staff and staff != "All":
        params["staff"] = f"%{staff.strip()}%"
        clauses.append("u.display_name LIKE :staff")
    if date_from:
        params["dfrom"] = date_from
        clauses.append("DATE(ft.transaction_date) >= :dfrom")
    if date_to:
        params["dto"] = date_to
        clauses.append("DATE(ft.transaction_date) <= :dto")

    where_sql = f"WHERE {' AND '.join(clauses)}" if clauses else ""
    rows = (
        db.execute(
            text(
                f"""
            SELECT ft.financial_transaction_id, ft.transaction_number, ft.transaction_type,
                   ft.transaction_date, ft.amount, ft.channel, ft.external_reference,
                   ft.status, ft.description,
                   m.member_number, m.first_name, m.middle_name, m.last_name,
                   l.loan_number,
                   u.display_name AS staff_name
            FROM financial_transactions ft
            LEFT JOIN members m ON m.member_id = ft.member_id
            LEFT JOIN loans l ON l.loan_id = ft.loan_id
            LEFT JOIN users u ON u.user_id = ft.created_by_user_id
            {where_sql}
            ORDER BY ft.transaction_date DESC, ft.financial_transaction_id DESC
            LIMIT :lim
            """
            ),
            params,
        )
        .mappings()
        .all()
    )

    items = [
        {
            "id": int(r["financial_transaction_id"]),
            "date": _iso(r["transaction_date"]),
            "ref": r["transaction_number"],
            "external_reference": r["external_reference"],
            "member": f"{_full_name(r['first_name'], r['middle_name'], r['last_name'])} ({r['member_number']})"
            if r["member_number"]
            else "SACCO Internal",
            "account": r["loan_number"]
            or (
                f"SAV-{r['member_number'].split('-')[-1]}"
                if r["member_number"]
                else "GL"
            ),
            "type": TX_TYPE_LABEL.get(r["transaction_type"], r["transaction_type"]),
            "raw_type": r["transaction_type"],
            "amount": _to_float(r["amount"]),
            "channel": CHANNEL_LABEL.get(r["channel"], r["channel"]),
            "raw_channel": r["channel"],
            "status": r["status"],
            "staff": _short_staff_name(r["staff_name"]),
            "description": r["description"],
        }
        for r in rows
    ]
    return {"items": items}


@router.get("/transactions/{tx_ref}")
def get_transaction_detail(
    tx_ref: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_finance(current_user, db)
    ref = tx_ref.strip()
    cond = (
        "ft.financial_transaction_id = :r"
        if ref.isdigit()
        else "ft.transaction_number = :r OR ft.external_reference = :r"
    )
    row = (
        db.execute(
            text(
                f"""
            SELECT ft.financial_transaction_id, ft.transaction_number, ft.transaction_type,
                   ft.member_id, ft.loan_id, ft.transaction_date, ft.amount, ft.channel,
                   ft.external_reference, ft.status, ft.description, ft.reversal_of_transaction_id,
                   m.member_number, m.first_name, m.middle_name, m.last_name,
                   u.display_name AS staff_name
            FROM financial_transactions ft
            LEFT JOIN members m ON m.member_id = ft.member_id
            LEFT JOIN users u ON u.user_id = ft.created_by_user_id
            WHERE {cond}
            LIMIT 1
            """
            ),
            {"r": int(ref) if ref.isdigit() else ref},
        )
        .mappings()
        .first()
    )
    if not row:
        raise HTTPException(status_code=404, detail="Transaction not found.")

    member_balance = 0.0
    if row["member_id"]:
        member_balance = _to_float(
            db.execute(
                text(
                    """
                    SELECT COALESCE(SUM(v.current_balance), 0)
                    FROM v_member_account_balances v
                    JOIN savings_products sp ON sp.savings_product_id = v.savings_product_id
                    WHERE v.member_id = :mid AND sp.account_type = 'NORMAL_SAVINGS'
                    """
                ),
                {"mid": row["member_id"]},
            ).scalar()
        )

    linked = (
        db.execute(
            text(
                """
            SELECT transaction_number, status, amount, created_at
            FROM financial_transactions
            WHERE reversal_of_transaction_id = :tx_id
            ORDER BY financial_transaction_id DESC
            LIMIT 1
            """
            ),
            {"tx_id": row["financial_transaction_id"]},
        )
        .mappings()
        .first()
    )

    return {
        "id": int(row["financial_transaction_id"]),
        "transaction_number": row["transaction_number"],
        "transaction_type": row["transaction_type"],
        "type_label": TX_TYPE_LABEL.get(
            row["transaction_type"], row["transaction_type"]
        ),
        "transaction_date": _iso(row["transaction_date"]),
        "amount": _to_float(row["amount"]),
        "channel": CHANNEL_LABEL.get(row["channel"], row["channel"]),
        "external_reference": row["external_reference"],
        "status": row["status"],
        "description": row["description"],
        "member_name": _full_name(
            row["first_name"], row["middle_name"], row["last_name"]
        )
        if row["member_number"]
        else "SACCO Internal",
        "member_number": row["member_number"],
        "member_savings_balance": member_balance,
        "staff_name": row["staff_name"],
        "linked_correction": {
            "transaction_number": linked["transaction_number"],
            "status": linked["status"],
            "amount": _to_float(linked["amount"]),
        }
        if linked
        else None,
    }


