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

# ---------- Loan Disbursement Helpers & Endpoints ----------
DISBURSEMENT_METHOD_MAP = {
    "CHEQUE": ("CHEQUE", "CHEQUE"),
    "Cheque": ("CHEQUE", "CHEQUE"),
    "BANK_TRANSFER": ("BANK_TRANSFER", "BANK_TRANSFER"),
    "Bank Transfer": ("BANK_TRANSFER", "BANK_TRANSFER"),
    "KCB Bank Transfer": ("BANK_TRANSFER", "BANK_TRANSFER"),
    "Bank EFT": ("BANK_TRANSFER", "BANK_TRANSFER"),
    "MPESA": ("MPESA", "MPESA_PAYBILL"),
    "M-Pesa": ("MPESA", "MPESA_PAYBILL"),
    "M-Pesa Paybill": ("MPESA", "MPESA_PAYBILL"),
    "M-Pesa B2C": ("MPESA", "MPESA_PAYBILL"),
    "OTHER": ("OTHER", "OTHER"),
    "Other": ("OTHER", "OTHER"),
}

DISBURSEMENT_METHOD_LABEL = {
    "CHEQUE": "Cheque",
    "BANK_TRANSFER": "Bank Transfer",
    "MPESA": "M-Pesa",
    "OTHER": "Other",
}


def _normalize_disbursement_method(raw: str) -> tuple[str, str]:
    cleaned = (raw or "").strip()
    if cleaned in DISBURSEMENT_METHOD_MAP:
        return DISBURSEMENT_METHOD_MAP[cleaned]
    upper = cleaned.upper().replace(" ", "_").replace("-", "_")
    if upper in ("CHEQUE", "CHECK"):
        return ("CHEQUE", "CHEQUE")
    if "BANK" in upper or "EFT" in upper or "RTGS" in upper:
        return ("BANK_TRANSFER", "BANK_TRANSFER")
    if "MPESA" in upper or "M_PESA" in upper:
        return ("MPESA", "MPESA_PAYBILL")
    return ("OTHER", "OTHER")


def _add_months(d: date, months: int) -> date:
    month_idx = d.month - 1 + months
    year = d.year + month_idx // 12
    month = month_idx % 12 + 1
    last_day = calendar.monthrange(year, month)[1]
    return date(year, month, min(d.day, last_day))


def _default_first_due_date(disbursed_date: date, frequency: str) -> date:
    freq = (frequency or "MONTHLY").upper()
    if freq == "DAILY":
        return disbursed_date + timedelta(days=1)
    if freq == "WEEKLY":
        return disbursed_date + timedelta(days=7)
    return _add_months(disbursed_date, 1)


def _due_date_for_installment(first_due: date, frequency: str, index_zero: int) -> date:
    freq = (frequency or "MONTHLY").upper()
    if freq == "DAILY":
        return first_due + timedelta(days=index_zero)
    if freq == "WEEKLY":
        return first_due + timedelta(days=7 * index_zero)
    return _add_months(first_due, index_zero)


def _installment_count_and_periods_per_year(term_months: int, frequency: str) -> tuple[int, int]:
    term = max(1, int(term_months))
    freq = (frequency or "MONTHLY").upper()
    if freq == "DAILY":
        return term * 30, 360
    if freq == "WEEKLY":
        return max(1, term * 4), 48
    return term, 12


def _q2(val: Decimal) -> Decimal:
    return val.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)


def _build_installment_schedule(
    principal: Decimal,
    annual_rate_pct: Decimal,
    interest_method: str,
    term_months: int,
    frequency: str,
    first_due: date,
) -> list[dict]:
    """
    Generate exact, cent-balanced loan_installments rows matching schema.sql.
    annual_rate_pct is in percentage points (e.g. 1.00000 means 1% per year).
    """
    n, periods_per_year = _installment_count_and_periods_per_year(term_months, frequency)
    method = (interest_method or "FLAT").upper()
    principal = _q2(principal)
    annual_rate_dec = Decimal(str(annual_rate_pct or 0)) / Decimal("100")

    schedule: list[dict] = []

    if method == "REDUCING_BALANCE" and annual_rate_dec > 0:
        periodic_rate = float(annual_rate_dec) / float(periods_per_year)
        p_float = float(principal)
        factor = (1.0 + periodic_rate) ** n
        pmt = p_float * (periodic_rate * factor) / (factor - 1.0)
        pmt_dec = _q2(Decimal(str(pmt)))
        remaining = principal

        for i in range(n):
            due_dt = _due_date_for_installment(first_due, frequency, i)
            interest_due = _q2(remaining * Decimal(str(periodic_rate)))
            if i == n - 1:
                principal_due = remaining
            else:
                principal_due = _q2(pmt_dec - interest_due)
                if principal_due < Decimal("0.00"):
                    principal_due = Decimal("0.00")
                if principal_due > remaining:
                    principal_due = remaining
            remaining = _q2(remaining - principal_due)
            schedule.append(
                {
                    "installment_number": i + 1,
                    "due_date": due_dt,
                    "principal_due": principal_due,
                    "interest_due": interest_due,
                    "fees_due": Decimal("0.00"),
                }
            )
    else:
        total_interest = _q2(
            principal * annual_rate_dec * (Decimal(str(term_months)) / Decimal("12"))
        )
        base_principal = _q2(principal / Decimal(n))
        base_interest = _q2(total_interest / Decimal(n))
        principal_acc = Decimal("0.00")
        interest_acc = Decimal("0.00")

        for i in range(n):
            due_dt = _due_date_for_installment(first_due, frequency, i)
            if i == n - 1:
                p_due = _q2(principal - principal_acc)
                i_due = _q2(total_interest - interest_acc)
            else:
                p_due = base_principal
                i_due = base_interest
                principal_acc += p_due
                interest_acc += i_due
            schedule.append(
                {
                    "installment_number": i + 1,
                    "due_date": due_dt,
                    "principal_due": max(Decimal("0.00"), p_due),
                    "interest_due": max(Decimal("0.00"), i_due),
                    "fees_due": Decimal("0.00"),
                }
            )

    return schedule


@router.get("/disbursements/pending")
def list_loan_disbursements(
    search: Optional[str] = Query(default=None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_finance(current_user, db)

    params: dict = {}
    pending_filter = ""
    history_filter = ""
    if search and search.strip():
        s = f"%{search.strip()}%"
        params["s"] = s
        pending_filter = """
            AND (
                l.loan_number LIKE :s
                OR la.application_number LIKE :s
                OR m.member_number LIKE :s
                OR m.first_name LIKE :s
                OR m.last_name LIKE :s
                OR lp.product_name LIKE :s
            )
        """
        history_filter = """
            AND (
                l.loan_number LIKE :s
                OR ft.transaction_number LIKE :s
                OR ld.cheque_or_transfer_reference LIKE :s
                OR m.member_number LIKE :s
                OR m.first_name LIKE :s
                OR m.last_name LIKE :s
            )
        """

    pending_rows = (
        db.execute(
            text(
                f"""
                SELECT l.loan_id, l.loan_number, l.loan_application_id,
                       la.application_number, l.member_id,
                       m.member_number, m.first_name, m.middle_name, m.last_name,
                       m.phone_e164, m.email,
                       lp.product_code, lp.product_name,
                       lpv.version_number,
                       l.principal_approved, l.annual_interest_rate_snapshot,
                       l.interest_method_snapshot, l.term_months,
                       l.repayment_frequency, l.status, l.approved_at
                FROM loans l
                JOIN loan_applications la ON la.loan_application_id = l.loan_application_id
                JOIN members m ON m.member_id = l.member_id
                JOIN loan_product_versions lpv ON lpv.loan_product_version_id = l.loan_product_version_id
                JOIN loan_products lp ON lp.loan_product_id = lpv.loan_product_id
                LEFT JOIN loan_disbursements ld ON ld.loan_id = l.loan_id
                WHERE l.status = 'APPROVED' AND ld.loan_disbursement_id IS NULL
                {pending_filter}
                ORDER BY l.approved_at ASC, l.loan_id ASC
                """
            ),
            params,
        )
        .mappings()
        .all()
    )

    today_eat = datetime.now(EAT).date()
    pending_loans = []
    pending_total = Decimal("0.00")

    for r in pending_rows:
        principal = _to_dec(r["principal_approved"])
        pending_total += principal
        default_fdd = _default_first_due_date(today_eat, r["repayment_frequency"])
        sched = _build_installment_schedule(
            principal=principal,
            annual_rate_pct=_to_dec(r["annual_interest_rate_snapshot"]),
            interest_method=r["interest_method_snapshot"],
            term_months=int(r["term_months"]),
            frequency=r["repayment_frequency"],
            first_due=default_fdd,
        )
        total_interest = sum((item["interest_due"] for item in sched), Decimal("0.00"))
        sample_inst = (
            sched[0]["principal_due"] + sched[0]["interest_due"] if sched else Decimal("0.00")
        )
        pending_loans.append(
            {
                "loan_id": int(r["loan_id"]),
                "loan_number": r["loan_number"],
                "application_number": r["application_number"],
                "member_id": int(r["member_id"]),
                "member_number": r["member_number"],
                "member_name": _full_name(r["first_name"], r["middle_name"], r["last_name"]),
                "phone_e164": r["phone_e164"],
                "email": r["email"],
                "product_code": r["product_code"],
                "product_name": r["product_name"],
                "version_number": int(r["version_number"]),
                "principal_approved": float(principal),
                "annual_interest_rate": float(r["annual_interest_rate_snapshot"] or 0),
                "interest_method": r["interest_method_snapshot"],
                "term_months": int(r["term_months"]),
                "repayment_frequency": r["repayment_frequency"],
                "status": r["status"],
                "approved_at": _iso(r["approved_at"]),
                "default_first_due_date": default_fdd.isoformat(),
                "installment_count_preview": len(sched),
                "estimated_total_interest": float(total_interest),
                "estimated_total_repayable": float(principal + total_interest),
                "estimated_installment_amount": float(sample_inst),
            }
        )

    history_rows = (
        db.execute(
            text(
                f"""
                SELECT ld.loan_disbursement_id, ld.loan_id, l.loan_number,
                       ft.transaction_number, ft.amount, ft.channel, ft.status AS tx_status,
                       ld.disbursement_method, ld.cheque_or_transfer_reference,
                       ld.disbursed_at,
                       m.member_number, m.first_name, m.middle_name, m.last_name,
                       lp.product_name,
                       l.repayment_frequency, l.term_months, l.first_due_date, l.status AS loan_status,
                       u.display_name AS recorded_by_name,
                       (SELECT COUNT(*) FROM loan_installments li WHERE li.loan_id = l.loan_id) AS installments_count
                FROM loan_disbursements ld
                JOIN loans l ON l.loan_id = ld.loan_id
                JOIN financial_transactions ft ON ft.financial_transaction_id = ld.financial_transaction_id
                JOIN members m ON m.member_id = l.member_id
                JOIN loan_product_versions lpv ON lpv.loan_product_version_id = l.loan_product_version_id
                JOIN loan_products lp ON lp.loan_product_id = lpv.loan_product_id
                JOIN users u ON u.user_id = ld.recorded_by_user_id
                WHERE 1=1
                {history_filter}
                ORDER BY ld.disbursed_at DESC, ld.loan_disbursement_id DESC
                LIMIT 100
                """
            ),
            params,
        )
        .mappings()
        .all()
    )

    disbursements = []
    disbursed_total = Decimal("0.00")
    for h in history_rows:
        amt = _to_dec(h["amount"])
        disbursed_total += amt
        disbursements.append(
            {
                "loan_disbursement_id": int(h["loan_disbursement_id"]),
                "loan_id": int(h["loan_id"]),
                "loan_number": h["loan_number"],
                "transaction_number": h["transaction_number"],
                "member_number": h["member_number"],
                "member_name": _full_name(h["first_name"], h["middle_name"], h["last_name"]),
                "product_name": h["product_name"],
                "amount": float(amt),
                "disbursement_method": h["disbursement_method"],
                "disbursement_method_label": DISBURSEMENT_METHOD_LABEL.get(
                    h["disbursement_method"], h["disbursement_method"]
                ),
                "reference": h["cheque_or_transfer_reference"],
                "disbursed_at": _iso(h["disbursed_at"]),
                "first_due_date": h["first_due_date"].isoformat() if h["first_due_date"] else None,
                "repayment_frequency": h["repayment_frequency"],
                "term_months": int(h["term_months"]),
                "loan_status": h["loan_status"],
                "installments_count": int(h["installments_count"] or 0),
                "recorded_by_name": h["recorded_by_name"],
            }
        )

    return {
        "summary": {
            "pending_count": len(pending_loans),
            "pending_amount": float(pending_total),
            "disbursed_count": len(disbursements),
            "disbursed_amount": float(disbursed_total),
        },
        "pending_loans": pending_loans,
        "disbursements": disbursements,
    }


@router.post("/disbursements")
def disburse_loan(
    payload: LoanDisbursementRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_finance(current_user, db, write=True)

    loan = (
        db.execute(
            text(
                """
                SELECT l.loan_id, l.loan_number, l.loan_application_id,
                       l.member_id, l.principal_approved,
                       l.annual_interest_rate_snapshot, l.interest_method_snapshot,
                       l.term_months, l.repayment_frequency, l.status,
                       m.member_number, m.first_name, m.middle_name, m.last_name,
                       lp.product_name
                FROM loans l
                JOIN members m ON m.member_id = l.member_id
                JOIN loan_product_versions lpv ON lpv.loan_product_version_id = l.loan_product_version_id
                JOIN loan_products lp ON lp.loan_product_id = lpv.loan_product_id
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
    if loan["status"] != "APPROVED":
        raise HTTPException(
            status_code=400,
            detail=f"Only APPROVED loans can be disbursed (current status: {loan['status']}).",
        )

    existing_dsb = db.execute(
        text("SELECT loan_disbursement_id FROM loan_disbursements WHERE loan_id = :lid LIMIT 1"),
        {"lid": payload.loan_id},
    ).scalar()
    if existing_dsb:
        raise HTTPException(
            status_code=409,
            detail="This loan has already been disbursed.",
        )

    method_enum, channel_enum = _normalize_disbursement_method(payload.disbursement_method)
    ref = payload.reference.strip()
    if not ref:
        raise HTTPException(status_code=400, detail="Cheque or transfer reference is required.")

    disbursed_dt = _parse_tx_datetime(payload.disbursed_at)
    if payload.first_due_date and payload.first_due_date.strip():
        try:
            first_due = date.fromisoformat(payload.first_due_date.strip()[:10])
        except ValueError:
            raise HTTPException(
                status_code=400,
                detail="first_due_date must be a valid YYYY-MM-DD date.",
            )
    else:
        first_due = _default_first_due_date(disbursed_dt.date(), loan["repayment_frequency"])

    if first_due < disbursed_dt.date():
        raise HTTPException(
            status_code=400,
            detail="First due date cannot be earlier than the disbursement date.",
        )

    amt = _q2(_to_dec(loan["principal_approved"]))
    tx_number = _generate_tx_number(db, "DSB")
    bca_id, cash_gl_id = _resolve_cash_account(db, channel_enum)
    loan_gl_id = _resolve_gl_by_type_and_hint(
        db, "ASSET", ["LOAN", "RECEIVABLE", "PORTFOLIO"]
    )
    member_name = _full_name(loan["first_name"], loan["middle_name"], loan["last_name"])

    schedule = _build_installment_schedule(
        principal=amt,
        annual_rate_pct=_to_dec(loan["annual_interest_rate_snapshot"]),
        interest_method=loan["interest_method_snapshot"],
        term_months=int(loan["term_months"]),
        frequency=loan["repayment_frequency"],
        first_due=first_due,
    )

    try:
        tx_res = db.execute(
            text(
                """
                INSERT INTO financial_transactions (
                    transaction_number, transaction_type, member_id, loan_id, transaction_date,
                    amount, currency, channel, external_reference, status, description,
                    created_by_user_id, posted_by_user_id, posted_at
                ) VALUES (
                    :tnum, 'LOAN_DISBURSEMENT', :mid, :lid, :tdt,
                    :amt, 'KES', :chan, :eref, 'POSTED', :desc,
                    :uid, :uid, NOW(3)
                )
                """
            ),
            {
                "tnum": tx_number,
                "mid": loan["member_id"],
                "lid": loan["loan_id"],
                "tdt": disbursed_dt,
                "amt": amt,
                "chan": channel_enum,
                "eref": ref,
                "desc": (
                    payload.description
                    or f"Loan disbursement ({DISBURSEMENT_METHOD_LABEL[method_enum]}) — {loan['loan_number']}"
                )[:500],
                "uid": current_user.user_id,
            },
        )
        tx_id = int(tx_res.lastrowid)

        dsb_res = db.execute(
            text(
                """
                INSERT INTO loan_disbursements (
                    loan_id, financial_transaction_id, disbursement_method,
                    cheque_or_transfer_reference, disbursed_at, recorded_by_user_id
                ) VALUES (
                    :lid, :tx_id, :method, :ref, :dt, :uid
                )
                """
            ),
            {
                "lid": loan["loan_id"],
                "tx_id": tx_id,
                "method": method_enum,
                "ref": ref,
                "dt": disbursed_dt,
                "uid": current_user.user_id,
            },
        )
        dsb_id = int(dsb_res.lastrowid)

        # Balanced double-entry journal: DR Loans Receivable / CR Bank or M-Pesa/Cash
        je_number = _create_balanced_journal(
            db=db,
            tx_id=tx_id,
            entry_date=disbursed_dt.date(),
            description=f"Loan disbursement {loan['loan_number']} to {member_name} via {DISBURSEMENT_METHOD_LABEL[method_enum]} ({ref})",
            user_id=current_user.user_id,
            lines=[
                {
                    "gl_account_id": loan_gl_id,
                    "debit": amt,
                    "credit": 0,
                    "description": f"Loans Receivable — {loan['loan_number']}",
                },
                {
                    "gl_account_id": cash_gl_id,
                    "bank_cash_account_id": bca_id,
                    "debit": 0,
                    "credit": amt,
                    "description": f"Disbursed via {DISBURSEMENT_METHOD_LABEL[method_enum]} ({ref})",
                },
            ],
        )

        # Remove any stray draft installments (defensive) then insert full schedule
        db.execute(
            text("DELETE FROM loan_installments WHERE loan_id = :lid"),
            {"lid": loan["loan_id"]},
        )
        for inst in schedule:
            db.execute(
                text(
                    """
                    INSERT INTO loan_installments (
                        loan_id, installment_number, due_date,
                        principal_due, interest_due, fees_due, status
                    ) VALUES (
                        :lid, :inum, :ddt, :pdue, :idue, :fdue, 'SCHEDULED'
                    )
                    """
                ),
                {
                    "lid": loan["loan_id"],
                    "inum": inst["installment_number"],
                    "ddt": inst["due_date"],
                    "pdue": inst["principal_due"],
                    "idue": inst["interest_due"],
                    "fdue": inst["fees_due"],
                },
            )

        # Activate loan and set first_due_date
        db.execute(
            text(
                """
                UPDATE loans
                SET status = 'ACTIVE', first_due_date = :fdd
                WHERE loan_id = :lid
                """
            ),
            {"fdd": first_due, "lid": loan["loan_id"]},
        )

        db.execute(
            text(
                """
                INSERT INTO loan_status_history (
                    loan_id, from_status, to_status, reason, changed_by_user_id
                ) VALUES (
                    :lid, 'APPROVED', 'ACTIVE', :reason, :uid
                )
                """
            ),
            {
                "lid": loan["loan_id"],
                "reason": f"Disbursed via {DISBURSEMENT_METHOD_LABEL[method_enum]} (Ref: {ref}). Generated {len(schedule)} installments.",
                "uid": current_user.user_id,
            },
        )

        total_principal = sum((i["principal_due"] for i in schedule), Decimal("0.00"))
        total_interest = sum((i["interest_due"] for i in schedule), Decimal("0.00"))

        _log_audit(
            db,
            current_user.user_id,
            "FINANCE_LOAN_DISBURSED",
            "loan_disbursements",
            dsb_id,
            {
                "loan_id": int(loan["loan_id"]),
                "loan_number": loan["loan_number"],
                "transaction_number": tx_number,
                "journal_number": je_number,
                "amount": float(amt),
                "disbursement_method": method_enum,
                "reference": ref,
                "first_due_date": first_due.isoformat(),
                "installments_created": len(schedule),
            },
            payload.description,
        )

        _notify_member(
            db,
            int(loan["member_id"]),
            "LOAN_DISBURSED",
            f"Loan Disbursed: {loan['loan_number']}",
            (
                f"Your {loan['product_name']} of KSh {float(amt):,.2f} has been disbursed via "
                f"{DISBURSEMENT_METHOD_LABEL[method_enum]} (Ref: {ref}). "
                f"Your first repayment is due on {first_due.strftime('%d %b %Y')}."
            ),
            "/member/loans/active",
            "loans",
            int(loan["loan_id"]),
        )

        notify_role(
            db,
            "ADMINISTRATOR",
            event_code="LOAN_DISBURSED",
            title=f"Loan Disbursed ({loan['loan_number']})",
            message=(
                f"{current_user.display_name} disbursed KSh {float(amt):,.2f} to {member_name} "
                f"({loan['member_number']}) via {DISBURSEMENT_METHOD_LABEL[method_enum]} (Ref: {ref})."
            ),
            target_path="/admin/loans/active",
            entity_type="loans",
            entity_id=int(loan["loan_id"]),
            notification_type="SUCCESS",
        )

        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(
            status_code=409,
            detail=f"Duplicate reference or database conflict while disbursing loan: {str(exc.orig)}",
        )
    except HTTPException:
        db.rollback()
        raise
    except Exception as exc:
        db.rollback()
        raise HTTPException(
            status_code=500,
            detail=f"Failed to disburse loan: {str(exc)}",
        )

    sample_amount = (
        float(schedule[0]["principal_due"] + schedule[0]["interest_due"])
        if schedule
        else 0.0
    )

    return {
        "loan_disbursement_id": dsb_id,
        "loan_id": int(loan["loan_id"]),
        "loan_number": loan["loan_number"],
        "transaction_number": tx_number,
        "journal_number": je_number,
        "member_name": member_name,
        "member_number": loan["member_number"],
        "product_name": loan["product_name"],
        "amount": float(amt),
        "disbursement_method": method_enum,
        "disbursement_method_label": DISBURSEMENT_METHOD_LABEL[method_enum],
        "reference": ref,
        "disbursed_at": _iso(disbursed_dt),
        "first_due_date": first_due.isoformat(),
        "last_due_date": schedule[-1]["due_date"].isoformat() if schedule else first_due.isoformat(),
        "repayment_frequency": loan["repayment_frequency"],
        "term_months": int(loan["term_months"]),
        "installments_created": len(schedule),
        "total_principal": float(total_principal),
        "total_interest": float(total_interest),
        "total_repayable": float(total_principal + total_interest),
        "sample_installment_amount": sample_amount,
        "loan_status": "ACTIVE",
    }


